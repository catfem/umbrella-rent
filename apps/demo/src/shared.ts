import type { KioskIntent, KioskState, Lang, PublicStatus } from '@ckasa/core';

/** Where this pretend school lives. .invalid never resolves, so a real phone that scans the demo goes nowhere. */
export const ORIGIN = 'https://ckasa.invalid';

/** From a frame up to the page */
export type Up = { ckasa: true } & (
  | { t: 'hello' }
  | { t: 'req'; id: number; method: string; path: string; body: unknown }
  | { t: 'path'; path: string }
  | { t: 'intent'; intent: KioskIntent }
  | { t: 'blocked' }
);
/** From the page down to a frame */
export type Down = { ckasa: true } & (
  | { t: 'res'; id: number; ok: boolean; status: number; data: unknown }
  | { t: 'status'; status: PublicStatus }
  | { t: 'state'; state: KioskState | null }
  | { t: 'go'; path: string }
  | { t: 'look'; lang: Lang; theme: string }
);
