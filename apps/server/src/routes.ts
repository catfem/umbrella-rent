import { AppError, REPORT_KINDS } from '@ckasa/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Config } from './config.ts';
import { rentalView, type Engine } from './engine/engine.ts';
import type { UserRow } from './engine/users.ts';
import type { RentalRow } from './engine/views.ts';
import type { Gateway } from './gateway.ts';

export interface MemberDeps {
  engine: Engine;
  gateway: Gateway;
  config: Pick<Config, 'DEMO' | 'SCHOOL_NAME' | 'SCHOOL_EMAIL_DOMAIN'>;
  /** Which outside sign-ins are set up */
  providers: { has(name: string): boolean };
  /** Opens a session: a cookie for the web, a token for the app */
  signIn(reply: FastifyReply, user: UserRow, kind: 'web' | 'app'): unknown;
  /** Checks what an NTAG 424 sticker said. Null when it is not ours. */
  readTap(e: string, c: string): { uid: string; counter: number } | null;
}

/**
 * Signed in, everyone has their own allowance. Before that all we see is an address, and the whole
 * school shares one: it has to fit every phone on campus the moment it starts to rain.
 */
const limit = (each: number, address: number) => ({ config: { rateLimit: { max: (req: FastifyRequest) => (req.user ? each : address), timeWindow: '1 minute' } } });
export const strict = limit(20, 600);
/** Passwords. Five wrong ones lock a student number, so this only slows down trying one on everybody. */
const guessable = limit(20, 60);
export const Client = z.enum(['web', 'app']).default('web');

export function requireUser(req: FastifyRequest): UserRow {
  if (!req.user) throw new AppError('unauthorized', 401);
  return req.user;
}

/** Everything a student can ask for. Knows nothing of cookies, files or Node, so the in-browser demo runs it too. */
export function memberRoutes(app: FastifyInstance, { engine, gateway, config, providers, signIn, readTap }: MemberDeps): void {
  const { users, rentals, stations, ctx } = engine;

  app.get('/api/status', async () => engine.status(config.SCHOOL_NAME));

  // --- signing in ---

  app.get('/api/auth/options', async () => ({ google: providers.has('google'), tpsso: providers.has('tpsso'), demo: config.DEMO, emailDomain: config.SCHOOL_EMAIL_DOMAIN }));

  app.post('/api/auth/pin', guessable, async (req, reply) => {
    const b = z.object({ studentNo: z.string().max(20), pin: z.string().max(12), client: Client }).parse(req.body);
    const u = users.checkPin(b.studentNo, b.pin);
    if (u.status === 'left') throw new AppError('suspended', 403);
    return signIn(reply, u, b.client);
  });

  app.post('/api/auth/activate', guessable, async (req, reply) => {
    const b = z.object({ studentNo: z.string().max(20), code: z.string().max(12), pin: z.string().max(12), client: Client }).parse(req.body);
    return signIn(reply, users.activate(b.studentNo, b.code, b.pin), b.client);
  });

  app.post('/api/auth/demo', strict, async (req, reply) => {
    if (!config.DEMO) throw new AppError('not_found', 404);
    const b = z.object({ who: z.enum(['student', 'admin']), client: Client }).parse(req.body);
    const u = ctx.db.get<UserRow>('SELECT * FROM users WHERE role = ? ORDER BY rowid LIMIT 1', b.who);
    if (!u) throw new AppError('not_found', 404);
    return signIn(reply, u, b.client);
  });

  // --- me ---

  app.get('/api/me', async (req) => ({ me: req.user ? users.me(req.user.id) : null }));

  app.delete('/api/me', strict, async (req) => {
    users.erase(requireUser(req).id);
    return { me: null };
  });

  app.patch('/api/me', async (req) => {
    const u = requireUser(req);
    const b = z.object({ lang: z.enum(['zh', 'en']).optional(), low: z.boolean().optional() }).parse(req.body);
    ctx.db.run('UPDATE users SET lang = COALESCE(?, lang), low = COALESCE(?, low) WHERE id = ?', b.lang ?? null, b.low === undefined ? null : b.low ? 1 : 0, u.id);
    return { me: users.me(u.id) };
  });

  app.post('/api/me/student-no', strict, async (req) => {
    const u = requireUser(req);
    users.claimStudentNo(u.id, z.object({ studentNo: z.string().max(20) }).parse(req.body).studentNo);
    return { me: users.me(u.id) };
  });

  app.post('/api/me/pin', strict, async (req) => {
    const u = requireUser(req);
    users.setPin(u.id, z.object({ pin: z.string().max(12) }).parse(req.body).pin);
    return { me: users.me(u.id) };
  });

  app.delete('/api/me/cards', async (req) => {
    const u = requireUser(req);
    users.unlinkCards(u.id, u.id);
    return { me: users.me(u.id) };
  });

  app.post('/api/me/push', async (req) => {
    const u = requireUser(req);
    const { token } = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[[\w-]+\]$/) }).parse(req.body);
    ctx.db.run('INSERT INTO push_tokens (token, user_id, at) VALUES (?, ?, ?) ON CONFLICT(token) DO UPDATE SET user_id = excluded.user_id, at = excluded.at', token, u.id, ctx.now());
    return { ok: true };
  });

  app.delete('/api/me/push', async (req) => {
    const u = requireUser(req);
    const { token } = z.object({ token: z.string().max(200) }).parse(req.body);
    ctx.db.run('DELETE FROM push_tokens WHERE token = ? AND user_id = ?', token, u.id);
    return { ok: true };
  });

  app.get('/api/me/history', async (req) => {
    const u = requireUser(req);
    const rows = ctx.db.all<RentalRow>("SELECT * FROM rentals WHERE user_id = ? AND status != 'cancelled' ORDER BY created_at DESC LIMIT 100", u.id);
    const ledger = ctx.db.all('SELECT id, kind, amount, note, at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 100', u.id);
    return { rentals: rows.map((r) => rentalView(ctx, r)), ledger };
  });

  // --- borrowing and returning with a phone ---

  /** Trade the QR code or the phone tap for a pass that lasts long enough to sign in and choose. */
  app.post('/api/presence', strict, async (req) => {
    const b = z.union([
      z.object({ station: z.string().max(8), k: z.string().max(20) }),
      z.object({ e: z.string().length(32), c: z.string().length(16) }),
    ]).parse(req.body);
    let code: string;
    if ('k' in b) {
      if (!stations.checkQr(b.station, b.k)) throw new AppError('presence_expired', 410);
      code = b.station;
    } else {
      const tap = readTap(b.e, b.c);
      if (!tap) throw new AppError('presence_required', 403);
      code = stations.checkPhoneTag(tap.uid, tap.counter);
    }
    return { station: code, ...stations.grantPresence(code) };
  });

  app.get('/api/stations/:code/options', async (req) => {
    const u = requireUser(req);
    const { code } = z.object({ code: z.string().max(8) }).parse(req.params);
    return { options: rentals.options(u, code), online: gateway.isOnline(code) };
  });

  app.post('/api/rentals', strict, async (req) => {
    const u = requireUser(req);
    const b = z.object({ station: z.string().max(8), modelId: z.string().max(20).nullable().default(null), presence: z.string().max(100).optional(), client: Client }).parse(req.body);
    const pass = stations.usePresence(b.presence, b.station);
    if (!gateway.isOnline(b.station)) throw new AppError('station_offline', 503);
    const order = rentals.reserve(u.id, b.station, b.modelId, b.client);
    await gateway.unlock(order, b.station);
    pass.spend();
    return { rental: users.me(u.id).active, slot: order.slot, pickupSeconds: ctx.policy().pickupSeconds };
  });

  /** At the station with an umbrella, and no card at hand. */
  app.post('/api/returns', strict, async (req) => {
    const u = requireUser(req);
    const b = z.object({ station: z.string().max(8), presence: z.string().max(100).optional() }).parse(req.body);
    const pass = stations.usePresence(b.presence, b.station);
    if (!gateway.isOnline(b.station)) throw new AppError('station_offline', 503);
    const done = rentals.giveBack(u, b.station);
    if ('receipt' in done) {
      pass.spend();
      gateway.command(b.station, 'returned', done).catch(() => {});
      return { slot: done.slot, receipt: done.receipt, layer: null, me: users.me(u.id) };
    }
    await gateway.command(b.station, 'await_return', done);
    return { slot: null, receipt: null, layer: done.layer, me: users.me(u.id) };
  });

  const ownRental = (req: FastifyRequest): RentalRow => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().max(40) }).parse(req.params);
    const r = ctx.db.get<RentalRow>('SELECT * FROM rentals WHERE id = ? AND user_id = ?', id, u.id);
    if (!r) throw new AppError('not_found', 404);
    return r;
  };

  app.get('/api/rentals/:id', async (req) => ({ rental: rentalView(ctx, ownRental(req)) }));

  app.post('/api/rentals/:id/lost', async (req) => {
    const r = ownRental(req);
    rentals.declareLost(r.id, r.user_id);
    return { me: users.me(r.user_id) };
  });

  app.post('/api/rentals/:id/forgot', strict, async (req) => {
    const r = ownRental(req);
    rentals.forgot(r.user_id, r.id, z.object({ station: z.string().max(8) }).parse(req.body).station);
    return { me: users.me(r.user_id) };
  });

  app.post('/api/rentals/:id/report', strict, async (req) => {
    const r = ownRental(req);
    const b = z.object({ kind: z.enum(REPORT_KINDS), note: z.string().max(500).default('') }).parse(req.body);
    rentals.reportLoan(r.id, r.user_id, b.kind, b.note);
    return { ok: true };
  });

  app.post('/api/cards/link', strict, async (req) => {
    const u = requireUser(req);
    if (users.me(u.id).needsStudentNo) throw new AppError('student_no_mismatch', 403);
    const { code } = z.object({ code: z.string().max(20) }).parse(req.body);
    const { station, card } = users.finishCardLink(u.id, code);
    gateway.cardLinked(station, code.trim().toUpperCase(), card);
    return { me: users.me(u.id) };
  });
}
