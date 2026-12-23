import { ApiError, type ErrorCode, type Lang, type PublicStatus, type Transport } from '@ckasa/core';

// What the web app needs from a browser tab: the server, the address bar and a remembered language.
// The in-browser demo has none of the three, so it swaps this one file.

export const http: Transport = async (method, path, body) => {
  let res: Response;
  const raw = body instanceof Blob;
  try {
    res = await fetch(path, {
      method, credentials: 'same-origin',
      ...(body === undefined ? {} : raw ? { headers: { 'content-type': 'application/octet-stream' }, body } : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('network');
  }
  const json = (await res.json().catch(() => null)) as { error?: ErrorCode; detail?: unknown } | null;
  if (!res.ok) throw new ApiError(json?.error ?? 'internal', res.status, json?.detail);
  return json;
};

/** Pushed by the server on every change. Returns a way to stop. */
export function stream(onStatus: (s: PublicStatus) => void, onDrop: () => void): () => void {
  const es = new EventSource('/api/stream');
  es.onmessage = (e) => onStatus(JSON.parse(String(e.data)) as PublicStatus);
  es.onerror = onDrop;
  return () => es.close();
}

const moved = new Set<() => void>();
export const nav = {
  path: () => location.pathname,
  query: () => new URLSearchParams(location.search),
  href: () => location.href,
  origin: () => location.origin,
  go(path: string, replace = false): void {
    if (replace) history.replaceState(null, '', path);
    else history.pushState(null, '', path);
    moved.forEach((l) => l());
    scrollTo(0, 0);
  },
  /** Takes a one-time code out of the address bar, so it isn't shared by accident */
  tidy: () => history.replaceState(null, '', location.pathname),
  listen(fn: () => void): () => void {
    moved.add(fn);
    addEventListener('popstate', fn);
    return () => {
      moved.delete(fn);
      removeEventListener('popstate', fn);
    };
  },
};

const isLang = (l: unknown): l is Lang => l === 'zh' || l === 'en';
export const savedLang = {
  get(): Lang {
    try {
      const l = localStorage.getItem('lang');
      if (isLang(l)) return l;
    } catch { /* private window */ }
    return navigator.language.startsWith('en') ? 'en' : 'zh';
  },
  set(l: Lang): void {
    try {
      localStorage.setItem('lang', l);
    } catch { /* private window */ }
  },
  /** Changed in another tab */
  listen(fn: (l: Lang) => void): () => void {
    const on = (e: StorageEvent) => { if (e.key === 'lang' && isLang(e.newValue)) fn(e.newValue); };
    addEventListener('storage', on);
    return () => removeEventListener('storage', on);
  },
};
