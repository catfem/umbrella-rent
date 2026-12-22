import { lazy, StrictMode, Suspense, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Lang, Me } from '@ckasa/core';
import { Icon, LangContext, Logo } from '@ckasa/ui';
import '@ckasa/ui/base.css';
import './web.css';
import { A, api, SessionContext, usePath } from './lib.tsx';
import { Borrow, LinkCard, Report } from './Borrow.tsx';
import { Home } from './Home.tsx';
import { Login } from './Login.tsx';
import { Mine } from './Mine.tsx';
import { savedLang } from './platform.ts';
import { Privacy } from './Privacy.tsx';

const Admin = lazy(() => import('./admin/Admin.tsx'));

function App() {
  const [lang, setLangState] = useState<Lang>(savedLang.get);
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const path = usePath();
  const refresh = useCallback(async () => {
    try {
      setMe((await api.me()).me);
    } catch {
      setMe((m) => m ?? null);
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);
  useEffect(() => savedLang.listen(setLangState), []);
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  }, [lang]);
  const setLang = (l: Lang) => {
    setLangState(l);
    savedLang.set(l);
    // So reminders arrive in the language they read
    if (me) api.setLang(l).catch(() => {});
  };
  const t = (zh: string, en: string) => (lang === 'zh' ? zh : en);

  const [, root, arg] = path.split('/').map((p) => decodeURIComponent(p));
  const page =
    root === '' ? <Home /> :
    root === 'login' ? <Login /> :
    root === 'me' ? <Mine /> :
    root === 's' && arg ? <Borrow station={arg} key={arg} /> :
    root === 'link' && arg ? <LinkCard code={arg} key={arg} /> :
    root === 'u' && arg ? <Report label={arg} key={arg} /> :
    root === 'privacy' ? <Privacy /> :
    root === 'admin' ? <Suspense fallback={<p className="wait">{t('載入中…', 'Loading…')}</p>}><Admin tab={arg ?? ''} /></Suspense> :
    <main className="narrow"><h1>{t('沒有這一頁', 'No such page')}</h1><p><A href="/">{t('回到雨傘現況', 'See the umbrellas')}</A></p></main>;

  return (
    <LangContext value={{ lang, setLang }}>
      <SessionContext value={{ me, setMe, refresh }}>
        <header className="top">
          <A href="/" className="brand"><Logo /><b className="head">建傘</b><span className="num">CKasa</span></A>
          <nav>
            {me && me.role !== 'student' && <A href="/admin" aria-current={root === 'admin' ? 'page' : undefined}><Icon name="tool" size={20} /><span>{t('管理', 'Office')}</span></A>}
            <A href={me === null ? '/login' : '/me'} aria-current={root === 'me' ? 'page' : undefined}><Icon name="user" size={20} /><span>{me === null ? t('登入', 'Sign in') : t('我的', 'Me')}</span></A>
            <button type="button" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'EN' : '中文'}</button>
          </nav>
        </header>
        {page}
      </SessionContext>
    </LangContext>
  );
}

// A page left open across an update asks for a file that is gone. Load the new page instead.
addEventListener('vite:preloadError', () => location.reload());

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
