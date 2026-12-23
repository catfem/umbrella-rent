import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Cmd, crc16, decodeBeacons, decodeStatus, encodeFrame, encodeStatus, FrameParser, REPLY } from '../src/index.ts';

const hex = (b: ArrayLike<number>) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

// A fixed sequence, so a failure can be repeated
let seed = 42;
const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const blob = (n: number) => Uint8Array.from({ length: n }, () => rnd(256));
const parse = (raw: Uint8Array) => { const p = new FrameParser(); return [...p.push(raw), ...p.settle()].map((f) => `${f.addr} ${f.seq} ${f.cmd} ${hex(f.payload)}`); };

describe('bus frames', () => {
  it('uses the standard CRC', () => expect(crc16(new TextEncoder().encode('123456789'))).toBe(0x29b1));
  it('has the layout the firmware documents', () => {
    const f = encodeFrame({ addr: 3, seq: 7, cmd: Cmd.Unlock, payload: [15] });
    expect(hex(f.slice(0, 6))).toBe('a5030702010f');
    expect(f).toHaveLength(8);
  });
  it('round-trips status and beacons', () => {
    for (const uid of [null, '04A1B2C3', '04A1B2C3D4E5F6']) expect(decodeStatus(encodeStatus({ flags: 3, events: 9, uid }))).toEqual({ flags: 3, events: 9, uid });
    expect(decodeStatus(Uint8Array.from([1, 2, 7, 1]))).toBeNull();
    expect(decodeBeacons(bytes('c4a5b6100001c4'))).toEqual([{ id: 'C4A5B6100001', rssi: -60 }]);
  });
  it('digs frames out of noise, whatever the chunks', () => {
    const p = new FrameParser();
    const f = encodeFrame({ addr: 1, seq: 1, cmd: 1, payload: [0xa5, 0xa5, 5] });
    const raw = Uint8Array.from([0, 0xff, ...f, 0x13, ...f]);
    let n = 0;
    for (const b of raw) n += p.push([b]).length;
    expect(n).toBe(2);
  });
});

let compiler = true;
try { execFileSync('g++', ['--version'], { stdio: 'ignore' }); } catch { compiler = false; }

describe.skipIf(!compiler)('the firmware speaks the same language', () => {
  let bin: string;
  const host = (...args: string[]) => execFileSync(bin, args, { encoding: 'utf8' }).trim();
  beforeAll(() => {
    bin = join(mkdtempSync(join(tmpdir(), 'ckasa-host-')), 'host');
    execFileSync('g++', ['-std=c++17', '-Wall', '-Wextra', '-Werror', '-fsanitize=address,undefined', '-o', bin, new URL('../../../firmware/slot-node/test/host.cpp', import.meta.url).pathname]);
  }, 60_000);

  it('encodes byte for byte the same', () => {
    for (const len of [0, 1, 7, 33, 64]) {
      const f = { addr: rnd(256), seq: rnd(256), cmd: rnd(128), payload: blob(len) };
      expect(host('encode', String(f.addr), String(f.seq), String(f.cmd), hex(f.payload))).toBe(hex(encodeFrame(f)));
    }
  });
  it('finds the same frames in the same mess', () => {
    for (let round = 0; round < 25; round++) {
      const parts: number[] = [];
      for (let i = 0; i < 6; i++) {
        parts.push(...blob(rnd(5)), ...(rnd(2) ? [0xa5] : []));
        const f = encodeFrame({ addr: rnd(32), seq: rnd(256), cmd: Cmd.Status | (rnd(2) ? REPLY : 0), payload: blob(rnd(20)) });
        if (rnd(4) === 0) f[rnd(f.length)]! ^= 1 << rnd(8);
        parts.push(...f);
      }
      const raw = Uint8Array.from(parts);
      expect(host('parse', hex(raw)).split('\n').filter(Boolean).map((l) => l.trim())).toEqual(parse(raw).map((l) => l.trim()));
    }
  });
  it('locks, lets go and gives up as designed', () => expect(host('latch')).toBe('ok'));
});
