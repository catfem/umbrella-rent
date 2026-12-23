/** The only place the engine touches Node. The in-browser demo swaps this file for a pure JS one. */
import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

export const uuid = (): string => randomUUID();

export function hmacHex(key: string, data: string): string {
  return createHmac('sha256', key).update(data).digest('hex');
}

export function sha256Hex(data: string): string {
  return createHash('sha256').update(data).digest('hex');
}

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Easy to read aloud and type: no 0/O, 1/I/L */
export function randomCode(length: number): string {
  let out = '';
  while (out.length < length) {
    for (const b of randomBytes(length * 2)) {
      // Reject the tail so every letter is equally likely
      if (b < 248 && out.length < length) out += ALPHABET[b % 31];
    }
  }
  return out;
}

export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

export function randomId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString('base64url')}`;
}

export function hashSecret(secret: string): string {
  const salt = randomBytes(16);
  return `s1$${salt.toString('hex')}$${scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 }).toString('hex')}`;
}

export function verifySecret(secret: string, stored: string): boolean {
  const [v, salt, hash] = stored.split('$');
  if (v !== 's1' || !salt || !hash) return false;
  const actual = scryptSync(secret, new Uint8Array(salt.match(/../g)!.map((h) => parseInt(h, 16))), 32, { N: 16384, r: 8, p: 1 });
  return timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

export function safeEqual(a: string, b: string): boolean {
  const x = createHash('sha256').update(a).digest();
  const y = createHash('sha256').update(b).digest();
  return timingSafeEqual(x, y);
}
