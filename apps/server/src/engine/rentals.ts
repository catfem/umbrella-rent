import {
  AppError, DAY, dueDate, maskName, MINUTE, schoolDaysLate,
  type ErrorCode, type ModelOption, type RentalSource, type ReportKind, type ReturnReceipt, type TapResult, type UnlockOrder,
} from '@ckasa/core';
import { randomId } from '../platform.ts';
import type { Ctx } from './context.ts';
import type { UserRow, Users } from './users.ts';
import { models, openRentalView, type RentalRow, stationViews } from './views.ts';

export interface UmbrellaRow {
  id: string; label: string; model_id: string; status: string; station: string | null; slot: number | null;
  docked_at: number | null; loans: number; beacon: string | null; note: string;
  seen_station: string | null; seen_at: number | null; seen_rssi: number | null;
}

const KEEP_LOANS = 365 * DAY;

interface ChooseSession { userId: string; station: string; source: RentalSource; expiresAt: number }

export class Rentals {
  /** Someone is standing at the kiosk choosing. Short-lived, so memory is the right place. */
  private choosing = new Map<string, ChooseSession>();

  constructor(private ctx: Ctx, private users: Users) {}

  umbrella(id: string): UmbrellaRow {
    const u = this.ctx.db.get<UmbrellaRow>('SELECT * FROM umbrellas WHERE id = ?', id);
    if (!u) throw new AppError('umbrella_unknown', 404);
    return u;
  }

  byTag(tag: string): UmbrellaRow | undefined {
    return this.ctx.db.get<UmbrellaRow>('SELECT u.* FROM tags t JOIN umbrellas u ON u.id = t.umbrella_id WHERE t.uid = ?', tag);
  }

  /** What each model costs here and now, and whether this student can take it. */
  options(user: UserRow, station: string): ModelOption[] {
    const broke = this.users.owes(user.id) > this.ctx.policy().maxDebt;
    const counts = this.ctx.db.all<{ model_id: string; n: number }>(
      `SELECT u.model_id, COUNT(*) AS n FROM umbrellas u
       JOIN slots s ON s.station = u.station AND s.no = u.slot AND s.state = 'docked' AND s.disabled = 0
       WHERE u.station = ? AND u.status = 'docked' AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.umbrella_id = u.id AND r.status = 'reserved')
       GROUP BY u.model_id`, station);
    return models(this.ctx).map((m) => ({
      modelId: m.id,
      price: m.price,
      available: counts.find((c) => c.model_id === m.id)?.n ?? 0,
      blocked: broke && !m.isDefault ? ('owes_too_much' as const) : null,
    }));
  }

  /** A card was tapped or a student number accepted at the kiosk. */
  greet(user: UserRow, station: string, source: RentalSource): TapResult {
    const name = maskName(user.name);
    const owes = this.users.owes(user.id);
    if (user.status !== 'active') return { kind: 'blocked', name, reason: 'suspended', owes };
    const open = openRentalView(this.ctx, user.id);
    if (open?.status === 'active') {
      return { kind: 'already', name, umbrella: open.umbrella, modelId: open.modelId, dueAt: open.dueAt, overdue: open.overdue };
    }
    // They walked off from an unlocked slot and came back: start clean
    if (open) this.cancel(open.id);
    const options = this.options(user, station);
    if (!options.some((o) => o.available > 0)) return { kind: 'none', name };
    const session = randomId('ks');
    for (const [k, s] of this.choosing) if (s.expiresAt < this.ctx.now()) this.choosing.delete(k);
    this.choosing.set(session, { userId: user.id, station, source, expiresAt: this.ctx.now() + MINUTE });
    return { kind: 'choose', session, name, options, owes };
  }

  chooseAtKiosk(session: string, station: string, modelId: string): UnlockOrder {
    const s = this.choosing.get(session);
    this.choosing.delete(session);
    if (!s || s.station !== station || s.expiresAt < this.ctx.now()) throw new AppError('link_expired', 410);
    return this.reserve(s.userId, station, modelId, s.source);
  }

  /** Picks the umbrella that has been drying longest and holds it while the slot unlocks. */
  reserve(userId: string, station: string, modelId: string | null, source: RentalSource): UnlockOrder {
    const { db, now } = this.ctx;
    const order = db.tx(() => {
      const user = this.users.get(userId);
      if (user.status !== 'active') throw new AppError('suspended', 403);
      const open = db.get<RentalRow>("SELECT * FROM rentals WHERE user_id = ? AND status IN ('reserved','active')", userId);
      if (open?.status === 'active') throw new AppError('already_renting', 409);
      if (open) this.cancel(open.id);
      const model = models(this.ctx).find((m) => (modelId ? m.id === modelId : m.isDefault));
      if (!model) throw new AppError('model_unavailable', 404);
      if (!model.isDefault && this.users.owes(userId) > this.ctx.policy().maxDebt) throw new AppError('owes_too_much', 403);
      const u = db.get<UmbrellaRow>(
        `SELECT u.* FROM umbrellas u JOIN slots s ON s.station = u.station AND s.no = u.slot AND s.state = 'docked' AND s.disabled = 0
         WHERE u.station = ? AND u.model_id = ? AND u.status = 'docked'
           AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.umbrella_id = u.id AND r.status = 'reserved')
         ORDER BY EXISTS (SELECT 1 FROM reports p WHERE p.umbrella_id = u.id AND p.resolved_at IS NULL AND p.kind != 'dirty'), u.docked_at, u.slot LIMIT 1`, station, model.id);
      if (!u) throw new AppError('model_unavailable', 409);
      const p = this.ctx.policy();
      const dueAt = dueDate(now(), p.loanSchoolDays, p.dueHour, this.ctx.calendar());
      const id = randomId('r');
      db.run(`INSERT INTO rentals (id, user_id, umbrella_id, model_id, status, source, from_station, from_slot, price, created_at, due_at)
              VALUES (?, ?, ?, ?, 'reserved', ?, ?, ?, ?, ?, ?)`, id, userId, u.id, model.id, source, station, u.slot!, model.price, now(), dueAt);
      const tag = db.get<{ uid: string }>('SELECT uid FROM tags WHERE umbrella_id = ? LIMIT 1', u.id)?.uid ?? '';
      return { rentalId: id, slot: u.slot!, tag, umbrella: u.label, modelId: model.id, name: maskName(user.name), price: model.price, dueAt };
    });
    this.changed(station, userId);
    return order;
  }

  pickedUp(rentalId: string, at = this.ctx.now()): void {
    const { db } = this.ctx;
    const r = db.get<RentalRow>('SELECT * FROM rentals WHERE id = ?', rentalId);
    if (!r || r.status === 'active' || r.status === 'returned' || r.status === 'lost') return;
    db.tx(() => {
      // The slot was slow and the hold had already lapsed, but the umbrella really did leave
      const taken = db.get("SELECT 1 FROM rentals WHERE id != ? AND status IN ('reserved','active') AND (user_id = ? OR umbrella_id = ?)", rentalId, r.user_id, r.umbrella_id);
      if (taken) {
        db.run("UPDATE rentals SET status = 'cancelled' WHERE status = 'reserved' AND id != ? AND (user_id = ? OR umbrella_id = ?)", rentalId, r.user_id, r.umbrella_id);
        if (db.get("SELECT 1 FROM rentals WHERE id != ? AND status = 'active' AND (user_id = ? OR umbrella_id = ?)", rentalId, r.user_id, r.umbrella_id)) return;
      }
      db.run("UPDATE rentals SET status = 'active', picked_up_at = ? WHERE id = ?", at, rentalId);
      db.run("UPDATE umbrellas SET status = 'rented', station = NULL, slot = NULL, docked_at = NULL, loans = loans + 1, seen_station = NULL, seen_at = NULL, seen_rssi = NULL WHERE id = ?", r.umbrella_id);
      if (r.price > 0) this.charge(r.user_id, r.id, 'loan', r.price, at);
    });
    this.ctx.emit({ type: 'notify', userId: r.user_id, kind: 'picked_up', data: { umbrella: this.umbrella(r.umbrella_id).label, dueAt: r.due_at } });
    this.changed(r.from_station, r.user_id);
  }

  cancel(rentalId: string): void {
    const r = this.ctx.db.get<RentalRow>('SELECT * FROM rentals WHERE id = ?', rentalId);
    if (!r || r.status !== 'reserved') return;
    this.ctx.db.run("UPDATE rentals SET status = 'cancelled' WHERE id = ?", rentalId);
    this.changed(r.from_station, r.user_id);
  }

  /** The station lent a basic umbrella while it was cut off from the network. */
  lentOffline(station: string, slot: number, tag: string, card: string, at: number): void {
    const { db } = this.ctx;
    const user = this.users.byCard(card);
    const umb = this.byTag(tag);
    if (!umb) return;
    const open = user && db.get<RentalRow>("SELECT * FROM rentals WHERE user_id = ? AND status IN ('reserved','active')", user.id);
    // Told twice, because the line dropped before our answer got through
    if (open?.status === 'active' && open.umbrella_id === umb.id) return;
    if (!user || open?.status === 'active') {
      this.removed(station, slot, tag);
      return;
    }
    if (open) this.cancel(open.id);
    const p = this.ctx.policy();
    const id = randomId('r');
    db.run(`INSERT INTO rentals (id, user_id, umbrella_id, model_id, status, source, from_station, from_slot, price, created_at, due_at)
            VALUES (?, ?, ?, ?, 'cancelled', 'offline', ?, ?, 0, ?, ?)`, id, user.id, umb.id, umb.model_id, station, slot, at, dueDate(at, p.loanSchoolDays, p.dueHour, this.ctx.calendar()));
    this.pickedUp(id, at);
  }

  /** An umbrella clicked into a slot. Whoever pushed it in, the loan it belongs to ends here. */
  docked(station: string, slot: number, tag: string, atRaw: number): ReturnReceipt {
    const { db, now } = this.ctx;
    const at = Math.min(atRaw, now());
    const umb = this.byTag(tag);
    if (!umb) {
      const before = db.get<{ unknown_tag: string | null }>('SELECT unknown_tag FROM slots WHERE station = ? AND no = ?', station, slot)?.unknown_tag;
      this.setSlot(station, slot, 'unknown_tag', tag);
      if (before !== tag) {
        db.run("INSERT INTO alerts (kind, station, detail, at) VALUES ('unknown_tag', ?, ?, ?)", station, `slot ${slot}: ${tag}`, now());
        this.ctx.emit({ type: 'alert', kind: 'unknown_tag', station, detail: `${slot}` });
      }
      this.ctx.emit({ type: 'station', code: station });
      return { kind: 'unknown_tag', umbrella: null, modelId: null, name: null, minutes: 0, price: 0, lateFee: 0 };
    }
    let receipt: ReturnReceipt = { kind: 'docked', umbrella: umb.label, modelId: umb.model_id, name: null, minutes: 0, price: 0, lateFee: 0 };
    let userId: string | null = null;
    db.tx(() => {
      const r = db.get<RentalRow>(
        "SELECT * FROM rentals WHERE umbrella_id = ? AND status IN ('reserved','active','lost') ORDER BY CASE status WHEN 'lost' THEN 1 ELSE 0 END, created_at DESC LIMIT 1", umb.id);
      if (r?.status === 'reserved') this.cancel(r.id);
      else if (r) {
        userId = r.user_id;
        receipt = this.close(r, umb, station, slot, at);
      }
      db.run('UPDATE umbrellas SET station = NULL, slot = NULL WHERE station = ? AND slot = ? AND id != ?', station, slot, umb.id);
      // A damaged umbrella stays damaged wherever it is hung, and one its borrower called broken waits for repair
      const broken = db.get("SELECT 1 FROM reports WHERE umbrella_id = ? AND resolved_at IS NULL AND kind != 'dirty' AND trusted = 1", umb.id);
      db.run("UPDATE umbrellas SET status = CASE WHEN ? OR status IN ('maintenance','retired') THEN 'maintenance' ELSE 'docked' END, docked_at = CASE WHEN station = ? AND slot = ? THEN docked_at ELSE ? END, station = ?, slot = ?, seen_station = NULL, seen_at = NULL, seen_rssi = NULL WHERE id = ?",
        broken ? 1 : 0, station, slot, at, station, slot, umb.id);
      this.setSlot(station, slot, 'docked', null);
      db.run("UPDATE alerts SET cleared_at = ? WHERE umbrella_id = ? AND kind IN ('missing','forced_removal','beacon_seen') AND cleared_at IS NULL", now(), umb.id);
    });
    if (userId) {
      this.ctx.emit({ type: 'notify', userId, kind: 'returned', data: { umbrella: umb.label, lateFee: receipt.lateFee } });
    }
    this.changed(station, userId);
    return receipt;
  }

  private close(r: RentalRow, umb: UmbrellaRow, station: string, slot: number | null, atRaw: number): ReturnReceipt {
    const { db } = this.ctx;
    const start = r.picked_up_at ?? r.created_at;
    const at = Math.max(atRaw, start);
    const model = models(this.ctx, true).find((m) => m.id === r.model_id)!;
    const lateFee = Math.min(schoolDaysLate(r.due_at, at, this.ctx.calendar()) * model.lateFeePerDay, model.replacementCost);
    const swap = at - start <= this.ctx.policy().freeSwapMinutes * MINUTE;
    let price = r.price;
    if (swap && r.price > 0) {
      this.charge(r.user_id, r.id, 'refund', -r.price, at);
      price = 0;
    }
    if (lateFee > 0) this.charge(r.user_id, r.id, 'late', lateFee, at);
    if (r.status === 'lost') {
      const charged = db.get<{ s: number }>("SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE rental_id = ? AND kind = 'replacement'", r.id)!.s;
      if (charged > 0) this.charge(r.user_id, r.id, 'refund', -charged, at);
    }
    db.run("UPDATE rentals SET status = 'returned', returned_at = ?, to_station = ?, to_slot = ?, late_fee = ?, price = ? WHERE id = ?", at, station, slot, lateFee, price, r.id);
    return {
      kind: 'returned', umbrella: umb.label, modelId: umb.model_id,
      name: maskName(this.users.get(r.user_id).name), minutes: Math.round((at - start) / MINUTE), price, lateFee,
    };
  }

  /** Handed in over the counter: hang it up later, the loan ends now, on the same terms as at a station. */
  returnedToOffice(rentalId: string, actor: string): ReturnReceipt {
    const { db, now } = this.ctx;
    const r = db.get<RentalRow>("SELECT * FROM rentals WHERE id = ? AND status IN ('active','lost')", rentalId);
    if (!r) throw new AppError('not_found', 404);
    const umb = this.umbrella(r.umbrella_id);
    const receipt = db.tx(() => {
      const done = this.close(r, umb, 'OFFICE', null, now());
      db.run("UPDATE umbrellas SET status = 'storage', seen_station = NULL, seen_at = NULL, seen_rssi = NULL WHERE id = ?", umb.id);
      this.ctx.audit(actor, 'rental.return', rentalId);
      return done;
    });
    this.ctx.emit({ type: 'notify', userId: r.user_id, kind: 'returned', data: { umbrella: umb.label, lateFee: receipt.lateFee } });
    this.changed(r.from_station, r.user_id);
    return receipt;
  }

  /** Gone from its slot with no loan behind it. */
  removed(station: string, slot: number, tag: string | null): void {
    const { db, now } = this.ctx;
    const umb = db.get<UmbrellaRow>('SELECT * FROM umbrellas WHERE station = ? AND slot = ?', station, slot) ?? (tag ? this.byTag(tag) : undefined);
    this.setSlot(station, slot, 'empty', null);
    if (umb && umb.station === station && umb.slot === slot) {
      const pending = db.get<RentalRow>("SELECT * FROM rentals WHERE umbrella_id = ? AND status = 'reserved'", umb.id);
      if (pending) {
        this.pickedUp(pending.id);
        return;
      }
      const service = umb.status === 'maintenance' || umb.status === 'retired' || this.serviceSlots.has(`${station}/${slot}`);
      db.run('UPDATE umbrellas SET status = ?, station = NULL, slot = NULL, docked_at = NULL WHERE id = ?', service ? (umb.status === 'docked' ? 'storage' : umb.status) : 'missing', umb.id);
      if (!service) {
        db.run("INSERT INTO alerts (kind, station, umbrella_id, detail, at) VALUES ('forced_removal', ?, ?, ?, ?)", station, umb.id, `slot ${slot}`, now());
        this.ctx.emit({ type: 'alert', kind: 'forced_removal', station, detail: umb.label });
      }
    }
    this.serviceSlots.delete(`${station}/${slot}`);
    this.changed(station, null);
  }

  /** Slots staff opened from the admin page: taking that umbrella out is not a theft. */
  readonly serviceSlots = new Set<string>();

  setSlot(station: string, no: number, state: string, unknownTag: string | null): void {
    this.ctx.db.run('UPDATE slots SET state = ?, unknown_tag = ?, updated_at = ? WHERE station = ? AND no = ?', state, unknownTag, this.ctx.now(), station, no);
  }

  declareLost(rentalId: string, actor: string): void {
    const { db, now } = this.ctx;
    const r = db.get<RentalRow>('SELECT * FROM rentals WHERE id = ?', rentalId);
    if (!r || r.status !== 'active') throw new AppError('not_found', 404);
    const model = models(this.ctx, true).find((m) => m.id === r.model_id)!;
    db.tx(() => {
      db.run("UPDATE rentals SET status = 'lost' WHERE id = ?", rentalId);
      db.run("UPDATE umbrellas SET status = 'lost' WHERE id = ?", r.umbrella_id);
      if (model.replacementCost > 0) this.charge(r.user_id, r.id, 'replacement', model.replacementCost, now());
      this.ctx.audit(actor, 'rental.lost', rentalId);
    });
    this.ctx.emit({ type: 'notify', userId: r.user_id, kind: 'lost_charged', data: { umbrella: this.umbrella(r.umbrella_id).label, amount: model.replacementCost } });
    this.changed(r.from_station, r.user_id);
  }

  /**
   * Something is wrong with an umbrella. It leaves circulation at once when the word comes from
   * someone who has had it in their hands: at the kiosk, staff, a recent borrower, or a second person.
   * One report from afar only moves it to the back of the queue, or a prankster could empty the racks.
   */
  report(umbrellaId: string, userId: string | null, kind: ReportKind, note: string): void {
    const { db, now } = this.ctx;
    const umb = this.umbrella(umbrellaId);
    const trusted = userId === null || this.users.get(userId).role !== 'student'
      || !!db.get("SELECT 1 FROM rentals WHERE umbrella_id = ? AND user_id = ? AND status != 'cancelled' AND created_at > ?", umbrellaId, userId, now() - 7 * DAY)
      || !!db.get("SELECT 1 FROM reports WHERE umbrella_id = ? AND user_id != ? AND kind != 'dirty' AND resolved_at IS NULL", umbrellaId, userId);
    db.tx(() => {
      const same = db.get('SELECT 1 FROM reports WHERE umbrella_id = ? AND kind = ? AND resolved_at IS NULL', umbrellaId, kind);
      if (!same) db.run('INSERT INTO reports (id, umbrella_id, user_id, kind, note, at, trusted) VALUES (?, ?, ?, ?, ?, ?, ?)', randomId('rep'), umbrellaId, userId, kind, note.slice(0, 500), now(), trusted ? 1 : 0);
      else if (trusted) db.run('UPDATE reports SET trusted = 1 WHERE umbrella_id = ? AND kind = ? AND resolved_at IS NULL', umbrellaId, kind);
      // Dirt can wait
      if (trusted && kind !== 'dirty' && umb.status === 'docked') db.run("UPDATE umbrellas SET status = 'maintenance' WHERE id = ?", umbrellaId);
    });
    this.ctx.emit({ type: 'alert', kind: 'damage', station: umb.station, detail: `${umb.label} ${kind}` });
    if (umb.station) this.ctx.emit({ type: 'station', code: umb.station });
  }

  /**
   * Locator beacons, heard by the stations.
   *
   * An umbrella on a normal loan is a person walking around school, so its position is
   * thrown away here, before it is stored. It is only kept once the loan is overdue,
   * or the umbrella is missing or lost.
   */
  beaconsSeen(station: string, seen: { id: string; rssi: number }[]): void {
    const { db, now } = this.ctx;
    for (const b of seen) {
      const u = db.get<UmbrellaRow>('SELECT * FROM umbrellas WHERE beacon = ?', b.id);
      if (!u || u.status === 'docked') continue;
      if (u.status === 'rented' && !db.get("SELECT 1 FROM rentals WHERE umbrella_id = ? AND status = 'active' AND due_at < ?", u.id, now())) continue;
      const fresh = u.seen_at !== null && now() - u.seen_at < 30_000;
      if (fresh && (u.seen_rssi ?? -127) > b.rssi && u.seen_station !== station) continue;
      const quiet = u.seen_at === null || now() - u.seen_at > 30 * MINUTE;
      db.run('UPDATE umbrellas SET seen_station = ?, seen_at = ?, seen_rssi = ? WHERE id = ?', station, now(), b.rssi, u.id);
      if (quiet && (u.status === 'missing' || u.status === 'lost')) {
        db.run("INSERT INTO alerts (kind, station, umbrella_id, detail, at) VALUES ('beacon_seen', ?, ?, ?, ?)", station, u.id, `${b.rssi} dBm`, now());
        this.ctx.emit({ type: 'alert', kind: 'beacon_seen', station, detail: u.label });
      }
    }
  }

  /** Run every minute: lapse stale holds, remind, chase. */
  sweep(): void {
    const { db, now } = this.ctx;
    const holdMs = this.ctx.policy().pickupSeconds * 1000 + MINUTE;
    for (const r of db.all<RentalRow>("SELECT * FROM rentals WHERE status = 'reserved' AND created_at < ?", now() - holdMs)) this.cancel(r.id);
    const notice = (r: RentalRow, kind: 'due_soon' | 'overdue') => {
      if (db.run('INSERT INTO notices (rental_id, kind, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', r.id, kind, now()) === 0) return;
      this.ctx.emit({ type: 'notify', userId: r.user_id, kind, data: { umbrella: this.umbrella(r.umbrella_id).label, dueAt: r.due_at } });
    };
    for (const r of db.all<RentalRow>("SELECT * FROM rentals WHERE status = 'active'")) {
      if (now() > r.due_at) notice(r, 'overdue');
      else if (r.due_at - now() < 2 * 60 * MINUTE) notice(r, 'due_soon');
    }
    this.stockAlerts();
    db.run('DELETE FROM codes WHERE expires_at < ?', now());
    db.run('DELETE FROM sessions WHERE expires_at < ?', now());
    db.run('DELETE FROM station_events WHERE at < ?', now() - 30 * 86_400_000);
  }

  /** Once a day: who borrowed what is forgotten after a year. What they paid or owe stays, as bare amounts. */
  forget(): void {
    const { db, now } = this.ctx;
    const old = now() - KEEP_LOANS;
    db.tx(() => {
      const gone = "SELECT id FROM rentals WHERE status IN ('returned','cancelled') AND created_at < ?";
      db.run(`UPDATE ledger SET rental_id = NULL WHERE rental_id IN (${gone})`, old);
      db.run(`DELETE FROM notices WHERE rental_id IN (${gone})`, old);
      db.run("DELETE FROM rentals WHERE status IN ('returned','cancelled') AND created_at < ?", old);
      db.run('UPDATE reports SET user_id = NULL WHERE at < ?', old);
      db.run('DELETE FROM audit WHERE at < ?', old);
      // Graduated, nothing out, nothing owed, no loan left to explain
      for (const u of db.all<{ id: string }>("SELECT id FROM users u WHERE status = 'left' AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.user_id = u.id)")) {
        if (this.users.owes(u.id) !== 0) continue;
        db.run('UPDATE reports SET user_id = NULL WHERE user_id = ?', u.id);
        db.run('DELETE FROM ledger WHERE user_id = ?', u.id);
        db.run('DELETE FROM users WHERE id = ?', u.id);
      }
    });
  }

  /** One alert when a rack runs empty or full, withdrawn by itself once someone has balanced it. */
  private stockAlerts(): void {
    const { db, now } = this.ctx;
    for (const s of stationViews(this.ctx)) {
      if (!s.online) continue;
      for (const [kind, bad] of [['station_low', s.available === 0], ['station_full', s.free === 0]] as const) {
        const open = db.get('SELECT 1 FROM alerts WHERE kind = ? AND station = ? AND cleared_at IS NULL', kind, s.code);
        if (bad && !open) {
          db.run('INSERT INTO alerts (kind, station, detail, at) VALUES (?, ?, ?, ?)', kind, s.code, '', now());
          this.ctx.emit({ type: 'alert', kind, station: s.code, detail: s.nameZh });
        } else if (!bad && open) db.run('UPDATE alerts SET cleared_at = ? WHERE kind = ? AND station = ? AND cleared_at IS NULL', now(), kind, s.code);
      }
    }
  }

  private charge(userId: string, rentalId: string, kind: 'loan' | 'late' | 'replacement' | 'refund', amount: number, at: number): void {
    this.ctx.db.run('INSERT INTO ledger (user_id, rental_id, kind, amount, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', userId, rentalId, kind, amount, at);
  }

  private changed(station: string, userId: string | null): void {
    this.ctx.emit({ type: 'station', code: station });
    this.ctx.emit({ type: 'passes' });
    if (userId) this.ctx.emit({ type: 'user', id: userId });
  }
}

export type { ErrorCode };
