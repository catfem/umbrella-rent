import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { applyDraw, atTaipei, decodeFromHead, drawMessages, HEAD_H, HEAD_MAX, HEAD_W, HOUR, Light, MINUTE, packPixels, toHead, type KioskScreen, type Lang } from '@ckasa/core';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { AddressInfo } from 'node:net';
import { loadConfig } from '../src/config.ts';
import { Gateway } from '../src/gateway.ts';
import { draw, offlinePicture, setupPicture, type Act } from '../src/head/draw.ts';
import { painter, png, type Painter } from '../src/head/raster.ts';
import { HeadHub } from '../src/head/session.ts';
import { buildApp } from '../src/http.ts';
import { DEFAULT_MODELS } from '../src/seed.ts';
import { world } from './helpers.ts';

let paint: Painter;
beforeAll(async () => { paint = await painter(); });

let seed = 7;
const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };

describe('pictures on their way to the head', () => {
  it('arrive pixel for pixel, whole or as a change', () => {
    const a = new Uint16Array(HEAD_W * HEAD_H).map(() => (rnd(3) ? 0xffff : rnd(65536)));
    const b = a.map((v) => (rnd(500) ? v : rnd(65536)));
    const screen = new Uint16Array(HEAD_W * HEAD_H);
    for (const m of drawMessages(a, null)) applyDraw(m, screen);
    expect(screen).toEqual(a);
    for (const m of drawMessages(b, a)) applyDraw(m, screen);
    expect(screen).toEqual(b);
    expect(drawMessages(b, b)).toEqual([]);
  });
  it('never packs worse than a byte in 128', () => {
    for (let i = 0; i < 50; i++) {
      const px = new Uint16Array(1 + rnd(400)).map(() => rnd(4));
      expect(packPixels(px).length).toBeLessThanOrEqual(px.length * 2 + Math.ceil(px.length / 128) + 1);
    }
  });
});

// --- every screen, in both languages ---

const now = atTaipei('2026-12-24', 12, 12);
const slots = [1, 2, 3, 4, 5, 6, 7, 8].map((no) => ({ no, state: (no === 3 || no === 7 ? 'empty' : no === 6 ? 'fault' : 'docked') as 'empty' | 'fault' | 'docked', modelId: no === 2 ? 'storm' : no === 8 ? 'finder' : 'basic' }));
const base = {
  station: { code: 'CK1', nameZh: '紅樓川堂', nameEn: 'Red House' }, online: true, hardwareOk: true, slots, models: DEFAULT_MODELS,
  weather: { tempC: 17, rainNow: false, rainChance: 80, rainAt: null, updatedAt: now }, qrUrl: 'https://umbrella.ck.tp.edu.tw/s/CK1?k=0123456789', now,
};
const receipt = { kind: 'returned' as const, umbrella: 'S014', modelId: 'storm', name: '王小明', minutes: 190, price: 5, lateFee: 5 };
export const SCREENS: Record<string, KioskScreen> = {
  idle: { s: 'idle' }, checking: { s: 'checking' },
  choose: { s: 'choose', name: '王小明', owes: 0, until: now + 7000, options: [{ modelId: 'basic', available: 3, price: 0, blocked: null }, { modelId: 'storm', available: 1, price: 5, blocked: null }, { modelId: 'finder', available: 0, price: 10, blocked: null }] },
  take: { s: 'take', name: '王小明', slot: 2, umbrella: 'S014', modelId: 'storm', price: 5, dueAt: now + 27 * HOUR, until: now + 9000 },
  taken: { s: 'taken', umbrella: 'S014', modelId: 'storm', price: 5, dueAt: now + 27 * HOUR, offline: false },
  returned: { s: 'returned', slot: 3, tag: 'x', reported: false, until: now + 9000, receipt },
  already: { s: 'already', name: '王小明', umbrella: 'S014', modelId: 'basic', dueAt: now - 20 * HOUR, overdue: true },
  link: { s: 'link', url: 'https://umbrella.ck.tp.edu.tw/link/ABCD2345', code: 'ABCD2345', until: now + 100_000 },
  keypad: { s: 'keypad', error: 'bad_credentials', busy: false, linking: false },
  offline: { s: 'message', tone: 'warn', code: 'offline_returns_only' },
  suspended: { s: 'message', tone: 'bad', code: 'suspended', name: '王小明' },
};

describe('the small screen', () => {
  it('draws every screen, and every button is big enough for a finger', async () => {
    for (const lang of ['zh', 'en'] as Lang[]) {
      for (const [name, screen] of Object.entries(SCREENS)) {
        const { svg, hot } = draw({ ...base, screen }, { lang, no: name === 'keypad' ? '11130123' : '', pin: '123' });
        expect(new Set(paint(svg)).size, name).toBeGreaterThan(3);
        // The panel is 57.6 mm wide: 34 pixels are 6 mm, with the resistive touch that is enough
        for (const h of hot) expect(Math.min(h.w, h.h), `${name} ${JSON.stringify(h.act)}`).toBeGreaterThanOrEqual(34);
        hot.forEach((a, i) => hot.slice(i + 1).forEach((b) => {
          const over = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), down = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          expect(over > 8 && down > 8, `${name}: ${JSON.stringify(a.act)} over ${JSON.stringify(b.act)}`).toBe(false);
        }));
        // HEAD_SHOTS=dir writes them out, for the documents
        if (process.env.HEAD_SHOTS) writeFileSync(join(process.env.HEAD_SHOTS, `${lang}-${name}.png`), await png(svg, 3));
      }
    }
    if (process.env.HEAD_SHOTS) for (const k of ['offline', 'no', 'phone', 'connecting', 'taken', 5] as const) writeFileSync(join(process.env.HEAD_SHOTS, `alone-${k}.png`), await png(offlinePicture(k, '紅樓川堂 Red House'), 3));
    if (process.env.HEAD_SHOTS) writeFileSync(join(process.env.HEAD_SHOTS, 'numbering.png'), await png(setupPicture({ s: 'press', slot: 3 }, 8), 3));
  });
  it('shows a circle for a character it does not have', () => {
    const { svg } = draw({ ...base, screen: { ...SCREENS.choose, name: '𠮷田' } as KioskScreen }, { lang: 'zh', no: '', pin: '' });
    expect(svg).toContain('○田');
  });
});

// --- the real firmware logic against the real server ---

let compiler = true;
try { execFileSync('g++', ['--version'], { stdio: 'ignore' }); } catch { compiler = false; }

describe.skipIf(!compiler)('a head on the wall', () => {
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
  const hang = async (gone = 0) => {
    for (let i = 1; i <= 8; i++) await say(`slot ${i} ${i} ${i <= 5 && i !== gone ? w.tag(i) : ''}`);
    await say('begin');
    await plug();
    await on('idle');
    await pass(300);
  };

  it('starts, shows the slots, and keeps quiet while nothing happens', async () => {
    await hang();
    expect(state().slots.map((s) => s.state)).toEqual(['docked', 'docked', 'docked', 'docked', 'docked', 'empty', 'empty', 'empty']);
    expect(await showsNow()).toBe(true);
    expect((await look()).lights).toEqual([1, 1, 1, 1, 1, 7, 7, 7]);
    sent = 0;
    await pass(3000);
    expect(sent).toBeLessThan(200);
    expect(hub.has('CK1')).toBe('1.0');
  });

  it('lends an umbrella to a student card, and takes it back', async () => {
    await hang();
    await tell('tap 04A1B2C3');
    await on('choose');
    await press((a) => 'i' in a && a.i === 'choose' && a.modelId === 'storm');
    await on('take');
    await pass(200);
    expect((await look()).lights[3]).toBe(Light.Take);
    expect(await showsNow()).toBe(true);
    expect(await tell('pull 4')).toContain('pulled');
    await on('taken');
    await pass(300);
    expect(active()?.umbrella).toBe('S001');
    await tell(`push 7 ${w.tag(4)}`);
    await on('returned');
    await pass(300);
    expect(active()).toBeNull();
    expect(w.status('S001')).toMatchObject({ status: 'docked', slot: 7 });
    await press((a) => 'i' in a && a.i === 'report' && a.kind === 'dirty');
    await pass(100);
    expect(w.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM reports')!.n).toBe(1);
  });

  it('a switch that bounces once is not a stolen umbrella', async () => {
    await hang();
    await say('force 1');
    await tell('wait 4');
    await say(`push 1 ${w.tag(1)}`);
    await pass(500);
    expect(w.status('A001')).toMatchObject({ status: 'docked', slot: 1 });
    await say('force 1');
    await pass(500);
    expect(w.status('A001').station).toBeNull();
  });

  it('types a student number, wrong first', async () => {
    w.engine.users.setPin(w.b.id, '482913');
    await hang();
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
    await hang();
    await press((a) => 'ui' in a && a.ui === 'lang');
    await pass(100);
    expect(await showsNow('en')).toBe(true);
  });

  it('goes on alone when the line drops, and tells everything afterwards', async () => {
    w.borrow(w.b.id, 'storm');
    await hang(4);
    await cut();
    await pass(4500);
    expect(await shows(offlinePicture('offline', '紅樓 Red House'))).toBe(true);

    // The other student brings theirs back, ten minutes before we are online again
    await tell(`push 8 ${w.tag(4)}`);
    await pass(200);
    expect((await look()).lights[7]).toBe(Light.Thanks);
    const back = w.clock.t;

    // A card we never heard of gets nothing. A phone neither.
    await tell('tap 04FFFFFF');
    await pass(200);
    expect(await shows(offlinePicture('no', '紅樓 Red House'))).toBe(true);
    await tell('tap 08112233');
    await pass(200);
    expect(await shows(offlinePicture('phone', '紅樓 Red House'))).toBe(true);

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
    // And only once
    await pass(7000);
    await tell('tap 04A1B2C3');
    await pass(200);
    expect((await look()).lights).not.toContain(Light.Take);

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
    expect(w.db.all("SELECT * FROM alerts WHERE cleared_at IS NULL AND kind != 'beacon_seen'")).toEqual([]);
  });

  it('remembers what it lent through a power cut', async () => {
    await hang();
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
    await hang();
    await cut();
    await pass(100);
    sent = 0;
    await plug();
    await on('idle');
    expect(sent).toBeLessThan(40_000);
  });

  it('gives fresh boards their numbers, one press after the other', async () => {
    for (let i = 1; i <= 8; i++) await say(`slot ${10 + i} 0`);
    await say('begin');
    await plug();
    await until(() => hub.sessions.size > 0 && closedWith === null && answers.length === 0, 'connected');
    await pass(1500);
    expect(await shows(setupPicture({ s: 'press', slot: 1 }, 8))).toBe(true);
    // Hung up the other way round: whoever is pressed first is number 1
    for (let i = 8; i >= 1; i--) { await tell(`press ${i}`); await pass(1200); }
    await until(() => closedWith === 'numbered', 'done');
    await tell('down');
    await plug();
    await on('idle');
    expect(state().slots.map((s) => s.state)).toEqual(Array(8).fill('empty'));
    await tell(`push 8 ${w.tag(1)}`);
    await on('returned');
    expect(state().screen).toMatchObject({ slot: 1 });
  }, 30_000);

  it('reports a slot that has died', async () => {
    await hang();
    await tell('kill 6');
    await until(() => state().slots[5]!.state === 'fault', 'fault');
    expect(w.db.get("SELECT * FROM alerts WHERE kind = 'slot_fault' AND cleared_at IS NULL")).toBeTruthy();
  });

  it('survives any rubbish from the network', async () => {
    await hang();
    for (let i = 0; i < 300; i++) await say(`ws ${hex(Uint8Array.from({ length: 1 + rnd(40) }, (_, k) => (k === 0 ? [1, 1, 4, 5, 6][rnd(5)]! : rnd(256))))}`);
    await tell('wait 100');
    for (let i = 0; i < 300; i++) line?.message(Uint8Array.from({ length: 1 + rnd(20) }, (_, k) => (k === 0 ? [0x81, 0x82, 0x83, 0x84, 0x86, 0x88][rnd(6)]! : rnd(256))));
    expect(hub.sessions.size).toBe(1);
  });
});

describe('over a real connection', () => {
  it('needs the station key, then sends a picture no message of which is too big', async () => {
    const w = world();
    const config = loadConfig({ DATA_DIR: mkdtempSync(join(tmpdir(), 'ckasa-')), PUBLIC_URL: 'https://kasa.test' });
    const built = await buildApp({ engine: w.engine, config });
    await built.app.listen({ port: 0, host: '127.0.0.1' });
    const url = `ws://127.0.0.1:${(built.app.server.address() as AddressInfo).port}/head`;
    try {
      const refused = await new Promise<number>((resolve) => { const ws = new WebSocket(url, { headers: { authorization: 'Bearer CK1.wrong' } }); ws.on('unexpected-response', (_q, r) => resolve(r.statusCode!)); ws.on('error', () => {}); });
      expect(refused).toBe(401);
      const ws = new WebSocket(url, { headers: { authorization: `Bearer CK1.${w.secret}` } });
      const screen = new Uint16Array(HEAD_W * HEAD_H);
      let drawn = 0, biggest = 0;
      await new Promise<void>((resolve, reject) => {
        ws.on('error', reject);
        ws.on('open', () => ws.send(Uint8Array.from([0x85, 1, 1, 0, 1, 2, 3, 4, 5, 6, 0, 0, 0, 0])));
        ws.on('message', (raw: Buffer) => {
          biggest = Math.max(biggest, raw.length);
          if (raw[0] === 3) {
            for (let a = 1; a <= 8; a++) ws.send(Uint8Array.from([0x83, a, 255, 255, 255, 255, a <= 5 ? 3 : 2, 0, a <= 5 ? 7 : 0, ...(a <= 5 ? Buffer.from(w.tag(a), 'hex') : [])]));
            ws.send(Uint8Array.from([0x83, 31, 255, 255, 255, 255, 0, 0, 0]));
            ws.send(Uint8Array.from([0x87]));
          }
          if (raw[0] === 2 && raw[1] !== 0) ws.send(Uint8Array.from([0x82, raw[1]!, 1]));
          if (raw[0] === 1 && raw[1] === 0) { applyDraw(raw, screen); if (++drawn > 3 && new Set(screen).size > 20) resolve(); }
        });
      });
      expect(biggest).toBeLessThanOrEqual(HEAD_MAX);
      expect(built.gateway.isOnline('CK1')).toBe(true);
      ws.terminate();
    } finally {
      await built.app.close();
    }
  });
});

describe('messages', () => {
  it('splits a long list of cards, sorted, into pieces the head can take', () => {
    const cards = Array.from({ length: 3300 }, (_, i) => (Math.imul(i, 2654435761) >>> 0).toString(16).padStart(8, '0').repeat(8));
    const parts = toHead.pass('k'.repeat(64), cards);
    expect(parts.length).toBeGreaterThan(5);
    expect(parts.every((p) => p.length <= HEAD_MAX)).toBe(true);
    expect(parts[0]![1]! & 1).toBe(1);
    expect(parts.at(-1)![1]! & 2).toBe(2);
    expect(parts.reduce((n, p) => n + (p.length - 3 - p[2]!) / 8, 0)).toBe(3300);
  });
  it('drops half a message', () => {
    for (const m of [[0x81, 1], [0x83, 1, 0], [0x85, 1], [0x86, 0, 0, 0, 1, 2, 7, 1], [0x99], []]) expect(decodeFromHead(Uint8Array.from(m))).toBeNull();
  });
});
