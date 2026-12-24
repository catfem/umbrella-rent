import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyDraw, atTaipei, decodeFromHead, drawMessages, HEAD_H, HEAD_MAX, HEAD_W, HOUR, packPixels, toHead, type KioskScreen, type Lang } from '@ckasa/core';
import { beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { AddressInfo } from 'node:net';
import { loadConfig } from '../src/config.ts';
import { draw, offlinePicture, setupPicture } from '../src/head/draw.ts';
import { painter, png, type Painter } from '../src/head/raster.ts';
import { buildApp } from '../src/http.ts';
import { DEFAULT_MODELS } from '../src/seed.ts';
import { HELD, world } from './helpers.ts';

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
const slots = Array.from({ length: 16 }, (_, i) => i + 1).map((no) => ({ no, state: ([3, 7, 10, 15].includes(no) ? 'empty' : no === 6 ? 'fault' : 'docked') as 'empty' | 'fault' | 'docked', modelId: no === 12 || no === 13 ? 'storm' : 'basic' }));
const base = {
  station: { code: 'CK1', nameZh: '紅樓川堂', nameEn: 'Red House' }, online: true, hardwareOk: true, slots, upper: 8, models: DEFAULT_MODELS,
  weather: { tempC: 17, rainNow: false, rainChance: 80, rainAt: null, updatedAt: now }, qrUrl: 'https://umbrella.ck.tp.edu.tw/s/CK1?k=0123456789', now,
};
const receipt = { modelId: 'storm', name: '王小明', minutes: 190, price: 5, lateFee: 5 };
export const SCREENS: Record<string, KioskScreen> = {
  idle: { s: 'idle' }, checking: { s: 'checking' },
  choose: { s: 'choose', name: '王小明', owes: 0, until: now + 7000, options: [{ modelId: 'basic', available: 3, price: 0, blocked: null }, { modelId: 'storm', available: 1, price: 5, blocked: null }] },
  take: { s: 'take', name: '王小明', slot: 2, modelId: 'basic', price: 0, dueAt: now + 27 * HOUR, lower: true, until: now + 9000 },
  takeLower: { s: 'take', name: '王小明', slot: 12, modelId: 'storm', price: 5, dueAt: now + 27 * HOUR, lower: false, until: now + 9000 },
  taken: { s: 'taken', modelId: 'storm', price: 5, dueAt: now + 27 * HOUR, offline: false },
  claim: { s: 'claim', slot: 10, until: now + 40_000 },
  hang: { s: 'hang', name: '王小明', modelId: 'storm', dueAt: now + 4 * HOUR, overdue: false, slots: [10, 15], layer: 'lower', until: now + 40_000 },
  hangLate: { s: 'hang', name: '王小明', modelId: 'basic', dueAt: now - 20 * HOUR, overdue: true, slots: [3, 7], layer: 'upper', until: now + 40_000 },
  hangOffline: { s: 'hang', name: '', modelId: null, dueAt: 0, overdue: false, slots: [3, 7, 10, 15], layer: null, until: now + 40_000 },
  returnedOffline: { s: 'returned', slot: 3, receipt: null, reported: false, until: now + 9000 },
  returned: { s: 'returned', slot: 10, reported: false, until: now + 9000, receipt },
  link: { s: 'link', url: 'https://umbrella.ck.tp.edu.tw/link/ABCD2345', code: 'ABCD2345', until: now + 100_000 },
  keypad: { s: 'keypad', error: 'bad_credentials', busy: false, linking: false },
  offline: { s: 'message', tone: 'warn', code: 'offline' },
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
    if (process.env.HEAD_SHOTS) for (const k of ['offline', 'no', 'phone', 'connecting', 'taken', 'hang', 'claim', 'returned', 5] as const) writeFileSync(join(process.env.HEAD_SHOTS, `alone-${k}.png`), await png(offlinePicture(k, '紅樓川堂 Red House'), 3));
    if (process.env.HEAD_SHOTS) writeFileSync(join(process.env.HEAD_SHOTS, 'numbering.png'), await png(setupPicture({ s: 'press', slot: 3 }, 16, 8), 3));
  });
  it('shows a circle for a character it does not have', () => {
    const { svg } = draw({ ...base, screen: { ...SCREENS.choose, name: '𠮷田' } as KioskScreen }, { lang: 'zh', no: '', pin: '' });
    expect(svg).toContain('○田');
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
        ws.on('open', () => ws.send(Uint8Array.from([0x85, 2, 2, 0, 1, 2, 3, 4, 5, 6, 0, 0, 0, 0])));
        ws.on('message', (raw: Buffer) => {
          biggest = Math.max(biggest, raw.length);
          if (raw[0] === 3) {
            for (let a = 1; a <= 8; a++) ws.send(Uint8Array.from([0x83, a, 255, 255, 255, 255, HELD.includes(a) ? 3 : 2, 0, 0]));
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
    for (const m of [[0x81, 1], [0x83, 1, 0], [0x85, 1], [0x86, 0, 0, 0, 1, 2, 1, 7], [0x99], []]) expect(decodeFromHead(Uint8Array.from(m))).toBeNull();
  });
});
