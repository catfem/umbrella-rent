import { router, useGlobalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ApiError } from '@ckasa/core';
import { useSession } from '../lib/session.tsx';
import { finishSignIn } from '../lib/signin.ts';
import { Wait } from '../ui/kit.tsx';

/** ckasa://auth, on the phones where the browser hands the link to the app itself. */
export default function Auth() {
  const { code = '', error = '' } = useGlobalSearchParams<{ code?: string; error?: string }>();
  const { signedIn } = useSession();
  useEffect(() => {
    finishSignIn(`ckasa://auth?code=${encodeURIComponent(code)}&error=${encodeURIComponent(error)}`)
      .then(async (r) => { if (r) await signedIn(r); router.replace('/me'); })
      .catch((e: unknown) => router.replace({ pathname: '/login', params: { error: e instanceof ApiError ? e.code : 'internal' } }));
  }, []);
  return <Wait />;
}
