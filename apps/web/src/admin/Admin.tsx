import { useCallback, useEffect, useState } from 'react';
import { ApiError, errorText } from '@ckasa/core';
import { Icon, useLang, type IconName } from '@ckasa/ui';
import { SignInFirst } from '../Borrow.tsx';
import { A, http, useSession } from '../lib.tsx';
import { Loans } from './Loans.tsx';
import { Overview } from './Overview.tsx';
import { Settings } from './Settings.tsx';
import { Stations } from './Stations.tsx';
import { Students } from './Students.tsx';
import { Umbrellas } from './Umbrellas.tsx';
import './admin.css';

const TABS: [id: string, icon: IconName, zh: string, en: string][] = [
  ['', 'sun', '總覽', 'Overview'],
  ['loans', 'clock', '借還', 'Loans'],
  ['umbrellas', 'rain', '雨傘', 'Umbrellas'],
  ['stations', 'map', '站點', 'Stations'],
  ['students', 'user', '學生', 'Students'],
  ['settings', 'tool', '設定', 'Settings'],
];

export const adm = <T,>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown) => http(method, `/api/admin/${path}`, body) as Promise<T>;

/** Loads a page of data, keeps it fresh, and holds the old data on screen while the new is coming. */
export function useData<T>(path: string, every = 0): { data: T | null; error: string | null; reload: () => Promise<void> } {
  const { lang } = useLang();
  const [data, setData] = useState<T | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setData(await adm<T>('GET', path));
      setCode(null);
    } catch (e) {
      setCode(e instanceof ApiError ? e.code : 'internal');
    }
  }, [path]);
  useEffect(() => {
    void reload();
    if (!every) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') void reload(); }, every);
    return () => clearInterval(t);
  }, [reload, every]);
  return { data, error: code ? errorText(code, lang) : null, reload };
}

export default function Admin({ tab }: { tab: string }) {
  const { t } = useLang();
  const { me } = useSession();
  if (me === undefined) return <p className="wait">{t('載入中…', 'Loading…')}</p>;
  if (!me) return <main className="narrow"><h1>{t('學務處後台', 'Office console')}</h1><SignInFirst why={t('請用有權限的帳號登入。', 'Sign in with an account that has access.')} next="/admin" /></main>;
  if (me.role === 'student') return <main className="narrow"><h1>{t('這裡是學務處後台', 'This is the office console')}</h1><p className="lead">{t('你的帳號沒有權限。', "Your account doesn't have access.")}</p><A className="btn" href="/">{t('雨傘現況', 'See the umbrellas')}</A></main>;
  const page = { '': <Overview />, loans: <Loans />, umbrellas: <Umbrellas />, stations: <Stations />, students: <Students />, settings: <Settings /> }[tab] ?? <Overview />;
  return (
    <div className="admin">
      <nav className="tabs" aria-label={t('後台分頁', 'Console pages')}>
        {TABS.map(([id, icon, zh, en]) => <A key={id} href={id ? `/admin/${id}` : '/admin'} aria-current={tab === id ? 'page' : undefined}><Icon name={icon} size={20} />{t(zh, en)}</A>)}
      </nav>
      <main>{page}</main>
    </div>
  );
}
