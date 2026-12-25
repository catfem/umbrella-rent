import { createHash } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { Provider } from '../src/auth/providers.ts';
import { googleIdentity, tpssoIdentity } from '../src/auth/providers.ts';
import { loadConfig } from '../src/config.ts';
import { qrCodeAt } from '../src/engine/engine.ts';
import { buildApp } from '../src/http.ts';
import { parseRoster } from '../src/roster.ts';
import { DEFAULT_MODELS } from '../src/seed.ts';
import { aesCmac, verifySun } from '../src/sun.ts';
import { parseWeather } from '../src/weather.ts';
import { world } from './helpers.ts';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ORIGIN = 'https://kasa.test';
let w: ReturnType<typeof world>;
let built: Awaited<ReturnType<typeof buildApp>>;

const fake: Provider = {
  id: 'google',
  authorizeUrl: (state) => `https://idp.test/?state=${state}`,
  finish: async () => ({ provider: 'google', subject: 'g1', name: '陳柏翰', email: 'ck1131001@gl.ck.tp.edu.tw', studentNo: null, className: null, seat: null, isStaff: false }),
};

beforeEach(async () => {
  w = world();
  const config = loadConfig({ DATA_DIR: mkdtempSync(join(tmpdir(), 'ckasa-')), PUBLIC_URL: ORIGIN, ADMIN_EMAILS: 'boss@gl.ck.tp.edu.tw' });
  built = await buildApp({ engine: w.engine, config, providers: new Map([['google', fake]]) });
});
afterEach(() => built.app.close());

type Opts = { token?: string; cookie?: string; body?: unknown; origin?: string | null };
async function call(method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT', url: string, o: Opts = {}) {
  const res = await built.app.inject({
    method, url,
    headers: { ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.origin === null ? {} : { origin: o.origin ?? ORIGIN }) },
    ...(o.body === undefined ? {} : { payload: o.body as object }),
  });
  let json: any = null;
  try { json = res.json(); } catch { /* not JSON */ }
  return { status: res.statusCode, json, headers: res.headers, cookies: res.cookies };
}
const tokenFor = (id: string) => w.engine.users.openSession(id, 'app').token;
const makeAdmin = () => { w.db.run("INSERT INTO users (id, name, email, role, created_at) VALUES ('boss', '主任', 'boss@gl.ck.tp.edu.tw', 'admin', 0)"); return tokenFor('boss'); };

describe('signing in', () => {
  it('goes through the school account and lands where the student was heading', async () => {
    const start = await call('GET', '/auth/google/start?next=/s/CK1');
    const state = new URL(String(start.headers.location)).searchParams.get('state')!;
    const jar = `ckasa_oauth=${start.cookies[0]!.value}`;
    const done = await call('GET', `/auth/google/callback?code=x&state=${state}`, { cookie: jar });
    expect(done.headers.location).toBe('/s/CK1');
    const session = done.cookies.find((c) => c.name === 'ckasa')!;
    expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax' });
    expect((await call('GET', '/api/me', { cookie: `ckasa=${session.value}` })).json.me.studentNo).toBe('11301001');
    // The same answer can't be played twice, nor in someone else's browser
    expect((await call('GET', `/auth/google/callback?code=x&state=${state}`, { cookie: jar })).headers.location).toBe('/login?error=link_expired');
  });
  it('refuses a callback the browser did not start', async () => {
    const start = await call('GET', '/auth/google/start');
    const state = new URL(String(start.headers.location)).searchParams.get('state')!;
    expect((await call('GET', `/auth/google/callback?code=x&state=${state}`)).headers.location).toBe('/login?error=link_expired');
  });
  it('never redirects off the site', async () => {
    for (const next of ['https://evil.test', '//evil.test', '/\\evil.test']) {
      const start = await call('GET', `/auth/google/start?next=${encodeURIComponent(next)}`);
      const state = new URL(String(start.headers.location)).searchParams.get('state')!;
      expect((await call('GET', `/auth/google/callback?code=x&state=${state}`, { cookie: `ckasa_oauth=${state}` })).headers.location).toBe('/me');
    }
  });
  it('hands the phone app a code only that app can use', async () => {
    const verifier = 'v'.repeat(43);
    const challenge = createHash('sha256').update(verifier).digest('hex');
    const login = async () => {
      const start = await call('GET', `/auth/google/start?platform=app&challenge=${challenge}`);
      const state = new URL(String(start.headers.location)).searchParams.get('state')!;
      const back = await call('GET', `/auth/google/callback?code=x&state=${state}`, { cookie: `ckasa_oauth=${state}` });
      return new URL(String(back.headers.location));
    };
    const url = await login();
    expect(url.protocol).toBe('ckasa:');
    expect((await call('POST', '/api/auth/handoff', { body: { code: (await login()).searchParams.get('code'), verifier: 'w'.repeat(43) } })).status).toBe(401);
    const ok = await call('POST', '/api/auth/handoff', { body: { code: url.searchParams.get('code'), verifier } });
    expect(ok.json.me.studentNo).toBe('11301001');
    expect((await call('GET', '/api/me', { token: ok.json.token })).json.me.id).toBe(w.a.id);
  });
  it('takes a student number and PIN', async () => {
    w.engine.users.setPin(w.a.id, '246813');
    expect((await call('POST', '/api/auth/pin', { body: { studentNo: '1130 1001', pin: '246813', client: 'app' } })).json.token).toBeTruthy();
    expect((await call('POST', '/api/auth/pin', { body: { studentNo: '11301001', pin: '000001' } })).json.error).toBe('bad_credentials');
  });
  it('has no demo door on a real deployment', async () => {
    expect((await call('POST', '/api/auth/demo', { body: { who: 'admin' } })).status).toBe(404);
  });
  it('blocks other sites from using the cookie', async () => {
    const cookie = `ckasa=${tokenFor(w.a.id)}`;
    expect((await call('DELETE', '/api/me/cards', { cookie, origin: 'https://evil.test' })).status).toBe(403);
    expect((await call('DELETE', '/api/me/cards', { cookie, origin: null })).status).toBe(403);
    expect((await call('DELETE', '/api/me/cards', { cookie })).status).toBe(200);
  });
});

describe('identity providers', () => {
  it('accepts only verified accounts from the school domain', () => {
    const base = { sub: '1', name: 'x', email: 'ck1131001@gl.ck.tp.edu.tw', email_verified: true, hd: 'gl.ck.tp.edu.tw' };
    expect(googleIdentity(base, 'gl.ck.tp.edu.tw')).toMatchObject({ isStaff: false });
    expect(googleIdentity({ ...base, email: 'office@gl.ck.tp.edu.tw' }, 'gl.ck.tp.edu.tw')).toMatchObject({ isStaff: true });
    for (const bad of [{ hd: 'evil.test' }, { hd: undefined }, { email_verified: false }, { email: 'a@evil.test' }]) expect(() => googleIdentity({ ...base, ...bad }, 'gl.ck.tp.edu.tw')).toThrow();
  });
  it('reads the campus SSO profile and refuses other schools and parents', () => {
    const user = { uuid: 'u-1', name: '陳柏翰', email: 'office@gl.ck.tp.edu.tw' };
    const profile = { role: '學生', o: 'ckhs', studentId: '11301001', className: '301', seat: 5 };
    expect(tpssoIdentity(user, profile, 'ckhs')).toMatchObject({ subject: 'u-1', studentNo: '11301001', className: '301', seat: 5, isStaff: false, email: null });
    expect(tpssoIdentity(user, { role: '教師', o: ['ckhs', 'other'] }, 'ckhs')).toMatchObject({ isStaff: true, studentNo: null });
    expect(() => tpssoIdentity(user, { ...profile, o: 'other' }, 'ckhs')).toThrow();
    expect(() => tpssoIdentity(user, { ...profile, role: '家長' }, 'ckhs')).toThrow();
  });
});

describe('NTAG 424 DNA phone tap', () => {
  const keys = { meta: '0'.repeat(32), file: '0'.repeat(32) };
  const e = 'EF963FF7828658A599F3041510671E88';
  const c = '94EED9EE65337086';
  it('matches the NIST CMAC vectors', () => {
    const k = Buffer.from('2b7e151628aed2a6abf7158809cf4f3c', 'hex');
    expect(aesCmac(k, Buffer.alloc(0)).toString('hex')).toBe('bb1d6929e95937287fa37d129b756746');
    expect(aesCmac(k, Buffer.from('6bc1bee22e409f96e93d7e117393172a', 'hex')).toString('hex')).toBe('070a16b46b4d4144f79bdd9dd04a287c');
    expect(aesCmac(k, Buffer.from('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411', 'hex')).toString('hex')).toBe('dfa66747de9ae63030ca32611497c827');
  });
  it('verifies the example in NXP AN12196', () => {
    expect(verifySun(e, c, keys)).toEqual({ uid: '04DE5F1EACC040', counter: 61 });
  });
  it('rejects a forged or damaged tap', () => {
    expect(verifySun(e, c.replace('94', '95'), keys)).toBeNull();
    expect(verifySun('A' + e.slice(1), c, keys)).toBeNull();
    expect(verifySun(e, c, { ...keys, file: '1'.repeat(32) })).toBeNull();
    expect(verifySun('zz', c, keys)).toBeNull();
  });
  it('counts taps, so a copied link dies after one use', () => {
    w.db.run("INSERT INTO phone_tags (uid, station) VALUES ('04DE5F1EACC040', 'CK1')");
    expect(w.engine.stations.checkPhoneTag('04DE5F1EACC040', 61)).toBe('CK1');
    expect(() => w.engine.stations.checkPhoneTag('04DE5F1EACC040', 61)).toThrow('presence_expired');
    expect(w.engine.stations.checkPhoneTag('04DE5F1EACC040', 62)).toBe('CK1');
  });
});

describe('a station and a phone', () => {
  async function connect(over: Partial<{ code: string; secret: string }> = {}) {
    await built.app.listen({ port: 0, host: '127.0.0.1' });
    const port = (built.app.server.address() as AddressInfo).port;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/station`, { headers: { authorization: `Bearer ${over.code ?? 'CK1'}.${over.secret ?? w.secret}` } });
    const inbox: any[] = [];
    ws.on('message', (m) => {
      const d = JSON.parse(String(m));
      inbox.push(d);
      if (d.t === 'cmd') ws.send(JSON.stringify({ t: 'res', id: d.id, ok: true, d: { ok: true } }));
    });
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    const until = async (f: (m: any) => boolean) => {
      for (let i = 0; i < 200; i++) { const m = inbox.find(f); if (m) return m; await new Promise((r) => setTimeout(r, 10)); }
      throw new Error('timed out');
    };
    const req = async (m: string, d: unknown) => { const id = String(Math.random()); ws.send(JSON.stringify({ t: 'req', id, m, d })); return until((x) => x.t === 'res' && x.id === id); };
    return { ws, inbox, until, req };
  }

  it('turns away a wrong key', async () => {
    await expect(connect({ secret: 'nope' })).rejects.toThrow(/401/);
  });

  it('borrows by app, with proof the phone is there', async () => {
    const s = await connect();
    const cfg = await s.until((m) => m.m === 'config');
    const token = tokenFor(w.a.id);
    expect((await call('POST', '/api/rentals', { token, body: { station: 'CK1' } })).json.error).toBe('presence_required');
    const k = qrCodeAt(cfg.d.qrKey, w.clock.t);
    expect((await call('POST', '/api/presence', { body: { station: 'CK2', k } })).json.error).toBe('presence_expired');
    const { presence } = (await call('POST', '/api/presence', { body: { station: 'CK1', k } })).json;
    const got = await call('POST', '/api/rentals', { token, body: { station: 'CK1', modelId: 'storm', presence, client: 'app' } });
    expect(got.json).toMatchObject({ slot: 5, rental: { status: 'reserved', modelId: 'storm', price: DEFAULT_MODELS[1]!.price } });
    expect((await s.until((m) => m.m === 'unlock')).d).toMatchObject({ slot: 5, name: '陳○翰', lower: false });
    s.ws.send(JSON.stringify({ t: 'evt', id: 'e1', m: 'rental.picked_up', at: w.clock.t, d: { rentalId: got.json.rental.id, slot: 5 } }));
    await s.until((m) => m.t === 'ack' && m.id === 'e1');
    expect((await call('GET', `/api/rentals/${got.json.rental.id}`, { token })).json.rental.status).toBe('active');
    // One scan, one umbrella
    expect((await call('POST', '/api/rentals', { token: tokenFor(w.b.id), body: { station: 'CK1', presence } })).json.error).toBe('presence_expired');
    // And nobody else can look at it
    expect((await call('GET', `/api/rentals/${got.json.rental.id}`, { token: tokenFor(w.b.id) })).status).toBe(404);
    s.ws.close();
  });

  it('borrows by card, and binds a card nobody has linked', async () => {
    const s = await connect();
    const known = await s.req('card.tap', { card: w.engine.users.cardHash('04A1B2C3') });
    expect(known.d).toMatchObject({ kind: 'choose', name: '陳○翰' });
    expect((await s.req('rent.start', { session: known.d.session, modelId: 'basic' })).d).toMatchObject({ slot: 1, modelId: 'basic', lower: true });
    expect((await s.req('rent.start', { session: known.d.session, modelId: 'basic' })).ok).toBe(false);
    const fresh = await s.req('card.tap', { card: w.engine.users.cardHash('04FFFFFF') });
    expect(fresh.d.linkUrl).toBe(`${ORIGIN}/link/${fresh.d.linkCode}`);
    expect((await call('POST', '/api/cards/link', { token: tokenFor(w.b.id), body: { code: fresh.d.linkCode } })).status).toBe(200);
    expect((await s.until((m) => m.m === 'card.linked')).d).toMatchObject({ linkCode: fresh.d.linkCode, tap: { kind: 'choose', name: '林○宇' } });
    s.ws.close();
  });

  it('returns with a phone when the card is at home, before or after hanging it up', async () => {
    const s = await connect();
    await s.until((m) => m.m === 'config');
    const token = tokenFor(w.a.id);
    const back = async () => (await call('POST', '/api/returns', { token, body: { station: 'CK1', presence: w.engine.stations.grantPresence('CK1').presence } })).json;
    expect((await call('POST', '/api/returns', { token, body: { station: 'CK1' } })).json.error).toBe('presence_required');
    expect((await back()).error).toBe('not_found');
    w.borrow(w.a.id);
    const id = w.active()!.id;
    expect(await back()).toMatchObject({ slot: null, layer: 'upper', me: { active: { id } } });
    expect((await s.until((m) => m.m === 'await_return')).d).toMatchObject({ rentalId: id, name: '陳○翰' });
    s.ws.send(JSON.stringify({ t: 'evt', id: 'h1', m: 'umbrella.hung', at: w.clock.t, d: { slot: 4, rentalId: id } }));
    expect((await s.until((m) => m.t === 'ack' && m.id === 'h1')).d).toMatchObject({ modelId: 'basic', name: '陳○翰' });
    expect(w.active()).toBeNull();

    w.borrow(w.a.id);
    s.ws.send(JSON.stringify({ t: 'evt', id: 'h2', m: 'umbrella.hung', at: w.clock.t, d: { slot: 8, rentalId: null } }));
    await s.until((m) => m.t === 'ack' && m.id === 'h2');
    expect(await back()).toMatchObject({ slot: 8, receipt: { modelId: 'basic' }, me: { active: null } });
    expect((await s.until((m) => m.m === 'returned')).d).toMatchObject({ slot: 8 });
    s.ws.close();
  });

  it('swaps the slot for one in the lower layer', async () => {
    const s = await connect();
    const known = await s.req('card.tap', { card: w.engine.users.cardHash('04A1B2C3') });
    const { rentalId } = (await s.req('rent.start', { session: known.d.session, modelId: 'basic' })).d;
    expect((await s.req('rent.lower', { rentalId })).d).toMatchObject({ slot: 6, lower: false });
    expect(await s.req('rent.lower', { rentalId })).toMatchObject({ ok: false });
    s.ws.close();
  });

  it('says so when the station is off, and holds nothing', async () => {
    const { presence } = w.engine.stations.grantPresence('CK1');
    expect((await call('POST', '/api/rentals', { token: tokenFor(w.a.id), body: { station: 'CK1', presence } })).json.error).toBe('station_offline');
    expect(w.engine.users.me(w.a.id).active).toBeNull();
  });
});

describe('a whole school behind one address', () => {
  it('lets everyone look when it starts to rain, and still slows one person down', async () => {
    for (let i = 0; i < 400; i++) expect((await call('GET', '/api/status')).status).toBe(200);
    const [a, b] = [tokenFor(w.a.id), tokenFor(w.b.id)];
    for (const u of [w.a, w.b]) w.borrow(u.id);
    const report = (token: string, id = token === a ? w.a.id : w.b.id) => call('POST', `/api/rentals/${w.engine.users.me(id).active!.id}/report`, { token, body: { kind: 'dirty' } });
    for (let i = 0; i < 20; i++) expect((await report(a)).status).toBe(200);
    expect((await report(a)).status).toBe(429);
    expect((await report(b)).status).toBe(200);
  });
  it('slows down trying one PIN on every student', async () => {
    const tries = await Promise.all(Array.from({ length: 70 }, (_, i) => call('POST', '/api/auth/pin', { body: { studentNo: String(11300100 + i), pin: '482913' } })));
    expect(tries.filter((r) => r.status === 429)).toHaveLength(10);
  });
  it('forgets a student who asks', async () => {
    const token = tokenFor(w.a.id);
    expect((await call('DELETE', '/api/me', { token, body: {} })).json).toEqual({ me: null });
    expect((await call('GET', '/api/me', { token })).json).toEqual({ me: null });
  });
});

describe('the office', () => {
  it('is closed to students', async () => {
    const token = tokenFor(w.a.id);
    for (const p of ['overview', 'users', 'racks', 'settings', 'rentals.csv']) expect((await call('GET', `/api/admin/${p}`, { token })).status).toBe(403);
    expect((await call('GET', '/api/admin/overview')).status).toBe(401);
  });
  it('lets staff serve students but not promote themselves', async () => {
    const boss = makeAdmin();
    w.engine.users.setRole(w.b.id, 'staff', null);
    const staff = tokenFor(w.b.id);
    expect((await call('GET', '/api/admin/overview', { token: staff })).status).toBe(200);
    expect((await call('POST', `/api/admin/users/${w.b.id}/role`, { token: staff, body: { role: 'admin' } })).status).toBe(403);
    expect((await call('PATCH', '/api/admin/users/boss', { token: staff, body: { status: 'suspended' } })).status).toBe(403);
    expect((await call('PATCH', '/api/admin/settings', { token: staff, body: { maxDebt: 1 } })).status).toBe(403);
    expect((await call('PATCH', '/api/admin/settings', { token: boss, body: { maxDebt: 50 } })).json.policy).toMatchObject({ maxDebt: 50, dueHour: 17 });
  });
  it('takes payments, and finds out whose umbrella hangs there', async () => {
    const token = makeAdmin();
    w.borrow(w.a.id, 'storm');
    expect((await call('POST', `/api/admin/users/${w.a.id}/payment`, { token, body: { amount: DEFAULT_MODELS[1]!.price, note: '現金' } })).json.owes).toBe(0);
    w.clock.t += 60 * 60_000;
    w.hang(8);
    w.clock.t += 60 * 60_000;
    const racks = (await call('GET', '/api/admin/racks', { token })).json;
    expect(racks.unclaimed).toMatchObject([{ station: 'CK1', slot: 8, still: 1 }]);
    expect(racks.loans).toMatchObject([{ name: '陳柏翰', modelId: 'storm' }]);
    expect((await call('POST', `/api/admin/hangs/${racks.unclaimed[0].id}/match`, { token, body: { rentalId: racks.loans[0].id } })).json).toMatchObject({ minutes: 60, lateFee: 0 });
    expect(w.active()).toBeNull();
    // And from now on the office can see who had it last
    const after = (await call('GET', '/api/admin/racks', { token })).json;
    expect(after.unclaimed).toEqual([]);
    expect(after.slots.find((x: any) => x.station === 'CK1' && x.no === 8)).toMatchObject({ modelId: 'storm', unclaimed: false, last: { studentNo: '11301001' } });
  });
  it('puts out new umbrellas, and takes broken ones in', async () => {
    const token = makeAdmin();
    w.hang(4); w.hang(8);
    expect((await call('POST', '/api/admin/stations/CK1/accept', { token, body: {} })).json).toEqual({ accepted: 2 });
    expect((await call('PUT', '/api/admin/stations/CK1/slots/8/model', { token, body: { modelId: 'storm' } })).status).toBe(200);
    expect(w.slot(8)).toEqual({ state: 'docked', model: 'storm', unclaimed: false });
    expect((await call('POST', '/api/admin/stations/CK1/slots/4/report', { token, body: { kind: 'torn' } })).status).toBe(200);
    const [report] = (await call('GET', '/api/admin/racks', { token })).json.slots.find((x: any) => x.station === 'CK1' && x.no === 4).reports;
    expect((await call('POST', `/api/admin/reports/${report.id}/fixed`, { token, body: {} })).status).toBe(200);
    expect((await call('GET', '/api/status')).json.stations[0].slots[3].state).toBe('docked');
  });
  it('defuses spreadsheet formulas in exports', async () => {
    const token = makeAdmin();
    w.db.run("UPDATE users SET name = '=HYPERLINK(1)' WHERE id = ?", w.a.id);
    w.borrow(w.a.id);
    const res = await built.app.inject({ method: 'GET', url: '/api/admin/rentals.csv', headers: { authorization: `Bearer ${token}` } });
    expect(res.body).toContain("'=HYPERLINK(1)");
  });
});

describe('roster files', () => {
  it('reads a Big5 export with title lines, quotes and a card column', () => {
    // "學號,姓名,班級,座號,卡號" and one student, encoded as Big5
    const big5 = Buffer.from('bec7b8b92ca96da6572caf5aafc52cae79b8b92ca564b8b90a31313330313030312cb3afac66bfab2c3330312c312c303037373730353932330a', 'hex');
    expect(parseRoster(big5)).toEqual({ missing: [], errors: [], rows: [{ studentNo: '11301001', name: '陳柏翰', className: '301', seat: 1, email: null, card: '0077705923' }] });
    const utf8 = Buffer.from('\uFEFF115學年度名單\r\n座號,姓名,學號\r\n3,"王, 小明","=""11501234"""\r\nx,沒學號,\r\n4,重複,11501234\r\n');
    expect(parseRoster(utf8)).toMatchObject({ rows: [{ studentNo: '11501234', name: '王, 小明', seat: 3 }], errors: [{ line: 4, reason: 'student_no' }, { line: 5, reason: 'duplicate' }] });
    expect(parseRoster(Buffer.from('a,b\n1,2'))).toMatchObject({ missing: ['studentNo'] });
  });
});

describe('weather', () => {
  it('finds when the rain starts', () => {
    const now = 1_800_000_000_000;
    const h = [0, 1, 2, 3].map((i) => now / 1000 + i * 3600 - 600);
    expect(parseWeather({ current: { temperature_2m: 17.6, precipitation: 0 }, hourly: { time: h, precipitation_probability: [90, 20, 65, 80] } }, now)).toMatchObject({ tempC: 18, rainNow: false, rainChance: 90, rainAt: h[2]! * 1000 });
    expect(parseWeather({}, now)).toBeNull();
  });
});

describe('the public page', () => {
  it('shows counts, and nothing about people', async () => {
    w.borrow(w.a.id);
    const s = await call('GET', '/api/status');
    expect(s.json.stations[0]).toMatchObject({ code: 'CK1', upper: 4, available: 4, free: 4 });
    expect(JSON.stringify(s.json)).not.toMatch(/陳|11301001|secret|qr/);
  });
});
