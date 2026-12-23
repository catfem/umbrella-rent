import { createHash, randomBytes } from 'node:crypto';
import { AppError, normalizeStudentNo, parseSchoolEmail } from '@ckasa/core';
import type { Config } from '../config.ts';
import type { SchoolIdentity } from '../engine/users.ts';

export interface Provider {
  id: 'google' | 'tpsso';
  authorizeUrl(state: string, challenge: string, redirectUri: string): string;
  finish(code: string, verifier: string, redirectUri: string): Promise<SchoolIdentity>;
}

async function postForm(url: string, form: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) throw new AppError('provider_unavailable', 502);
  return (await res.json()) as Record<string, unknown>;
}

async function getJson(url: string, token: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) throw new AppError('provider_unavailable', 502);
  return (await res.json()) as Record<string, unknown>;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);

export function pkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

/** School Google Workspace: ck1121251@gl.ck.tp.edu.tw */
function google(c: Config): Provider {
  return {
    id: 'google',
    authorizeUrl: (state, challenge, redirectUri) =>
      `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        client_id: c.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email profile',
        state, code_challenge: challenge, code_challenge_method: 'S256', hd: c.SCHOOL_EMAIL_DOMAIN, prompt: 'select_account',
      })}`,
    async finish(code, verifier, redirectUri) {
      const t = await postForm('https://oauth2.googleapis.com/token', {
        grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier,
        client_id: c.GOOGLE_CLIENT_ID!, client_secret: c.GOOGLE_CLIENT_SECRET!,
      });
      // Straight from Google over TLS, so userinfo is authoritative and the ID token needs no separate check
      const u = await getJson('https://openidconnect.googleapis.com/v1/userinfo', String(t.access_token));
      return googleIdentity(u, c.SCHOOL_EMAIL_DOMAIN);
    },
  };
}

export function googleIdentity(u: Record<string, unknown>, domain: string): SchoolIdentity {
  const email = str(u.email)?.toLowerCase() ?? '';
  // `hd` in the request is only a hint to the account picker, so the answer is what counts
  if (u.email_verified !== true || u.hd !== domain || !email.endsWith(`@${domain}`)) throw new AppError('domain_not_allowed', 403);
  return {
    provider: 'google', subject: String(u.sub), name: str(u.name) ?? email.split('@')[0]!, email,
    studentNo: null, className: null, seat: null, isStaff: parseSchoolEmail(email, domain) === null,
  };
}

/** 臺北市校園單一身分驗證 (ldap.tp.edu.tw). Knows the 學號, class and seat, so nothing has to be typed. */
function tpsso(c: Config): Provider {
  const base = c.TPSSO_BASE_URL.replace(/\/$/, '');
  return {
    id: 'tpsso',
    authorizeUrl: (state, _challenge, redirectUri) =>
      `${base}/oauth/authorize?${new URLSearchParams({ client_id: c.TPSSO_CLIENT_ID!, redirect_uri: redirectUri, response_type: 'code', scope: c.TPSSO_SCOPE, state })}`,
    async finish(code, _verifier, redirectUri) {
      const t = await postForm(`${base}/oauth/token`, {
        grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: c.TPSSO_CLIENT_ID!, client_secret: c.TPSSO_CLIENT_SECRET!,
      });
      const token = String(t.access_token);
      const [user, profile] = await Promise.all([getJson(base + c.TPSSO_USER_PATH, token), getJson(base + c.TPSSO_PROFILE_PATH, token)]);
      return tpssoIdentity(user, profile, c.TPSSO_SCHOOL_CODE);
    },
  };
}

export function tpssoIdentity(user: Record<string, unknown>, profile: Record<string, unknown>, schoolCode: string): SchoolIdentity {
  const p = { ...user, ...profile };
  const schools = (Array.isArray(p.o) ? p.o : [p.o]).map((o) => str(o)?.toLowerCase());
  if (!schools.includes(schoolCode.toLowerCase())) throw new AppError('domain_not_allowed', 403);
  const role = str(p.role) ?? '';
  const isStudent = role === '學生';
  if (!isStudent && !/教師|職工|主任|校長/.test(role)) throw new AppError('domain_not_allowed', 403);
  const subject = str(p.uuid);
  if (!subject) throw new AppError('provider_unavailable', 502);
  const seat = Number(p.seat);
  return {
    // People can change their email in the SSO without proving they own it, so it must never match an account
    provider: 'tpsso', subject, name: str(p.name) ?? '', email: null,
    studentNo: isStudent ? normalizeStudentNo(str(p.studentId) ?? '') : null,
    className: str(p.className) ?? str(p.class), seat: Number.isInteger(seat) && seat > 0 ? seat : null, isStaff: !isStudent,
  };
}

export function providers(c: Config): Map<string, Provider> {
  const out = new Map<string, Provider>();
  if (c.GOOGLE_CLIENT_ID && c.GOOGLE_CLIENT_SECRET) out.set('google', google(c));
  if (c.TPSSO_CLIENT_ID && c.TPSSO_CLIENT_SECRET) out.set('tpsso', tpsso(c));
  return out;
}
