import {
  ADDR_KIOSK, Beep, Cmd, decodeBeacons, decodeStatus, Flag, Light, normalizeStudentNo,
  type ErrorCode, type KioskIntent, type KioskScreen, type KioskState, type LightName, type OfflinePass, type SlotReport,
  type SlotView, type StationConfig, type TapResult, type UnlockOrder, type WeatherView,
} from '@ckasa/core';
import type { Bus } from './bus-types.ts';
import { Link, LinkError, type OutboxStore, type Wire } from './link.ts';
import { hmacHex } from './platform.ts';

const QR_STEP = 30_000;
const NODE_LOST_AFTER = 5;
const NO_TAG_MS = 2500;
const NOT_LATCHED_MS = 4000;
const LEAVE_POLLS = 2;

interface Slot {
  no: number;
  seated: boolean;
  locked: boolean;
  tag: string | null;
  /** The umbrella we have told the server about */
  docked: string | null;
  misses: number;
  gonePolls: number;
  seatedSince: number;
  fault: string | null;
  light: LightName | null;
  lightUntil: number;
  flash: LightName | null;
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
  private service = new Map<number, number>();
  private session: { id: string; options: string[]; extended: boolean } | null = null;
  private pendingCard: string | null = null;
  private linkCode: string | null = null;
  private lastTapEvents: number | null = null;
  private kioskMisses = 0;
  private booted = false;
  private stopped = false;
  private snapshotAt = 0;
  private beaconsAt = 0;
  private watchAt = 0;
  private now: () => number;

  constructor(private o: StationOptions) {
    this.now = o.now ?? Date.now;
    this.slots = Array.from({ length: o.slots }, (_, i) => ({
      no: i + 1, seated: false, locked: false, tag: null, docked: null, misses: 0, gonePolls: 0, seatedSince: 0, fault: null, light: null, lightUntil: 0, flash: null,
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
          this.watchAt = 0;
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
          if (!['choose', 'checking', 'keypad', 'link'].includes(this.screen.s)) this.showTake(order);
          return { ok: true };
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

  /** What a head needs to lend on its own when it loses us: whose cards are good, and which slots hold a basic umbrella. */
  offline(): { cardKey: string; cards: string[]; slots: number[]; pickupSeconds: number } | null {
    const { config, pass } = this;
    if (!config || !pass) return null;
    const basic = new Set(pass.basicTags);
    return {
      cardKey: config.cardKey, cards: pass.cards, pickupSeconds: config.pickupSeconds,
      slots: this.slots.filter((s) => s.docked && basic.has(s.docked) && !s.fault && !this.pickups.has(s.no) && !config.disabledSlots.includes(s.no)).map((s) => s.no),
    };
  }

  /** A head lent this on its own, `ago` ms back. */
  lentOffline(slot: number, tag: string, card: string, ago: number): void {
    this.link.event('offline.rental', { slot, tag, card }, undefined, ago);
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
    if (this.link.online && this.now() - this.beaconsAt > 10_000) await this.beacons();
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
    s.tag = st.uid;
    if (st.flags & Flag.Fault) this.setFault(s, 'jammed');
    else if (st.flags & Flag.ReaderFault) this.setFault(s, 'reader');
    else if (s.fault === 'no_reply' || s.fault === 'jammed' || s.fault === 'reader') this.clearFault(s);
    if (s.seated && !wasSeated) s.seatedSince = this.now();

    // First look after power-up: this is what hangs here, not something that just happened.
    // The snapshot tells the server, which works out what changed while we were off.
    if (!this.booted) {
      if (s.seated && s.tag) s.docked = s.tag;
      return;
    }
    if (s.docked && (!s.seated || (s.tag && s.tag !== s.docked))) {
      // A bumped umbrella can bounce the switch once. Really gone means gone twice in a row.
      if (s.tag && s.tag !== s.docked) this.left(s);
      else if (++s.gonePolls >= (this.o.bus.sure ? 1 : LEAVE_POLLS)) this.left(s);
      return;
    }
    s.gonePolls = 0;
    if (!s.docked && s.seated && s.locked && s.tag) this.arrived(s, s.tag);
    else if (!s.docked && s.seated && !s.tag && !s.fault && this.now() - s.seatedSince > NO_TAG_MS) {
      this.setFault(s, 'no_tag');
      this.message('bad', 'umbrella_unknown');
    } else if (!s.docked && s.seated && s.tag && !s.locked && !s.fault && this.now() - s.seatedSince > NOT_LATCHED_MS) {
      this.setFault(s, 'not_latched');
    } else if (s.fault === 'no_tag' && (!s.seated || s.tag)) this.clearFault(s);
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

  private arrived(s: Slot, tag: string): void {
    s.docked = tag;
    s.fault = null;
    this.flash(s, 'Thanks', 4000);
    const until = this.now() + 10_000;
    const receipt = { kind: 'returned' as const, umbrella: null, modelId: null, name: null, minutes: 0, price: 0, lateFee: 0 };
    // Thank them right away: the details follow when the server answers
    const mayShow = !['choose', 'checking', 'keypad', 'link', 'take'].includes(this.screen.s);
    if (mayShow) this.show({ s: 'returned', slot: s.no, receipt, tag, reported: false, until }, until);
    this.link.event('umbrella.returned', { slot: s.no, tag }, (r) => {
      if (r?.kind === 'unknown_tag') {
        this.flash(s, 'Error', 4000);
        if (mayShow) this.message('warn', 'umbrella_unknown');
      } else if (r && this.screen.s === 'returned' && this.screen.slot === s.no) {
        this.show({ ...this.screen, receipt: r }, this.screen.until);
      }
    });
    this.changed();
  }

  private left(s: Slot): void {
    const tag = s.docked!;
    s.docked = null;
    s.gonePolls = 0;
    const p = this.pickups.get(s.no);
    if (p) {
      this.pickups.delete(s.no);
      if (p.offlineCard) {
        this.link.event('offline.rental', { slot: s.no, tag, card: p.offlineCard });
        if (this.pass) this.pass = { ...this.pass, cards: this.pass.cards.filter((c) => c !== p.offlineCard) };
      } else this.link.event('rental.picked_up', { rentalId: p.order.rentalId, slot: s.no });
      void this.o.bus.request(s.no, Cmd.Relock).catch(() => {});
      this.beep('Ok');
      if (this.screen.s === 'take' && this.screen.slot === s.no) {
        this.show({ s: 'taken', umbrella: p.order.umbrella, modelId: p.order.modelId, price: p.order.price, dueAt: p.order.dueAt, offline: p.offlineCard !== null }, this.now() + 6000);
      }
    } else {
      this.service.delete(s.no);
      this.link.event('umbrella.removed', { slot: s.no, tag });
    }
    this.changed();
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
    if (this.kioskMisses >= NODE_LOST_AFTER) this.changed();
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
    if (!this.config) return this.message('warn', 'offline_returns_only');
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

  /** The network is down. People we know can still have a basic umbrella: we book it when we are back. */
  private async tapOffline(card: string): Promise<void> {
    const pass = this.pass;
    const slot = pass && pass.cards.includes(card) && this.now() - pass.issuedAt < 24 * 3600_000
      ? this.slots.find((s) => s.docked && !s.fault && !this.pickups.has(s.no) && !this.config?.disabledSlots.includes(s.no) && pass.basicTags.includes(s.docked))
      : undefined;
    if (!slot) return this.message('warn', 'offline_returns_only');
    const model = this.config!.models.find((m) => m.isDefault)!;
    const order: UnlockOrder = { rentalId: '', slot: slot.no, tag: slot.docked!, umbrella: '', modelId: model.id, name: '', price: 0, dueAt: 0 };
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
      case 'already':
        this.beep('Deny');
        return this.show({ s: 'already', name: tap.name, umbrella: tap.umbrella, modelId: tap.modelId, dueAt: tap.dueAt, overdue: tap.overdue }, this.now() + 8000);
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
    if (!s.docked || this.pickups.has(s.no)) throw new LinkError('conflict');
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
    this.show({ s: 'take', name: order.name, slot: order.slot, umbrella: order.umbrella, modelId: order.modelId, price: order.price, dueAt: order.dueAt, until }, until + 1000);
  }

  // --- the touch screen ---

  intent(i: KioskIntent): void {
    switch (i.i) {
      case 'cancel':
        this.session = null;
        this.pendingCard = null;
        this.linkCode = null;
        return this.show({ s: 'idle' });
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
        this.link.request('report', { tag: this.screen.tag, kind: i.kind }).catch(() => {});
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
    return s.docked ? 'Ready' : 'Free';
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
      .filter((s) => s.fault !== 'no_reply' && !(s.docked && s.gonePolls > 0) && !this.pickups.has(s.no))
      .map((s) => ({ no: s.no, seated: s.seated, locked: s.locked, fault: s.fault !== null, tag: s.docked, ...this.hungFor(s) }));
    this.link.volatile('snapshot', { slots });
  }

  private hungFor(s: Slot): { age?: number } {
    const age = s.docked ? this.o.bus.age?.(s.no) : null;
    return age === null || age === undefined ? {} : { age: Math.round(age) };
  }

  private async beacons(): Promise<void> {
    this.beaconsAt = this.now();
    const ours = this.config?.beacons ?? [];
    if (ours.length === 0) return;
    try {
      // Again now and then, in case the node was restarted and forgot
      if (this.now() - this.watchAt > 5 * 60_000) {
        for (let i = 0; i < ours.length; i += 10) {
          const bytes = ours.slice(i, i + 10).flatMap((id) => (id.match(/../g) ?? []).map((h) => parseInt(h, 16)));
          await this.o.bus.request(ADDR_KIOSK, Cmd.Watch, [i / 10, ...bytes]);
        }
        this.watchAt = this.now();
      }
      const seen = decodeBeacons(await this.o.bus.request(ADDR_KIOSK, Cmd.Beacons));
      if (seen.length > 0) this.link.volatile('beacons', { seen });
    } catch {
      /* the reader poll reports a dead node */
    }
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
      hardwareOk: this.o.bus.ok && this.kioskMisses < NODE_LOST_AFTER,
      slots: this.slots.map((s): SlotView => ({
        no: s.no,
        state: cfg?.disabledSlots.includes(s.no) ? 'disabled' : s.fault ? 'fault' : s.docked ? 'docked' : 'empty',
        modelId: s.docked ? (this.modelOf(s.docked) ?? null) : null,
      })),
      models: cfg?.models ?? [],
      weather: this.weather && now - this.weather.updatedAt < 2 * 3600_000 ? this.weather : null,
      qrUrl: cfg && this.link.online ? `${cfg.publicUrl}/s/${cfg.code}?k=${hmacHex(cfg.qrKey, String(Math.floor(now / QR_STEP))).slice(0, 10)}` : null,
      screen: this.screen,
      now,
    };
  }

  private modelOf(tag: string): string | undefined {
    return this.config?.tagModels[tag];
  }
}
