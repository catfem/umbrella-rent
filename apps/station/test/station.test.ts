import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Cmd, encodeFrame, FrameParser, HOUR, REPLY, type KioskScreen } from '@ckasa/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Gateway } from '../../server/src/gateway.ts';
import { DEFAULT_MODELS } from '../../server/src/seed.ts';
import { world } from '../../server/test/helpers.ts';
import type { OutboxStore, QueuedEvent, Wire } from '../src/link.ts';
import { SerialBus, type SerialLike } from '../src/serial-bus.ts';
import { SimBus } from '../src/sim-bus.ts';
import { Station } from '../src/station.ts';
import { fileStore } from '../src/store.ts';

let w: ReturnType<typeof world>;
let gateway: Gateway;
let bus: SimBus;
let station: Station;
let networkUp: boolean;
let dropAcks: boolean;
let live: Wire | null;
let said: string[];
/** How far out the station's own clock is */
let wrong: number;
const memory = () => { let saved: QueuedEvent[] = []; return { load: () => saved, save: (e) => { saved = structuredClone(e); } } satisfies OutboxStore; };
let store: OutboxStore;

/** The real gateway at the other end of a line we can cut. */
function connect(): Wire {
  const wire: Wire = { onopen: null, onmessage: null, onclose: null, send: () => {}, close: () => {} };
  if (!networkUp) { setTimeout(() => wire.onclose?.(), 1); return wire; }
  const end = { gone: false };
  const cut = () => { if (end.gone) return; end.gone = true; server.closed(); live = null; setTimeout(() => wire.onclose?.(), 0); };
  const pending: string[] = [];
  let ready = false;
  const server = gateway.attach('CK1', {
    send: (d) => { if (dropAcks && d.includes('"t":"ack"')) return; if (ready) setTimeout(() => !end.gone && wire.onmessage?.(d), 0); else pending.push(d); },
    close: cut,
  });
  wire.send = (d) => { said.push(d); if (!end.gone) server.message(d); };
  wire.close = cut;
  live = wire;
  setTimeout(() => { ready = true; wire.onopen?.(); for (const d of pending) wire.onmessage?.(d); }, 0);
  return wire;
}
const flush = async (n = 6) => { for (let i = 0; i < n; i++) { await station.tick(); await new Promise((r) => setTimeout(r, 2)); } };
const until = async (f: () => boolean, what: string) => { for (let i = 0; i < 400; i++) { if (f()) return; await station.tick(); await new Promise((r) => setTimeout(r, 5)); } throw new Error(`never: ${what} (screen ${JSON.stringify(station.state().screen)})`); };
const screen = <S extends KioskScreen['s']>(s: S) => { const now = station.state().screen; expect(now.s).toBe(s); return now as Extract<KioskScreen, { s: S }>; };
const on = (s: KioskScreen['s']) => until(() => station.state().screen.s === s, s);

const make = () => new Station({ code: 'CK1', slots: 8, bus, connect, store, now: () => w.clock.t + wrong, ticks: () => w.clock.t });
beforeEach(async () => {
  w = world();
  gateway = new Gateway(w.engine);
  networkUp = true; dropAcks = false; live = null; said = []; wrong = 0;
  store = memory();
  bus = new SimBus([1, 2, 3, 4, 5].map((n) => w.tag(n) as string | null).concat([null, null, null]), () => w.clock.t);
  station = make();
  station.link.start();
  await until(() => station.link.online && station.state().models.length === 3 && station.state().screen.s === 'idle', 'ready');
});
afterEach(() => { station.stop(); gateway.close(); });

const CARD = '04A1B2C3';
const active = (id = w.a.id) => w.engine.users.me(id).active;

describe('when nothing happens', () => {
  it('hardly says a word, and writes nothing to disk', async () => {
    await flush();
    said = [];
    let saves = 0;
    const save = store.save;
    store.save = (e) => { saves++; save(e); };
    for (let i = 0; i < 60; i++) { await station.tick(); await new Promise((r) => setTimeout(r, 2)); }
    expect(said).toEqual([]);
    // One look at the slots a minute, however long it stands there
    for (let minute = 0; minute < 3; minute++) { w.clock.t += 61_000; await flush(12); }
    expect(said.map((m) => (JSON.parse(m) as { m: string }).m)).toEqual(['snapshot', 'snapshot', 'snapshot']);
    expect(saves).toBe(0);
    expect(w.db.get('SELECT COUNT(*) AS n FROM station_events')).toEqual({ n: 0 });
  });
});

describe('at the kiosk', () => {
  it('tap, pull, go: the free model needs no button', async () => {
    bus.tap(CARD);
    await on('choose');
    expect(screen('choose').options.map((o) => [o.modelId, o.price, o.available])).toEqual([['basic', 0, 3], ['storm', DEFAULT_MODELS[1]!.price, 1], ['finder', DEFAULT_MODELS[2]!.price, 1]]);
    w.clock.t += 9000;
    await on('take');
    expect(screen('take')).toMatchObject({ slot: 1, umbrella: 'A001', name: '陳○翰' });
    expect(bus.slots[0]!.light).toBe('Take');
    expect(bus.pull(2)).toBeNull();
    expect(bus.pull(1)).toBe(w.tag(1));
    await on('taken');
    expect(active()).toMatchObject({ status: 'active', umbrella: 'A001' });
    w.clock.t += 7000;
    await on('idle');
  });
  it('choosing a dearer model unlocks that one', async () => {
    bus.tap(CARD);
    await on('choose');
    station.intent({ i: 'choose', modelId: 'storm' });
    await on('take');
    expect(screen('take')).toMatchObject({ slot: 4, price: DEFAULT_MODELS[1]!.price });
  });
  it('gives reading time to someone who touches the screen', async () => {
    bus.tap(CARD);
    await on('choose');
    w.clock.t += 7000;
    station.intent({ i: 'activity' });
    w.clock.t += 9000;
    await flush();
    screen('choose');
  });
  it('relocks and forgets when nobody pulls', async () => {
    bus.tap(CARD);
    await on('choose');
    station.intent({ i: 'choose', modelId: 'basic' });
    await on('take');
    w.clock.t += 16_000;
    await on('message');
    expect(screen('message').code).toBe('not_taken');
    expect(bus.pull(1)).toBeNull();
    await flush();
    expect(active()).toBeNull();
    expect(w.status('A001').status).toBe('docked');
  });
  it('a return needs nothing but a push', async () => {
    w.borrow(w.a.id);
    bus.slots[0]!.seated = false; bus.slots[0]!.tag = null;
    await flush();
    w.clock.t += 2 * HOUR;
    bus.push(7, w.tag(1));
    await until(() => { const s = station.state().screen; return s.s === 'returned' && s.receipt.umbrella === 'A001'; }, 'receipt');
    expect(screen('returned').receipt).toMatchObject({ kind: 'returned', name: '陳○翰', minutes: 120 });
    expect(active()).toBeNull();
    station.intent({ i: 'report', kind: 'broken_rib' });
    await flush();
    expect(w.status('A001').status).toBe('maintenance');
  });
  it('reminds someone who already has one', async () => {
    w.borrow(w.a.id);
    bus.slots[0]!.seated = false; bus.slots[0]!.tag = null;
    await flush();
    bus.tap(CARD);
    await on('already');
    expect(screen('already').umbrella).toBe('A001');
  });
  it('a new card is linked on the phone and carries straight on', async () => {
    bus.tap('04FFFFFF');
    await on('link');
    const { station: st, card } = w.engine.users.finishCardLink(w.b.id, screen('link').code);
    gateway.cardLinked(st, screen('link').code, card);
    await on('choose');
    expect(screen('choose').name).toBe('林○宇');
  });
  it('sends a tapped phone to the QR code instead of ignoring it', async () => {
    bus.tap('08A1B2C3');
    await on('message');
    expect(screen('message').code).toBe('phone_tapped');
  });
  it('or with student number and PIN, without a phone at all', async () => {
    w.engine.users.setPin(w.b.id, '802461');
    bus.tap('04FFFFFF');
    await on('link');
    station.intent({ i: 'keypad' });
    expect(screen('keypad').linking).toBe(true);
    station.intent({ i: 'login', studentNo: '11401002', pin: '111112' });
    await until(() => { const s = station.state().screen; return s.s === 'keypad' && s.error !== null; }, 'error');
    expect(screen('keypad').error).toBe('bad_credentials');
    station.intent({ i: 'login', studentNo: '11401002', pin: '802461' });
    await on('choose');
    expect(w.engine.users.byCard(w.engine.users.cardHash('04FFFFFF'))?.id).toBe(w.b.id);
  });
  it('serves a phone and the kiosk at the same time', async () => {
    bus.tap(CARD);
    await on('choose');
    const order = w.engine.rentals.reserve(w.b.id, 'CK1', 'storm', 'app');
    await gateway.unlock(order, 'CK1');
    screen('choose');
    expect(bus.pull(4)).toBe(w.tag(4));
    await flush();
    expect(active(w.b.id)).toMatchObject({ umbrella: 'S001', status: 'active' });
    screen('choose');
  });
});

describe('when the network drops', () => {
  const cut = async () => { networkUp = false; live?.close(); await until(() => !station.link.online, 'offline'); };
  const back = async () => { networkUp = true; await until(() => station.link.online && station.link.queued === 0, 'online again'); await flush(); };

  it('still lends a basic umbrella to someone it knows, and books it later', async () => {
    await new Promise((r) => setTimeout(r, 600));
    await cut();
    const at = w.clock.t;
    bus.tap(CARD);
    await on('take');
    expect(bus.pull(screen('take').slot)).toBeTruthy();
    await on('taken');
    expect(screen('taken').offline).toBe(true);
    // The same card can't empty the rack
    w.clock.t += 10_000;
    bus.tap(CARD);
    await on('message');
    expect(screen('message').code).toBe('offline_returns_only');
    w.clock.t += HOUR;
    await back();
    expect(active()).toMatchObject({ umbrella: 'A001', startedAt: at });
  });
  it('takes returns, with the right time', async () => {
    w.borrow(w.a.id);
    bus.slots[0]!.seated = false; bus.slots[0]!.tag = null;
    await flush();
    await cut();
    w.clock.t += HOUR;
    bus.push(1, w.tag(1));
    await on('returned');
    w.clock.t += 30 * HOUR;
    await back();
    expect(active()).toBeNull();
    expect(w.db.get<{ m: number }>("SELECT returned_at - picked_up_at AS m FROM rentals WHERE status = 'returned'")!.m).toBe(HOUR);
  });
  it('books things at the right hour even when its own clock is days behind', async () => {
    await new Promise((r) => setTimeout(r, 600));
    await cut();
    // Back from a power cut: a Raspberry Pi carries on from the moment it went dark
    wrong = -5 * 24 * HOUR;
    const at = w.clock.t;
    bus.tap(CARD);
    await on('take');
    bus.pull(screen('take').slot);
    await on('taken');
    w.clock.t += HOUR;
    // The network brings the time back just before the loan is sent
    wrong = 0;
    await back();
    expect(active()).toMatchObject({ umbrella: 'A001', startedAt: at, overdue: false });
  });
  it('delivers an event once even when the answer is lost', async () => {
    w.borrow(w.a.id, 'storm');
    bus.slots[3]!.seated = false; bus.slots[3]!.tag = null;
    await flush();
    w.clock.t += 100 * HOUR;
    dropAcks = true;
    bus.push(8, w.tag(4));
    await flush();
    expect(station.link.queued).toBe(1);
    dropAcks = false;
    live?.close();
    await back();
    expect(w.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'late'")!.n).toBe(1);
  });
  it('remembers returns through a power cut', async () => {
    w.borrow(w.a.id);
    bus.slots[0]!.seated = false; bus.slots[0]!.tag = null;
    await flush();
    await cut();
    bus.push(6, w.tag(1));
    await flush();
    station.stop();
    bus.ok = true;
    station = make();
    networkUp = true;
    station.link.start();
    await back();
    expect(active()).toBeNull();
  });
  it('notices what changed while it was switched off', async () => {
    w.borrow(w.a.id);
    station.stop();
    // Hooks close by spring, so a return works in the dark
    bus.ok = true;
    bus.slots[0]!.seated = false; bus.slots[0]!.tag = null;
    bus.push(8, w.tag(1));
    station = make();
    station.link.start();
    await back();
    expect(active()).toBeNull();
    expect(w.status('A001')).toMatchObject({ slot: 8, status: 'docked' });
  });
});

describe('when the hardware misbehaves', () => {
  it('reports an umbrella pulled out by force', async () => {
    bus.pull(2, true);
    await flush();
    expect(w.status('A002').status).toBe('missing');
    expect(w.db.get<{ kind: string }>('SELECT kind FROM alerts')!.kind).toBe('forced_removal');
  });
  it('lets staff take one out without crying theft', async () => {
    w.engine.rentals.serviceSlots.add('CK1/2');
    await gateway.command('CK1', 'service_unlock', { slot: 2 });
    expect(bus.pull(2)).toBeTruthy();
    await flush();
    expect(w.status('A002').status).toBe('storage');
    expect(w.db.all('SELECT * FROM alerts')).toHaveLength(0);
  });
  it('keeps a dead slot out of use and does not lose its umbrella', async () => {
    bus.slots[0]!.dead = true;
    await until(() => w.engine.status('').stations[0]!.slots[0]!.state === 'fault' || station.state().slots[0]!.state === 'fault', 'fault');
    await flush(10);
    expect(w.status('A001')).toMatchObject({ status: 'docked', slot: 1 });
    bus.slots[0]!.dead = false;
    await until(() => station.state().slots[0]!.state === 'docked', 'recovered');
  });
  it('gives the reservation back when the slot does not open', async () => {
    bus.tap(CARD);
    await on('choose');
    bus.slots[0]!.dead = true;
    station.intent({ i: 'choose', modelId: 'basic' });
    await on('message');
    await flush();
    expect(active()).toBeNull();
  });
  it('asks for a proper push when the hook has not closed', async () => {
    bus.slots[6]!.latchBroken = true;
    bus.push(7, w.tag(9));
    await flush();
    w.clock.t += 5000;
    await flush();
    expect(station.state().slots[6]!.state).toBe('fault');
    bus.slots[6]!.latchBroken = false;
    await flush();
    expect(station.state().slots[6]!.state).toBe('docked');
  });
  it('survives a bouncing switch', async () => {
    bus.slots[1]!.seated = false;
    await station.tick();
    bus.slots[1]!.seated = true;
    await flush();
    expect(w.status('A002').status).toBe('docked');
    expect(w.db.all('SELECT * FROM alerts')).toHaveLength(0);
  });
});

describe('the serial line', () => {
  /** A node on a bad cable: noise before every answer, some answers lost, some corrupted. */
  function noisyLine(): SerialLike & { sent: number } {
    let onData: (c: Uint8Array) => void = () => {};
    const parser = new FrameParser();
    const line = {
      sent: 0,
      write(d: Uint8Array) {
        line.sent++;
        onData(d); // the adapter echoes
        for (const f of parser.push(d)) {
          if (line.sent % 5 === 0) continue;
          const reply = encodeFrame({ addr: f.addr, seq: f.seq, cmd: f.cmd | REPLY, payload: [f.addr, ...f.payload] });
          if (line.sent % 7 === 0) reply[5]! ^= 0xff;
          onData(Uint8Array.from([0x00, 0xa5, 0x13]));
          onData(reply.slice(0, 4));
          setTimeout(() => onData(reply.slice(4)), 1);
        }
      },
      onData(fn: (c: Uint8Array) => void) { onData = fn; },
      onClose() {}, close() {},
    };
    return line;
  }
  it('gets every answer through noise, echo and lost frames', async () => {
    const line = noisyLine();
    const b = new SerialBus(async () => line);
    await new Promise((r) => setTimeout(r, 5));
    const answers = await Promise.all(Array.from({ length: 30 }, (_, i) => b.request((i % 8) + 1, Cmd.Light, [i])));
    answers.forEach((a, i) => expect([...a]).toEqual([(i % 8) + 1, i]));
    expect(line.sent).toBeGreaterThan(30);
    b.close();
  });
});

describe('the outbox file', () => {
  it('round-trips, and sets a damaged file aside instead of crashing', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'outbox-')), 'a/outbox.json');
    const e: QueuedEvent[] = [{ id: '1', m: 'fault', at: 1, d: {} }];
    fileStore(path).save(e);
    expect(fileStore(path).load()).toEqual(e);
    writeFileSync(path, readFileSync(path, 'utf8').slice(0, 10));
    expect(fileStore(path, () => {}).load()).toEqual([]);
  });
});
