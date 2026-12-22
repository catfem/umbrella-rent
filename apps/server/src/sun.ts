/**
 * NTAG 424 DNA "Secure Unique NFC". Every tap makes the tag write a fresh URL holding its
 * encrypted serial number and tap counter plus a signature, so holding a phone to the
 * station proves the phone is there. A photo or a copied link stops working after one use.
 *
 * Follows NXP AN12196 rev 2, section 3.4. The test uses the vector printed in that document.
 */
import { createCipheriv, createDecipheriv } from 'node:crypto';
import { safeEqual } from './platform.ts';

const ZERO = Buffer.alloc(16);

function aesEcb(key: Buffer, block: Buffer): Buffer {
  const c = createCipheriv('aes-128-ecb', key, null).setAutoPadding(false);
  return Buffer.concat([c.update(block), c.final()]);
}

function shiftLeft(b: Buffer): Buffer {
  const out = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) out[i] = ((b[i]! << 1) & 0xff) | (i < 15 ? b[i + 1]! >> 7 : 0);
  if (b[0]! & 0x80) out[15]! ^= 0x87;
  return out;
}

const xor = (a: Buffer, b: Buffer) => Buffer.from(a.map((v, i) => v ^ b[i]!));

/** AES-CMAC, NIST SP 800-38B */
export function aesCmac(key: Buffer, msg: Buffer): Buffer {
  const k1 = shiftLeft(aesEcb(key, ZERO));
  const k2 = shiftLeft(k1);
  const blocks = Math.max(1, Math.ceil(msg.length / 16));
  const whole = msg.length > 0 && msg.length % 16 === 0;
  let x: Buffer = ZERO;
  for (let i = 0; i < blocks - 1; i++) x = aesEcb(key, xor(x, msg.subarray(i * 16, i * 16 + 16)));
  const last = Buffer.alloc(16);
  const tail = msg.subarray((blocks - 1) * 16);
  tail.copy(last);
  if (!whole) last[tail.length] = 0x80;
  return aesEcb(key, xor(x, xor(last, whole ? k1 : k2)));
}

export interface SunKeys {
  /** SDMMetaReadKey, 32 hex digits */
  meta: string;
  /** SDMFileReadKey, 32 hex digits */
  file: string;
}

/** Returns the tag's UID and tap counter, or null if the message is not genuine. */
export function verifySun(e: string, c: string, keys: SunKeys): { uid: string; counter: number } | null {
  if (!/^[0-9a-fA-F]{32}$/.test(e) || !/^[0-9a-fA-F]{16}$/.test(c)) return null;
  const d = createDecipheriv('aes-128-cbc', Buffer.from(keys.meta, 'hex'), ZERO).setAutoPadding(false);
  const plain = Buffer.concat([d.update(Buffer.from(e, 'hex')), d.final()]);
  // 0xC7: UID mirrored, counter mirrored, 7-byte UID
  if (plain[0] !== 0xc7) return null;
  const uid = plain.subarray(1, 8);
  const ctr = plain.subarray(8, 11);
  const sv2 = Buffer.concat([Buffer.from('3cc300010080', 'hex'), uid, ctr]);
  const session = aesCmac(Buffer.from(keys.file, 'hex'), sv2);
  const mac = aesCmac(session, Buffer.alloc(0));
  const short = Buffer.from([1, 3, 5, 7, 9, 11, 13, 15].map((i) => mac[i]!));
  if (!safeEqual(short.toString('hex'), c.toLowerCase())) return null;
  return { uid: uid.toString('hex').toUpperCase(), counter: ctr.readUIntLE(0, 3) };
}
