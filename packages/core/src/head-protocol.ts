/**
 * Station head <-> server, binary messages over one outbound WebSocket (/head).
 *
 * The head is a ready-made ESP32 board with a 320 x 240 touch screen. It has no program of its own to
 * speak of: it asks the slots how they are, passes on touches, and shows the pictures it is sent. The
 * station's brain (apps/station) runs inside the server. The C++ twin is firmware/head/include/protocol.h,
 * and head.test.ts checks both against each other.
 *
 * Numbers are big-endian. A picture is a list of rectangles, each run-length coded in RGB565.
 */
import { hexToBytes, bytesToHex } from './bytes.ts';

export const HEAD_W = 320;
export const HEAD_H = 240;
export const HEAD_PROTO = 1;

export const ToHead = {
  /** [store, flags, rects...]: store 0 is the glass, anything else a picture kept for when the line is down */
  Draw: 0x01,
  /** [id, addr, cmd, payload...], answered by BusReply unless addr is 255 */
  Bus: 0x02,
  /** [slots, pickup seconds] */
  Config: 0x03,
  /** [flags, key length, key | hashes of 8 bytes...]: whose card is good while the line is down */
  Pass: 0x04,
  /** [bits u32]: slots whose umbrella may be lent while the line is down */
  Lendable: 0x05,
  /** [n]: that many Lent messages are booked, forget them */
  LentAck: 0x06,
  /** [version u32]: all stored pictures of this version have arrived. The head says it in Hello, so they are sent once. */
  Pictures: 0x07,
} as const;

export const FromHead = {
  Touch: 0x81,
  BusReply: 0x82,
  /** [addr, age ms u32, status...]: sent when it changed, and for every slot after connecting */
  Status: 0x83,
  Lost: 0x84,
  /** [protocol, firmware major, minor, mac x 6, picture version u32] */
  Hello: 0x85,
  /** [age ms u32, slot, tag length, tag, card length, card]: lent while the line was down */
  Lent: 0x86,
  /** Everything that happened while the line was down has been told */
  Synced: 0x87,
} as const;

/** Pictures the head keeps in its own memory. */
export const Stored = { Offline: 1, OfflineNo: 2, OfflinePhone: 3, Connecting: 4, Taken: 5, TakeBase: 10 } as const;

export type HeadMessage =
  | { t: 'touch'; x: number; y: number }
  | { t: 'reply'; id: number; ok: boolean; payload: Uint8Array }
  | { t: 'status'; addr: number; age: number; payload: Uint8Array }
  | { t: 'lost'; addr: number }
  | { t: 'hello'; proto: number; version: string; mac: string; pictures: number }
  | { t: 'lent'; age: number; slot: number; tag: string; card: string }
  | { t: 'synced' };

export function decodeFromHead(b: Uint8Array): HeadMessage | null {
  const u16 = (i: number) => (b[i]! << 8) | b[i + 1]!;
  const u32 = (i: number) => u16(i) * 65536 + u16(i + 2);
  switch (b[0]) {
    case FromHead.Touch:
      return b.length >= 5 ? { t: 'touch', x: u16(1), y: u16(3) } : null;
    case FromHead.BusReply:
      return b.length >= 3 ? { t: 'reply', id: b[1]!, ok: b[2] === 1, payload: b.slice(3) } : null;
    case FromHead.Status:
      return b.length >= 6 ? { t: 'status', addr: b[1]!, age: u32(2), payload: b.slice(6) } : null;
    case FromHead.Lost:
      return b.length >= 2 ? { t: 'lost', addr: b[1]! } : null;
    case FromHead.Hello:
      return b.length >= 14 ? { t: 'hello', proto: b[1]!, version: `${b[2]}.${b[3]}`, mac: bytesToHex(b.slice(4, 10)), pictures: u32(10) } : null;
    case FromHead.Lent: {
      if (b.length < 7) return null;
      const n = b[6]!;
      const m = b[7 + n];
      if (m === undefined || b.length < 8 + n + m) return null;
      return { t: 'lent', age: u32(1), slot: b[5]!, tag: bytesToHex(b.slice(7, 7 + n)), card: bytesToHex(b.slice(8 + n, 8 + n + m)) };
    }
    case FromHead.Synced:
      return { t: 'synced' };
    default:
      return null;
  }
}

const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const FIRST = 1;
const LAST = 2;
/** Small enough for a board with 200 kB of free memory to take in one piece */
export const HEAD_MAX = 4096;

export const toHead = {
  bus: (id: number, addr: number, cmd: number, payload: ArrayLike<number>): Uint8Array => Uint8Array.from([ToHead.Bus, id, addr, cmd, ...Array.from(payload)]),
  config: (slots: number, pickupSeconds: number): Uint8Array => Uint8Array.from([ToHead.Config, slots, Math.min(255, pickupSeconds)]),
  lendable: (slots: number[]): Uint8Array => {
    let bits = 0;
    for (const s of slots) if (s >= 1 && s <= 30) bits |= 1 << (s - 1);
    return Uint8Array.from([ToHead.Lendable, ...be32(bits)]);
  },
  pictures: (version: number): Uint8Array => Uint8Array.from([ToHead.Pictures, ...be32(version)]),
  lentAck: (n: number): Uint8Array => Uint8Array.from([ToHead.LentAck, n]),
  /** `cards` are hex HMACs of card numbers. Eight bytes of each are plenty to tell a few thousand apart. */
  pass: (key: string, cards: string[]): Uint8Array[] => {
    const k = new TextEncoder().encode(key);
    const hashes = cards.map((c) => c.slice(0, 16)).sort();
    const per = Math.floor((HEAD_MAX - 3 - k.length) / 8);
    const out: Uint8Array[] = [];
    for (let i = 0; i === 0 || i < hashes.length; i += per) {
      const part = hashes.slice(i, i + per);
      out.push(Uint8Array.from([ToHead.Pass, (i === 0 ? FIRST : 0) | (i + per >= hashes.length ? LAST : 0), i === 0 ? k.length : 0, ...(i === 0 ? k : []), ...part.flatMap((h) => Array.from(hexToBytes(h)))]));
    }
    return out;
  },
};

/** One rectangle's pixels: a byte below 128 repeats the next colour that many times plus one, 128 and up is that many minus 127 different ones. */
export function packPixels(px: Uint16Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < px.length) {
    let run = 1;
    while (run < 128 && i + run < px.length && px[i + run] === px[i]) run++;
    if (run >= 2) {
      out.push(run - 1, px[i]! >> 8, px[i]! & 255);
      i += run;
      continue;
    }
    let n = 1;
    while (n < 128 && i + n < px.length && !(px[i + n] === px[i + n + 1] && i + n + 1 < px.length)) n++;
    out.push(n + 127);
    for (let k = 0; k < n; k++) out.push(px[i + k]! >> 8, px[i + k]! & 255);
    i += n;
  }
  return Uint8Array.from(out);
}

const BAND = 6;

/** The messages that turn `before` into `after`. Without `before`, the whole picture. */
export function drawMessages(after: Uint16Array, before: Uint16Array | null, store = 0): Uint8Array[] {
  const rects: Uint8Array[] = [];
  for (let y = 0; y < HEAD_H; y += BAND) {
    let x0 = HEAD_W, x1 = -1, y0 = HEAD_H, y1 = -1;
    for (let j = y; j < y + BAND; j++) {
      for (let x = 0; x < HEAD_W; x++) {
        const k = j * HEAD_W + x;
        if (before && before[k] === after[k]) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (j < y0) y0 = j;
        y1 = j;
      }
    }
    if (x1 < 0) continue;
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const px = new Uint16Array(w * h);
    for (let j = 0; j < h; j++) px.set(after.subarray((y0 + j) * HEAD_W + x0, (y0 + j) * HEAD_W + x1 + 1), j * w);
    const data = packPixels(px);
    const r = new Uint8Array(8 + data.length);
    r.set([x0 >> 8, x0 & 255, y0, w >> 8, w & 255, h, data.length >> 8, data.length & 255]);
    r.set(data, 8);
    rects.push(r);
  }
  const out: Uint8Array[] = [];
  let batch: Uint8Array[] = [];
  let size = 3;
  const flush = (last: boolean) => {
    if (batch.length === 0) return;
    const m = new Uint8Array(size);
    m.set([ToHead.Draw, store, (out.length === 0 ? FIRST : 0) | (last ? LAST : 0)]);
    let at = 3;
    for (const r of batch) {
      m.set(r, at);
      at += r.length;
    }
    out.push(m);
    batch = [];
    size = 3;
  };
  for (const r of rects) {
    if (size + r.length > HEAD_MAX) flush(false);
    batch.push(r);
    size += r.length;
  }
  flush(true);
  return out;
}

/** What the head does with a Draw message. The simulator and the tests use it as their screen. */
export function applyDraw(msg: Uint8Array, screen: Uint16Array): void {
  let at = 3;
  while (at < msg.length) {
    const x = (msg[at]! << 8) | msg[at + 1]!, y = msg[at + 2]!, w = (msg[at + 3]! << 8) | msg[at + 4]!;
    const len = (msg[at + 6]! << 8) | msg[at + 7]!;
    at += 8;
    const end = at + len;
    let n = 0;
    const put = (c: number) => {
      screen[(y + Math.floor(n / w)) * HEAD_W + x + (n % w)] = c;
      n++;
    };
    while (at < end) {
      const c = msg[at++]!;
      if (c < 128) {
        const v = (msg[at]! << 8) | msg[at + 1]!;
        at += 2;
        for (let k = 0; k <= c; k++) put(v);
      } else {
        for (let k = 0; k < c - 127; k++, at += 2) put((msg[at]! << 8) | msg[at + 1]!);
      }
    }
  }
}
