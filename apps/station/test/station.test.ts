import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Cmd, encodeFrame, FrameParser, HOUR, REPLY, type KioskScreen } from '@ckasa/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Gateway } from '../../server/src/gateway.ts';
import { DEFAULT_MODELS } from '../../server/src/seed.ts';
import { HELD, world } from '../../server/test/helpers.ts';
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
  bus = new SimBus(Array.from({ length: 8 }, (_, i) => HELD.includes(i + 1)), () => w.clock.t);
  station = make();
  station.link.start();
  await until(() => station.link.online && station.state().models.length === DEFAULT_MODELS.length && station.state().screen.s === 'idle', 'ready');
});
afterEach(() => { station.stop(); gateway.close(); });

const CARD = '04A1B2C3';
const active = (id = w.a.id) => w.engine.users.me(id).active;
/** Someone has one out already. */
const out = async (u: { id: string }, model: string | null = null) => {
  const o = w.borrow(u.id, model);
  bus.slots[o.slot - 1]!.seated = false;
  await until(() => station.state().slots[o.slot - 1]!.state === 'empty', 'out');
  await until(() => station.link.queued === 0, 'told');
  w.db.run('DELETE FROM alerts');
};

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
    expect(screen('choose').options.map((o) => [o.modelId, o.price, o.available])).toEqual([['basic', 0, 4], ['storm', DEFAULT_MODELS[1]!.price, 1]]);
    w.clock.t += 9000;
    await on('take');
    expect(screen('take')).toMatchObject({ slot: 1, modelId: 'basic', name: '陳○翰', lower: true });
    expect(bus.slots[0]!.light).toBe('Take');
    expect(bus.pull(2)).toBe(false);
    expect(bus.pull(1)).toBe(true);
    await on('taken');
    expect(active()).toMatchObject({ status: 'active', modelId: 'basic' });
    w.clock.t += 7000;
    await on('idle');
  });
  it('choosing a dearer model unlocks that one', async () => {
    bus.tap(CARD);
    await on('choose');
    station.intent({ i: 'choose', modelId: 'storm' });
    await on('take');
    expect(screen('take')).toMatchObject({ slot: 5, price: DEFAULT_MODELS[1]!.price, lower: false });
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
    expect(bus.pull(1)).toBe(false);
    await flush();
    expect(active()).toBeNull();
    expect(w.slot(1).state).toBe('docked');
  });
  it('hang it up, tap, done', async () => {
    await out(w.a);
    w.clock.t += 2 * HOUR;
    bus.hang(7);
    await on('claim');
    expect(screen('claim').slot).toBe(7);
    await flush();
    expect(bus.slots[6]!.light).toBe('Tap');
    expect(active()).not.toBeNull();
    bus.tap(CARD);
    await on('returned');
    expect(screen('returned')).toMatchObject({ slot: 7, receipt: { name: '陳○翰', minutes: 120, modelId: 'basic' } });
    await flush();
    expect(bus.slots[6]!.light).toBe('Thanks');
    expect(active()).toBeNull();
    station.intent({ i: 'report', kind: 'broken_rib' });
    await until(() => station.state().slots[6]!.state === 'disabled' || w.engine.status('').stations[0]!.slots[6]!.state === 'disabled', 'taken out');
  });
  it('or tap, hang it up, done', async () => {
    await out(w.a, 'storm');
    w.clock.t += 2 * HOUR;
    bus.tap(CARD);
    await on('hang');
    // Too long for the upper layer
    expect(screen('hang')).toMatchObject({ name: '陳○翰', modelId: 'storm', layer: 'lower', overdue: false, slots: [5, 7, 8] });
    await flush();
    expect(bus.slots.map((x) => x.light)).toEqual(['Ready', 'Ready', 'Ready', 'Free', 'Hang', 'Ready', 'Hang', 'Hang']);
    bus.hang(8);
    await until(() => { const x = station.state().screen; return x.s === 'returned' && x.receipt !== null; }, 'receipt');
    expect(screen('returned')).toMatchObject({ slot: 8, receipt: { modelId: 'storm', minutes: 120 } });
    expect(active()).toBeNull();
    expect(w.slot(8)).toEqual({ state: 'docked', model: 'storm', unclaimed: false });
  });
  it('waits for the umbrella, but not all day, and the next one is not taken for it', async () => {
    await out(w.a);
    bus.tap(CARD);
    await on('hang');
    w.clock.t += 46_000;
    await on('idle');
    bus.hang(7);
    await on('claim');
    expect(active()).not.toBeNull();
    // Someone else's: the screen lets go after a while, the office hears of it later
    w.clock.t += 46_000;
    await on('idle');
    await flush();
    expect(bus.slots[6]!.light).toBe('Ready');
    expect(w.slot(7).unclaimed).toBe(true);
  });
  it('says no when there is no room for it', async () => {
    await out(w.a, 'storm');
    for (const no of [5, 7, 8]) { bus.hang(no); await flush(); }
    w.engine.fleet.accept('CK1', null, null);
    bus.tap(CARD);
    await until(() => { const x = station.state().screen; return x.s === 'message' && x.code === 'lower_full'; }, 'lower layer full');
    bus.hang(4);
    await flush();
    w.engine.fleet.accept('CK1', null, null);
    bus.tap(CARD);
    await until(() => { const x = station.state().screen; return x.s === 'message' && x.code === 'station_full'; }, 'full');
    expect(active()).not.toBeNull();
  });
  it('cancel means cancel', async () => {
    await out(w.a);
    bus.tap(CARD);
    await on('hang');
    station.intent({ i: 'cancel' });
    await on('idle');
    bus.hang(7);
    await on('claim');
    expect(active()).not.toBeNull();
  });
  it('two bring theirs back at once, one before and one after tapping', async () => {
    await out(w.a, 'storm');
    await out(w.b);
    w.engine.users.setPin(w.b.id, '802461');
    bus.hang(7);
    await on('claim');
    bus.tap(CARD);
    await until(() => active() === null, 'first');
    expect(active(w.b.id)).not.toBeNull();
    station.intent({ i: 'cancel' });
    station.intent({ i: 'keypad' });
    station.intent({ i: 'login', studentNo: '11401002', pin: '802461' });
    await on('hang');
    expect(screen('hang')).toMatchObject({ name: '林○宇', layer: 'upper' });
    bus.hang(4);
    await until(() => active(w.b.id) === null, 'second');
    expect([w.slot(7).model, w.slot(4).model]).toEqual(['storm', 'basic']);
  });
  it('a phone does what a card does', async () => {
    await out(w.a);
    const t = w.engine.rentals.giveBack(w.engine.users.get(w.a.id), 'CK1');
    if ('receipt' in t) throw new Error('too early');
    await gateway.command('CK1', 'await_return', t);
    screen('hang');
    bus.hang(4);
    await until(() => active() === null, 'returned');
  });
  it('opens one in the lower layer for someone who cannot reach', async () => {
    bus.tap(CARD);
    await on('choose');
    station.intent({ i: 'choose', modelId: 'basic' });
    await on('take');
    expect(screen('take')).toMatchObject({ slot: 1, lower: true });
    station.intent({ i: 'lower' });
    await until(() => { const x = station.state().screen; return x.s === 'take' && x.slot === 6; }, 'lower');
    expect(screen('take').lower).toBe(false);
    expect([bus.pull(1), bus.pull(6)]).toEqual([false, true]);
    await until(() => active()?.status === 'active', 'taken');
    expect([w.slot(1).state, w.slot(6).state]).toEqual(['docked', 'empty']);
  });
  it('pulled the upper one out while asking for a lower one: that is the one they have', async () => {
    bus.tap(CARD);
    await on('choose');
    station.intent({ i: 'choose', modelId: 'basic' });
    await on('take');
    station.intent({ i: 'lower' });
    expect(bus.pull(1)).toBe(true);
    await until(() => active()?.status === 'active', 'taken');
    await flush();
    expect(bus.pull(6)).toBe(false);
    expect([w.slot(1).state, w.slot(6).state]).toEqual(['empty', 'docked']);
    expect(w.db.all('SELECT * FROM alerts')).toHaveLength(0);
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
    expect(bus.pull(5)).toBe(true);
    await flush();
    expect(active(w.b.id)).toMatchObject({ modelId: 'storm', status: 'active' });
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
    // The same card can't empty the rack: all it can do now is bring that one back
    w.clock.t += 10_000;
    bus.tap(CARD);
    await on('hang');
    expect(screen('hang')).toMatchObject({ name: '', modelId: null });
    w.clock.t += HOUR;
    await back();
    expect(active()).toMatchObject({ modelId: 'basic', startedAt: at });
  });
  for (const first of ['hang', 'tap'] as const) it(`takes returns, with the right time: ${first} first`, async () => {
    await out(w.a);
    // The list of cards that may borrow goes out a moment later
    await new Promise((r) => setTimeout(r, 600));
    await cut();
    w.clock.t += HOUR;
    if (first === 'hang') { bus.hang(1); await on('claim'); bus.tap(CARD); } else { bus.tap(CARD); await on('hang'); bus.hang(1); }
    await on('returned');
    expect(screen('returned').receipt).toBeNull();
    w.clock.t += 30 * HOUR;
    await back();
    expect(active()).toBeNull();
    expect(w.slot(1).unclaimed).toBe(false);
    expect(w.db.get<{ m: number }>("SELECT returned_at - picked_up_at AS m FROM rentals WHERE status = 'returned'")!.m).toBe(HOUR);
  });
  it('lends and takes back the same umbrella, all on its own', async () => {
    await new Promise((r) => setTimeout(r, 600));
    await cut();
    bus.tap(CARD);
    await on('take');
    const { slot } = screen('take');
    bus.pull(slot);
    await on('taken');
    w.clock.t += HOUR;
    bus.hang(slot);
    await on('claim');
    bus.tap(CARD);
    await on('returned');
    w.clock.t += HOUR;
    await back();
    expect(w.db.all('SELECT status, returned_at - picked_up_at AS ms FROM rentals')).toEqual([{ status: 'returned', ms: HOUR }]);
    expect(w.db.all('SELECT * FROM alerts')).toEqual([]);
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
    expect(active()).toMatchObject({ modelId: 'basic', startedAt: at, overdue: false });
  });
  it('delivers an event once even when the answer is lost', async () => {
    await out(w.a, 'storm');
    w.clock.t += 100 * HOUR;
    bus.tap(CARD);
    await on('hang');
    dropAcks = true;
    bus.hang(8);
    await flush();
    expect(station.link.queued).toBe(1);
    dropAcks = false;
    live?.close();
    await back();
    expect(w.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'late'")!.n).toBe(1);
  });
  it('remembers returns through a power cut', async () => {
    await out(w.a);
    await new Promise((r) => setTimeout(r, 600));
    await cut();
    bus.hang(7);
    await on('claim');
    bus.tap(CARD);
    await on('returned');
    station.stop();
    bus.ok = true;
    station = make();
    networkUp = true;
    station.link.start();
    await back();
    expect(active()).toBeNull();
  });
  it('notices what changed while it was switched off, and still takes a tap for it', async () => {
    await out(w.a);
    station.stop();
    // Hooks close by spring, so hanging it up works in the dark
    bus.ok = true;
    bus.hang(8);
    station = make();
    station.link.start();
    await back();
    expect(w.slot(8)).toEqual({ state: 'docked', model: 'basic', unclaimed: true });
    await on('idle');
    bus.tap(CARD);
    await on('returned');
    expect(screen('returned')).toMatchObject({ slot: 8 });
    expect(active()).toBeNull();
  });
});

describe('when the hardware misbehaves', () => {
  it('reports an umbrella pulled out by force', async () => {
    bus.pull(2, true);
    await flush();
    expect(w.slot(2).state).toBe('empty');
    expect(w.db.get<{ kind: string }>('SELECT kind FROM alerts')!.kind).toBe('forced_removal');
  });
  it('lets staff take one out without crying theft', async () => {
    w.engine.rentals.serviceSlots.add('CK1/2');
    await gateway.command('CK1', 'service_unlock', { slot: 2 });
    expect(bus.pull(2)).toBe(true);
    await flush();
    expect(w.slot(2).state).toBe('empty');
    expect(w.db.all('SELECT * FROM alerts')).toHaveLength(0);
  });
  it('keeps a dead slot out of use and does not lose its umbrella', async () => {
    bus.slots[0]!.dead = true;
    await until(() => w.engine.status('').stations[0]!.slots[0]!.state === 'fault' || station.state().slots[0]!.state === 'fault', 'fault');
    await flush(10);
    expect(w.db.get('SELECT 1 FROM slots WHERE no = 1 AND hang_id IS NOT NULL')).toBeTruthy();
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
    bus.hang(7);
    await flush();
    w.clock.t += 5000;
    await flush();
    expect(station.state().slots[6]!.state).toBe('fault');
    bus.slots[6]!.latchBroken = false;
    await flush();
    expect(station.state().slots[6]!.state).toBe('docked');
  });
  it('says so when the card reader has died', async () => {
    bus.readerBad = true;
    await until(() => !station.state().hardwareOk, 'told');
    bus.readerBad = false;
    await until(() => station.state().hardwareOk, 'well again');
  });
  it('survives a bouncing switch', async () => {
    bus.slots[1]!.seated = false;
    await station.tick();
    bus.slots[1]!.seated = true;
    await flush();
    expect(w.slot(2)).toEqual({ state: 'docked', model: 'basic', unclaimed: false });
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
