/**
 * CKGSH student numbers and school accounts.
 *
 * A 學號 is eight digits: the ROC entry year (3 digits) and a five digit serial,
 * e.g. 11201251. The school's Google account drops the serial's first digit:
 * ck + entry year + last four, e.g. ck1121251@gl.ck.tp.edu.tw.
 */
export const SCHOOL_DOMAIN = 'gl.ck.tp.edu.tw';

const FULL_WIDTH_ZERO = 0xff10;

/** Accepts full-width digits, spaces, dashes and a leading "ck". Returns null when it can't be a 學號. */
export function normalizeStudentNo(input: string): string | null {
  const ascii = input.replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - FULL_WIDTH_ZERO));
  const digits = ascii.replace(/[\s-]/g, '').replace(/^ck/i, '');
  if (!/^\d{8}$/.test(digits)) return null;
  const year = Number(digits.slice(0, 3));
  return year >= 90 && year <= 199 ? digits : null;
}

export function schoolEmailFor(studentNo: string, domain = SCHOOL_DOMAIN): string {
  return `ck${studentNo.slice(0, 3)}${studentNo.slice(-4)}@${domain}`;
}

/** The parts of a 學號 that the school email reveals, or null for staff and outside addresses. */
export function parseSchoolEmail(email: string, domain = SCHOOL_DOMAIN): { entryYear: string; last4: string } | null {
  const [local, host] = email.trim().toLowerCase().split('@');
  if (!local || host !== domain.toLowerCase()) return null;
  const m = /^ck(\d{3})(\d{4})$/.exec(local);
  return m ? { entryYear: m[1]!, last4: m[2]! } : null;
}

export function studentNoMatchesEmail(studentNo: string, email: string, domain = SCHOOL_DOMAIN): boolean {
  return schoolEmailFor(studentNo, domain) === email.trim().toLowerCase();
}

/** Current grade (1-3), or null once graduated. School years start in August. */
export function gradeOf(studentNo: string, now = new Date()): number | null {
  const taipei = new Date(now.getTime() + 8 * 3600_000);
  const rocYear = taipei.getUTCFullYear() - 1911 - (taipei.getUTCMonth() < 7 ? 1 : 0);
  const grade = rocYear - Number(studentNo.slice(0, 3)) + 1;
  return grade >= 1 && grade <= 3 ? grade : null;
}

/** 王小明 becomes 王○明 so the kiosk never shows a full name in a corridor. */
export function maskName(name: string): string {
  const chars = [...name.trim()];
  if (chars.length === 0) return '';
  if (/^[\x20-\x7e]+$/.test(name)) {
    const [first, ...rest] = name.trim().split(/\s+/);
    return rest.length ? `${first} ${rest[rest.length - 1]![0]}.` : first!;
  }
  if (chars.length === 1) return chars[0]!;
  if (chars.length === 2) return `${chars[0]}○`;
  return chars[0] + '○'.repeat(chars.length - 2) + chars[chars.length - 1];
}
