import {
  ADDR_KIOSK, Beep, Cmd, decodeFromHead, drawMessages, HEAD_PROTO, Stored, toHead,
  type KioskState,
} from '@ckasa/core';
import type { Bus } from '../../../station/src/bus-types.ts';
import type { OutboxStore, QueuedEvent, Wire } from '../../../station/src/link.ts';
import { setupSlots, type SetupStep } from '../../../station/src/setup.ts';
import { Station } from '../../../station/src/station.ts';
import type { Engine } from '../engine/engine.ts';
import type { Gateway } from '../gateway.ts';
import { draw, offlinePicture, setupPicture, type Act, type Hot, type Ui } from './draw.ts';
import { painter, type Painter } from './raster.ts';

/** The bit of a WebSocket a session needs. */
export interface HeadSocket {
  send(data: Uint8Array): void;
  close(code?: number, reason?: string): void;
  /** Bytes still waiting to go out. Slow Wi-Fi gets fewer pictures, not a growing queue. */
  readonly bufferedAmount?: number;
}

const REPLY_MS = 2500;
const IDLE_LANG_MS = 45_000;
const BUSY_BYTES = 48 * 1024;

/** The station's bus, at the far end of a network. The head polls the slots itself and tells us what changed. */
class RemoteBus implements Bus {
  ok = true;
  readonly sure = true;
  private seen = new Map<number, { payload: Uint8Array; since: number | null }>();
  private lost = new Set<number>();
  private waiting = new Map<number, { resolve(p: Uint8Array): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>();
  private next = 0;
  private wake: (() => void) | null = null;

  constructor(private out: (m: Uint8Array) => void, private now: () => number) {}

  request(addr: number, cmd: number, payload: ArrayLike<number> = []): Promise<Uint8Array> {
    if (cmd === Cmd.Status) {
      const s = this.seen.get(addr);
      return s && !this.lost.has(addr) ? Promise.resolve(s.payload) : Promise.reject(new Error('no reply'));
    }
    if (!this.ok) return Promise.reject(new Error('gone'));
    // 0 is for messages nobody answers
    const id = (this.next = (this.next % 255) + 1);
    this.waiting.get(id)?.reject(new Error('no reply'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error('no reply'));
      }, REPLY_MS);
      this.waiting.set(id, { resolve, reject, timer });
      this.out(toHead.bus(id, addr, cmd, payload));
    });
  }

  send(addr: number, cmd: number, payload: ArrayLike<number> = []): Promise<void> {
    if (this.ok) this.out(toHead.bus(0, addr, cmd, payload));
    return Promise.resolve();
  }

  reply(id: number, ok: boolean, payload: Uint8Array): void {
    const w = this.waiting.get(id);
    if (!w) return;
    this.waiting.delete(id);
    clearTimeout(w.timer);
    if (ok) w.resolve(payload);
    else w.reject(new Error('no reply'));
  }

  status(addr: number, payload: Uint8Array, age: number): void {
    this.lost.delete(addr);
    // 0xffffffff: the head was switched on after it happened and can't know
    this.seen.set(addr, { payload, since: age === 0xffffffff ? null : this.now() - age });
    this.wake?.();
  }

  lose(addr: number): void {
    this.lost.add(addr);
    this.wake?.();
  }

  replies(addr: number): boolean {
    return this.seen.has(addr) && !this.lost.has(addr);
  }

  age(addr: number): number | null {
    const since = this.seen.get(addr)?.since ?? null;
    return since === null ? null : Math.max(0, this.now() - since);
  }

  /** Until something changes, or a moment has passed: timers still have to run. */
  rest(): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(t);
        this.wake = null;
        resolve();
      };
      const t = setTimeout(done, 200);
      this.wake = done;
    });
  }

  close(): void {
    this.ok = false;
    this.wake?.();
    for (const w of this.waiting.values()) {
      clearTimeout(w.timer);
      w.reject(new Error('gone'));
    }
    this.waiting.clear();
  }
}

/** Nothing to keep on disk: this end of the line is the server itself. */
const memory = (): OutboxStore => {
  let kept: QueuedEvent[] = [];
  return { load: () => kept, save: (e) => { kept = e; } };
};

/** One head on the wall: its slots, its station, its screen. */
class HeadSession {
  readonly bus: RemoteBus;
  readonly station: Station;
  version = '';
  private ui: Ui = { lang: 'zh', no: '', pin: '' };
  private hot: Hot[] = [];
  private svg = '';
  private pixels: Uint16Array | null = null;
  private touchedAt = 0;
  private lastScreen = '';
  private pending: ReturnType<typeof setTimeout> | null = null;
  private clock: ReturnType<typeof setInterval> | null = null;
  private numbering: { stop: AbortController; step: SetupStep } | null = null;
  private lent = 0;
  private passSent = '';
  private lendableSent = '';
  private started = false;
  private ended = false;

  constructor(readonly code: string, private capacity: number, private socket: HeadSocket, private hub: HeadHub, private paint: Painter) {
    const now = () => hub.engine.ctx.now();
    this.bus = new RemoteBus((m) => this.send(m), now);
    this.station = new Station({
      code, slots: capacity, now, bus: this.bus, store: memory(), connect: () => this.line(),
      rest: () => this.bus.rest(), onChange: () => this.redraw(), log: (m) => hub.log(`${code}: ${m}`),
    });
  }

  /** The line between a station and the gateway, without a network in it. */
  private line(): Wire {
    const wire: Wire = { onopen: null, onmessage: null, onclose: null, send: () => {}, close: () => {} };
    let gone = false;
    const later = (f: () => void) => queueMicrotask(() => { if (!gone) f(); });
    const cut = () => {
      if (gone) return;
      gone = true;
      end.closed();
      queueMicrotask(() => wire.onclose?.());
      // Another head has signed in with this key, or the server is stopping
      this.end('replaced');
    };
    later(() => wire.onopen?.());
    const end = this.hub.gateway.attach(this.code, { send: (d) => later(() => wire.onmessage?.(d)), close: cut });
    wire.send = (d) => { if (!gone) end.message(d); };
    wire.close = cut;
    return wire;
  }

  private send(m: Uint8Array): void {
    if (!this.ended) this.socket.send(m);
  }

  message(raw: Uint8Array): void {
    const m = decodeFromHead(raw);
    if (!m || this.ended) return;
    switch (m.t) {
      case 'hello':
        if (m.proto !== HEAD_PROTO) {
          this.hub.log(`${this.code}: this head speaks version ${m.proto}, the server ${HEAD_PROTO}. Update the head.`);
          return this.end('version');
        }
        this.version = m.version;
        this.send(toHead.config(this.capacity, this.hub.engine.ctx.policy().pickupSeconds));
        if (m.pictures !== this.hub.pictures(this.code).version) for (const p of this.hub.pictures(this.code).messages) this.send(p);
        return;
      case 'status':
        return this.bus.status(m.addr, m.payload, m.age);
      case 'lost':
        return this.bus.lose(m.addr);
      case 'reply':
        return this.bus.reply(m.id, m.ok, m.payload);
      case 'lent': {
        this.lent++;
        const card = this.hub.engine.users.cardByPrefix(m.card.toLowerCase());
        if (card) this.station.lentOffline(m.slot, m.tag, card, m.age);
        return;
      }
      case 'synced': {
        if (this.started) return;
        this.started = true;
        if (this.lent > 0) this.send(toHead.lentAck(this.lent));
        const none = Array.from({ length: this.capacity }, (_, i) => i + 1).every((a) => !this.bus.replies(a));
        this.clock = setInterval(() => this.tick(), 1000);
        // Fresh boards: the reader answers, but no slot has a number yet
        if (none && this.bus.replies(ADDR_KIOSK)) return void this.number(null);
        return this.station.start();
      }
      case 'touch':
        return this.touch(m.x, m.y);
    }
  }

  // --- numbering the slots ---

  /** Asks for the slots one by one on the screen. Then starts afresh, as if just switched on. */
  async number(only: number | null): Promise<void> {
    if (this.numbering || !this.started) return;
    const stop = new AbortController();
    this.numbering = { stop, step: { s: 'press', slot: only ?? 1 } };
    this.redraw();
    const all = only ? [only] : Array.from({ length: this.capacity }, (_, i) => i + 1);
    await setupSlots(this.bus, all, (step) => {
      if (this.numbering) this.numbering.step = step;
      void this.bus.request(ADDR_KIOSK, Cmd.Beep, [step.s === 'again' ? Beep.Deny : step.s === 'done' ? Beep.Ok : Beep.Tap]).catch(() => {});
      this.redraw();
    }, stop.signal).catch(() => {});
    this.end('numbered');
  }

  // --- the screen ---

  private tick(): void {
    if (this.touchedAt && Date.now() - this.touchedAt > IDLE_LANG_MS && this.station.state().screen.s === 'idle') {
      this.touchedAt = 0;
      this.ui = { lang: 'zh', no: '', pin: '' };
    }
    this.redraw();
  }

  /** Many changes come at once. One picture shows them all. */
  private redraw(): void {
    this.pending ??= setTimeout(() => {
      this.pending = null;
      if (this.ended || !this.started) return;
      this.passes();
      this.show(this.station.state());
    }, 12);
  }

  private show(state: KioskState): void {
    const s = state.screen;
    // A fresh keypad starts empty, and a wrong PIN is typed again
    if (s.s === 'keypad' ? this.lastScreen !== 'keypad' : this.ui.no) this.ui = { ...this.ui, no: '', pin: '' };
    if (s.s === 'keypad' && s.error && this.ui.pin.length === 6) this.ui = { ...this.ui, pin: '' };
    this.lastScreen = s.s;
    if ((this.socket.bufferedAmount ?? 0) > BUSY_BYTES) return;
    const next = this.numbering ? { svg: setupPicture(this.numbering.step, this.capacity), hot: [] } : draw(state, this.ui);
    this.hot = next.hot;
    if (next.svg === this.svg) return;
    this.svg = next.svg;
    const px = this.paint(next.svg);
    for (const m of drawMessages(px, this.pixels)) this.send(m);
    this.pixels = px;
  }

  private touch(x: number, y: number): void {
    this.touchedAt = Date.now();
    const act = this.hot.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h)?.act;
    this.station.intent({ i: 'activity' });
    if (act) this.act(act);
    this.redraw();
  }

  private act(a: Act): void {
    if ('i' in a) return this.station.intent(a);
    if (a.ui === 'lang') {
      this.ui = { ...this.ui, lang: this.ui.lang === 'zh' ? 'en' : 'zh' };
      return;
    }
    let { no, pin } = this.ui;
    if (a.k === '<') {
      if (pin) pin = pin.slice(0, -1);
      else no = no.slice(0, -1);
    } else if (no.length < 8) no += a.k;
    else if (pin.length < 6) pin += a.k;
    const full = pin.length === 6 && this.ui.pin.length < 6;
    this.ui = { ...this.ui, no, pin };
    if (full) this.station.intent({ i: 'login', studentNo: no, pin });
  }

  // --- for when the line drops ---

  private passes(): void {
    const o = this.station.offline();
    if (!o) return;
    const pass = `${o.cardKey}|${o.cards.length}|${o.cards.join('')}`;
    if (pass !== this.passSent) {
      this.passSent = pass;
      for (const m of toHead.pass(o.cardKey, o.cards)) this.send(m);
    }
    const slots = o.slots.join();
    if (slots !== this.lendableSent) {
      this.lendableSent = slots;
      this.send(toHead.lendable(o.slots));
    }
  }

  end(reason: string): void {
    if (this.ended) return;
    this.ended = true;
    if (this.pending) clearTimeout(this.pending);
    if (this.clock) clearInterval(this.clock);
    this.numbering?.stop.abort();
    this.station.stop();
    this.hub.sessions.delete(this);
    this.socket.close(4000, reason);
  }
}

const crc = (parts: Uint8Array[]) => {
  let h = 2166136261;
  for (const p of parts) for (const b of p) h = Math.imul(h ^ b, 16777619);
  return h >>> 0;
};

/** All heads that are connected. */
export class HeadHub {
  readonly sessions = new Set<HeadSession>();
  private paint: Promise<Painter> | null = null;
  private painted: Painter | null = null;
  private stored = new Map<string, { version: number; messages: Uint8Array[] }>();

  constructor(readonly engine: Engine, readonly gateway: Gateway, readonly log: (m: string) => void = console.log) {}

  async attach(code: string, socket: HeadSocket): Promise<{ message(raw: Uint8Array): void; closed(): void }> {
    this.painted = await (this.paint ??= painter());
    const { capacity } = this.engine.stations.view(code);
    const session = new HeadSession(code, capacity, socket, this, this.painted);
    this.sessions.add(session);
    return { message: (raw) => session.message(raw), closed: () => session.end('closed') };
  }

  /** The pictures for when we can't be reached. The head keeps them in flash. */
  pictures(code: string): { version: number; messages: Uint8Array[] } {
    const s = this.engine.stations.view(code);
    const key = `${code}|${s.nameZh}|${s.nameEn}|${s.capacity}`;
    let p = this.stored.get(key);
    if (!p) {
      const name = `${s.nameZh} ${s.nameEn}`;
      const list: [number, Parameters<typeof offlinePicture>[0]][] = [
        [Stored.Offline, 'offline'], [Stored.OfflineNo, 'no'], [Stored.OfflinePhone, 'phone'], [Stored.Connecting, 'connecting'], [Stored.Taken, 'taken'],
        ...Array.from({ length: s.capacity }, (_, i): [number, number] => [Stored.TakeBase + i + 1, i + 1]),
      ];
      const messages = list.flatMap(([id, kind]) => drawMessages(this.painted!(offlinePicture(kind, name)), null, id));
      const version = crc(messages);
      p = { version, messages: [...messages, toHead.pictures(version)] };
      this.stored.set(key, p);
    }
    return p;
  }

  has(code: string): string | null {
    for (const s of this.sessions) if (s.code === code) return s.version || '?';
    return null;
  }

  /** Give the slots their numbers again, or just one after swapping its board. */
  number(code: string, only: number | null): boolean {
    for (const s of this.sessions) {
      if (s.code !== code) continue;
      void s.number(only);
      return true;
    }
    return false;
  }

  close(): void {
    for (const s of [...this.sessions]) s.end('stopping');
  }
}

