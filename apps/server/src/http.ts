import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import { AppError } from '@ckasa/core';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import { adminRoutes } from './admin.ts';
import { pkce, providers, type Provider } from './auth/providers.ts';
import type { Config } from './config.ts';
import type { Engine } from './engine/engine.ts';
import type { UserRow } from './engine/users.ts';
import { Gateway } from './gateway.ts';
import { HeadHub } from './head/session.ts';
import { Client, memberRoutes, strict } from './routes.ts';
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

export async function buildApp({ engine, config, webDir, providers: injected }: AppDeps): Promise<{ app: FastifyInstance; gateway: Gateway; heads: HeadHub }> {
  const app = Fastify({ trustProxy: config.TRUST_PROXY, bodyLimit: 2 * 1024 * 1024, forceCloseConnections: true });
  const gateway = new Gateway(engine);
  const heads = new HeadHub(engine, gateway);
  const auth = injected ?? providers(config);
  const { users, stations, ctx } = engine;
  const origin = new URL(config.PUBLIC_URL).origin;

  await app.register(cookie);
  // After the session is known, so that people are counted one by one and not by the school's shared address
  await app.register(rateLimit, {
    hook: 'preHandler', timeWindow: '1 minute', cache: 20_000,
    max: (req) => (req.user ? 300 : 12_000), keyGenerator: (req) => req.user?.id ?? req.ip,
    allowList: (req) => !/^\/(api|auth|station|head)\b/.test(req.url),
  });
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
    if (!token || /^\/(station|head)\b/.test(req.url)) return;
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

  // --- signing in ---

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

  const { NTAG424_META_KEY: meta, NTAG424_FILE_KEY: file } = config;
  memberRoutes(app, { engine, gateway, config, providers: auth, signIn, readTap: (e, c) => (meta && file ? verifySun(e, c, { meta, file }) : null) });
  await app.register((scope) => adminRoutes(scope, engine, gateway, heads), { prefix: '/api/admin' });

  // --- stations ---

  const stationOnly = { websocket: true as const, config: { rateLimit: { hook: 'onRequest' as const, max: 120, keyGenerator: (req: FastifyRequest) => req.ip } }, preValidation: async (req: FastifyRequest) => {
    const [code, secret] = (req.headers.authorization ?? '').replace(/^Bearer /, '').split('.');
    if (!code || !secret || !stations.authenticate(code, secret)) throw new AppError('unauthorized', 401);
  } };

  // The small screen: its station runs in here, see head/session.ts
  app.get('/head', stationOnly, (socket, req) => {
    const code = req.headers.authorization!.replace(/^Bearer /, '').split('.')[0]!;
    const early: Buffer[] = [];
    let link: Awaited<ReturnType<HeadHub['attach']>> | null = null;
    let alive = true;
    // A head that lost power says nothing. Ask now and then, and hang up if it stays silent.
    const beat = setInterval(() => {
      if (!alive) return socket.terminate();
      alive = false;
      socket.ping();
    }, 12_000);
    const closed = () => {
      clearInterval(beat);
      link?.closed();
    };
    socket.on('pong', () => { alive = true; });
    socket.on('message', (raw: Buffer) => {
      alive = true;
      if (link) link.message(raw);
      else early.push(raw);
    });
    socket.on('close', closed);
    socket.on('error', closed);
    heads.attach(code, socket).then((l) => {
      link = l;
      if (socket.readyState !== socket.OPEN) return l.closed();
      for (const raw of early.splice(0)) l.message(raw);
    }, (e: unknown) => {
      console.error('head failed', code, e);
      socket.close(1011);
    });
  });

  app.get('/station', stationOnly, (socket, req) => {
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
      if (req.method !== 'GET' || /^\/(api|auth|station|head|assets)\b/.test(req.url)) return reply.status(404).send({ error: 'not_found' });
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
    heads.close();
    gateway.close();
  });

  return { app, gateway, heads };
}
