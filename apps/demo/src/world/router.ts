import { AppError } from '@ckasa/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { UserRow } from '../../../server/src/engine/users.ts';

type Hook = (req: Request, reply: Reply) => unknown;
interface Request {
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  user: UserRow | null;
}
class Reply {
  /** Token of the session a sign-in just opened */
  session: string | null = null;
  type() { return this; }
  header() { return this; }
  status() { return this; }
  send(v: unknown) { return v; }
}
export type { Reply };

export interface Answer {
  ok: boolean;
  status: number;
  data: unknown;
  session: string | null;
}

/** Just enough of Fastify to run the server's own route files inside the page. */
export class Router {
  private routes: { method: string; parts: string[]; hooks: Hook[]; run: Hook }[] = [];

  scope(prefix = ''): FastifyInstance {
    const shared: Hook[] = [];
    const add = (method: string) => (path: string, a: { preHandler?: Hook } | Hook, b?: Hook) => {
      const own = typeof a === 'function' ? [] : a.preHandler ? [a.preHandler] : [];
      this.routes.push({ method, parts: (prefix + path).split('/'), hooks: [...shared, ...own], run: (typeof a === 'function' ? a : b)! });
    };
    return {
      get: add('GET'), post: add('POST'), put: add('PUT'), patch: add('PATCH'), delete: add('DELETE'),
      addHook: (_name: string, h: Hook) => shared.push(h),
      addContentTypeParser: () => {},
    } as unknown as FastifyInstance;
  }

  async handle(method: string, url: string, body: unknown, user: UserRow | null): Promise<Answer> {
    const [path = '', query = ''] = url.split('?');
    const at = path.split('/');
    const reply = new Reply();
    const answer = (status: number, data: unknown): Answer => ({ ok: status < 400, status, data, session: reply.session });
    try {
      for (const r of this.routes) {
        if (r.method !== method || r.parts.length !== at.length || !r.parts.every((p, i) => p[0] === ':' || p === at[i])) continue;
        const params = Object.fromEntries(r.parts.flatMap((p, i) => (p[0] === ':' ? [[p.slice(1), decodeURIComponent(at[i]!)]] : [])));
        const req: Request = { params, query: Object.fromEntries(new URLSearchParams(query)), body, user };
        for (const h of r.hooks) await h(req, reply);
        // Through JSON and back, so the page gets exactly what it would over the network
        return answer(200, JSON.parse(JSON.stringify((await r.run(req, reply)) ?? null)));
      }
      throw new AppError('not_found', 404);
    } catch (e) {
      if (e instanceof AppError) return answer(e.status, { error: e.code, detail: e.detail });
      if (e instanceof z.ZodError) return answer(400, { error: 'bad_request', detail: e.issues.map((i) => i.path.join('.')) });
      console.error(method, path, e);
      return answer(500, { error: 'internal' });
    }
  }
}
