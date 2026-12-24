import type { ErrorCode, Layer, ReportKind, SlotView, UmbrellaModel, WeatherView } from './types.ts';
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
  /** An umbrella hangs here. The slot can't tell which one, and nobody needs it to. */
  held: boolean;
  fault: boolean;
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
  /** Slots 1 to this one are in the upper layer, 0 when there is only one */
  upper: number;
  /** Switched off by the office, or holding an umbrella that needs repair */
  disabledSlots: number[];
  models: UmbrellaModel[];
  /** Slot number to model id, for the umbrellas we know about */
  slotModels: Record<number, string>;
}

/** Lets the station lend basic umbrellas while the network is down. Held in memory only. */
export interface OfflinePass {
  /** Hashes of cards whose owner may borrow right now */
  cards: string[];
  issuedAt: number;
}

export interface TapInput {
  card: string;
}
export type TapResult =
  | { kind: 'unknown_card'; linkCode: string; linkUrl: string; expiresAt: number }
  /** They had just hung it up: done */
  | { kind: 'returned'; slot: number; receipt: ReturnReceipt }
  /** They have one out: the next umbrella to be hung up is theirs */
  | { kind: 'return'; ticket: ReturnTicket }
  | { kind: 'blocked'; name: string; reason: ErrorCode; owes: number }
  | { kind: 'choose'; session: string; name: string; options: ModelOption[]; owes: number }
  | { kind: 'none'; name: string };

/** Someone is about to bring their umbrella back. */
export interface ReturnTicket {
  rentalId: string;
  name: string;
  modelId: string;
  dueAt: number;
  overdue: boolean;
  /** Where it should go */
  layer: Layer | null;
}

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
  modelId: string;
  name: string;
  price: number;
  dueAt: number;
  /** Another one of these hangs in the lower layer, for anyone who can't reach this one */
  lower: boolean;
}

export interface StationRequests {
  'card.tap': { in: TapInput; out: TapResult };
  'pin.login': { in: { studentNo: string; pin: string; card?: string }; out: TapResult };
  'rent.start': { in: { session: string; modelId: string }; out: UnlockOrder };
  /** Same umbrella, lower layer */
  'rent.lower': { in: { rentalId: string }; out: UnlockOrder };
  'report': { in: { slot: number; kind: ReportKind }; out: { ok: true } };
}

export interface ReturnReceipt {
  modelId: string;
  name: string;
  minutes: number;
  price: number;
  lateFee: number;
}

export interface StationEvents {
  'rental.picked_up': { in: { rentalId: string; slot: number }; out: null };
  'rental.timeout': { in: { rentalId: string; slot: number }; out: null };
  /** An umbrella hangs here now. `rentalId`: its student tapped first. Null back: nobody has said whose it is yet. */
  'umbrella.hung': { in: { slot: number; rentalId: string | null }; out: ReturnReceipt | null };
  /** Left the slot without a rental: forced, or taken out by staff with the lid off */
  'umbrella.removed': { in: { slot: number }; out: null };
  'offline.rental': { in: { slot: number; card: string }; out: null };
  /** Hung up and tapped while the line was down */
  'offline.return': { in: { slot: number; card: string }; out: null };
  'snapshot': { in: { slots: SlotReport[] }; out: null };
  'fault': { in: { slot: number; code: string }; out: null };
}

export interface StationCommands {
  'unlock': { in: UnlockOrder; out: { ok: true } };
  'config': { in: StationConfig; out: null };
  'offline_pass': { in: OfflinePass; out: null };
  'weather': { in: WeatherView | null; out: null };
  /** A student at the station asked for this on their phone */
  'await_return': { in: ReturnTicket; out: { ok: true } };
  'returned': { in: { slot: number; receipt: ReturnReceipt }; out: null };
  'card.linked': { in: { linkCode: string; tap: TapResult }; out: null };
  'identify': { in: { slot: number }; out: null };
  'service_unlock': { in: { slot: number }; out: null };
}

/** What the kiosk screen shows. The station agent decides, the screen only draws it. */
export type KioskScreen =
  | { s: 'idle' }
  | { s: 'checking' }
  | { s: 'choose'; name: string; options: ModelOption[]; owes: number; until: number }
  | { s: 'take'; name: string; slot: number; modelId: string; price: number; dueAt: number; lower: boolean; until: number }
  | { s: 'taken'; modelId: string; price: number; dueAt: number; offline: boolean }
  /** Tapped with an umbrella out: hang it up. `slots` are the ones lit for it. */
  | { s: 'hang'; name: string; modelId: string | null; dueAt: number; overdue: boolean; slots: number[]; layer: Layer | null; until: number }
  /** Hung up without a tap: whose is it? */
  | { s: 'claim'; slot: number; until: number }
  /** No receipt: the line is down, the details follow on the phone */
  | { s: 'returned'; slot: number; receipt: ReturnReceipt | null; reported: boolean; until: number }
  | { s: 'link'; url: string; code: string; until: number }
  | { s: 'keypad'; error: ErrorCode | null; busy: boolean; linking: boolean }
  | { s: 'message'; tone: 'info' | 'warn' | 'bad'; code: ErrorCode | 'not_taken' | 'offline' | 'lower_full' | 'jammed' | 'starting' | 'phone_tapped'; name?: string; owes?: number };

export interface KioskState {
  station: { code: string; nameZh: string; nameEn: string };
  online: boolean;
  hardwareOk: boolean;
  slots: SlotView[];
  upper: number;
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
  | { i: 'lower' }
  | { i: 'keypad' }
  | { i: 'login'; studentNo: string; pin: string }
  | { i: 'report'; kind: ReportKind }
  | { i: 'activity' };

export interface KioskPrefs {
  lang: Lang;
}
