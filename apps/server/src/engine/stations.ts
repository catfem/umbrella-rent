import { AppError, type OfflinePass, type SlotReport, type StationConfig, type StationEvents } from '@ckasa/core';
import { hashSecret, hmacHex, randomToken, safeEqual, sha256Hex, verifySecret } from '../platform.ts';
import type { Ctx } from './context.ts';
import type { Rentals } from './rentals.ts';
import { models } from './views.ts';

export interface StationInput {
  code: string; nameZh: string; nameEn: string; locationZh: string; locationEn: string; capacity: number; sort: number;
}

export const QR_STEP = 30_000;
/** How long after scanning a phone may still use the code, so signing in for the first time fits. */
const PRESENCE_TTL = 10 * 60_000;

export function qrCodeAt(qrKey: string, t: number): string {
  return hmacHex(qrKey, String(Math.floor(t / QR_STEP))).slice(0, 10);
}

export class Stations {
  constructor(private ctx: Ctx, private rentals: Rentals) {}

  private row(code: string) {
    const s = this.ctx.db.get<{ code: string; name_zh: string; name_en: string; qr_key: string; secret_hash: string; capacity: number }>('SELECT * FROM stations WHERE code = ? AND active = 1', code);
    if (!s) throw new AppError('station_unknown', 404);
    return s;
  }

  create(i: StationInput, actor: string | null): { secret: string } {
    if (!/^[A-Z0-9]{2,8}$/.test(i.code) || !Number.isInteger(i.capacity) || i.capacity < 1 || i.capacity > 30) throw new AppError('bad_request');
    if (this.ctx.db.get('SELECT 1 FROM stations WHERE code = ?', i.code)) throw new AppError('conflict', 409);
    const secret = randomToken();
    this.ctx.db.tx(() => {
      this.ctx.db.run('INSERT INTO stations (code, name_zh, name_en, location_zh, location_en, capacity, sort, secret_hash, qr_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        i.code, i.nameZh, i.nameEn, i.locationZh, i.locationEn, i.capacity, i.sort, hashSecret(secret), randomToken());
      this.resize(i.code, i.capacity);
      this.ctx.audit(actor, 'station.create', i.code);
    });
    this.ctx.emit({ type: 'catalog' });
    return { secret };
  }

  update(code: string, i: Omit<StationInput, 'code'>, actor: string): void {
    this.row(code);
    if (!Number.isInteger(i.capacity) || i.capacity < 1 || i.capacity > 30) throw new AppError('bad_request');
    this.ctx.db.tx(() => {
      if (this.ctx.db.get('SELECT 1 FROM umbrellas WHERE station = ? AND slot > ?', code, i.capacity)) throw new AppError('conflict', 409);
      this.ctx.db.run('UPDATE stations SET name_zh = ?, name_en = ?, location_zh = ?, location_en = ?, capacity = ?, sort = ? WHERE code = ?',
        i.nameZh, i.nameEn, i.locationZh, i.locationEn, i.capacity, i.sort, code);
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

  view(code: string): { nameZh: string; nameEn: string; capacity: number } {
    const s = this.row(code);
    return { nameZh: s.name_zh, nameEn: s.name_en, capacity: s.capacity };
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
      disabledSlots: this.ctx.db.all<{ no: number }>('SELECT no FROM slots WHERE station = ? AND disabled = 1', code).map((r) => r.no),
      models: models(this.ctx),
      tagModels: Object.fromEntries(this.ctx.db.all<{ uid: string; m: string }>('SELECT t.uid, u.model_id AS m FROM tags t JOIN umbrellas u ON u.id = t.umbrella_id').map((r) => [r.uid, r.m])),
      beacons: this.ctx.db.all<{ b: string }>('SELECT beacon AS b FROM umbrellas WHERE beacon IS NOT NULL ORDER BY beacon').map((r) => r.b),
    };
  }

  offlinePass(): OfflinePass {
    const { db, now } = this.ctx;
    return {
      cards: db.all<{ hash: string }>("SELECT c.hash FROM cards c JOIN users u ON u.id = c.user_id WHERE u.status = 'active' AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.user_id = u.id AND r.status = 'active')").map((r) => r.hash),
      basicTags: db.all<{ uid: string }>("SELECT t.uid FROM tags t JOIN umbrellas u ON u.id = t.umbrella_id JOIN models m ON m.id = u.model_id WHERE m.is_default = 1 AND u.status NOT IN ('maintenance','retired')").map((r) => r.uid),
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
    // These say how things are, not what happened: twice is harmless, and they come all day, so they aren't written down
    if (type === 'snapshot' || type === 'beacons') return db.tx(() => this.apply(station, type, data, when)) as StationEvents[K]['out'];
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
      case 'rental.picked_up': {
        const d = data as StationEvents['rental.picked_up']['in'];
        this.rentals.setSlot(station, d.slot, 'empty', null);
        this.rentals.pickedUp(d.rentalId, at);
        return null;
      }
      case 'rental.timeout':
        this.rentals.cancel((data as StationEvents['rental.timeout']['in']).rentalId);
        return null;
      case 'umbrella.returned': {
        const d = data as StationEvents['umbrella.returned']['in'];
        return this.rentals.docked(station, d.slot, d.tag, at);
      }
      case 'umbrella.removed': {
        const d = data as StationEvents['umbrella.removed']['in'];
        this.rentals.removed(station, d.slot, d.tag);
        return null;
      }
      case 'offline.rental': {
        const d = data as StationEvents['offline.rental']['in'];
        this.rentals.setSlot(station, d.slot, 'empty', null);
        this.rentals.lentOffline(station, d.slot, d.tag, d.card, at);
        return null;
      }
      case 'snapshot':
        this.reconcile(station, (data as StationEvents['snapshot']['in']).slots);
        return null;
      case 'beacons':
        this.rentals.beaconsSeen(station, (data as StationEvents['beacons']['in']).seen);
        return null;
      case 'fault': {
        const d = data as StationEvents['fault']['in'];
        this.ctx.db.run("INSERT INTO alerts (kind, station, detail, at) VALUES ('slot_fault', ?, ?, ?)", station, `slot ${d.slot}: ${d.code}`, this.ctx.now());
        this.ctx.emit({ type: 'alert', kind: 'slot_fault', station, detail: `${d.slot} ${d.code}` });
        return null;
      }
    }
  }

  /**
   * The hardware is the truth. Compare what the slots hold with what we believe and settle
   * every difference: arrivals first, so an umbrella moved between slots isn't reported missing.
   */
  private reconcile(station: string, slots: SlotReport[]): void {
    const { db } = this.ctx;
    const known = new Map(db.all<{ slot: number; id: string }>('SELECT slot, id FROM umbrellas WHERE station = ? AND slot IS NOT NULL', station).map((r) => [r.slot, r.id]));
    for (const s of slots) {
      if (!s.tag) continue;
      const umb = this.rentals.byTag(s.tag);
      const state = db.get<{ state: string }>('SELECT state FROM slots WHERE station = ? AND no = ?', station, s.no)?.state;
      if (umb && known.get(s.no) === umb.id && state === 'docked') continue;
      this.rentals.docked(station, s.no, s.tag, this.ctx.now() - (s.age ?? 0));
    }
    for (const s of slots) {
      if (s.fault) this.rentals.setSlot(station, s.no, 'fault', null);
      else if (!s.seated && !s.tag) {
        const still = db.get<{ id: string }>('SELECT id FROM umbrellas WHERE station = ? AND slot = ?', station, s.no);
        if (still) this.rentals.removed(station, s.no, null);
        else this.rentals.setSlot(station, s.no, 'empty', null);
      }
      if (!s.fault) db.run("UPDATE alerts SET cleared_at = ? WHERE kind = 'slot_fault' AND station = ? AND detail LIKE ? AND cleared_at IS NULL", this.ctx.now(), station, `slot ${s.no}:%`);
      if (!s.tag || this.rentals.byTag(s.tag)) db.run("UPDATE alerts SET cleared_at = ? WHERE kind = 'unknown_tag' AND station = ? AND detail LIKE ? AND cleared_at IS NULL", this.ctx.now(), station, `slot ${s.no}:%`);
      if (s.tag && !s.fault && db.get<{ state: string }>('SELECT state FROM slots WHERE station = ? AND no = ?', station, s.no)?.state === 'fault') {
        this.rentals.setSlot(station, s.no, 'docked', null);
      }
    }
    this.ctx.emit({ type: 'station', code: station });
  }
}
