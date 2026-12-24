import type { StationCommands, StationEvents, StationRequests } from '@ckasa/core';
import { uuid } from './platform.ts';

/** What the link needs from a WebSocket. */
export interface Wire {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((data: string) => void) | null;
  onclose: (() => void) | null;
}

export interface OutboxStore {
  load(): QueuedEvent[];
  save(events: QueuedEvent[]): void;
}

export interface QueuedEvent {
  id: string;
  m: keyof StationEvents;
  at: number;
  d: unknown;
}

type Handlers = { [K in keyof StationCommands]: (d: StationCommands[K]['in']) => StationCommands[K]['out'] | Promise<StationCommands[K]['out']> };

export class LinkError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const PING_MS = 15_000;
const DEAD_MS = 40_000;
const REQUEST_MS = 4000;
const ACK_MS = 8000;

/**
 * The connection to the server. Requests fail fast when it is down. Events never fail:
 * they wait in an outbox on disk and are delivered in order, exactly once in effect.
 */
export class Link {
  private wire: Wire | null = null;
  private open = false;
  private stopped = false;
  private attempts = 0;
  private lastHeard = 0;
  private outbox: QueuedEvent[];
  private waiting = new Map<string, { resolve(v: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>();
  /** When each event of this run was queued, on the steady clock */
  private queuedAt = new Map<string, number>();
  private acks = new Map<string, (d: unknown) => void>();
  private sending: { id: string; timer: ReturnType<typeof setTimeout> } | null = null;
  /** Requests that have to wait for the events before them: hang it up, tap, and the server must hear it in that order */
  private after: (() => void)[] = [];
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(private o: {
    connect: () => Wire;
    store: OutboxStore;
    handlers: Handlers;
    onStatus(online: boolean): void;
    /** Outbox empty and connected: the moment a snapshot of the slots is meaningful */
    onDrained(): void;
    now?: () => number;
    /** Counts up steadily whatever happens to the wall clock */
    ticks?: () => number;
  }) {
    this.outbox = o.store.load();
  }

  get online(): boolean {
    return this.open;
  }

  get queued(): number {
    return this.outbox.length;
  }

  start(): void {
    this.stopped = false;
    this.dial();
    const beat = setInterval(() => {
      if (!this.open) return;
      if (Date.now() - this.lastHeard > DEAD_MS) this.wire?.close();
      else this.wire?.send('{"t":"ping"}');
    }, PING_MS);
    this.timers.add(beat);
  }

  stop(): void {
    this.stopped = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    if (this.sending) clearTimeout(this.sending.timer);
    this.wire?.close();
  }

  private dial(): void {
    if (this.stopped) return;
    const wire = this.o.connect();
    this.wire = wire;
    let ended = false;
    wire.onopen = () => {
      this.open = true;
      this.attempts = 0;
      this.lastHeard = Date.now();
      this.o.onStatus(true);
      this.flush();
    };
    wire.onmessage = (data) => {
      this.lastHeard = Date.now();
      void this.receive(wire, data);
    };
    wire.onclose = () => {
      if (ended) return;
      ended = true;
      const was = this.open;
      this.open = false;
      this.wire = null;
      if (this.sending) clearTimeout(this.sending.timer);
      this.sending = null;
      for (const w of this.waiting.values()) {
        clearTimeout(w.timer);
        w.reject(new LinkError('station_offline'));
      }
      this.waiting.clear();
      this.after = [];
      if (was) this.o.onStatus(false);
      if (this.stopped) return;
      // Spread out, so a whole school of stations doesn't reconnect in the same instant
      const wait = Math.min(30_000, 500 * 2 ** this.attempts++) * (0.6 + Math.random() * 0.8);
      const t = setTimeout(() => {
        this.timers.delete(t);
        this.dial();
      }, wait);
      this.timers.add(t);
    };
  }

  private async receive(wire: Wire, raw: string): Promise<void> {
    const msg = JSON.parse(raw) as { t: string; id: string; m: keyof StationCommands; d: unknown; ok: boolean; e?: string };
    if (msg.t === 'res') {
      const w = this.waiting.get(msg.id);
      if (!w) return;
      this.waiting.delete(msg.id);
      clearTimeout(w.timer);
      if (msg.ok) w.resolve(msg.d);
      else w.reject(new LinkError(msg.e ?? 'internal'));
    } else if (msg.t === 'ack') {
      if (this.sending?.id === msg.id) {
        clearTimeout(this.sending.timer);
        this.sending = null;
      }
      // Volatile messages are acknowledged too. They were never queued, so nothing has drained: a snapshot
      // that answered its own acknowledgement would go round forever.
      const rest = this.outbox.filter((e) => e.id !== msg.id);
      if (rest.length === this.outbox.length) return;
      this.outbox = rest;
      this.o.store.save(this.outbox);
      this.acks.get(msg.id)?.(msg.d);
      this.acks.delete(msg.id);
      this.queuedAt.delete(msg.id);
      this.flush();
    } else if (msg.t === 'cmd') {
      try {
        const handler = this.o.handlers[msg.m] as ((d: unknown) => unknown) | undefined;
        if (!handler) throw new LinkError('unknown_command');
        const d = await handler(msg.d);
        wire.send(JSON.stringify({ t: 'res', id: msg.id, ok: true, d: d ?? null }));
      } catch (e) {
        wire.send(JSON.stringify({ t: 'res', id: msg.id, ok: false, e: e instanceof Error ? e.message : 'failed' }));
      }
    }
  }

  request<K extends keyof StationRequests>(m: K, d: StationRequests[K]['in']): Promise<StationRequests[K]['out']> {
    if (!this.open || !this.wire) return Promise.reject(new LinkError('station_offline'));
    const id = uuid();
    const wire = this.wire;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new LinkError('station_offline'));
      }, REQUEST_MS);
      this.waiting.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      const send = () => wire.send(JSON.stringify({ t: 'req', id, m, d }));
      if (this.outbox.length === 0) send();
      else this.after.push(send);
    });
  }

  /** Written to disk before this returns. `onAck` runs if the server answers while we are still up. `ago`: it happened that many ms before now. */
  event<K extends keyof StationEvents>(m: K, d: StationEvents[K]['in'], onAck?: (out: StationEvents[K]['out']) => void, ago = 0): void {
    const e: QueuedEvent = { id: uuid(), m, at: this.now() - ago, d };
    this.outbox.push(e);
    this.queuedAt.set(e.id, this.ticks() - ago);
    this.o.store.save(this.outbox);
    if (onAck) this.acks.set(e.id, onAck as (d: unknown) => void);
    this.flush();
  }

  /** For things that are worthless a minute later, like how the slots look now. */
  volatile<K extends keyof StationEvents>(m: K, d: StationEvents[K]['in']): void {
    if (this.open) this.wire?.send(JSON.stringify({ t: 'evt', id: uuid(), m, at: this.now(), age: 0, d }));
  }

  private now = (): number => this.o.now?.() ?? Date.now();
  private ticks = (): number => this.o.ticks?.() ?? performance.now();

  /**
   * How long ago it happened. A Raspberry Pi has no clock of its own: after a power cut it carries on from the
   * moment it lost power until it finds the time on the network, so the hour written on an event can be days out.
   */
  private age(e: QueuedEvent): number {
    const queued = this.queuedAt.get(e.id);
    return Math.max(0, Math.round(queued !== undefined ? this.ticks() - queued : this.now() - e.at));
  }

  private flush(): void {
    if (!this.open || !this.wire || this.sending) return;
    const next = this.outbox[0];
    if (!next) {
      for (const send of this.after.splice(0)) send();
      this.o.onDrained();
      return;
    }
    const wire = this.wire;
    this.sending = {
      id: next.id,
      // No answer: drop the line, reconnect, and send it again
      timer: setTimeout(() => wire.close(), ACK_MS),
    };
    wire.send(JSON.stringify({ t: 'evt', ...next, age: this.age(next) }));
  }
}
