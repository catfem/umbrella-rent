/** Shapes shared by the API, the apps, the kiosk and the demo. Times are epoch milliseconds, money is whole NT$. */

export type Role = 'student' | 'staff' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'left';
export type UmbrellaStatus = 'docked' | 'rented' | 'maintenance' | 'missing' | 'lost' | 'retired' | 'storage';
export type RentalStatus = 'reserved' | 'active' | 'returned' | 'cancelled' | 'lost';
export type SlotState = 'empty' | 'docked' | 'unknown_tag' | 'fault' | 'disabled';
export type RentalSource = 'card' | 'app' | 'web' | 'student_no' | 'offline' | 'admin';

export interface UmbrellaModel {
  id: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  color: string;
  /** NT$ per loan. The default model must be 0. */
  price: number;
  lateFeePerDay: number;
  replacementCost: number;
  hasBeacon: boolean;
  isDefault: boolean;
  sort: number;
  active: boolean;
}

export interface ModelAvailability {
  modelId: string;
  available: number;
}

export interface SlotView {
  no: number;
  state: SlotState;
  modelId: string | null;
}

export interface StationView {
  code: string;
  nameZh: string;
  nameEn: string;
  locationZh: string;
  locationEn: string;
  online: boolean;
  lastSeenAt: number | null;
  capacity: number;
  available: number;
  free: number;
  models: ModelAvailability[];
  slots: SlotView[];
}

export interface WeatherView {
  tempC: number;
  rainNow: boolean;
  /** Highest chance of rain over the next few hours, 0-100 */
  rainChance: number;
  /** When rain is expected to start, if it isn't raining already */
  rainAt: number | null;
  updatedAt: number;
}

export interface PublicStatus {
  school: string;
  stations: StationView[];
  models: UmbrellaModel[];
  weather: WeatherView | null;
  updatedAt: number;
}

export interface RentalView {
  id: string;
  status: RentalStatus;
  umbrella: string;
  modelId: string;
  startedAt: number;
  dueAt: number;
  returnedAt: number | null;
  fromStation: string;
  fromSlot: number;
  toStation: string | null;
  price: number;
  lateFee: number;
  overdue: boolean;
}

export interface Me {
  id: string;
  name: string;
  studentNo: string | null;
  className: string | null;
  seat: number | null;
  email: string | null;
  role: Role;
  status: UserStatus;
  /** What the student owes, in NT$ */
  owes: number;
  hasPin: boolean;
  cards: { id: string; label: string; linkedAt: number }[];
  active: RentalView | null;
  /** Set when a Google sign-in still needs a student number to match the roster */
  needsStudentNo: boolean;
}

export type Tone = 'good' | 'info' | 'warn' | 'bad';

/** Machine-readable reasons. The apps and the kiosk own the wording. */
export type ErrorCode =
  | 'unauthorized' | 'forbidden' | 'not_found' | 'bad_request' | 'rate_limited' | 'conflict' | 'internal'
  | 'already_renting' | 'none_available' | 'model_unavailable' | 'suspended' | 'overdue' | 'owes_too_much'
  | 'station_offline' | 'station_unknown' | 'presence_required' | 'presence_expired'
  | 'bad_credentials' | 'pin_not_set' | 'locked_out' | 'weak_pin'
  | 'account_in_use' | 'domain_not_allowed' | 'student_no_mismatch' | 'student_no_taken' | 'not_on_roster'
  | 'card_taken' | 'link_expired' | 'station_full' | 'umbrella_unknown' | 'provider_unavailable';

export class AppError extends Error {
  code: ErrorCode;
  status: number;
  detail: unknown;
  constructor(code: ErrorCode, status = 400, detail?: unknown) {
    super(code);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

export const REPORT_KINDS = ['broken_rib', 'torn', 'wont_open', 'wont_close', 'handle', 'dirty', 'other'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
