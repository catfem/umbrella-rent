import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import { AppError, REPORT_KINDS } from '@ckasa/core';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import { adminRoutes } from './admin.ts';
import { pkce, providers, type Provider } from './auth/providers.ts';
import type { Config } from './config.ts';
import { rentalView, type Engine } from './engine/engine.ts';
import type { UserRow } from './engine/users.ts';
import type { RentalRow } from './engine/views.ts';
import { Gateway } from './gateway.ts';
import { verifySun } from './sun.ts';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow | null;
  }
}

const COOKIE = 'ckasa';
const OAUTH_COOKIE = 'ckasa_oauth';

export interface AppDeps {
  engine: Engine;
  config: Config;
  webDir?: string;
  /** Tests swap in a fake identity provider */
  providers?: Map<string, Provider>;
}

export function requireUser(req: FastifyRequest): UserRow {
  if (!req.user) throw new AppError('unauthorized', 401);
  return req.user;
}

export async function buildApp({ engine, config, webDir, providers: injected }: AppDeps): Promise<{ app: FastifyInstance; gateway: Gateway }> {
  const app = Fastify({ trustProxy: config.TRUST_PROXY, bodyLimit: 2 * 1024 * 1024, forceCloseConnections: true });
  const gateway = new Gateway(engine);
  const auth = injected ?? providers(config);
  const { users, rentals, stations, ctx } = engine;
  const origin = new URL(config.PUBLIC_URL).origin;

  await app.register(cookie);
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute', allowList: (req) => !req.url.startsWith('/api') && !req.url.startsWith('/auth') });
  await app.register(websocket, { options: { maxPayload: 64 * 1024 } });

  app.setErrorHandler((err: unknown, req, reply) => {
    if (err instanceof AppError) return reply.status(err.status).send({ error: err.code, detail: err.detail });
    if (err instanceof z.ZodError) return reply.status(400).send({ error: 'bad_request', detail: err.issues.map((i) => i.path.join('.')) });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) return reply.status(429).send({ error: 'rate_limited' });
    if (status < 500) return reply.status(status).send({ error: 'bad_request' });
    console.error(req.method, req.url.split('?')[0], err);
    return reply.status(500).send({ error: 'internal' });
  });

  app.addHook('onRequest', async (_req, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'same-origin');
    reply.header('x-frame-options', 'DENY');
    reply.header('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if (config.secure) reply.header('strict-transport-security', 'max-age=31536000');
  });

  app.decorateRequest('user', null);
  app.addHook('preHandler', async (req) => {
    const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
    const token = bearer ?? req.cookies[COOKIE];
    if (!token || req.url.startsWith('/station')) return;
    // A cookie rides along on requests other sites trigger, so those must come from our own pages
    if (!bearer && req.method !== 'GET' && req.method !== 'HEAD' && req.headers.origin !== origin) throw new AppError('forbidden', 403);
    req.user = users.bySession(token) ?? null;
  });

  const signIn = (reply: FastifyReply, user: UserRow, kind: 'web' | 'app') => {
    if (user.email && config.adminEmails.has(user.email) && user.role !== 'admin') users.setRole(user.id, 'admin', null);
    const s = users.openSession(user.id, kind);
    if (kind === 'app') return { token: s.token, me: users.me(user.id) };
    reply.setCookie(COOKIE, s.token, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.secure, expires: new Date(s.expiresAt) });
    return { me: users.me(user.id) };
  };

  // --- public ---

  app.get('/healthz', async () => {
    ctx.db.get('SELECT 1');
    return { ok: true, stations: engine.status('').stations.map((s) => ({ code: s.code, online: s.online })) };
  });

  app.get('/api/status', async () => engine.status(config.SCHOOL_NAME));

  const streams = new Set<ServerResponse>();
  let pushTimer: ReturnType<typeof setTimeout> | null = null;
  const offEvents = ctx.on((e) => {
    if ((e.type !== 'station' && e.type !== 'catalog') || streams.size === 0 || pushTimer) return;
    pushTimer = setTimeout(() => {
      pushTimer = null;
      const line = `data: ${JSON.stringify(engine.status(config.SCHOOL_NAME))}\n\n`;
      for (const s of streams) s.write(line);
    }, 150);
  });
  const heartbeat = setInterval(() => {
    for (const s of streams) s.write(': hi\n\n');
  }, 20_000);

  app.get('/api/stream', (req, reply) => {
    if (streams.size >= 2000) throw new AppError('rate_limited', 503);
    reply.hijack();
    reply.raw.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    reply.raw.write(`retry: 3000\ndata: ${JSON.stringify(engine.status(config.SCHOOL_NAME))}\n\n`);
    streams.add(reply.raw);
    req.raw.on('close', () => streams.delete(reply.raw));
  });

  app.get('/api/umbrellas/:label', async (req) => {
    const { label } = z.object({ label: z.string().max(12) }).parse(req.params);
    const u = ctx.db.get<{ label: string; modelId: string }>('SELECT label, model_id AS modelId FROM umbrellas WHERE label = ?', label);
    // Says nothing about who has it or where it is
    if (!u) throw new AppError('umbrella_unknown', 404);
    return u;
  });

  // --- signing in ---

  app.get('/api/auth/options', async () => ({ google: auth.has('google'), tpsso: auth.has('tpsso'), demo: config.DEMO, emailDomain: config.SCHOOL_EMAIL_DOMAIN }));

  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };
  const Client = z.enum(['web', 'app']).default('web');

  app.post('/api/auth/pin', strict, async (req, reply) => {
    const b = z.object({ studentNo: z.string().max(20), pin: z.string().max(12), client: Client }).parse(req.body);
    const u = users.checkPin(b.studentNo, b.pin);
    if (u.status === 'left') throw new AppError('suspended', 403);
    return signIn(reply, u, b.client);
  });

  app.post('/api/auth/activate', strict, async (req, reply) => {
    const b = z.object({ studentNo: z.string().max(20), code: z.string().max(12), pin: z.string().max(12), client: Client }).parse(req.body);
    return signIn(reply, users.activate(b.studentNo, b.code, b.pin), b.client);
  });

  app.post('/api/auth/demo', strict, async (req, reply) => {
    if (!config.DEMO) throw new AppError('not_found', 404);
    const b = z.object({ who: z.enum(['student', 'admin']), client: Client }).parse(req.body);
    const u = ctx.db.get<UserRow>('SELECT * FROM users WHERE role = ? ORDER BY created_at, id LIMIT 1', b.who);
    if (!u) throw new AppError('not_found', 404);
    return signIn(reply, u, b.client);
  });

  app.get('/auth/:provider/start', strict, async (req, reply) => {
    const { provider } = z.object({ provider: z.string() }).parse(req.params);
    const q = z.object({ next: z.string().max(300).default('/me'), platform: Client, challenge: z.string().regex(/^[0-9a-f]{64}$/).optional() }).parse(req.query);
    const p = auth.get(provider);
    if (!p || (q.platform === 'app' && !q.challenge)) throw new AppError('provider_unavailable', 404);
    const state = randomBytes(24).toString('base64url');
    const { verifier, challenge } = pkce();
    // Only ever a path on this site
    const next = /^\/(?![/\\])/.test(q.next) ? q.next : '/me';
    ctx.db.run("INSERT INTO codes (hash, kind, data, expires_at) VALUES (?, 'oauth', ?, ?)", createHash('sha256').update(state).digest('hex'),
      JSON.stringify({ provider, verifier, next, platform: q.platform, appChallenge: q.challenge }), ctx.now() + 10 * 60_000);
    reply.setCookie(OAUTH_COOKIE, state, { path: '/auth', httpOnly: true, sameSite: 'lax', secure: config.secure, maxAge: 600 });
    return reply.redirect(p.authorizeUrl(state, challenge, `${ctx.publicUrl}/auth/${provider}/callback`));
  });

  app.get('/auth/:provider/callback', strict, async (req, reply) => {
    const { provider } = z.object({ provider: z.string() }).parse(req.params);
    const q = z.object({ code: z.string().max(4000).optional(), state: z.string().max(200).optional(), error: z.string().max(200).optional() }).parse(req.query);
    const fail = (code: string) => reply.redirect(`/login?error=${encodeURIComponent(code)}`);
    // The state must be ours, unused, and started in this very browser
    if (!q.state || req.cookies[OAUTH_COOKIE] !== q.state) return fail('link_expired');
    reply.clearCookie(OAUTH_COOKIE, { path: '/auth' });
    const key = createHash('sha256').update(q.state).digest('hex');
    const row = ctx.db.get<{ data: string; expires_at: number }>("SELECT data, expires_at FROM codes WHERE hash = ? AND kind = 'oauth'", key);
    ctx.db.run('DELETE FROM codes WHERE hash = ?', key);
    if (!row || row.expires_at < ctx.now()) return fail('link_expired');
    const st = JSON.parse(row.data) as { provider: string; verifier: string; next: string; platform: 'web' | 'app'; appChallenge?: string };
    const p = auth.get(provider);
    if (!p || st.provider !== provider || q.error || !q.code) return fail('provider_unavailable');
    try {
      const user = users.signIn(await p.finish(q.code, st.verifier, `${ctx.publicUrl}/auth/${provider}/callback`));
      if (st.platform === 'app') return reply.redirect(`${config.APP_SCHEME}://auth?code=${users.issueHandoff(user.id, st.appChallenge!)}`);
      signIn(reply, user, 'web');
      return reply.redirect(st.next);
    } catch (e) {
      if (!(e instanceof AppError)) console.error('sign-in failed', provider, e);
      const code = e instanceof AppError ? e.code : 'internal';
      return st.platform === 'app' ? reply.redirect(`${config.APP_SCHEME}://auth?error=${code}`) : fail(code);
    }
  });

  app.post('/api/auth/handoff', strict, async (req, reply) => {
    const b = z.object({ code: z.string().max(100), verifier: z.string().min(32).max(200) }).parse(req.body);
    return signIn(reply, users.get(users.redeemHandoff(b.code, b.verifier)), 'app');
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.headers.authorization?.slice(7) ?? req.cookies[COOKIE];
    if (token) users.closeSession(token);
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  // --- me ---

  app.get('/api/me', async (req) => ({ me: req.user ? users.me(req.user.id) : null }));

  app.patch('/api/me', async (req) => {
    const u = requireUser(req);
    const b = z.object({ lang: z.enum(['zh', 'en']) }).parse(req.body);
    ctx.db.run('UPDATE users SET lang = ? WHERE id = ?', b.lang, u.id);
    return { ok: true };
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
    const rows = ctx.db.all<RentalRow & { label: string }>(
      "SELECT r.*, u.label FROM rentals r JOIN umbrellas u ON u.id = r.umbrella_id WHERE r.user_id = ? AND r.status != 'cancelled' ORDER BY r.created_at DESC LIMIT 100", u.id);
    const ledger = ctx.db.all('SELECT l.id, l.kind, l.amount, l.note, l.at, u.label AS umbrella FROM ledger l LEFT JOIN rentals r ON r.id = l.rental_id LEFT JOIN umbrellas u ON u.id = r.umbrella_id WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 100', u.id);
    return { rentals: rows.map((r) => rentalView(ctx, r)), ledger };
  });

  // --- borrowing from a phone ---

  /** Trade the QR code or the phone tap for a pass that lasts long enough to sign in and choose. */
  app.post('/api/presence', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => {
    const b = z.union([
      z.object({ station: z.string().max(8), k: z.string().max(20) }),
      z.object({ e: z.string().length(32), c: z.string().length(16) }),
    ]).parse(req.body);
    let code: string;
    if ('k' in b) {
      if (!stations.checkQr(b.station, b.k)) throw new AppError('presence_expired', 410);
      code = b.station;
    } else {
      if (!config.NTAG424_META_KEY || !config.NTAG424_FILE_KEY) throw new AppError('presence_required', 403);
      const tap = verifySun(b.e, b.c, { meta: config.NTAG424_META_KEY, file: config.NTAG424_FILE_KEY });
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

  const ownRental = (req: FastifyRequest): RentalRow & { label: string } => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().max(40) }).parse(req.params);
    const r = ctx.db.get<RentalRow & { label: string }>('SELECT r.*, u.label FROM rentals r JOIN umbrellas u ON u.id = r.umbrella_id WHERE r.id = ? AND r.user_id = ?', id, u.id);
    if (!r) throw new AppError('not_found', 404);
    return r;
  };

  app.get('/api/rentals/:id', async (req) => ({ rental: rentalView(ctx, ownRental(req)) }));

  app.post('/api/rentals/:id/lost', async (req) => {
    const r = ownRental(req);
    rentals.declareLost(r.id, r.user_id);
    return { me: users.me(r.user_id) };
  });

  const ReportBody = z.object({ kind: z.enum(REPORT_KINDS), note: z.string().max(500).default('') });

  app.post('/api/umbrellas/:label/report', strict, async (req) => {
    const u = requireUser(req);
    const { label } = z.object({ label: z.string().max(12) }).parse(req.params);
    const b = ReportBody.parse(req.body);
    const umb = ctx.db.get<{ id: string }>('SELECT id FROM umbrellas WHERE label = ?', label);
    if (!umb) throw new AppError('umbrella_unknown', 404);
    rentals.report(umb.id, u.id, b.kind, b.note);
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

  await app.register((scope) => adminRoutes(scope, engine, gateway), { prefix: '/api/admin' });

  // --- stations ---

  app.get('/station', { websocket: true, preValidation: async (req: FastifyRequest) => {
    const [code, secret] = (req.headers.authorization ?? '').replace(/^Bearer /, '').split('.');
    if (!code || !secret || !stations.authenticate(code, secret)) throw new AppError('unauthorized', 401);
  } }, (socket, req) => {
    const code = req.headers.authorization!.replace(/^Bearer /, '').split('.')[0]!;
    const link = gateway.attach(code, socket);
    socket.on('message', (raw: Buffer) => link.message(raw.toString()));
    socket.on('close', () => link.closed());
    socket.on('error', () => link.closed());
  });

  // --- links that open the phone app ---

  app.get('/.well-known/apple-app-site-association', async (_req, reply) => {
    if (!config.IOS_APP_ID) throw new AppError('not_found', 404);
    return reply.type('application/json').send({ applinks: { details: [{ appIDs: [config.IOS_APP_ID], components: [{ '/': '/s/*' }, { '/': '/link/*' }, { '/': '/u/*' }] }] } });
  });
  app.get('/.well-known/assetlinks.json', async () => {
    if (!config.ANDROID_CERT_SHA256) throw new AppError('not_found', 404);
    return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: config.ANDROID_PACKAGE, sha256_cert_fingerprints: [config.ANDROID_CERT_SHA256] } }];
  });

  // --- the web app ---

  if (webDir && existsSync(webDir)) {
    await app.register(fastifyStatic, {
      root: webDir, wildcard: false,
      setHeaders: (res, path) => res.header('cache-control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'),
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.method !== 'GET' || /^\/(api|auth|station)\b/.test(req.url)) return reply.status(404).send({ error: 'not_found' });
      return reply.type('text/html').header('cache-control', 'no-cache').sendFile('index.html');
    });
  } else {
    app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: 'not_found' }));
  }

  app.addHook('onClose', async () => {
    clearInterval(heartbeat);
    if (pushTimer) clearTimeout(pushTimer);
    offEvents();
    for (const s of streams) s.end();
    gateway.close();
  });

  return { app, gateway };
}
