import { ApiError, type ErrorCode, type Lang, type PublicStatus, type Transport } from '@ckasa/core';
import { ORIGIN } from '../shared.ts';
import { onDown, start, up } from './port.ts';

// Stands in for apps/web/src/platform.ts: the server is the page around this frame, and there is no address bar.

let n = 0;
const waiting = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
onDown((m) => {
  if (m.t !== 'res') return;
  const w = waiting.get(m.id);
  waiting.delete(m.id);
  const err = m.data as { error?: ErrorCode; detail?: unknown } | null;
  if (m.ok) w?.resolve(m.data);
  else w?.reject(new ApiError(err?.error ?? 'internal', m.status, err?.detail));
});
export const http: Transport = async (method, path, body) => {
  const data = body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : body;
  return new Promise((resolve, reject) => {
    const id = ++n;
    waiting.set(id, { resolve, reject });
    up({ t: 'req', id, method, path, body: data });
  });
};

export function stream(onStatus: (s: PublicStatus) => void): () => void {
  const off = onDown((m) => { if (m.t === 'status') onStatus(m.status); });
  up({ t: 'hello' });
  return off;
}

let at = new URL(start.get('at') ?? '/', ORIGIN);
const moved = new Set<() => void>();
export const nav = {
  path: () => at.pathname,
  query: () => at.searchParams,
  href: () => at.href,
  origin: () => ORIGIN,
  go(path: string): void {
    at = new URL(path, ORIGIN);
    moved.forEach((l) => l());
    scrollTo(0, 0);
    up({ t: 'path', path: at.pathname });
  },
  tidy: () => { at = new URL(at.pathname, ORIGIN); },
  listen(fn: () => void): () => void {
    moved.add(fn);
    return () => moved.delete(fn);
  },
};
onDown((m) => { if (m.t === 'go') nav.go(m.path); });

export const savedLang = {
  get: (): Lang => (start.get('lang') === 'en' ? 'en' : 'zh'),
  set: (): void => {},
  listen: (fn: (l: Lang) => void): (() => void) => onDown((m) => { if (m.t === 'look') fn(m.lang); }),
};

// Files can't be saved out of this page, and a plain link would leave it
addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a[href^="/api"], a[href^="/auth"]');
  if (!a) return;
  e.preventDefault();
  up({ t: 'blocked' });
}, true);
