import type { Lang } from './format.ts';
import type { ModelOption, ReturnReceipt } from './station-protocol.ts';
import type { ErrorCode, Layer, Me, PublicStatus, RentalView, ReportKind } from './types.ts';

export type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
/** Resolves with the JSON body, rejects with ApiError. The web, the phone and the demo each bring their own. */
export type Transport = (method: Method, path: string, body?: unknown) => Promise<unknown>;

export class ApiError extends Error {
  constructor(readonly code: ErrorCode | 'network', readonly status = 0, readonly detail?: unknown) {
    super(code);
  }
}

export interface AuthOptions {
  google: boolean;
  tpsso: boolean;
  demo: boolean;
  emailDomain: string;
}

export interface LedgerLine {
  id: number;
  kind: 'loan' | 'late' | 'replacement' | 'refund' | 'payment' | 'adjust';
  amount: number;
  note: string | null;
  at: number;
}

export type SignedIn = { me: Me; token?: string };
export type Proof = { station: string; k: string } | { e: string; c: string };

export function createApi(send: Transport, client: 'web' | 'app') {
  const call = <T>(method: Method, path: string, body?: unknown) => send(method, path, body) as Promise<T>;
  const seg = encodeURIComponent;
  return {
    status: () => call<PublicStatus>('GET', '/api/status'),

    authOptions: () => call<AuthOptions>('GET', '/api/auth/options'),
    pinLogin: (studentNo: string, pin: string) => call<SignedIn>('POST', '/api/auth/pin', { studentNo, pin, client }),
    activate: (studentNo: string, code: string, pin: string) => call<SignedIn>('POST', '/api/auth/activate', { studentNo, code, pin, client }),
    demoLogin: (who: 'student' | 'admin') => call<SignedIn>('POST', '/api/auth/demo', { who, client }),
    handoff: (code: string, verifier: string) => call<SignedIn>('POST', '/api/auth/handoff', { code, verifier }),
    logout: () => call<{ ok: true }>('POST', '/api/auth/logout', {}),

    me: () => call<{ me: Me | null }>('GET', '/api/me'),
    erase: () => call<{ me: null }>('DELETE', '/api/me', {}),
    setLang: (lang: Lang) => call('PATCH', '/api/me', { lang }),
    setLow: (low: boolean) => call<{ me: Me }>('PATCH', '/api/me', { low }),
    setStudentNo: (studentNo: string) => call<{ me: Me }>('POST', '/api/me/student-no', { studentNo }),
    setPin: (pin: string) => call<{ me: Me }>('POST', '/api/me/pin', { pin }),
    unlinkCards: () => call<{ me: Me }>('DELETE', '/api/me/cards', {}),
    linkCard: (code: string) => call<{ me: Me }>('POST', '/api/cards/link', { code }),
    history: () => call<{ rentals: RentalView[]; ledger: LedgerLine[] }>('GET', '/api/me/history'),
    addPush: (token: string) => call('POST', '/api/me/push', { token }),
    removePush: (token: string) => call('DELETE', '/api/me/push', { token }),

    presence: (proof: Proof) => call<{ station: string; presence: string; expiresAt: number }>('POST', '/api/presence', proof),
    options: (station: string) => call<{ options: ModelOption[]; online: boolean }>('GET', `/api/stations/${seg(station)}/options`),
    borrow: (station: string, modelId: string, presence: string) =>
      call<{ rental: RentalView; slot: number; pickupSeconds: number }>('POST', '/api/rentals', { station, modelId, presence, client }),
    /** Standing at the station with an umbrella: `slot` when it was hung up already, else the next one hung there is theirs. */
    giveBack: (station: string, presence: string) => call<{ slot: number | null; receipt: ReturnReceipt | null; layer: Layer | null; me: Me }>('POST', '/api/returns', { station, presence }),
    /** Hung it up earlier and forgot to tap */
    forgot: (id: string, station: string) => call<{ me: Me }>('POST', `/api/rentals/${seg(id)}/forgot`, { station }),
    rental: (id: string) => call<{ rental: RentalView }>('GET', `/api/rentals/${seg(id)}`),
    lost: (id: string) => call<{ me: Me }>('POST', `/api/rentals/${seg(id)}/lost`, {}),
    report: (id: string, kind: ReportKind, note: string) => call('POST', `/api/rentals/${seg(id)}/report`, { kind, note }),
  };
}
export type Api = ReturnType<typeof createApi>;

/** What a scanned QR code, NFC tag or link means to us. Null for anyone else's. */
export function readLink(url: string, publicUrl: string): { to: 'station'; proof: Proof; station: string | null } | { to: 'link'; code: string } | null {
  let u: URL;
  try {
    u = new URL(url);
    if (u.origin !== new URL(publicUrl).origin) return null;
  } catch {
    return null;
  }
  const [, kind, arg] = u.pathname.split('/').map((p) => decodeURIComponent(p));
  const q = u.searchParams;
  if (kind === 's' && arg) {
    const [k, e, c] = [q.get('k'), q.get('e'), q.get('c')];
    if (k) return { to: 'station', station: arg, proof: { station: arg, k } };
    if (e && c) return { to: 'station', station: arg, proof: { e, c } };
    return null;
  }
  if (kind === 'link' && arg) return { to: 'link', code: arg };
  return null;
}
