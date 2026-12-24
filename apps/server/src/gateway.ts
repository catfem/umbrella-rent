import {
  AppError, type StationCommands, type StationEvents, type StationRequests, type TapResult, type UnlockOrder,
} from '@ckasa/core';
import { z } from 'zod';
import type { Engine } from './engine/engine.ts';
import { uuid } from './platform.ts';

/** The bit of a WebSocket the gateway needs, so tests and the demo can pass a fake. */
export interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

const Uid = z.string().regex(/^[0-9A-F]{8,20}$/);
const Slot = z.number().int().min(1).max(30);
const CardHash = z.string().regex(/^[0-9a-f]{64}$/);
const Kind = z.enum(['broken_rib', 'torn', 'wont_open', 'wont_close', 'handle', 'dirty', 'other']);

const requestSchemas = {
  'card.tap': z.object({ card: CardHash }),
  'pin.login': z.object({ studentNo: z.string().max(20), pin: z.string().max(12), card: CardHash.optional() }),
  'rent.start': z.object({ session: z.string().max(40), modelId: z.string().max(20) }),
  report: z.object({ tag: Uid, kind: Kind }),
} satisfies Record<keyof StationRequests, z.ZodType>;

const eventSchemas = {
  'rental.picked_up': z.object({ rentalId: z.string().max(40), slot: Slot }),
  'rental.timeout': z.object({ rentalId: z.string().max(40), slot: Slot }),
  'umbrella.returned': z.object({ slot: Slot, tag: Uid }),
  'umbrella.removed': z.object({ slot: Slot, tag: Uid }),
  'offline.rental': z.object({ slot: Slot, tag: Uid, card: CardHash }),
  snapshot: z.object({ slots: z.array(z.object({ no: Slot, seated: z.boolean(), locked: z.boolean(), fault: z.boolean(), tag: Uid.nullable(), age: z.number().int().min(0).optional() })).max(30) }),
  beacons: z.object({ seen: z.array(z.object({ id: z.string().regex(/^[0-9A-F]{12}$/), rssi: z.number().int().min(-128).max(20) })).max(64) }),
  fault: z.object({ slot: Slot, code: z.string().max(40) }),
} satisfies Record<keyof StationEvents, z.ZodType>;

const Message = z.discriminatedUnion('t', [
  z.object({ t: z.literal('req'), id: z.string().max(64), m: z.enum(['card.tap', 'pin.login', 'rent.start', 'report']), d: z.unknown() }),
  z.object({ t: z.literal('evt'), id: z.string().max(64), m: z.enum(Object.keys(eventSchemas) as [keyof StationEvents]), at: z.number().int(), age: z.number().int().min(0).optional(), d: z.unknown() }),
  z.object({ t: z.literal('res'), id: z.string().max(64), ok: z.boolean(), d: z.unknown().optional(), e: z.string().optional() }),
  z.object({ t: z.literal('ping') }),
]);

interface Link {
  socket: Socket;
  pending: Map<string, { resolve(v: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>;
}

export class Gateway {
  private links = new Map<string, Link>();
  private passTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private engine: Engine) {
    engine.ctx.on((e) => {
      if (e.type === 'catalog') for (const code of this.links.keys()) void this.command(code, 'config', engine.stations.config(code)).catch(() => {});
      if (e.type === 'passes' && !this.passTimer) {
        // Many changes arrive together (a roster import), one update is enough
        this.passTimer = setTimeout(() => {
          this.passTimer = null;
          this.sendPasses();
        }, 500);
      }
    });
  }

  isOnline(code: string): boolean {
    return this.links.has(code);
  }

  attach(code: string, socket: Socket): { message(raw: string): void; closed(): void } {
    // A station that lost its connection reconnects before the old one times out
    const old = this.links.get(code);
    if (old) this.drop(code, old, true);
    const link: Link = { socket, pending: new Map() };
    this.links.set(code, link);
    this.engine.stations.seen(code);
    this.engine.ctx.emit({ type: 'station', code });
    void this.command(code, 'config', this.engine.stations.config(code)).catch(() => {});
    void this.command(code, 'offline_pass', this.engine.stations.offlinePass()).catch(() => {});
    void this.command(code, 'weather', this.engine.weather).catch(() => {});
    return {
      message: (raw) => this.receive(code, link, raw),
      closed: () => {
        if (this.links.get(code) === link) this.drop(code, link, false);
      },
    };
  }

  private drop(code: string, link: Link, close: boolean): void {
    this.links.delete(code);
    for (const p of link.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new AppError('station_offline', 503));
    }
    if (close) link.socket.close(4000, 'replaced');
    this.engine.ctx.emit({ type: 'station', code });
  }

  private receive(code: string, link: Link, raw: string): void {
    let msg: z.infer<typeof Message>;
    try {
      msg = Message.parse(JSON.parse(raw));
    } catch {
      link.socket.close(1007, 'bad message');
      return;
    }
    this.engine.stations.seen(code);
    const send = (m: unknown) => link.socket.send(JSON.stringify(m));
    if (msg.t === 'ping') return send({ t: 'pong' });
    if (msg.t === 'res') {
      const p = link.pending.get(msg.id);
      if (!p) return;
      link.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.d);
      else p.reject(new AppError('station_offline', 503, msg.e));
      return;
    }
    if (msg.t === 'req') {
      try {
        send({ t: 'res', id: msg.id, ok: true, d: this.request(code, msg.m, requestSchemas[msg.m].parse(msg.d)) });
      } catch (e) {
        send({ t: 'res', id: msg.id, ok: false, e: e instanceof AppError ? e.code : e instanceof z.ZodError ? 'bad_request' : 'internal' });
        if (!(e instanceof AppError)) console.error('station request failed', code, msg.m, e);
      }
      return;
    }
    try {
      const d = eventSchemas[msg.m].parse(msg.d) as StationEvents[typeof msg.m]['in'];
      send({ t: 'ack', id: msg.id, d: this.engine.stations.handle(code, msg.id, msg.m, d, msg.age === undefined ? msg.at : this.engine.ctx.now() - msg.age) });
    } catch (e) {
      console.error('station event failed', code, msg.m, e);
      // A malformed event will never succeed: acknowledge it so it can't block the queue behind it.
      // Anything else is our problem, and the station keeps it and tries again.
      if (e instanceof z.ZodError) send({ t: 'ack', id: msg.id, d: null });
    }
  }

  private request(code: string, m: keyof StationRequests, d: unknown): unknown {
    const { users, rentals } = this.engine;
    switch (m) {
      case 'card.tap':
        return this.tap(code, (d as StationRequests['card.tap']['in']).card);
      case 'pin.login': {
        const i = d as StationRequests['pin.login']['in'];
        const user = users.checkPin(i.studentNo, i.pin);
        // Typed right after tapping an unknown card: that card is now theirs
        if (i.card) users.linkCard(user.id, i.card);
        return rentals.greet(user, code, 'student_no');
      }
      case 'rent.start': {
        const i = d as StationRequests['rent.start']['in'];
        return rentals.chooseAtKiosk(i.session, code, i.modelId);
      }
      case 'report': {
        const i = d as StationRequests['report']['in'];
        const u = rentals.byTag(i.tag);
        if (!u) throw new AppError('umbrella_unknown', 404);
        rentals.report(u.id, null, i.kind, 'kiosk');
        return { ok: true };
      }
    }
  }

  private tap(code: string, card: string): TapResult {
    const user = this.engine.users.byCard(card);
    if (user) return this.engine.rentals.greet(user, code, 'card');
    return { kind: 'unknown_card', ...this.engine.users.startCardLink(card, code) };
  }

  /** The student finished linking on their phone: carry straight on at the kiosk they are standing at. */
  cardLinked(station: string, linkCode: string, card: string): void {
    const user = this.engine.users.byCard(card);
    if (!user || !this.links.has(station)) return;
    void this.command(station, 'card.linked', { linkCode, tap: this.engine.rentals.greet(user, station, 'card') }).catch(() => {});
  }

  /** Reserve, unlock, and undo the reservation if the station doesn't answer. */
  async unlock(order: UnlockOrder, station: string): Promise<void> {
    try {
      await this.command(station, 'unlock', order);
    } catch (e) {
      this.engine.rentals.cancel(order.rentalId);
      throw e;
    }
  }

  command<K extends keyof StationCommands>(code: string, m: K, d: StationCommands[K]['in']): Promise<StationCommands[K]['out']> {
    const link = this.links.get(code);
    if (!link) return Promise.reject(new AppError('station_offline', 503));
    const id = uuid();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        link.pending.delete(id);
        reject(new AppError('station_offline', 504));
      }, 5000);
      link.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      link.socket.send(JSON.stringify({ t: 'cmd', id, m, d }));
    });
  }

  sendPasses(): void {
    if (this.links.size === 0) return;
    const pass = this.engine.stations.offlinePass();
    for (const code of this.links.keys()) void this.command(code, 'offline_pass', pass).catch(() => {});
  }

  sendWeather(): void {
    for (const code of this.links.keys()) void this.command(code, 'weather', this.engine.weather).catch(() => {});
  }

  close(): void {
    if (this.passTimer) clearTimeout(this.passTimer);
    for (const [code, link] of [...this.links]) this.drop(code, link, true);
  }
}
