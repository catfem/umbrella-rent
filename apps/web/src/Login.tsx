import { useEffect, useState } from 'react';
import type { AuthOptions } from '@ckasa/core';
import { Icon, useLang } from '@ckasa/ui';
import { api, go, Problem, useAction, useSession } from './lib.tsx';

/** Where to go once signed in. Only ever a page of ours. */
export function nextPath(): string {
  const n = new URLSearchParams(location.search).get('next') ?? '';
  return /^\/(?![/\\])/.test(n) ? n : '/me';
}

export function Login() {
  const { t } = useLang();
  const { me, setMe } = useSession();
  const [opts, setOpts] = useState<AuthOptions | null>(null);
  const [mode, setMode] = useState<'pin' | 'activate'>('pin');
  const [no, setNo] = useState('');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const act = useAction();
  const next = nextPath();

  useEffect(() => {
    api.authOptions().then(setOpts).catch(() => setOpts({ google: false, tpsso: false, demo: false, emailDomain: '' }));
    const e = new URLSearchParams(location.search).get('error');
    if (e) act.setCode(e);
    // Once, on arrival
  }, []);
  useEffect(() => { if (me) go(next, true); }, [me, next]);

  const submit = () => act.run(async () => setMe((mode === 'pin' ? await api.pinLogin(no, pin) : await api.activate(no, code, pin)).me));
  const start = (p: string) => `/auth/${p}/start?next=${encodeURIComponent(next)}`;
  return (
    <main className="narrow">
      <h1>{t('登入', 'Sign in')}</h1>
      <Problem text={act.error} />
      {opts && (opts.google || opts.tpsso) && (
        <div className="stack">
          {opts.google && <a className="btn big" href={start('google')}><Icon name="user" />{t('用學校 Google 帳號登入', 'Use your school Google account')}</a>}
          {opts.google && <p className="fine">{t(`ck 開頭、@${opts.emailDomain} 結尾的帳號`, `The one that starts with ck and ends in @${opts.emailDomain}`)}</p>}
          {opts.tpsso && <a className="btn big second" href={start('tpsso')}><Icon name="key" />{t('用臺北市校園單一身分驗證登入', 'Use Taipei campus single sign-on')}</a>}
        </div>
      )}
      <form className="panel" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h2>{mode === 'pin' ? t('用學號和密碼', 'Student number and PIN') : t('用啟用碼設定密碼', 'Set a PIN with an activation code')}</h2>
        <label>{t('學號', 'Student number')}<input id="no" inputMode="numeric" autoComplete="username" placeholder="11301001" maxLength={12} value={no} onChange={(e) => setNo(e.target.value)} required /></label>
        {mode === 'activate' && <label>{t('學務處給的啟用碼', 'Activation code from the office')}<input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} required /></label>}
        <label>{mode === 'pin' ? t('6 位數密碼', '6-digit PIN') : t('設定新的 6 位數密碼', 'Choose a 6-digit PIN')}<input id="pin" type="password" inputMode="numeric" autoComplete={mode === 'pin' ? 'current-password' : 'new-password'} minLength={6} maxLength={6} pattern="[0-9]{6}" value={pin} onChange={(e) => setPin(e.target.value)} required /></label>
        <button className="btn big" disabled={act.busy}>{mode === 'pin' ? t('登入', 'Sign in') : t('設定並登入', 'Set PIN and sign in')}</button>
        <button type="button" className="textual" onClick={() => { act.setCode(null); setMode(mode === 'pin' ? 'activate' : 'pin'); }}>{mode === 'pin' ? t('第一次用？我有學務處的啟用碼', 'First time? I have a code from the office') : t('我已經有密碼', 'I already have a PIN')}</button>
      </form>
      {opts?.demo && (
        <div className="stack demo">
          <p>{t('示範模式，資料都是虛構的：', 'Demo mode, everyone here is made up:')}</p>
          <button type="button" className="btn quiet" onClick={() => act.run(async () => setMe((await api.demoLogin('student')).me))}>{t('以學生身分試用', 'Try it as a student')}</button>
          <button type="button" className="btn quiet" onClick={() => act.run(async () => { setMe((await api.demoLogin('admin')).me); go('/admin', true); })}>{t('以學務處身分試用', 'Try it as the office')}</button>
        </div>
      )}
    </main>
  );
}
