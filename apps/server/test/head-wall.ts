import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Light, MINUTE, type KioskScreen, type Lang } from '@ckasa/core';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Gateway } from '../src/gateway.ts';
import { draw, offlinePicture, setupPicture, type Act } from '../src/head/draw.ts';
import { painter, type Painter } from '../src/head/raster.ts';
import { HeadHub } from '../src/head/session.ts';
import { HELD, world } from './helpers.ts';

let paint: Painter;
beforeAll(async () => { paint = await painter(); });

let seed = 7;
const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };


// --- the real firmware logic against the real server ---

let compiler = true;
try { execFileSync('g++', ['--version'], { stdio: 'ignore' }); } catch { compiler = false; }

/** In two halves, each in its own file, so they run side by side: they wait in real time. */
export const onTheWall = (half: 'online' | 'alone') => describe.skipIf(!compiler)(`a head on the wall, ${half}`, () => {
  let bin: string;
  beforeAll(() => {
    bin = join(mkdtempSync(join(tmpdir(), 'ckasa-head-')), 'head');
    const dir = new URL('../../../firmware/', import.meta.url).pathname;
    execFileSync('g++', ['-std=c++17', '-O1', '-Wall', '-Wextra', '-Werror', '-fsanitize=address,undefined', `-I${dir}slot-node/include`, '-o', bin, `${dir}head/test/host.cpp`]);
  }, 60_000);

  let w: ReturnType<typeof world>;
  let gateway: Gateway;
  let hub: HeadHub;
  let pc: ChildProcessWithoutNullStreams;
  let answers: ((lines: string[]) => void)[];
  let line: { message(raw: Uint8Array): void; closed(): void } | null;
  let toPc: Uint8Array[];
  let sent = 0;
  let closedWith: string | null;
  const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

  const say = (cmd: string) => new Promise<string[]>((resolve) => { answers.push(resolve); pc.stdin.write(`${cmd}\n`); });
  const deliver = (lines: string[]) => { for (const l of lines) if (l.startsWith('ws ')) line?.message(Uint8Array.from(Buffer.from(l.slice(3), 'hex'))); return lines; };
  const tell = async (cmd: string) => deliver(await say(cmd));
  /** Time passes for both, and what they say to each other arrives. */
  const pass = async (ms: number) => {
    for (let left = ms; left > 0; left -= 50) {
      w.clock.t += 50;
      await tell('wait 50');
      await new Promise((r) => setTimeout(r, 16));
      for (const m of toPc.splice(0)) await tell(`ws ${hex(m)}`);
    }
  };
  const plug = async () => {
    closedWith = null;
    line = await hub.attach('CK1', { send: (d) => { sent += d.length; toPc.push(d); }, close: (_c, why) => { closedWith = why ?? ''; line = null; } });
    await tell('up');
  };
  const cut = async () => { line?.closed(); line = null; toPc = []; await tell('down'); };
  const state = () => [...hub.sessions][0]!.station.state();
  const until = async (f: () => boolean, what: string) => {
    for (let i = 0; i < 160; i++) { if (f()) return; await pass(50); }
    throw new Error(`never: ${what}, screen ${JSON.stringify(hub.sessions.size ? state().screen : closedWith)}`);
  };
  const on = (s: KioskScreen['s']) => until(() => hub.sessions.size > 0 && state().screen.s === s, s);
  const look = async () => {
    const [lights, beeps, screen] = await say('look');
    const px = Uint16Array.from(screen!.slice(7).match(/.{4}/g)!, (x) => parseInt(x, 16));
    return { lights: lights!.split(' ').slice(1).map(Number), beeps: beeps!.split(' ').slice(1).map(Number), px };
  };
  const shows = async (svg: string) => { const a = (await look()).px, b = paint(svg); let off = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) off++; return off === 0; };
  /** The clock on it may tick between two looks, so look a few times. */
  const showsNow = async (lang: Lang = 'zh') => { for (let i = 0; i < 12; i++) { if (await shows(draw(state(), { lang, no: '', pin: '' }).svg)) return true; await pass(50); } return false; };
  /** Press the middle of the button that does this. */
  const press = async (f: (a: Act) => boolean) => {
    const h = draw(state(), { lang: 'zh', no: '', pin: '' }).hot.find((x) => f(x.act))!;
    await tell(`touch ${Math.round(h.x + h.w / 2)} ${Math.round(h.y + h.h / 2)}`);
    await pass(50);
  };
  const active = (id = w.a.id) => w.engine.users.me(id).active;

  beforeEach(async () => {
    w = world();
    gateway = new Gateway(w.engine);
    hub = new HeadHub(w.engine, gateway, () => {});
    pc = spawn(bin);
    pc.stderr.on('data', (d: Buffer) => { throw new Error(`the head crashed: ${d}`); });
    answers = [];
    toPc = [];
    let lines: string[] = [];
    createInterface(pc.stdout).on('line', (l) => { if (l === '.') { answers.shift()!(lines); lines = []; } else lines.push(l); });
  });
  afterEach(() => { hub.close(); gateway.close(); pc.kill(); });
  const start = async (...gone: number[]) => {
    for (let i = 1; i <= 8; i++) await say(`slot ${i} ${i} ${HELD.includes(i) && !gone.includes(i) ? 'held' : ''}`);
    await say('begin');
    await plug();
    await on('idle');
    await pass(300);
  };

  if (half === 'online') {
    it('starts, shows the slots, and keeps quiet while nothing happens', async () => {
      await start();
      expect(state().slots.map((s) => s.state)).toEqual(['docked', 'docked', 'docked', 'empty', 'docked', 'docked', 'empty', 'empty']);
      expect(await showsNow()).toBe(true);
      expect((await look()).lights).toEqual([1, 1, 1, 7, 1, 1, 7, 7]);
      sent = 0;
      await pass(3000);
      expect(sent).toBeLessThan(200);
      expect(hub.has('CK1')).toBe('2.0');
    });

    it('lends an umbrella to a student card, and takes it back', async () => {
      await start();
      await tell('tap 04A1B2C3');
      await on('choose');
      await press((a) => 'i' in a && a.i === 'choose' && a.modelId === 'storm');
      await on('take');
      await pass(200);
      expect((await look()).lights[4]).toBe(Light.Take);
      expect(await showsNow()).toBe(true);
      expect(await tell('pull 5')).toContain('pulled');
      await on('taken');
      await pass(300);
      expect(active()?.modelId).toBe('storm');
      await tell('hang 7');
      await on('claim');
      await pass(200);
      expect((await look()).lights[6]).toBe(Light.Tap);
      expect(await showsNow()).toBe(true);
      await tell('tap 04A1B2C3');
      await on('returned');
      await pass(300);
      expect((await look()).lights[6]).toBe(Light.Thanks);
      expect(active()).toBeNull();
      expect(w.slot(7)).toEqual({ state: 'docked', model: 'storm', unclaimed: false });
      await press((a) => 'i' in a && a.i === 'report' && a.kind === 'dirty');
      await pass(100);
      expect(w.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM reports')!.n).toBe(1);
    });

    it('a switch that bounces once is not a stolen umbrella', async () => {
      await start();
      await say('force 1');
      await tell('wait 4');
      await say('hang 1');
      await pass(500);
      expect(w.slot(1)).toEqual({ state: 'docked', model: 'basic', unclaimed: false });
      await say('force 1');
      await pass(500);
      expect(w.slot(1).state).toBe('empty');
    });

    it('types a student number, wrong first', async () => {
      w.engine.users.setPin(w.b.id, '482913');
      await start();
      await press((a) => 'i' in a && a.i === 'keypad');
      await on('keypad');
      const type = async (s: string) => { for (const k of s) await press((a) => 'ui' in a && a.ui === 'key' && a.k === k); };
      await type('11401002111111');
      await until(() => { const s = state().screen; return s.s === 'keypad' && s.error === 'bad_credentials'; }, 'refused');
      await type('482913');
      await on('choose');
      expect(state().screen).toMatchObject({ name: '林○宇' });
    });

    it('switches to English and back', async () => {
      await start();
      await press((a) => 'ui' in a && a.ui === 'lang');
      await pass(100);
      expect(await showsNow('en')).toBe(true);
    });

    it('gives fresh boards their numbers, one press after the other', async () => {
      for (let i = 1; i <= 8; i++) await say(`slot ${10 + i} 0`);
      await say('begin');
      await plug();
      await until(() => hub.sessions.size > 0 && closedWith === null && answers.length === 0, 'connected');
      await pass(1500);
      expect(await shows(setupPicture({ s: 'press', slot: 1 }, 8, 4))).toBe(true);
      // Hung up the other way round: whoever is pressed first is number 1
      for (let i = 8; i >= 1; i--) { await tell(`press ${i}`); await pass(1200); }
      await until(() => closedWith === 'numbered', 'done');
      await tell('down');
      await plug();
      await on('idle');
      expect(state().slots.map((s) => s.state)).toEqual(Array(8).fill('empty'));
      await tell('hang 8');
      await on('claim');
      expect(state().screen).toMatchObject({ slot: 1 });
    }, 30_000);

    it('reports a slot that has died', async () => {
      await start();
      await tell('kill 6');
      await until(() => state().slots[5]!.state === 'fault', 'fault');
      expect(w.db.get("SELECT * FROM alerts WHERE kind = 'slot_fault' AND cleared_at IS NULL")).toBeTruthy();
    });

    it('survives any rubbish from the network', async () => {
      await start();
      for (let i = 0; i < 300; i++) await say(`ws ${hex(Uint8Array.from({ length: 1 + rnd(40) }, (_, k) => (k === 0 ? [1, 1, 4, 5, 6][rnd(5)]! : rnd(256))))}`);
      await tell('wait 100');
      for (let i = 0; i < 300; i++) line?.message(Uint8Array.from({ length: 1 + rnd(20) }, (_, k) => (k === 0 ? [0x81, 0x82, 0x83, 0x84, 0x86, 0x88][rnd(6)]! : rnd(256))));
      expect(hub.sessions.size).toBe(1);
    });
  } else {
    it('goes on alone when the line drops, and tells everything afterwards', async () => {
      const name = '紅樓 Red House';
      const { users } = w.engine;
      users.finishCardLink(w.b.id, users.startCardLink(users.cardHash('04B1B2B3'), 'CK1').linkCode);
      w.borrow(w.b.id, 'storm');
      await start(5);
      await cut();
      await pass(4500);
      expect(await shows(offlinePicture('offline', name))).toBe(true);

      // The other student brings theirs back, ten minutes before we are online again
      await tell('hang 8');
      await pass(200);
      expect((await look()).lights[7]).toBe(Light.Tap);
      expect(await shows(offlinePicture('claim', name))).toBe(true);
      const back = w.clock.t;
      await pass(1500);
      await tell('tap 04B1B2B3');
      await pass(200);
      expect((await look()).lights[7]).toBe(Light.Thanks);
      expect(await shows(offlinePicture('returned', name))).toBe(true);
      await pass(6500);
      expect((await look()).lights).toEqual([1, 1, 1, 7, 7, 1, 7, 1]);

      // A card we never heard of can only be here to bring one back. A phone is no card at all.
      await tell('tap 04FFFFFF');
      await pass(200);
      expect(await shows(offlinePicture('hang', name))).toBe(true);
      expect((await look()).lights).toEqual([1, 1, 1, 9, 9, 1, 9, 1]);
      await tell('tap 08112233');
      await pass(200);
      expect(await shows(offlinePicture('phone', name))).toBe(true);
      await say(`skip ${MINUTE}`);
      w.clock.t += MINUTE;
      await pass(200);
      expect((await look()).lights).toEqual([1, 1, 1, 7, 7, 1, 7, 1]);

      // One whose owner may borrow opens a basic slot
      await tell('tap 04A1B2C3');
      await pass(200);
      const { px, lights } = await look();
      const slot = lights.indexOf(Light.Take) + 1;
      expect(slot).toBeGreaterThan(0);
      expect(px).toEqual(paint(offlinePicture(slot, '紅樓 Red House')));
      expect(await tell(`pull ${slot}`)).toContain('pulled');
      await pass(300);
      expect(await shows(offlinePicture('taken', '紅樓 Red House'))).toBe(true);
      const out = w.clock.t;
      // And only once: from now on that card brings one back
      await pass(7000);
      await tell('tap 04A1B2C3');
      await pass(200);
      expect((await look()).lights).not.toContain(Light.Take);
      expect(await shows(offlinePicture('hang', name))).toBe(true);

      await say(`skip ${10 * MINUTE}`);
      w.clock.t += 10 * MINUTE;
      await plug();
      await on('idle');
      await pass(300);
      expect(active()).toMatchObject({ modelId: 'basic' });
      const rows = w.db.all<{ user_id: string; status: string; picked_up_at: number; returned_at: number | null }>('SELECT * FROM rentals ORDER BY created_at');
      expect(rows).toHaveLength(2);
      expect(Math.abs(rows[0]!.returned_at! - back)).toBeLessThan(2000);
      expect(Math.abs(rows[1]!.picked_up_at - out)).toBeLessThan(2000);

      // Told once: the next time there is nothing to add
      await cut();
      await pass(200);
      await plug();
      await on('idle');
      await pass(300);
      expect(w.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM rentals')!.n).toBe(2);
      expect(w.db.all('SELECT * FROM alerts WHERE cleared_at IS NULL')).toEqual([]);
      expect(w.slot(8)).toEqual({ state: 'docked', model: 'storm', unclaimed: false });
    });

    it('two hang theirs up while the line is down, and tap in the same order', async () => {
      const { users } = w.engine;
      users.finishCardLink(w.b.id, users.startCardLink(users.cardHash('04B1B2B3'), 'CK1').linkCode);
      w.borrow(w.a.id, 'storm');
      w.borrow(w.b.id);
      await start(5, 1);
      await cut();
      await pass(4500);
      await tell('hang 7'); await pass(1000);
      await tell('hang 4'); await pass(1000);
      await tell('tap 04A1B2C3'); await pass(500);
      await tell('tap 04B1B2B3'); await pass(500);
      // One more that nobody taps for: the server finds it, and takes a card for it later
      await tell('hang 8'); await pass(200);
      await plug();
      await on('idle');
      await pass(300);
      expect(w.db.all("SELECT u.student_no AS n, r.to_slot AS slot FROM rentals r JOIN users u ON u.id = r.user_id WHERE r.status = 'returned' ORDER BY n")).toEqual([{ n: '11301001', slot: 7 }, { n: '11401002', slot: 4 }]);
      expect([7, 4, 8].map((no) => w.slot(no))).toEqual([{ state: 'docked', model: 'storm', unclaimed: false }, { state: 'docked', model: 'basic', unclaimed: false }, { state: 'docked', model: 'basic', unclaimed: true }]);
    });

    it('takes one back the other way round: tap, then hang it up', async () => {
      w.borrow(w.a.id, 'storm');
      await start(5);
      await tell('tap 04A1B2C3');
      await on('hang');
      await pass(200);
      expect((await look()).lights).toEqual([1, 1, 1, 7, 9, 1, 9, 9]);
      expect(await showsNow()).toBe(true);
      await tell('hang 5');
      await until(() => { const s = state().screen; return s.s === 'returned' && s.receipt !== null; }, 'receipt');
      expect(active()).toBeNull();
    });

    it('remembers what it lent through a power cut', async () => {
      await start();
      await cut();
      await pass(4500);
      await tell('tap 04A1B2C3');
      await pass(200);
      const slot = (await look()).lights.indexOf(Light.Take) + 1;
      await tell(`pull ${slot}`);
      await pass(300);
      await tell('reboot');
      await plug();
      await on('idle');
      await pass(300);
      expect(active()).toMatchObject({ modelId: 'basic' });
    });

    it('takes the pictures for later only once', async () => {
      await start();
      await cut();
      await pass(100);
      sent = 0;
      await plug();
      await on('idle');
      expect(sent).toBeLessThan(40_000);
    });
  }
});
