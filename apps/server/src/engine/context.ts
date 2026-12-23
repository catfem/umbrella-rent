import type { ErrorCode, SchoolCalendar } from '@ckasa/core';
import { SCHOOL_DOMAIN } from '@ckasa/core';
import type { Db } from '../db.ts';

export interface Policy {
  /** School days a loan lasts. 1 means "by closing time on the next school day". */
  loanSchoolDays: number;
  dueHour: number;
  /** Bring it straight back within this many minutes and the loan is free: covers a broken umbrella. */
  freeSwapMinutes: number;
  /** Above this debt only the free model can be borrowed. The free one never locks anyone out in the rain. */
  maxDebt: number;
  pickupSeconds: number;
  chooseSeconds: number;
  holidays: string[];
  makeupDays: string[];
  /** App and web rentals must prove the phone is at the station (rotating QR or NTAG 424 tap) */
  requirePresence: boolean;
  /** Let someone with a valid school account in even if the roster hasn't been imported yet */
  autoRegister: boolean;
}

export const DEFAULT_POLICY: Policy = {
  loanSchoolDays: 1,
  dueHour: 17,
  freeSwapMinutes: 3,
  maxDebt: 100,
  pickupSeconds: 15,
  chooseSeconds: 8,
  holidays: [],
  makeupDays: [],
  requirePresence: true,
  autoRegister: true,
};

export type AlertKind = 'forced_removal' | 'missing' | 'slot_fault' | 'station_offline' | 'unknown_tag' | 'damage' | 'beacon_seen' | 'station_full' | 'station_low';
export type NoticeKind = 'picked_up' | 'returned' | 'due_soon' | 'overdue' | 'lost_charged' | 'card_linked';

export type EngineEvent =
  | { type: 'station'; code: string }
  | { type: 'user'; id: string }
  | { type: 'catalog' }
  | { type: 'passes' }
  | { type: 'alert'; kind: AlertKind; station: string | null; detail: string }
  | { type: 'notify'; userId: string; kind: NoticeKind; data: Record<string, string | number> };

export interface EngineOptions {
  db: Db;
  publicUrl: string;
  /** Secret for hashing card UIDs. Losing it unlinks every card. */
  cardKey: string;
  emailDomain?: string;
  now?: () => number;
}

export interface Ctx {
  db: Db;
  now: () => number;
  publicUrl: string;
  cardKey: string;
  emailDomain: string;
  policy(): Policy;
  calendar(): SchoolCalendar;
  emit(e: EngineEvent): void;
  audit(actor: string | null, action: string, detail?: string): void;
}

export function createContext(o: EngineOptions): Ctx & { on(fn: (e: EngineEvent) => void): () => void; setPolicy(p: Partial<Policy>): Policy } {
  const listeners = new Set<(e: EngineEvent) => void>();
  const now = o.now ?? Date.now;
  let cached: Policy | null = null;
  const policy = (): Policy => {
    if (!cached) {
      const row = o.db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'policy'");
      cached = { ...DEFAULT_POLICY, ...(row ? (JSON.parse(row.value) as Partial<Policy>) : {}) };
    }
    return cached;
  };
  return {
    db: o.db,
    now,
    publicUrl: o.publicUrl.replace(/\/$/, ''),
    cardKey: o.cardKey,
    emailDomain: o.emailDomain ?? SCHOOL_DOMAIN,
    policy,
    calendar: () => ({ holidays: new Set(policy().holidays), makeupDays: new Set(policy().makeupDays) }),
    setPolicy(p) {
      const next = { ...policy(), ...p };
      o.db.run("INSERT INTO settings (key, value) VALUES ('policy', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(next));
      cached = next;
      for (const fn of listeners) fn({ type: 'catalog' });
      return next;
    },
    emit: (e) => {
      for (const fn of listeners) fn(e);
    },
    on: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    audit: (actor, action, detail = '') => {
      o.db.run('INSERT INTO audit (actor, action, detail, at) VALUES (?, ?, ?, ?)', actor, action, detail, now());
    },
  };
}

export type Refusal = ErrorCode;
