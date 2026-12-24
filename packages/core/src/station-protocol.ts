import type { ErrorCode, ReportKind, SlotView, UmbrellaModel, WeatherView } from './types.ts';
import type { Lang } from './format.ts';

/**
 * Station <-> server, over one outbound WebSocket (so no inbound firewall hole at school).
 *
 *   request   { t:'req', id, m, d }     station -> server, answered by { t:'res', id, ok, d | e }
 *   event     { t:'evt', id, m, at, age, d } station -> server, kept in an outbox until { t:'ack', id }
 *   command   { t:'cmd', id, m, d }     server -> station, answered by { t:'res', id, ok, d | e }
 *
 * Events are idempotent: the server remembers every id, so a resend after a dropped
 * connection can never charge or return twice.
 */

export interface SlotReport {
  no: number;
  seated: boolean;
  locked: boolean;
  fault: boolean;
  tag: string | null;
  /** Milliseconds this has hung here, when known. Dates a return that happened while the line was down. */
  age?: number;
}

export interface StationConfig {
  code: string;
  nameZh: string;
  nameEn: string;
  publicUrl: string;
  /** Secret for the rotating QR code on the screen */
  qrKey: string;
  /** Key for hashing card UIDs. Held in memory only. */
  cardKey: string;
  pickupSeconds: number;
  chooseSeconds: number;
  disabledSlots: number[];
  models: UmbrellaModel[];
  /** Tag UID to model id, so the screen can draw each umbrella in its colour */
  tagModels: Record<string, string>;
  /** Addresses of our own locator beacons. The station ignores every other Bluetooth device. */
  beacons: string[];
}

/** Lets the station lend basic umbrellas while the network is down. Held in memory only. */
export interface OfflinePass {
  /** Hashes of cards whose owner may borrow right now */
  cards: string[];
  /** Tags of umbrellas on the default model */
  basicTags: string[];
  issuedAt: number;
}

export interface TapInput {
  card: string;
}
export type TapResult =
  | { kind: 'unknown_card'; linkCode: string; linkUrl: string; expiresAt: number }
  | { kind: 'already'; name: string; umbrella: string; modelId: string; dueAt: number; overdue: boolean }
  | { kind: 'blocked'; name: string; reason: ErrorCode; owes: number }
  | { kind: 'choose'; session: string; name: string; options: ModelOption[]; owes: number }
  | { kind: 'none'; name: string };

export interface ModelOption {
  modelId: string;
  price: number;
  available: number;
  /** Set when this student can't take it even though it may be in stock */
  blocked: ErrorCode | null;
}

export interface UnlockOrder {
  rentalId: string;
  slot: number;
  tag: string;
  umbrella: string;
  modelId: string;
  name: string;
  price: number;
  dueAt: number;
}

export interface StationRequests {
  'card.tap': { in: TapInput; out: TapResult };
  'pin.login': { in: { studentNo: string; pin: string; card?: string }; out: TapResult };
  'rent.start': { in: { session: string; modelId: string }; out: UnlockOrder };
  'report': { in: { tag: string; kind: ReportKind }; out: { ok: true } };
}

export interface ReturnReceipt {
  kind: 'returned' | 'docked' | 'unknown_tag';
  umbrella: string | null;
  modelId: string | null;
  name: string | null;
  minutes: number;
  price: number;
  lateFee: number;
}

export interface StationEvents {
  'rental.picked_up': { in: { rentalId: string; slot: number }; out: null };
  'rental.timeout': { in: { rentalId: string; slot: number }; out: null };
  'umbrella.returned': { in: { slot: number; tag: string }; out: ReturnReceipt };
  /** Left the slot without a rental: forced, or taken out by staff with the lid off */
  'umbrella.removed': { in: { slot: number; tag: string }; out: null };
  'offline.rental': { in: { slot: number; tag: string; card: string }; out: null };
  'snapshot': { in: { slots: SlotReport[] }; out: null };
  'beacons': { in: { seen: { id: string; rssi: number }[] }; out: null };
  'fault': { in: { slot: number; code: string }; out: null };
}

export interface StationCommands {
  'unlock': { in: UnlockOrder; out: { ok: true } };
  'config': { in: StationConfig; out: null };
  'offline_pass': { in: OfflinePass; out: null };
  'weather': { in: WeatherView | null; out: null };
  'card.linked': { in: { linkCode: string; tap: TapResult }; out: null };
  'identify': { in: { slot: number }; out: null };
  'service_unlock': { in: { slot: number }; out: null };
}

/** What the kiosk screen shows. The station agent decides, the screen only draws it. */
export type KioskScreen =
  | { s: 'idle' }
  | { s: 'checking' }
  | { s: 'choose'; name: string; options: ModelOption[]; owes: number; until: number }
  | { s: 'take'; name: string; slot: number; umbrella: string; modelId: string; price: number; dueAt: number; until: number }
  | { s: 'taken'; umbrella: string; modelId: string; price: number; dueAt: number; offline: boolean }
  | { s: 'returned'; slot: number; receipt: ReturnReceipt; tag: string; reported: boolean; until: number }
  | { s: 'already'; name: string; umbrella: string; modelId: string; dueAt: number; overdue: boolean }
  | { s: 'link'; url: string; code: string; until: number }
  | { s: 'keypad'; error: ErrorCode | null; busy: boolean; linking: boolean }
  | { s: 'message'; tone: 'info' | 'warn' | 'bad'; code: ErrorCode | 'not_taken' | 'offline_returns_only' | 'jammed' | 'starting' | 'phone_tapped'; name?: string; owes?: number };

export interface KioskState {
  station: { code: string; nameZh: string; nameEn: string };
  online: boolean;
  hardwareOk: boolean;
  slots: SlotView[];
  models: UmbrellaModel[];
  weather: WeatherView | null;
  /** Rotates every 30 s and proves the phone is standing at the station */
  qrUrl: string | null;
  screen: KioskScreen;
  now: number;
}

export type KioskIntent =
  | { i: 'choose'; modelId: string }
  | { i: 'cancel' }
  | { i: 'keypad' }
  | { i: 'login'; studentNo: string; pin: string }
  | { i: 'report'; kind: ReportKind }
  | { i: 'activity' };

export interface KioskPrefs {
  lang: Lang;
}
