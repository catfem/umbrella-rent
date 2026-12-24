import { AppError, type OfflinePass, type SlotReport, type StationConfig, type StationEvents } from '@ckasa/core';
import { hashSecret, hmacHex, randomToken, safeEqual, sha256Hex, verifySecret } from '../platform.ts';
import type { Ctx } from './context.ts';
import type { Rentals } from './rentals.ts';
import { DAMAGED, models } from './views.ts';

export interface StationInput {
  code: string; nameZh: string; nameEn: string; locationZh: string; locationEn: string; capacity: number;
  /** Slots 1 to this one hang in the upper layer, 0 for a single layer */
  upper: number;
  sort: number;
}

const fits = (i: { capacity: number; upper: number }) => Number.isInteger(i.capacity) && i.capacity >= 1 && i.capacity <= 30 && Number.isInteger(i.upper) && i.upper >= 0 && i.upper < i.capacity;

export const QR_STEP = 30_000;
/** How long after scanning a phone may still use the code, so signing in for the first time fits. */
const PRESENCE_TTL = 10 * 60_000;

export function qrCodeAt(qrKey: string, t: number): string {
  return hmacHex(qrKey, String(Math.floor(t / QR_STEP))).slice(0, 10);
}

export class Stations {
  constructor(private ctx: Ctx, private rentals: Rentals) {}

  private row(code: string) {
    const s = this.ctx.db.get<{ code: string; name_zh: string; name_en: string; qr_key: string; secret_hash: string; capacity: number; upper: number }>('SELECT * FROM stations WHERE code = ? AND active = 1', code);
    if (!s) throw new AppError('station_unknown', 404);
    return s;
  }

  create(i: StationInput, actor: string | null): { secret: string } {
    if (!/^[A-Z0-9]{2,8}$/.test(i.code) || !fits(i)) throw new AppError('bad_request');
    if (this.ctx.db.get('SELECT 1 FROM stations WHERE code = ?', i.code)) throw new AppError('conflict', 409);
    const secret = randomToken();
    this.ctx.db.tx(() => {
      this.ctx.db.run('INSERT INTO stations (code, name_zh, name_en, location_zh, location_en, capacity, upper, sort, secret_hash, qr_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        i.code, i.nameZh, i.nameEn, i.locationZh, i.locationEn, i.capacity, i.upper, i.sort, hashSecret(secret), randomToken());
      this.resize(i.code, i.capacity);
      this.ctx.audit(actor, 'station.create', i.code);
    });
    this.ctx.emit({ type: 'catalog' });
    return { secret };
  }

  update(code: string, i: Omit<StationInput, 'code'>, actor: string): void {
    this.row(code);
    if (!fits(i)) throw new AppError('bad_request');
    this.ctx.db.tx(() => {
      if (this.ctx.db.get('SELECT 1 FROM slots WHERE station = ? AND no > ? AND hang_id IS NOT NULL', code, i.capacity)) throw new AppError('conflict', 409);
      this.ctx.db.run('UPDATE stations SET name_zh = ?, name_en = ?, location_zh = ?, location_en = ?, capacity = ?, upper = ?, sort = ? WHERE code = ?',
        i.nameZh, i.nameEn, i.locationZh, i.locationEn, i.capacity, i.upper, i.sort, code);
      this.resize(code, i.capacity);
      this.ctx.audit(actor, 'station.update', code);
    });
    this.ctx.emit({ type: 'catalog' });
  }

  private resize(code: string, capacity: number): void {
    for (let no = 1; no <= capacity; no++) this.ctx.db.run('INSERT INTO slots (station, no, updated_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', code, no, this.ctx.now());
    this.ctx.db.run('DELETE FROM slots WHERE station = ? AND no > ?', code, capacity);
  }

  rotateSecret(code: string, actor: string): { secret: string } {
    this.row(code);
    const secret = randomToken();
    this.ctx.db.run('UPDATE stations SET secret_hash = ? WHERE code = ?', hashSecret(secret), code);
    this.ctx.audit(actor, 'station.rotate_secret', code);
    return { secret };
  }

  setDisabled(code: string, no: number, disabled: boolean, actor: string): void {
    this.ctx.db.run('UPDATE slots SET disabled = ? WHERE station = ? AND no = ?', disabled ? 1 : 0, code, no);
    this.ctx.audit(actor, disabled ? 'slot.disable' : 'slot.enable', `${code}/${no}`);
    this.ctx.emit({ type: 'station', code });
    this.ctx.emit({ type: 'catalog' });
  }

  authenticate(code: string, secret: string): boolean {
    const s = this.ctx.db.get<{ secret_hash: string }>('SELECT secret_hash FROM stations WHERE code = ? AND active = 1', code);
    return s !== undefined && verifySecret(secret, s.secret_hash);
  }

  view(code: string): { nameZh: string; nameEn: string; capacity: number; upper: number } {
    const s = this.row(code);
    return { nameZh: s.name_zh, nameEn: s.name_en, capacity: s.capacity, upper: s.upper };
  }

  seen(code: string): void {
    this.ctx.db.run('UPDATE stations SET last_seen_at = ? WHERE code = ?', this.ctx.now(), code);
  }

  config(code: string): StationConfig {
    const s = this.row(code);
    const p = this.ctx.policy();
    return {
      code, nameZh: s.name_zh, nameEn: s.name_en, publicUrl: this.ctx.publicUrl, qrKey: s.qr_key, cardKey: this.ctx.cardKey,
      pickupSeconds: p.pickupSeconds, chooseSeconds: p.chooseSeconds,
      upper: s.upper,
      disabledSlots: this.ctx.db.all<{ no: number }>(`SELECT s.no FROM slots s WHERE s.station = ? AND (s.disabled = 1 OR ${DAMAGED}) ORDER BY s.no`, code).map((r) => r.no),
      models: models(this.ctx),
      slotModels: Object.fromEntries(this.ctx.db.all<{ no: number; m: string }>('SELECT no, model_id AS m FROM slots WHERE station = ? AND model_id IS NOT NULL', code).map((r) => [r.no, r.m])),
    };
  }

  offlinePass(): OfflinePass {
    const { db, now } = this.ctx;
    return {
      cards: db.all<{ hash: string }>("SELECT c.hash FROM cards c JOIN users u ON u.id = c.user_id WHERE u.status = 'active' AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.user_id = u.id AND r.status = 'active')").map((r) => r.hash),
      issuedAt: now(),
    };
  }

  // --- is this phone really at the station? ---

  checkQr(code: string, k: string): boolean {
    const { qr_key } = this.row(code);
    const now = this.ctx.now();
    return [0, -1, -2, 1].some((d) => safeEqual(qrCodeAt(qr_key, now + d * QR_STEP), k));
  }

  /** The phone tap tag counts its own taps, so a copied link is refused the second time. */
  checkPhoneTag(uid: string, counter: number): string {
    const t = this.ctx.db.get<{ station: string; counter: number }>('SELECT station, counter FROM phone_tags WHERE uid = ?', uid);
    if (!t) throw new AppError('presence_required', 403);
    if (counter <= t.counter) throw new AppError('presence_expired', 410);
    this.ctx.db.run('UPDATE phone_tags SET counter = ? WHERE uid = ?', counter, uid);
    return t.station;
  }

  grantPresence(code: string): { presence: string; expiresAt: number } {
    this.row(code);
    const presence = randomToken();
    const expiresAt = this.ctx.now() + PRESENCE_TTL;
    this.ctx.db.run("INSERT INTO codes (hash, kind, data, expires_at) VALUES (?, 'presence', ?, ?)", sha256Hex(presence), code, expiresAt);
    return { presence, expiresAt };
  }

  /** Good for one loan. `keep` when the attempt failed for a reason the student can fix. */
  usePresence(presence: string | undefined, code: string): { spend(): void } {
    if (!this.ctx.policy().requirePresence) return { spend() {} };
    if (!presence) throw new AppError('presence_required', 403);
    const key = sha256Hex(presence);
    const row = this.ctx.db.get<{ data: string; expires_at: number }>("SELECT data, expires_at FROM codes WHERE hash = ? AND kind = 'presence'", key);
    if (!row || row.data !== code || row.expires_at < this.ctx.now()) throw new AppError('presence_expired', 410);
    return { spend: () => void this.ctx.db.run('DELETE FROM codes WHERE hash = ?', key) };
  }

  // --- events ---

  /** Applies an event once. A resend gets the first answer back. */
  handle<K extends keyof StationEvents>(station: string, id: string, type: K, data: StationEvents[K]['in'], at: number): StationEvents[K]['out'] {
    const { db } = this.ctx;
    const when = Math.min(at, this.ctx.now());
    // This says how things are, not what happened: twice is harmless, and it comes all day, so it isn't written down
    if (type === 'snapshot') return db.tx(() => this.apply(station, type, data, when)) as StationEvents[K]['out'];
    const done = db.get<{ result: string }>('SELECT result FROM station_events WHERE id = ?', id);
    if (done) return JSON.parse(done.result) as StationEvents[K]['out'];
    return db.tx(() => {
      const result = this.apply(station, type, data, when);
      db.run('INSERT INTO station_events (id, station, type, result, at) VALUES (?, ?, ?, ?, ?)', id, station, type, JSON.stringify(result ?? null), this.ctx.now());
      return result as StationEvents[K]['out'];
    });
  }

  private apply(station: string, type: keyof StationEvents, data: unknown, at: number): unknown {
    switch (type) {
      case 'rental.picked_up':
        this.rentals.pickedUp((data as StationEvents['rental.picked_up']['in']).rentalId, at);
        return null;
      case 'rental.timeout':
        this.rentals.cancel((data as StationEvents['rental.timeout']['in']).rentalId);
        return null;
      case 'umbrella.hung': {
        const d = data as StationEvents['umbrella.hung']['in'];
        return this.rentals.hung(station, d.slot, at, d.rentalId);
      }
      case 'umbrella.removed':
        this.rentals.removed(station, (data as StationEvents['umbrella.removed']['in']).slot);
        return null;
      case 'offline.rental': {
        const d = data as StationEvents['offline.rental']['in'];
        this.rentals.lentOffline(station, d.slot, d.card, at);
        return null;
      }
      case 'offline.return': {
        const d = data as StationEvents['offline.return']['in'];
        this.rentals.returnedOffline(station, d.slot, d.card, at);
        return null;
      }
      case 'snapshot':
        this.reconcile(station, (data as StationEvents['snapshot']['in']).slots);
        return null;
      case 'fault': {
        const d = data as StationEvents['fault']['in'];
        this.ctx.db.run("INSERT INTO alerts (kind, station, detail, at) VALUES ('slot_fault', ?, ?, ?)", station, `slot ${d.slot}: ${d.code}`, this.ctx.now());
        this.ctx.emit({ type: 'alert', kind: 'slot_fault', station, detail: `${d.slot} ${d.code}` });
        return null;
      }
    }
  }

  /** The hardware is the truth. Compare what the slots hold with what we believe and settle every difference. */
  private reconcile(station: string, slots: SlotReport[]): void {
    const { db, now } = this.ctx;
    for (const s of slots) {
      const known = this.rentals.slot(station, s.no);
      if (s.held && known.hang_id === null) this.rentals.hung(station, s.no, now() - (s.age ?? 0), null);
      else if (!s.held && !s.fault && known.hang_id !== null) this.rentals.removed(station, s.no);
      const state = s.fault ? 'fault' : s.held ? 'docked' : 'empty';
      if (known.state !== state) this.rentals.setState(station, s.no, state);
      if (!s.fault) db.run("UPDATE alerts SET cleared_at = ? WHERE kind = 'slot_fault' AND station = ? AND detail LIKE ? AND cleared_at IS NULL", now(), station, `slot ${s.no}:%`);
    }
    this.ctx.emit({ type: 'station', code: station });
  }
}
