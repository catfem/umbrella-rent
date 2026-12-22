import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { ApiError, type SignedIn } from '@ckasa/core';
import { api, serverUrl } from './server.ts';

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

/**
 * School sign-in happens in the system browser. The server hands back a one-time code that is
 * worthless without the verifier kept here, so another app catching our link gains nothing.
 */
export async function signInWith(provider: 'google' | 'tpsso'): Promise<SignedIn | null> {
  const verifier = hex(Crypto.getRandomBytes(32));
  const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier);
  await AsyncStorage.setItem('verifier', verifier);
  const r = await WebBrowser.openAuthSessionAsync(`${serverUrl()}/auth/${provider}/start?platform=app&challenge=${challenge}`, 'ckasa://auth');
  return r.type === 'success' ? finishSignIn(r.url) : null;
}

/** Android sometimes delivers the link to the app instead of to the browser session that opened it. */
export async function finishSignIn(url: string): Promise<SignedIn | null> {
  const q = new URL(url).searchParams;
  const verifier = await AsyncStorage.getItem('verifier');
  await AsyncStorage.removeItem('verifier');
  if (q.get('error')) throw new ApiError(q.get('error') as 'internal');
  const code = q.get('code');
  return code && verifier ? api.handoff(code, verifier) : null;
}
