/**
 * RS-485 frame codec. The C++ twin is firmware/slot-node/include/bus_protocol.h, and
 * packages/core/test/bus.test.ts checks both against the same vectors.
 *
 *   A5  addr  seq  cmd  len  payload[len]  crcHi crcLo
 *
 * CRC-16/CCITT-FALSE over addr..payload. Replies echo addr and seq with cmd | 0x80.
 */
export const SOF = 0xa5;
export const MAX_PAYLOAD = 64;
export const ADDR_UNASSIGNED = 0;
export const ADDR_KIOSK = 31;
export const ADDR_BROADCAST = 255;
export const REPLY = 0x80;

export const Cmd = {
  Status: 0x01,
  Unlock: 0x02,
  Light: 0x03,
  SetupBegin: 0x04,
  Assign: 0x05,
  Beacons: 0x06,
  Beep: 0x07,
  Info: 0x08,
  Relock: 0x09,
  /** Which beacons to listen for: [page, address x 10], page 0 starts a new list */
  Watch: 0x0a,
} as const;

export const Light = {
  Off: 0,
  Ready: 1,
  Take: 2,
  Reading: 3,
  Thanks: 4,
  Error: 5,
  Identify: 6,
  Free: 7,
  Tap: 8,
} as const;
export type LightName = keyof typeof Light;

export const Beep = { Tap: 1, Ok: 2, Deny: 3 } as const;

export const Flag = { Seated: 0x01, Locked: 0x02, Fault: 0x04, Unlocking: 0x08, ReaderFault: 0x10 } as const;

export function crc16(data: ArrayLike<number>, start = 0, end = data.length): number {
  let crc = 0xffff;
  for (let i = start; i < end; i++) {
    crc ^= data[i]! << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

export interface Frame {
  addr: number;
  seq: number;
  cmd: number;
  payload: Uint8Array;
}

export function encodeFrame(f: { addr: number; seq: number; cmd: number; payload?: ArrayLike<number> }): Uint8Array {
  const p = f.payload ?? [];
  if (p.length > MAX_PAYLOAD) throw new RangeError('payload too long');
  const out = new Uint8Array(7 + p.length);
  out[0] = SOF;
  out[1] = f.addr;
  out[2] = f.seq & 0xff;
  out[3] = f.cmd;
  out[4] = p.length;
  out.set(Array.from(p), 5);
  const crc = crc16(out, 1, 5 + p.length);
  out[5 + p.length] = crc >> 8;
  out[6 + p.length] = crc & 0xff;
  return out;
}

/** Feed it bytes in any chunks. It resynchronises after noise and drops frames with a bad CRC. */
export class FrameParser {
  private buf: number[] = [];
  badFrames = 0;

  /**
   * The line has gone quiet. If we are still waiting, what looked like the start of a frame was
   * noise, and the real one may be stuck behind it.
   */
  settle(): Frame[] {
    const frames: Frame[] = [];
    while (this.buf.length > 0) {
      this.buf.shift();
      frames.push(...this.push([]));
    }
    return frames;
  }

  push(chunk: ArrayLike<number>): Frame[] {
    for (let i = 0; i < chunk.length; i++) this.buf.push(chunk[i]!);
    const frames: Frame[] = [];
    for (;;) {
      const start = this.buf.indexOf(SOF);
      if (start < 0) {
        this.buf.length = 0;
        return frames;
      }
      if (start > 0) this.buf.splice(0, start);
      if (this.buf.length < 7) return frames;
      const len = this.buf[4]!;
      if (len > MAX_PAYLOAD) {
        this.buf.shift();
        this.badFrames++;
        continue;
      }
      const total = 7 + len;
      if (this.buf.length < total) return frames;
      const crc = (this.buf[total - 2]! << 8) | this.buf[total - 1]!;
      if (crc16(this.buf, 1, total - 2) !== crc) {
        this.buf.shift();
        this.badFrames++;
        continue;
      }
      const raw = this.buf.splice(0, total);
      frames.push({ addr: raw[1]!, seq: raw[2]!, cmd: raw[3]!, payload: Uint8Array.from(raw.slice(5, 5 + len)) });
    }
  }
}

export interface NodeStatus {
  flags: number;
  /** Counts every card or umbrella arrival, so two quick taps of one card are two events */
  events: number;
  uid: string | null;
}

/** Status payload: flags, events, uidLen, uid[uidLen] */
export function decodeStatus(p: Uint8Array): NodeStatus | null {
  if (p.length < 3) return null;
  const n = p[2]!;
  if (p.length < 3 + n) return null;
  let uid: string | null = null;
  if (n > 0) uid = Array.from(p.slice(3, 3 + n), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return { flags: p[0]!, events: p[1]!, uid };
}

export function encodeStatus(s: NodeStatus): Uint8Array {
  const uid = (s.uid?.match(/../g) ?? []).map((h) => parseInt(h, 16));
  return Uint8Array.from([s.flags, s.events & 0xff, uid.length, ...uid]);
}

/** Beacon payload: repeated 6-byte address + signed RSSI */
export function decodeBeacons(p: Uint8Array): { id: string; rssi: number }[] {
  const out: { id: string; rssi: number }[] = [];
  for (let i = 0; i + 7 <= p.length; i += 7) {
    const id = Array.from(p.slice(i, i + 6), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    out.push({ id, rssi: (p[i + 6]! << 24) >> 24 });
  }
  return out;
}
