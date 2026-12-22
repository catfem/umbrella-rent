/**
 * 數位學生證 (EasyCard) identification.
 *
 * Only the ISO 14443A UID is ever used. It is readable without keys, which means no
 * EasyCard sector, balance or personal data is touched, and it is never stored in the
 * clear: the station hashes it before it leaves the building.
 *
 * Office card lists write the same UID in different ways, so all of these are accepted:
 *   hex             04A1B2C3, 04:A1:B2:C3, 04 a1 b2 c3
 *   decimal, MSB    0077705923  (big endian, ten digits)
 *   decimal, LSB    3283263748  (little endian, what most USB readers type)
 */
export function normalizeUid(input: string): string | null {
  const s = input.trim().replace(/[\s:.-]/g, '').toUpperCase();
  if (!/^[0-9A-F]+$/.test(s)) return null;
  return s.length === 8 || s.length === 14 || s.length === 20 ? s : null;
}

/** Every UID a value from an office card list could mean. */
export function uidCandidates(input: string): string[] {
  const out = new Set<string>();
  const hex = normalizeUid(input);
  if (hex) out.add(hex);
  const dec = input.trim();
  if (/^\d{7,10}$/.test(dec)) {
    const n = Number(dec);
    if (n <= 0xffffffff) {
      const msb = n.toString(16).toUpperCase().padStart(8, '0');
      out.add(msb);
      out.add(msb.match(/../g)!.reverse().join(''));
    }
  }
  return [...out];
}

export function uidToBytes(uid: string): Uint8Array {
  return Uint8Array.from(uid.match(/../g) ?? [], (h) => parseInt(h, 16));
}

export function bytesToUid(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
