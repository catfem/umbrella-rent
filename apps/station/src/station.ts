import {
  ADDR_KIOSK, Beep, Cmd, decodeStatus, Flag, layerOf, Light, normalizeStudentNo,
  type ErrorCode, type KioskIntent, type KioskScreen, type KioskState, type Layer, type LightName, type OfflinePass, type ReturnReceipt,
  type ReturnTicket, type SlotReport, type SlotView, type StationConfig, type TapResult, type UnlockOrder, type WeatherView,
} from '@ckasa/core';
import type { Bus } from './bus-types.ts';
import { Link, LinkError, type OutboxStore, type Wire } from './link.ts';
import { hmacHex } from './platform.ts';

const QR_STEP = 30_000;
const NODE_LOST_AFTER = 5;
const NOT_LATCHED_MS = 4000;
const LEAVE_POLLS = 2;
/** Tapped first: this long to hang it up */
const HANG_MS = 45_000;
/** Hung up first: the slot and the screen ask for a card this long. The server still takes one for ten minutes. */
const CLAIM_MS = 45_000;

interface Slot {
  no: number;
  seated: boolean;
  locked: boolean;
  /** An umbrella hangs here, and the server knows or is about to */
  held: boolean;
  /** What kind, as far as anyone has told us */
  model: string | null;
  /** Nobody has tapped for it yet. The light asks until then. */
  unclaimed: boolean;
  askUntil: number;
  misses: number;
  gonePolls: number;
  seatedSince: number;
  fault: string | null;
  light: LightName | null;
  lightUntil: number;
  flash: LightName | null;
}

/** Someone tapped with an umbrella out: the next one to be hung up is theirs. */
interface Coming {
  rentalId: string | null;
  /** Without the network we only know the card */
  card: string | null;
  layer: Layer | null;
  long: boolean;
  until: number;
  /** Tapped here, so the cancel button is theirs. False: asked for on a phone. */
  here: boolean;
}

interface Pickup {
  order: UnlockOrder;
  until: number;
  /** Set when lent without the network: the card to book it on later */
  offlineCard: string | null;
}

export interface StationOptions {
  code: string;
  slots: number;
  bus: Bus;
  connect: () => Wire;
  store: OutboxStore;
  now?: () => number;
  ticks?: () => number;
  onChange?: () => void;
  /** What to wait for between two rounds of the bus. A pause of 20 ms if left out. */
  rest?: () => Promise<void>;
  log?: (msg: string) => void;
}

/**
 * The brain of one station. It owns the truth about the slots, decides what the screen shows,
 * and asks the server whenever a decision involves a person.
 */
export class Station {
  readonly link: Link;
  private slots: Slot[];
  private config: StationConfig | null = null;
  private pass: OfflinePass | null = null;
  private weather: WeatherView | null = null;
  private screen: KioskScreen = { s: 'message', tone: 'info', code: 'starting' };
  private screenUntil = 0;
  private pickups = new Map<number, Pickup>();
  private coming: Coming[] = [];
  /** They asked for a lower one. If the first comes out all the same, that is the one they have. */
  private swapped: { from: UnlockOrder; to: number; until: number } | null = null;
  /** The one the screen is talking to */
  private guest: Coming | null = null;
  private service = new Map<number, number>();
  private session: { id: string; options: string[]; extended: boolean } | null = null;
  private pendingCard: string | null = null;
  private linkCode: string | null = null;
  private lastTapEvents: number | null = null;
  private kioskMisses = 0;
  private booted = false;
  private stopped = false;
  private snapshotAt = 0;
  private readerBad = false;
  private now: () => number;

  constructor(private o: StationOptions) {
    this.now = o.now ?? Date.now;
    this.slots = Array.from({ length: o.slots }, (_, i) => ({
      no: i + 1, seated: false, locked: false, held: false, model: null, unclaimed: false, askUntil: 0, misses: 0, gonePolls: 0, seatedSince: 0, fault: null, light: null, lightUntil: 0, flash: null,
    }));
    this.link = new Link({
      connect: o.connect,
      store: o.store,
      now: this.now,
      ticks: o.ticks,
      onStatus: () => this.changed(),
      onDrained: () => this.snapshot(),
      handlers: {
        config: (c) => {
          this.config = c;
          for (const s of this.slots) if (s.held) s.model = c.slotModels[s.no] ?? s.model ?? this.basic();
          this.changed();
          return null;
        },
        offline_pass: (p) => {
          this.pass = p;
          return null;
        },
        weather: (w) => {
          this.weather = w;
          this.changed();
          return null;
        },
        unlock: async (order) => {
          await this.release(order, null);
          // Someone on the kiosk keeps their screen: the light shows the phone user the way
          if (!this.busy()) this.showTake(order);
          return { ok: true };
        },
        await_return: (ticket) => {
          const c = this.expect(ticket, false);
          if (!c) throw new LinkError('station_full');
          if (!this.busy()) this.showHang(c, ticket);
          return { ok: true };
        },
        returned: ({ slot, receipt }) => {
          this.claimed(slot, receipt, !this.busy());
          return null;
        },
        'card.linked': ({ linkCode, tap }) => {
          if (this.linkCode === linkCode) this.greet(tap);
          return null;
        },
        identify: async ({ slot }) => {
          this.flash(this.slot(slot), 'Identify', 8000);
          return null;
        },
        service_unlock: async ({ slot }) => {
          this.service.set(slot, this.now() + 20_000);
          await this.o.bus.request(slot, Cmd.Unlock, [20]);
          this.flash(this.slot(slot), 'Identify', 20_000);
          return null;
        },
      },
    });
  }

  start(): void {
    this.link.start();
    void this.loop();
  }

  stop(): void {
    this.stopped = true;
    this.link.stop();
    this.o.bus.close();
  }

  private async loop(): Promise<void> {
    while (!this.stopped) {
      try {
        await this.tick();
      } catch (e) {
        this.o.log?.(`loop: ${e instanceof Error ? e.stack : String(e)}`);
      }
      await (this.o.rest?.() ?? new Promise((r) => setTimeout(r, 20)));
    }
  }

  /** Someone is in the middle of something at the screen. */
  private busy(): boolean {
    return ['choose', 'checking', 'keypad', 'link', 'take', 'hang'].includes(this.screen.s);
  }

  private basic(): string | null {
    return this.config?.models.find((m) => m.isDefault)?.id ?? null;
  }

  /** What a head needs to lend on its own when it loses us: whose cards are good, and which slots hold a basic umbrella. */
  offline(): { cardKey: string; cards: string[]; slots: number[]; pickupSeconds: number } | null {
    const { config, pass } = this;
    if (!config || !pass) return null;
    return { cardKey: config.cardKey, cards: pass.cards, pickupSeconds: config.pickupSeconds, slots: this.slots.filter((s) => this.spare(s)).map((s) => s.no) };
  }

  private spare(s: Slot): boolean {
    return s.held && s.model === this.basic() && !s.fault && !this.pickups.has(s.no) && !this.config!.disabledSlots.includes(s.no);
  }

  /** A head did this on its own, `ago` ms back. */
  alone(what: 'offline.rental' | 'offline.return', slot: number, card: string, ago: number): void {
    this.link.event(what, { slot, card }, undefined, ago);
  }

  private slot(no: number): Slot {
    const s = this.slots[no - 1];
    if (!s) throw new LinkError('no_such_slot');
    return s;
  }

  // --- one round of the bus ---

  /** Ask every slot how it is, and the card reader in between so a tap never waits for a full round. */
  async tick(): Promise<void> {
    for (const [i, s] of this.slots.entries()) {
      await this.pollSlot(s);
      if (i % 3 === 0) await this.pollReader();
    }
    if (!this.booted) {
      this.booted = true;
      if (this.link.online && this.link.queued === 0) this.snapshot();
      this.show({ s: 'idle' });
    }
    this.timeouts();
    await this.lights();
    if (this.link.online && this.link.queued === 0 && this.now() - this.snapshotAt > 60_000) this.snapshot();
  }

  private async pollSlot(s: Slot): Promise<void> {
    let st;
    try {
      st = decodeStatus(await this.o.bus.request(s.no, Cmd.Status));
    } catch {
      st = null;
    }
    if (!st) {
      if (++s.misses === NODE_LOST_AFTER) this.setFault(s, 'no_reply');
      return;
    }
    s.misses = 0;
    const wasSeated = s.seated;
    s.seated = (st.flags & Flag.Seated) !== 0;
    s.locked = (st.flags & Flag.Locked) !== 0;
    if (st.flags & Flag.Fault) this.setFault(s, 'jammed');
    else if (s.fault === 'no_reply' || s.fault === 'jammed') this.clearFault(s);
    if (s.seated && !wasSeated) s.seatedSince = this.now();

    // First look after power-up: this is what hangs here, not something that just happened.
    // The snapshot tells the server, which works out what changed while we were off.
    if (!this.booted) {
      if (s.seated) {
        s.held = true;
        s.model = this.config?.slotModels[s.no] ?? this.basic();
      }
      return;
    }
    if (s.held && !s.seated) {
      // A bumped umbrella can bounce the switch once. Really gone means gone twice in a row.
      if (++s.gonePolls >= (this.o.bus.sure ? 1 : LEAVE_POLLS)) this.left(s);
      return;
    }
    s.gonePolls = 0;
    if (!s.held && s.seated && s.locked) this.arrived(s);
    else if (!s.held && s.seated && !s.fault && this.now() - s.seatedSince > NOT_LATCHED_MS) this.setFault(s, 'not_latched');
    else if (s.fault === 'not_latched' && (!s.seated || s.locked)) this.clearFault(s);
  }

  private setFault(s: Slot, code: string): void {
    if (s.fault === code) return;
    s.fault = code;
    this.o.log?.(`slot ${s.no}: ${code}`);
    this.link.event('fault', { slot: s.no, code });
    this.snapshotAt = 0;
    this.changed();
  }

  private clearFault(s: Slot): void {
    s.fault = null;
    this.snapshotAt = 0;
    this.changed();
  }

  private arrived(s: Slot): void {
    s.held = true;
    s.model = this.basic();
    s.fault = null;
    const who = this.coming.shift();
    if (!who) {
      s.unclaimed = true;
      s.askUntil = this.now() + CLAIM_MS;
      this.beep('Tap');
      this.link.event('umbrella.hung', { slot: s.no, rentalId: null });
      if (!this.busy()) this.show({ s: 'claim', slot: s.no, until: s.askUntil }, s.askUntil);
      return this.changed();
    }
    const show = who === this.guest || !this.busy();
    if (who === this.guest) this.guest = null;
    this.thank(s, null, show);
    if (who.card) {
      this.link.event('umbrella.hung', { slot: s.no, rentalId: null });
      this.link.event('offline.return', { slot: s.no, card: who.card });
    } else {
      this.link.event('umbrella.hung', { slot: s.no, rentalId: who.rentalId }, (r) => {
        if (!r) return;
        if (s.held) s.model = r.modelId;
        // Thanked already: now the details
        if (this.screen.s === 'returned' && this.screen.slot === s.no) this.show({ ...this.screen, receipt: r }, this.screen.until);
        this.changed();
      });
    }
  }

  /** It is clear whose this was. */
  private thank(s: Slot, receipt: ReturnReceipt | null, show: boolean): void {
    s.unclaimed = false;
    this.flash(s, 'Thanks', 4000);
    this.beep('Ok');
    const until = this.now() + 10_000;
    if (show) this.show({ s: 'returned', slot: s.no, receipt, reported: false, until }, until);
    this.changed();
  }

  private claimed(no: number, receipt: ReturnReceipt, show: boolean): void {
    const s = this.slot(no);
    // Unless someone has taken it out again already
    if (s.held && s.unclaimed) s.model = receipt.modelId;
    this.thank(s, receipt, show);
  }

  private left(s: Slot): void {
    s.held = s.unclaimed = false;
    s.model = null;
    s.gonePolls = 0;
    let p = this.pickups.get(s.no);
    let shown = s.no;
    const swap = this.swapped;
    if (!p && swap?.from.slot === s.no && this.now() < swap.until) {
      p = { order: swap.from, until: 0, offlineCard: null };
      shown = swap.to;
      this.pickups.delete(swap.to);
      this.swapped = null;
      void this.o.bus.request(swap.to, Cmd.Relock).catch(() => {});
    }
    if (p) {
      this.pickups.delete(s.no);
      if (p.offlineCard) {
        this.link.event('offline.rental', { slot: s.no, card: p.offlineCard });
        if (this.pass) this.pass = { ...this.pass, cards: this.pass.cards.filter((c) => c !== p.offlineCard) };
      } else this.link.event('rental.picked_up', { rentalId: p.order.rentalId, slot: s.no });
      void this.o.bus.request(s.no, Cmd.Relock).catch(() => {});
      this.beep('Ok');
      if (this.screen.s === 'take' && this.screen.slot === shown) {
        this.show({ s: 'taken', modelId: p.order.modelId, price: p.order.price, dueAt: p.order.dueAt, offline: p.offlineCard !== null }, this.now() + 6000);
      }
    } else {
      this.service.delete(s.no);
      this.link.event('umbrella.removed', { slot: s.no });
    }
    this.changed();
  }

  // --- bringing one back ---

  /** Where this one can go: long ones only fit the lower layer, the rest leaves room for them there if it can. */
  private free(c: { layer: Layer | null; long: boolean }): number[] {
    const cfg = this.config;
    const all = this.slots.filter((s) => !s.held && !s.seated && !s.fault && !cfg?.disabledSlots.includes(s.no)).map((s) => s.no);
    if (!c.layer || !cfg) return all;
    const there = all.filter((no) => layerOf(no, cfg.upper) === c.layer);
    return there.length > 0 || c.long ? there : all;
  }

  /** Null when there is no room. */
  private expect(t: Pick<ReturnTicket, 'layer'> & { rentalId: string | null; modelId: string | null }, here: boolean, card: string | null = null): Coming | null {
    const long = this.config?.models.find((m) => m.id === t.modelId)?.long ?? false;
    const c: Coming = { rentalId: t.rentalId, card, layer: t.layer, long: long && t.layer !== null, until: this.now() + HANG_MS, here };
    this.coming = this.coming.filter((o) => !(here && o.here) && (o.rentalId === null || o.rentalId !== c.rentalId));
    if (this.free(c).length === 0) return null;
    this.coming.push(c);
    return c;
  }

  private showHang(c: Coming, t: Pick<ReturnTicket, 'name' | 'dueAt' | 'overdue'> & { modelId: string | null }): void {
    this.guest = c;
    this.show({ s: 'hang', name: t.name, modelId: t.modelId, dueAt: t.dueAt, overdue: t.overdue, slots: this.free(c), layer: c.layer, until: c.until }, c.until);
  }

  // --- the card reader ---

  private async pollReader(): Promise<void> {
    let st;
    try {
      st = decodeStatus(await this.o.bus.request(ADDR_KIOSK, Cmd.Status));
    } catch {
      if (++this.kioskMisses === NODE_LOST_AFTER) this.changed();
      return;
    }
    if (!st) return;
    const bad = (st.flags & Flag.ReaderFault) !== 0;
    if (this.kioskMisses >= NODE_LOST_AFTER || bad !== this.readerBad) this.changed();
    this.readerBad = bad;
    this.kioskMisses = 0;
    const fresh = this.lastTapEvents !== null && st.events !== this.lastTapEvents;
    this.lastTapEvents = st.events;
    if (fresh && st.uid) void this.tapped(st.uid);
  }

  private async tapped(uid: string): Promise<void> {
    if (this.screen.s === 'checking' || (this.screen.s === 'keypad' && this.screen.busy)) return;
    if (this.screen.s === 'take' && this.pickups.has(this.screen.slot)) {
      // Tapping again while the slot is open: point at it, don't start over
      this.flash(this.slot(this.screen.slot), 'Take', 3000);
      return;
    }
    // A phone or watch makes up a new number, starting with 08, for every tap. It can never be linked.
    if (uid.length === 8 && uid.startsWith('08')) return this.message('info', 'phone_tapped');
    this.beep('Tap');
    if (!this.config) return this.message('warn', 'offline');
    const card = hmacHex(this.config.cardKey, uid);
    this.pendingCard = null;
    this.linkCode = null;
    if (!this.link.online) return this.tapOffline(card);
    this.show({ s: 'checking' }, this.now() + 6000);
    try {
      const tap = await this.link.request('card.tap', { card });
      if (tap.kind === 'unknown_card') this.pendingCard = card;
      this.greet(tap);
    } catch (e) {
      if (e instanceof LinkError && e.code === 'station_offline') return this.tapOffline(card);
      this.fail(e);
    }
  }

  /** The server's rule, for when it can't be asked: in a queue the first to hang is the first to tap, further back the last one. */
  private waiting(): Slot | undefined {
    const ago = (s: Slot) => this.now() - (s.askUntil - CLAIM_MS);
    const all = this.slots.filter((s) => s.held && s.unclaimed && ago(s) < 600_000).sort((a, b) => a.askUntil - b.askUntil);
    return all.find((s) => ago(s) <= 60_000) ?? all.at(-1);
  }

  /**
   * The network is down. Whoever may borrow is on our list, and gets a basic umbrella. Anyone else can only be
   * here to bring one back. Both are booked when we are back.
   */
  private async tapOffline(card: string): Promise<void> {
    const pass = this.pass;
    if (!pass?.cards.includes(card)) {
      const s = this.waiting();
      if (s) {
        this.link.event('offline.return', { slot: s.no, card });
        return this.thank(s, null, true);
      }
      const c = this.expect({ rentalId: null, modelId: null, layer: null }, true, card);
      return c ? this.showHang(c, { name: '', modelId: null, dueAt: 0, overdue: false }) : this.message('warn', 'station_full');
    }
    const slot = this.now() - pass.issuedAt < 24 * 3600_000 ? this.slots.find((s) => this.spare(s)) : undefined;
    if (!slot) return this.message('warn', 'none_available');
    const order: UnlockOrder = { rentalId: '', slot: slot.no, modelId: this.basic()!, name: '', price: 0, dueAt: 0, lower: false };
    try {
      await this.release(order, card);
      this.showTake(order);
    } catch (e) {
      this.fail(e);
    }
  }

  private greet(tap: TapResult): void {
    this.linkCode = null;
    if (tap.kind !== 'unknown_card') this.pendingCard = null;
    switch (tap.kind) {
      case 'unknown_card':
        this.linkCode = tap.linkCode;
        this.beep('Deny');
        return this.show({ s: 'link', url: tap.linkUrl, code: tap.linkCode, until: Math.min(tap.expiresAt, this.now() + 150_000) }, Math.min(tap.expiresAt, this.now() + 150_000));
      case 'returned':
        return this.claimed(tap.slot, tap.receipt, true);
      case 'return': {
        const c = this.expect(tap.ticket, true);
        if (!c) return this.message('warn', this.free({ layer: null, long: false }).length > 0 ? 'lower_full' : 'station_full');
        this.beep('Ok');
        return this.showHang(c, tap.ticket);
      }
      case 'blocked':
        this.beep('Deny');
        return this.show({ s: 'message', tone: 'bad', code: tap.reason, name: tap.name, owes: tap.owes }, this.now() + 8000);
      case 'none':
        this.beep('Deny');
        return this.show({ s: 'message', tone: 'warn', code: 'none_available', name: tap.name }, this.now() + 8000);
      case 'choose': {
        const open = tap.options.filter((o) => o.available > 0 && !o.blocked);
        this.session = { id: tap.session, options: open.map((o) => o.modelId), extended: false };
        if (open.length === 0) return this.message('warn', 'none_available');
        // Nothing to decide: don't make them
        if (open.length === 1 && tap.options.length === 1) return void this.choose(open[0]!.modelId);
        const until = this.now() + (this.defaultOf(open.map((o) => o.modelId)) ? this.config!.chooseSeconds * 1000 : 25_000);
        return this.show({ s: 'choose', name: tap.name, options: tap.options, owes: tap.owes, until }, until);
      }
    }
  }

  private defaultOf(options: string[]): string | null {
    const d = this.config?.models.find((m) => m.isDefault)?.id;
    return d && options.includes(d) ? d : null;
  }

  private async choose(modelId: string): Promise<void> {
    const session = this.session;
    if (!session || !session.options.includes(modelId)) return;
    this.session = null;
    this.show({ s: 'checking' }, this.now() + 6000);
    try {
      const order = await this.link.request('rent.start', { session: session.id, modelId });
      try {
        await this.release(order, null);
      } catch (e) {
        this.link.event('rental.timeout', { rentalId: order.rentalId, slot: order.slot });
        throw e;
      }
      this.showTake(order);
    } catch (e) {
      this.fail(e);
    }
  }

  private async release(order: UnlockOrder, offlineCard: string | null): Promise<void> {
    const s = this.slot(order.slot);
    if (!s.held || this.pickups.has(s.no)) throw new LinkError('conflict');
    const seconds = this.config?.pickupSeconds ?? 15;
    await this.o.bus.request(s.no, Cmd.Unlock, [seconds]);
    this.pickups.set(s.no, { order, until: this.now() + seconds * 1000, offlineCard });
    // The light and the click should feel like one thing
    await this.light(s);
    this.changed();
  }

  private showTake(order: UnlockOrder): void {
    this.beep('Ok');
    const until = this.pickups.get(order.slot)?.until ?? this.now() + 15_000;
    this.show({ s: 'take', name: order.name, slot: order.slot, modelId: order.modelId, price: order.price, dueAt: order.dueAt, lower: order.lower, until }, until + 1000);
  }

  /** They can't reach it: the same one from the lower layer. The first stays open until the second is, so nobody ends up with neither. */
  private async lower(): Promise<void> {
    if (this.screen.s !== 'take' || !this.screen.lower) return;
    const old = this.pickups.get(this.screen.slot);
    if (!old) return;
    this.screen = { ...this.screen, lower: false };
    try {
      const order = await this.link.request('rent.lower', { rentalId: old.order.rentalId });
      // Got it after all while we were asking
      if (this.pickups.get(old.order.slot) !== old) return this.link.event('rental.timeout', { rentalId: order.rentalId, slot: order.slot });
      this.pickups.delete(old.order.slot);
      this.swapped = { from: old.order, to: order.slot, until: this.now() + 3000 };
      void this.o.bus.request(old.order.slot, Cmd.Relock).catch(() => {});
      try {
        await this.release(order, null);
      } catch (e) {
        this.link.event('rental.timeout', { rentalId: order.rentalId, slot: order.slot });
        throw e;
      }
      this.showTake(order);
    } catch (e) {
      // Nothing free down there any more: the first one is still open
      if (e instanceof LinkError && this.pickups.get(old.order.slot) === old) return this.changed();
      this.fail(e);
    }
  }

  // --- the touch screen ---

  intent(i: KioskIntent): void {
    switch (i.i) {
      case 'cancel':
        this.session = null;
        this.pendingCard = null;
        this.linkCode = null;
        this.coming = this.coming.filter((c) => !c.here);
        this.guest = null;
        return this.show({ s: 'idle' });
      case 'lower':
        return void this.lower();
      case 'choose':
        return void this.choose(i.modelId);
      case 'keypad':
        return this.show({ s: 'keypad', error: null, busy: false, linking: this.pendingCard !== null }, this.now() + 60_000);
      case 'login':
        return void this.login(i.studentNo, i.pin);
      case 'activity':
        if (this.screen.s === 'keypad') this.screenUntil = this.now() + 60_000;
        if (this.screen.s === 'choose' && this.session && !this.session.extended) {
          // They touched the screen: they are reading, so give them time, once
          this.session.extended = true;
          const until = this.now() + 20_000;
          this.show({ ...this.screen, until }, until);
        }
        return;
      case 'report':
        if (this.screen.s !== 'returned') return;
        this.link.request('report', { slot: this.screen.slot, kind: i.kind }).catch(() => {});
        return this.show({ ...this.screen, reported: true, until: this.now() + 4000 }, this.now() + 4000);
    }
  }

  private async login(studentNo: string, pin: string): Promise<void> {
    if (this.screen.s !== 'keypad' || this.screen.busy) return;
    const linking = this.pendingCard !== null;
    const no = normalizeStudentNo(studentNo);
    const deny = (error: ErrorCode) => {
      this.beep('Deny');
      this.show({ s: 'keypad', error, busy: false, linking }, this.now() + 60_000);
    };
    if (!no) return deny('bad_credentials');
    this.show({ s: 'keypad', error: null, busy: true, linking }, this.now() + 10_000);
    try {
      this.greet(await this.link.request('pin.login', { studentNo: no, pin, ...(this.pendingCard ? { card: this.pendingCard } : {}) }));
    } catch (e) {
      deny(e instanceof LinkError ? (e.code as ErrorCode) : 'internal');
    }
  }

  private message(tone: 'info' | 'warn' | 'bad', code: Extract<KioskScreen, { s: 'message' }>['code']): void {
    if (tone !== 'info') this.beep('Deny');
    this.show({ s: 'message', tone, code }, this.now() + 7000);
  }

  private fail(e: unknown): void {
    if (!(e instanceof LinkError)) this.o.log?.(`failed: ${e instanceof Error ? e.stack : String(e)}`);
    this.message('bad', e instanceof LinkError && e.code !== 'conflict' ? (e.code as ErrorCode) : 'jammed');
  }

  private show(screen: KioskScreen, until = 0): void {
    this.screen = screen;
    this.screenUntil = until;
    this.changed();
  }

  private timeouts(): void {
    const now = this.now();
    for (const [no, p] of this.pickups) {
      if (now < p.until) continue;
      this.pickups.delete(no);
      void this.o.bus.request(no, Cmd.Relock).catch(() => {});
      if (!p.offlineCard) this.link.event('rental.timeout', { rentalId: p.order.rentalId, slot: no });
      if (this.screen.s === 'take' && this.screen.slot === no) this.message('info', 'not_taken');
    }
    for (const [no, until] of this.service) if (now > until) this.service.delete(no);
    if (this.coming.some((c) => now >= c.until)) this.coming = this.coming.filter((c) => now < c.until);
    if (this.screenUntil && now > this.screenUntil) {
      const pick = this.screen.s === 'choose' && this.session ? this.defaultOf(this.session.options) : null;
      if (pick) void this.choose(pick);
      else this.intent({ i: 'cancel' });
    }
  }

  // --- lights and sound ---

  private flash(s: Slot, light: LightName, ms: number): void {
    s.flash = light;
    s.lightUntil = this.now() + ms;
  }

  private wanted(s: Slot): LightName {
    if (this.pickups.has(s.no)) return 'Take';
    if (s.flash && this.now() < s.lightUntil) return s.flash;
    s.flash = null;
    if (s.fault) return 'Error';
    if (this.config?.disabledSlots.includes(s.no)) return 'Off';
    if (s.held) return s.unclaimed && this.now() < s.askUntil ? 'Tap' : 'Ready';
    return this.coming.some((c) => this.free(c).includes(s.no)) ? 'Hang' : 'Free';
  }

  private async lights(): Promise<void> {
    await Promise.all(this.slots.map((s) => this.light(s)));
  }

  private async light(s: Slot): Promise<void> {
    const want = this.wanted(s);
    if (want === s.light || s.misses > 0) return;
    try {
      await this.o.bus.request(s.no, Cmd.Light, [Light[want]]);
      s.light = want;
    } catch {
      /* next round */
    }
  }

  private beep(kind: keyof typeof Beep): void {
    void this.o.bus.request(ADDR_KIOSK, Cmd.Beep, [Beep[kind]]).catch(() => {});
  }

  // --- the server's picture of us ---

  private snapshot(): void {
    if (!this.booted || !this.link.online || this.link.queued > 0) return;
    this.snapshotAt = this.now();
    const slots: SlotReport[] = this.slots
      // A silent node says nothing about its umbrella, so we don't either
      .filter((s) => s.fault !== 'no_reply' && !(s.held && s.gonePolls > 0) && !this.pickups.has(s.no))
      .map((s) => ({ no: s.no, held: s.held, fault: s.fault !== null, ...this.hungFor(s) }));
    this.link.volatile('snapshot', { slots });
  }

  private hungFor(s: Slot): { age?: number } {
    const age = s.held ? this.o.bus.age?.(s.no) : null;
    return age === null || age === undefined ? {} : { age: Math.round(age) };
  }

  private changed(): void {
    this.o.onChange?.();
  }

  state(): KioskState {
    const cfg = this.config;
    const now = this.now();
    return {
      station: { code: this.o.code, nameZh: cfg?.nameZh ?? this.o.code, nameEn: cfg?.nameEn ?? this.o.code },
      online: this.link.online,
      hardwareOk: this.o.bus.ok && !this.readerBad && this.kioskMisses < NODE_LOST_AFTER,
      slots: this.slots.map((s): SlotView => ({
        no: s.no,
        state: cfg?.disabledSlots.includes(s.no) ? 'disabled' : s.fault ? 'fault' : s.held ? 'docked' : 'empty',
        modelId: s.held ? s.model : null,
      })),
      upper: cfg?.upper ?? 0,
      models: cfg?.models ?? [],
      weather: this.weather && now - this.weather.updatedAt < 2 * 3600_000 ? this.weather : null,
      qrUrl: cfg && this.link.online ? `${cfg.publicUrl}/s/${cfg.code}?k=${hmacHex(cfg.qrKey, String(Math.floor(now / QR_STEP))).slice(0, 10)}` : null,
      screen: this.screen.s === 'hang' && this.guest ? { ...this.screen, slots: this.free(this.guest) } : this.screen,
      now,
    };
  }
}
