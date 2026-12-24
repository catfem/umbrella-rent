import type { KioskState, PublicStatus, WeatherView } from '@ckasa/core';
import { adminRoutes } from '../../../server/src/admin.ts';
import { seedDemo } from '../../../server/src/demo-data.ts';
import { Engine } from '../../../server/src/engine/engine.ts';
import { Gateway } from '../../../server/src/gateway.ts';
import { memberRoutes } from '../../../server/src/routes.ts';
import type { QueuedEvent, Wire } from '../../../station/src/link.ts';
import { SimBus } from '../../../station/src/sim-bus.ts';
import { Station } from '../../../station/src/station.ts';
import { ORIGIN } from '../shared.ts';
import { openMemory } from './db.ts';
import { Router, type Answer, type Reply } from './router.ts';

const SCHOOL = '建國中學';

export interface Post {
  code: string;
  bus: SimBus;
  station: Station;
}

/** The whole system in one page: server, database and three stations, minus only the wires. */
export class World {
  readonly posts: Post[] = [];
  readonly cards: { uid: string; name: string }[];
  readonly gateway: Gateway;
  private router = new Router();
  private sessions = new Map<string, string>();
  private wires = new Set<{ drop(): void }>();
  private online = true;
  private listeners = new Set<() => void>();
  private pending = false;

  static async open(): Promise<World> {
    return new World(new Engine({ db: await openMemory(), publicUrl: ORIGIN, cardKey: 'only-for-this-demo' }));
  }

  private constructor(readonly engine: Engine) {
    engine.weather = wet();
    const seeded = seedDemo(engine);
    this.cards = seeded.cards;
    this.gateway = new Gateway(engine);
    memberRoutes(this.router.scope(), {
      engine, gateway: this.gateway, config: { DEMO: true, SCHOOL_NAME: SCHOOL, SCHOOL_EMAIL_DOMAIN: engine.ctx.emailDomain },
      providers: { has: () => false }, readTap: () => null,
      signIn: (reply, user, kind) => {
        (reply as unknown as Reply).session = engine.users.openSession(user.id, kind).token;
        return { me: engine.users.me(user.id) };
      },
    });
    void adminRoutes(this.router.scope('/api/admin'), engine, this.gateway, { has: () => null, number: () => false });

    for (const s of seeded.stations) {
      const bus = new SimBus(s.tags, Date.now, () => this.changed());
      let kept: QueuedEvent[] = [];
      const station = new Station({
        code: s.code, slots: s.tags.length, bus,
        connect: () => this.wire(s.code),
        store: { load: () => kept, save: (e) => { kept = structuredClone(e); } },
        onChange: () => this.changed(),
      });
      this.posts.push({ code: s.code, bus, station });
      station.start();
    }
    engine.ctx.on(() => this.changed());
    setInterval(() => engine.rentals.sweep(), 30_000);
    // The QR code turns over even when nothing else happens
    setInterval(() => this.changed(), 5000);
  }

  /** Stands in for the station's connection to the server */
  private wire(code: string): Wire {
    const w: Wire = { onopen: null, onmessage: null, onclose: null, send: () => {}, close: () => {} };
    let open = true;
    const later = (fn: () => void) => setTimeout(() => { if (open) fn(); }, 4);
    const end = { drop: () => {
      if (!open) return;
      open = false;
      this.wires.delete(end);
      link?.closed();
      setTimeout(() => w.onclose?.(), 0);
    } };
    let link: ReturnType<Gateway['attach']> | null = null;
    w.close = () => end.drop();
    later(() => {
      if (!this.online) return end.drop();
      this.wires.add(end);
      w.onopen?.();
      w.send = (d) => later(() => link?.message(d));
      link = this.gateway.attach(code, { send: (d) => later(() => w.onmessage?.(d)), close: () => end.drop() });
    });
    return w;
  }

  // --- for the page ---

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private changed(): void {
    if (this.pending) return;
    this.pending = true;
    setTimeout(() => {
      this.pending = false;
      this.listeners.forEach((l) => l());
    }, 30);
  }

  status(): PublicStatus {
    return this.engine.status(SCHOOL);
  }
  kiosk(code: string): KioskState {
    return this.posts.find((p) => p.code === code)!.station.state();
  }

  /** One request from one of the frames. Each keeps its own session, like two people with two phones. */
  async request(who: string, method: string, path: string, body: unknown): Promise<Answer> {
    const token = this.sessions.get(who);
    if (path === '/api/auth/logout') {
      if (token) this.engine.users.closeSession(token);
      this.sessions.delete(who);
      return { ok: true, status: 200, data: { ok: true }, session: null };
    }
    const a = await this.router.handle(method, path, body, (token && this.engine.users.bySession(token)) || null);
    if (a.session) this.sessions.set(who, a.session);
    return a;
  }

  get weather(): 'wet' | 'dry' {
    return this.engine.weather?.rainNow ? 'wet' : 'dry';
  }
  setWeather(to: 'wet' | 'dry'): void {
    this.engine.weather = to === 'wet' ? wet() : { tempC: 29, rainNow: false, rainChance: 10, rainAt: null, updatedAt: Date.now() };
    this.gateway.sendWeather();
    this.changed();
  }

  get network(): boolean {
    return this.online;
  }
  setNetwork(on: boolean): void {
    this.online = on;
    if (!on) for (const w of [...this.wires]) w.drop();
    this.changed();
  }

  /** Which model hangs on a tag, for drawing the one in your hand */
  umbrella(tag: string): { label: string; modelId: string } | null {
    return this.engine.ctx.db.get<{ label: string; modelId: string }>('SELECT u.label, u.model_id AS modelId FROM tags t JOIN umbrellas u ON u.id = t.umbrella_id WHERE t.uid = ?', tag) ?? null;
  }
}

function wet(): WeatherView {
  return { tempC: 19, rainNow: true, rainChance: 90, rainAt: null, updatedAt: Date.now() };
}
