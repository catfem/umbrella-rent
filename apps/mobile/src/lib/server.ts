import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ApiError, createApi, type ErrorCode, type Transport } from '@ckasa/core';

/** Set when the app was built for a particular school server. */
export const BUILT_IN = (Constants.expoConfig?.extra?.url as string | undefined) || null;

let server = BUILT_IN;
let token: string | null = null;
let onSignedOut = () => {};

// The browser build only exists to look at the app; it has no keychain
const secret = Platform.OS === 'web'
  ? { get: (k: string) => AsyncStorage.getItem(k), set: (k: string, v: string) => AsyncStorage.setItem(k, v), del: (k: string) => AsyncStorage.removeItem(k) }
  : { get: (k: string) => SecureStore.getItemAsync(k), set: (k: string, v: string) => SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }), del: (k: string) => SecureStore.deleteItemAsync(k) };

export async function loadServer(): Promise<void> {
  server = BUILT_IN ?? (await AsyncStorage.getItem('server'));
  // A keychain entry can outlive a restored phone and refuse to open. Signing in again is the cure.
  token = await secret.get('token').catch(() => null);
}
export const serverUrl = (): string | null => server;
export const hasToken = (): boolean => token !== null;
/** Tells whether somebody signed in or out while a request was on its way. */
export const sameSession = (): (() => boolean) => { const t = token; return () => t === token; };
export const whenSignedOut = (f: () => void) => { onSignedOut = f; };

/** Accepts what people type: "umbrella.ck.tp.edu.tw", "192.168.1.5:8080", or a full address. */
export async function setServer(typed: string): Promise<void> {
  const raw = typed.trim().replace(/\/+$/, '');
  const guess = /^https?:\/\//i.test(raw) ? raw : `${/^(localhost|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(raw) ? 'http' : 'https'}://${raw}`;
  let origin: string;
  try {
    origin = new URL(guess).origin;
  } catch {
    throw new ApiError('not_found');
  }
  const res = await timed(`${origin}/api/status`, {}).catch(() => { throw new ApiError('network'); });
  const body = (await res.json().catch(() => null)) as { stations?: unknown } | null;
  if (!body || !Array.isArray(body.stations)) throw new ApiError('not_found');
  server = origin;
  await setToken(null);
  await AsyncStorage.setItem('server', origin);
}

export async function setToken(t: string | null): Promise<void> {
  token = t;
  await (t ? secret.set('token', t) : secret.del('token'));
}

function timed(url: string, init: RequestInit): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12_000);
  return fetch(url, { ...init, signal: stop.signal }).finally(() => clearTimeout(timer));
}

const send: Transport = async (method, path, body) => {
  if (!server) throw new ApiError('network');
  const same = sameSession();
  let res: Response;
  try {
    res = await timed(server + path, {
      method,
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('network');
  }
  const json = (await res.json().catch(() => null)) as { error?: ErrorCode; detail?: unknown } | null;
  if (res.ok && json) return json;
  if (res.status === 401 && token && same() && json?.error === 'unauthorized') {
    await setToken(null);
    onSignedOut();
  }
  throw new ApiError(json?.error ?? 'internal', res.status, json?.detail);
};
export const api = createApi(send, 'app');
/** The few office calls the app makes. */
export const adm = <T,>(method: 'GET' | 'POST', path: string, body?: unknown) => send(method, `/api/admin/${path}`, body) as Promise<T>;
