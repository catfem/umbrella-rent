import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import type { AuthOptions, SignedIn } from '@ckasa/core';
import { api } from '../lib/server.ts';
import { buzz, useAction, useLang, useSession } from '../lib/session.tsx';
import { signInWith } from '../lib/signin.ts';
import { Btn, Card, Field, Link, Page, Problem, T } from '../ui/kit.tsx';

export default function Login() {
  const { t } = useLang();
  const { me, signedIn } = useSession();
  const { error } = useLocalSearchParams<{ error?: string }>();
  const [opts, setOpts] = useState<AuthOptions | null>(null);
  const [mode, setMode] = useState<'pin' | 'activate'>('pin');
  const [no, setNo] = useState('');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const act = useAction();
  const close = () => { if (router.canGoBack()) router.back(); else router.replace('/me' as Href); };

  useEffect(() => {
    api.authOptions().then(setOpts).catch(() => setOpts({ google: false, tpsso: false, demo: false, emailDomain: '' }));
    if (error) act.setCode(error);
  }, []);
  useEffect(() => { if (me) close(); }, [me !== null && me !== undefined]);

  const enter = (f: () => Promise<SignedIn | null>) => void act.run(async () => { const r = await f(); if (r) { await signedIn(r); buzz('good'); } });
  return (
    <Page title={t('登入', 'Sign in')} onClose={close}>
      <Problem text={act.error} />
      {opts?.google && <><Btn icon="user" busy={act.busy} label={t('用學校 Google 帳號登入', 'Use your school Google account')} onPress={() => enter(() => signInWith('google'))} /><T kind="small">{t(`ck 開頭、@${opts.emailDomain} 結尾的帳號`, `The one that starts with ck and ends in @${opts.emailDomain}`)}</T></>}
      {opts?.tpsso && <Btn kind="second" icon="key" busy={act.busy} label={t('用臺北市校園單一身分驗證登入', 'Use Taipei campus single sign-on')} onPress={() => enter(() => signInWith('tpsso'))} />}
      <Card>
        <T kind="head">{mode === 'pin' ? t('用學號和密碼', 'Student number and PIN') : t('用啟用碼設定密碼', 'Set a PIN with an activation code')}</T>
        <Field label={t('學號', 'Student number')} value={no} onChangeText={setNo} keyboardType="number-pad" maxLength={12} placeholder="11301001" textContentType="username" autoComplete="username" />
        {mode === 'activate' && <Field label={t('學務處給的啟用碼', 'Activation code from the office')} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={12} />}
        <Field label={mode === 'pin' ? t('6 位數密碼', '6-digit PIN') : t('設定新的 6 位數密碼', 'Choose a 6-digit PIN')} value={pin} onChangeText={setPin} secureTextEntry keyboardType="number-pad" maxLength={6} textContentType={mode === 'pin' ? 'password' : 'newPassword'} />
        <Btn kind={opts?.google ? 'second' : 'main'} busy={act.busy} disabled={no.length < 6 || pin.length !== 6} label={mode === 'pin' ? t('登入', 'Sign in') : t('設定並登入', 'Set PIN and sign in')} onPress={() => enter(() => (mode === 'pin' ? api.pinLogin(no, pin) : api.activate(no, code, pin)))} />
        <Link label={mode === 'pin' ? t('第一次用？我有學務處的啟用碼', 'First time? I have a code from the office') : t('我已經有密碼', 'I already have a PIN')} onPress={() => { act.setCode(null); setMode(mode === 'pin' ? 'activate' : 'pin'); }} />
      </Card>
      {opts?.demo && (
        <>
          <T>{t('示範模式，資料都是虛構的：', 'Demo mode, everyone here is made up:')}</T>
          <Btn kind="quiet" label={t('以學生身分試用', 'Try it as a student')} onPress={() => enter(() => api.demoLogin('student'))} />
          <Btn kind="quiet" label={t('以學務處身分試用', 'Try it as the office')} onPress={() => enter(() => api.demoLogin('admin'))} />
        </>
      )}
    </Page>
  );
}
