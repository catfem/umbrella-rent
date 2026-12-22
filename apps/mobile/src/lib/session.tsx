import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { ApiError, errorText, type Lang, type Me, type PublicStatus } from '@ckasa/core';
import { remind } from './notify.ts';
import { api, hasToken, loadServer, sameSession, serverUrl, setToken, whenSignedOut } from './server.ts';

interface Session {
  ready: boolean;
  server: string | null;
  serverChanged(): void;
  /** undefined while we are finding out */
  me: Me | null | undefined;
  setMe(me: Me | null): void;
  signedIn(r: { me: Me; token?: string }): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
  status: PublicStatus | null;
  /** False when the numbers on screen are from before we lost the network */
  live: boolean;
  lang: Lang;
  setLang(l: Lang): void;
}
const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [server, setServer] = useState<string | null>(null);
  const [me, setMeState] = useState<Me | null | undefined>(undefined);
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [live, setLive] = useState(true);
  const [lang, setLangState] = useState<Lang>(() => (getLocales()[0]?.languageCode === 'zh' ? 'zh' : 'en'));

  const setMe = useCallback((m: Me | null) => {
    setMeState(m);
    void AsyncStorage.setItem('me', JSON.stringify(m));
  }, []);
  const refresh = useCallback(async () => {
    const from = serverUrl();
    if (!from) return;
    const same = sameSession();
    const [s, m] = await Promise.allSettled([api.status(), hasToken() ? api.me() : Promise.resolve({ me: null })]);
    if (from !== serverUrl()) return;
    if (s.status === 'fulfilled') {
      setStatus(s.value);
      void AsyncStorage.setItem('status', JSON.stringify(s.value));
    }
    setLive(s.status === 'fulfilled');
    // An answer from before signing in or out says nothing about now
    if (!same()) return;
    if (m.status === 'fulfilled') setMe(m.value.me);
    else setMeState((x) => (x === undefined ? null : x));
  }, [setMe]);

  useEffect(() => {
    whenSignedOut(() => setMe(null));
    void (async () => {
      const [l, s, m] = await Promise.all([AsyncStorage.getItem('lang'), AsyncStorage.getItem('status'), AsyncStorage.getItem('me'), loadServer()]);
      if (l === 'zh' || l === 'en') setLangState(l);
      // Last known numbers first, so the screen is never empty in a lift
      if (s) { setStatus(JSON.parse(s) as PublicStatus); setLive(false); }
      if (m && hasToken()) setMeState(JSON.parse(m) as Me | null);
      setServer(serverUrl());
      setReady(true);
      await refresh();
    })();
  }, [refresh, setMe]);

  // Quick while somebody is looking, silent when nobody is
  useEffect(() => {
    if (!server) return;
    const every = setInterval(() => { if (AppState.currentState !== 'background') void refresh(); }, 6000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    return () => { clearInterval(every); sub.remove(); };
  }, [server, refresh]);

  const active = me?.active ?? null;
  useEffect(() => { if (me !== undefined) void remind(active, lang); }, [active?.id, active?.dueAt, lang, me === undefined]);

  const value = useMemo<Session>(() => ({
    ready, server, me, setMe, refresh, status, live, lang,
    serverChanged: () => { setServer(serverUrl()); setStatus(null); setMeState(null); void refresh(); },
    signedIn: async (r) => { if (r.token) await setToken(r.token); setMe(r.me); void api.setLang(lang).catch(() => {}); },
    signOut: async () => { await api.logout().catch(() => {}); await setToken(null); setMe(null); },
    setLang: (l) => { setLangState(l); void AsyncStorage.setItem('lang', l); if (hasToken()) void api.setLang(l).catch(() => {}); },
  }), [ready, server, me, setMe, refresh, status, live, lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang() {
  const { lang, setLang } = useSession();
  return { lang, setLang, t: (zh: string, en: string) => (lang === 'zh' ? zh : en), pick: (o: { nameZh: string; nameEn: string }) => (lang === 'zh' ? o.nameZh : o.nameEn) };
}

export function useNow(ms = 20_000): number {
  const [now, set] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export const buzz = (kind: 'good' | 'bad' | 'light') => {
  if (Platform.OS === 'web') return;
  void (kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium) : Haptics.notificationAsync(kind === 'good' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error)).catch(() => {});
};

/** Runs a request, holds its error in words, and stops double taps. */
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
      buzz('bad');
      setCode(e instanceof ApiError ? e.code : 'internal');
      if (!(e instanceof ApiError)) console.warn(e);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, code, error: code ? errorText(code, lang) : null, run, setCode };
}
