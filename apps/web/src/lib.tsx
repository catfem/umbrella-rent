import { createContext, useCallback, useContext, useEffect, useRef, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { ApiError, createApi, errorText, type ErrorCode, type Me, type PublicStatus, type Transport } from '@ckasa/core';
import { Icon, useLang } from '@ckasa/ui';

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
export const api = createApi(http, 'web');

// --- a router small enough to read ---

const listeners = new Set<() => void>();
export function go(path: string, replace = false): void {
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  listeners.forEach((l) => l());
  scrollTo(0, 0);
}
export function usePath(): string {
  const [p, set] = useState(location.pathname);
  useEffect(() => {
    const on = () => set(location.pathname);
    listeners.add(on);
    addEventListener('popstate', on);
    return () => {
      listeners.delete(on);
      removeEventListener('popstate', on);
    };
  }, []);
  return p;
}
export function A({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={href} {...rest} onClick={(e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(href);
  }} />;
}

// --- who is signed in ---

export interface Session {
  /** undefined while we are finding out */
  me: Me | null | undefined;
  setMe(me: Me | null): void;
  refresh(): Promise<void>;
}
export const SessionContext = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(SessionContext);

/** Live station status, pushed by the server, re-fetched when a phone wakes up. */
export function useStatus(): { status: PublicStatus | null; live: boolean } {
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [live, setLive] = useState(true);
  useEffect(() => {
    let es: EventSource | null = null;
    const open = () => {
      es?.close();
      es = new EventSource('/api/stream');
      es.onmessage = (e) => {
        setStatus(JSON.parse(String(e.data)) as PublicStatus);
        setLive(true);
      };
      es.onerror = () => setLive(false);
    };
    const wake = () => {
      if (document.visibilityState === 'visible') open();
      else es?.close();
    };
    open();
    document.addEventListener('visibilitychange', wake);
    return () => {
      es?.close();
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  return { status, live };
}

export function useNow(ms = 20_000): number {
  const [now, set] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Runs a request, holds its error in words, and stops double clicks. */
export function useAction() {
  const { lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (fn: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setCode(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setCode(e instanceof ApiError ? e.code : 'internal');
      if (!(e instanceof ApiError)) console.error(e);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, code, error: code ? errorText(code, lang) : null, run, setCode };
}

export const Problem = ({ text }: { text: string | null }) => (text ? <p className="problem" role="alert"><Icon name="alert" size={20} />{text}</p> : null);

/** Asks once more in place, so nobody loses an umbrella to a slipped thumb. */
export function Confirm({ label, sure, onYes, busy }: { label: ReactNode; sure: ReactNode; onYes: () => void; busy?: boolean }) {
  const { t } = useLang();
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className="btn quiet" onClick={() => setAsk(true)}>{label}</button>;
  return (
    <div className="confirm">
      <p>{sure}</p>
      <button type="button" className="btn danger" disabled={busy} onClick={onYes}>{label}</button>
      <button type="button" className="btn quiet" onClick={() => setAsk(false)}>{t('先不要', 'Keep it')}</button>
    </div>
  );
}
