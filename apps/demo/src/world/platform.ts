import { hmac } from '@noble/hashes/hmac.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

// The same functions as apps/server/src/platform.ts and apps/station/src/platform.ts, without Node.

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const url64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const hmacHex = (key: string, data: string): string => bytesToHex(hmac(sha256, utf8ToBytes(key), utf8ToBytes(data)));
export const sha256Hex = (data: string): string => bytesToHex(sha256(utf8ToBytes(data)));
export const uuid = (): string => {
  const h = bytesToHex(random(16));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`;
};

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function randomCode(length: number): string {
  let out = '';
  while (out.length < length) for (const b of random(length * 2)) if (b < 248 && out.length < length) out += ALPHABET[b % 31];
  return out;
}
export const randomToken = (): string => url64(random(32));
export const randomId = (prefix: string): string => `${prefix}_${url64(random(9))}`;

// Lighter than the server's setting: these people are invented and nothing leaves the page
const stretch = (secret: string, salt: Uint8Array) => bytesToHex(scrypt(utf8ToBytes(secret), salt, { N: 1024, r: 8, p: 1, dkLen: 32 }));
export function hashSecret(secret: string): string {
  const salt = random(16);
  return `s1$${bytesToHex(salt)}$${stretch(secret, salt)}`;
}
export function verifySecret(secret: string, stored: string): boolean {
  const [v, salt, hash] = stored.split('$');
  return v === 's1' && !!salt && !!hash && stretch(secret, hexToBytes(salt)) === hash;
}
export const safeEqual = (a: string, b: string): boolean => sha256Hex(a) === sha256Hex(b);
