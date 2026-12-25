import {
  AppError, DAY, dueDate, layerOf, maskName, MINUTE, schoolDaysLate,
  type Layer, type ModelOption, type RentalSource, type ReportKind, type ReturnReceipt, type ReturnTicket, type TapResult, type UnlockOrder,
} from '@ckasa/core';
import { randomId } from '../platform.ts';
import type { Ctx } from './context.ts';
import type { UserRow, Users } from './users.ts';
import { DAMAGED, models, type RentalRow, stationViews } from './views.ts';

export interface SlotRow { station: string; no: number; state: string; disabled: number; model_id: string | null; hang_id: number | null }
/** One umbrella, hung up once. `rental_id` is the loan that ended with it, `settled_at` when nobody needs to ask about it any more. */
export interface HangRow { id: number; station: string; slot: number; at: number; rental_id: string | null; settled_at: number | null }

const KEEP_LOANS = 365 * DAY;
/** Hang it up, then tap. This long after the first the second still belongs to it. */
const CLAIM_WITHIN = 10 * MINUTE;
/** The same thing told twice by a station whose line dropped */
const SAME = 10 * MINUTE;

const HELD = "EXISTS (SELECT 1 FROM rentals r WHERE r.from_station = s.station AND r.from_slot = s.no AND r.status = 'reserved')";
const LENDABLE = `s.state = 'docked' AND s.disabled = 0 AND NOT ${HELD} AND NOT ${DAMAGED}`;

interface ChooseSession { userId: string; station: string; source: RentalSource; expiresAt: number }

/**
 * Who has an umbrella out. The umbrellas themselves carry nothing and are all alike to us: a loan is between a
 * student and the school, and it ends when that student hangs one up.
 */
export class Rentals {
  /** Someone is standing at the kiosk choosing. Short-lived, so memory is the right place. */
  private choosing = new Map<string, ChooseSession>();

  constructor(private ctx: Ctx, private users: Users) {}

  slot(station: string, no: number): SlotRow {
    const s = this.ctx.db.get<SlotRow>('SELECT station, no, state, disabled, model_id, hang_id FROM slots WHERE station = ? AND no = ?', station, no);
    if (!s) throw new AppError('not_found', 404);
    return s;
  }

  /** What each model costs here and now, and whether this student can take it. */
  options(user: UserRow, station: string): ModelOption[] {
    const broke = this.users.owes(user.id) > this.ctx.policy().maxDebt;
    const counts = this.ctx.db.all<{ model_id: string; n: number }>(`SELECT s.model_id, COUNT(*) AS n FROM slots s WHERE s.station = ? AND ${LENDABLE} GROUP BY s.model_id`, station);
    return models(this.ctx).map((m) => ({
      modelId: m.id,
      price: m.price,
      available: counts.find((c) => c.model_id === m.id)?.n ?? 0,
      blocked: broke && !m.isDefault ? ('owes_too_much' as const) : null,
    }));
  }

  private open(userId: string): RentalRow | undefined {
    return this.ctx.db.get<RentalRow>("SELECT * FROM rentals WHERE user_id = ? AND status IN ('reserved','active')", userId);
  }

  /** A card was tapped or a student number accepted at the kiosk: they want to bring one back, or to take one. */
  greet(user: UserRow, station: string, source: RentalSource): TapResult {
    const open = this.open(user.id);
    // Whatever else is wrong, an umbrella can always come back
    if (open?.status === 'active') {
      const done = this.giveBack(user, station);
      return 'receipt' in done ? { kind: 'returned', ...done } : { kind: 'return', ticket: done };
    }
    const name = maskName(user.name);
    const owes = this.users.owes(user.id);
    if (user.status !== 'active') return { kind: 'blocked', name, reason: 'suspended', owes };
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

  private upper(station: string): number {
    return this.ctx.db.get<{ upper: number }>('SELECT upper FROM stations WHERE code = ?', station)?.upper ?? 0;
  }

  /** Picks the umbrella that has been drying longest and holds it while the slot unlocks. */
  reserve(userId: string, station: string, modelId: string | null, source: RentalSource, o: { lower?: boolean } = {}): UnlockOrder {
    const { db, now } = this.ctx;
    const order = db.tx(() => {
      const user = this.users.get(userId);
      if (user.status !== 'active') throw new AppError('suspended', 403);
      const open = this.open(userId);
      if (open?.status === 'active') throw new AppError('already_renting', 409);
      if (open) this.cancel(open.id);
      const model = models(this.ctx).find((m) => (modelId ? m.id === modelId : m.isDefault));
      if (!model) throw new AppError('model_unavailable', 404);
      if (!model.isDefault && this.users.owes(userId) > this.ctx.policy().maxDebt) throw new AppError('owes_too_much', 403);
      const upper = this.upper(station);
      // One that nobody has claimed goes last: whoever hung it up may still tap
      const s = db.get<SlotRow>(
        `SELECT s.* FROM slots s LEFT JOIN hangs h ON h.id = s.hang_id
         WHERE s.station = ? AND s.model_id = ? AND ${LENDABLE} ${o.lower ? `AND s.no > ${upper}` : ''}
         ORDER BY ${user.low ? `s.no <= ${upper},` : ''} h.settled_at IS NULL, h.at, s.no LIMIT 1`, station, model.id);
      if (!s) throw new AppError('model_unavailable', 409);
      const p = this.ctx.policy();
      const dueAt = dueDate(now(), p.loanSchoolDays, p.dueHour, this.ctx.calendar());
      const id = randomId('r');
      db.run(`INSERT INTO rentals (id, user_id, model_id, status, source, from_station, from_slot, price, created_at, due_at)
              VALUES (?, ?, ?, 'reserved', ?, ?, ?, ?, ?, ?)`, id, userId, model.id, source, station, s.no, model.price, now(), dueAt);
      const lower = layerOf(s.no, upper) === 'upper' && !!db.get(`SELECT 1 FROM slots s WHERE s.station = ? AND s.model_id = ? AND s.no > ? AND ${LENDABLE}`, station, model.id, upper);
      return { rentalId: id, slot: s.no, modelId: model.id, name: maskName(user.name), price: model.price, dueAt, lower };
    });
    this.changed(station, userId);
    return order;
  }

  /** The slot that opened is out of their reach: the same umbrella, one layer down. */
  lowerInstead(rentalId: string, station: string): UnlockOrder {
    return this.ctx.db.tx(() => {
      const r = this.ctx.db.get<RentalRow>("SELECT * FROM rentals WHERE id = ? AND from_station = ? AND status = 'reserved'", rentalId, station);
      if (!r) throw new AppError('conflict', 409);
      return this.reserve(r.user_id, station, r.model_id, r.source as RentalSource, { lower: true });
    });
  }

  pickedUp(rentalId: string, at = this.ctx.now()): void {
    const { db } = this.ctx;
    const r = db.get<RentalRow>('SELECT * FROM rentals WHERE id = ?', rentalId);
    if (!r || r.status === 'active' || r.status === 'returned' || r.status === 'lost') return;
    const went = db.tx(() => {
      // The slot was slow and the hold had already lapsed, but the umbrella really did leave
      db.run("UPDATE rentals SET status = 'cancelled' WHERE status = 'reserved' AND id != ? AND (user_id = ? OR (from_station = ? AND from_slot = ?))", rentalId, r.user_id, r.from_station, r.from_slot);
      const busy = db.get("SELECT 1 FROM rentals WHERE id != ? AND status = 'active' AND user_id = ?", rentalId, r.user_id);
      this.emptied(r.from_station, r.from_slot, busy ? null : rentalId);
      if (busy) return false;
      db.run("UPDATE rentals SET status = 'active', picked_up_at = ? WHERE id = ?", at, rentalId);
      if (r.price > 0) this.charge(r.user_id, r.id, 'loan', r.price, at);
      return true;
    });
    if (went) this.ctx.emit({ type: 'notify', userId: r.user_id, kind: 'picked_up', data: { ...this.modelName(r.model_id), dueAt: r.due_at } });
    this.changed(r.from_station, r.user_id);
  }

  cancel(rentalId: string): void {
    const r = this.ctx.db.get<RentalRow>('SELECT * FROM rentals WHERE id = ?', rentalId);
    if (!r || r.status !== 'reserved') return;
    this.ctx.db.run("UPDATE rentals SET status = 'cancelled' WHERE id = ?", rentalId);
    this.changed(r.from_station, r.user_id);
  }

  /** The station lent a basic umbrella while it was cut off from the network. */
  lentOffline(station: string, no: number, card: string, at: number): void {
    const { db } = this.ctx;
    const user = this.users.byCard(card);
    const open = user && this.open(user.id);
    // Told twice, because the line dropped before our answer got through
    if (user && db.get("SELECT 1 FROM rentals WHERE user_id = ? AND source = 'offline' AND from_station = ? AND from_slot = ? AND ABS(picked_up_at - ?) < ?", user.id, station, no, at, SAME)) return;
    if (!user || open?.status === 'active') return this.removed(station, no);
    if (open) this.cancel(open.id);
    const p = this.ctx.policy();
    const id = randomId('r');
    const model = this.slot(station, no).model_id ?? this.defaultModel();
    db.run(`INSERT INTO rentals (id, user_id, model_id, status, source, from_station, from_slot, price, created_at, due_at)
            VALUES (?, ?, ?, 'cancelled', 'offline', ?, ?, 0, ?, ?)`, id, user.id, model, station, no, at, dueDate(at, p.loanSchoolDays, p.dueHour, this.ctx.calendar()));
    this.pickedUp(id, at);
  }

  // --- coming back ---

  /** Hung up here a moment ago, and nobody has said whose it is. In a queue the first to hang is the first to tap. */
  private waiting(station: string): HangRow | undefined {
    const { db, now } = this.ctx;
    const since = (ms: number, order: string) =>
      db.get<HangRow>(`SELECT * FROM hangs WHERE station = ? AND settled_at IS NULL AND at >= ? ORDER BY at ${order}, id ${order} LIMIT 1`, station, now() - ms);
    // Further back, someone probably walked off without tapping, and the last one is the likelier match
    return since(MINUTE, 'ASC') ?? since(CLAIM_WITHIN, 'DESC');
  }

  /** This student is at the station and has one out. Either it hangs there already, or the next one to be hung up is theirs. */
  giveBack(user: UserRow, station: string): { slot: number; receipt: ReturnReceipt } | ReturnTicket {
    const r = this.open(user.id);
    if (r?.status !== 'active') throw new AppError('not_found', 404);
    const hang = this.waiting(station);
    if (hang) return { slot: hang.slot, receipt: this.claim(hang, r) };
    const model = models(this.ctx, true).find((m) => m.id === r.model_id)!;
    const layer: Layer | null = this.upper(station) === 0 ? null : model.long || user.low ? 'lower' : 'upper';
    return { rentalId: r.id, name: maskName(user.name), modelId: r.model_id, dueAt: r.due_at, overdue: this.ctx.now() > r.due_at, layer };
  }

  /** An umbrella clicked into a slot. With `rentalId` its student tapped first and the loan ends here, otherwise we wait for a card. */
  hung(station: string, no: number, atRaw: number, rentalId: string | null): ReturnReceipt | null {
    const { db, now } = this.ctx;
    const at = Math.min(atRaw, now());
    const r = rentalId ? db.get<RentalRow>("SELECT * FROM rentals WHERE id = ? AND status IN ('active','lost')", rentalId) : undefined;
    const receipt = db.tx(() => {
      const hang = this.hang(station, no, at);
      return r ? this.close(r, station, no, at, hang) : null;
    });
    if (r && receipt) this.thank(r, receipt);
    this.changed(station, r?.user_id ?? null);
    return receipt;
  }

  private hang(station: string, no: number, at: number): number {
    const { db } = this.ctx;
    if (this.slot(station, no).hang_id !== null) this.emptied(station, no, null);
    db.run('INSERT INTO hangs (station, slot, at) VALUES (?, ?, ?)', station, no, at);
    const id = db.get<{ id: number }>('SELECT MAX(id) AS id FROM hangs')!.id;
    // Until someone says whose it was, take it for the ordinary kind
    db.run("UPDATE slots SET state = 'docked', hang_id = ?, model_id = ?, updated_at = ? WHERE station = ? AND no = ?", id, this.defaultModel(), this.ctx.now(), station, no);
    return id;
  }

  /** This loan ended with that umbrella. It may have been lent on in the meantime, which changes nothing. */
  claim(hang: HangRow, r: RentalRow): ReturnReceipt {
    const receipt = this.ctx.db.tx(() => this.close(r, hang.station, hang.slot, hang.at, hang.id));
    this.thank(r, receipt);
    this.changed(hang.station, r.user_id);
    return receipt;
  }

  /** Hung up and tapped while the line was down. */
  returnedOffline(station: string, no: number, card: string, at: number): void {
    const { db } = this.ctx;
    const user = this.users.byCard(card);
    if (!user || db.get('SELECT 1 FROM rentals WHERE user_id = ? AND to_station = ? AND to_slot = ? AND ABS(returned_at - ?) < ?', user.id, station, no, at, SAME)) return;
    const r = this.open(user.id);
    if (r?.status !== 'active') return;
    const known = db.get<HangRow>('SELECT * FROM hangs WHERE station = ? AND slot = ? AND settled_at IS NULL AND ABS(at - ?) < ? ORDER BY id DESC LIMIT 1', station, no, at, SAME);
    if (known) this.claim(known, r);
    else this.hung(station, no, at, r.id);
  }

  private close(r: RentalRow, station: string, no: number | null, atRaw: number, hang: number | null): ReturnReceipt {
    const { db, now } = this.ctx;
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
    db.run("UPDATE rentals SET status = 'returned', returned_at = ?, to_station = ?, to_slot = ?, late_fee = ?, price = ?, claim_station = NULL, claim_at = NULL WHERE id = ?", at, station, no, lateFee, price, r.id);
    if (hang !== null) {
      db.run('UPDATE hangs SET rental_id = ?, settled_at = ? WHERE id = ?', r.id, now(), hang);
      if (db.get('SELECT 1 FROM slots WHERE hang_id = ?', hang)) {
        // Now we know what kind hangs there, and whether its student called it broken
        const kind = models(this.ctx).some((m) => m.id === r.model_id) ? r.model_id : this.defaultModel();
        db.run('UPDATE slots SET model_id = ? WHERE hang_id = ?', kind, hang);
        if (db.run('UPDATE reports SET station = ?, slot = ? WHERE rental_id = ? AND resolved_at IS NULL', station, no, r.id) > 0) this.ctx.emit({ type: 'catalog' });
      }
    }
    return { modelId: r.model_id, name: maskName(this.users.get(r.user_id).name), minutes: Math.round((at - start) / MINUTE), price, lateFee };
  }

  private thank(r: RentalRow, receipt: ReturnReceipt): void {
    this.ctx.emit({ type: 'notify', userId: r.user_id, kind: 'returned', data: { ...this.modelName(r.model_id), lateFee: receipt.lateFee } });
  }

  /** Handed in over the counter: hang it up later, the loan ends now, on the same terms as at a station. */
  returnedToOffice(rentalId: string, actor: string): ReturnReceipt {
    const r = this.ctx.db.get<RentalRow>("SELECT * FROM rentals WHERE id = ? AND status IN ('active','lost')", rentalId);
    if (!r) throw new AppError('not_found', 404);
    const receipt = this.ctx.db.tx(() => {
      this.ctx.audit(actor, 'rental.return', rentalId);
      return this.close(r, 'OFFICE', null, this.ctx.now(), null);
    });
    this.thank(r, receipt);
    this.changed(r.from_station, r.user_id);
    return receipt;
  }

  /** "I hung it up and forgot to tap." The office matches it, or doesn't: anyone could say so. */
  forgot(userId: string, rentalId: string, station: string): void {
    const { db, now } = this.ctx;
    const r = db.get<RentalRow>("SELECT * FROM rentals WHERE id = ? AND user_id = ? AND status = 'active'", rentalId, userId);
    if (!r) throw new AppError('not_found', 404);
    if (!db.get('SELECT 1 FROM hangs WHERE station = ? AND settled_at IS NULL AND at >= ?', station, r.picked_up_at ?? r.created_at)) throw new AppError('nothing_hung', 409);
    db.run('UPDATE rentals SET claim_station = ?, claim_at = ? WHERE id = ?', station, now(), rentalId);
    this.ctx.emit({ type: 'alert', kind: 'unclaimed', station, detail: '' });
    this.ctx.emit({ type: 'user', id: userId });
  }

  // --- slots ---

  /** Gone from its slot. A stain nobody has cleaned yet goes along with the loan and comes back with it. */
  private emptied(station: string, no: number, rentalId: string | null): void {
    const { db, now } = this.ctx;
    db.run("UPDATE slots SET state = 'empty', model_id = NULL, hang_id = NULL, updated_at = ? WHERE station = ? AND no = ?", now(), station, no);
    if (rentalId) db.run('UPDATE reports SET station = NULL, slot = NULL, rental_id = ? WHERE station = ? AND slot = ? AND resolved_at IS NULL', rentalId, station, no);
    else if (db.run('UPDATE reports SET resolved_at = ? WHERE station = ? AND slot = ? AND resolved_at IS NULL', now(), station, no) > 0) this.ctx.emit({ type: 'catalog' });
  }

  /** Slots staff opened from the admin page: taking that umbrella out is not a theft. */
  readonly serviceSlots = new Set<string>();

  /** Gone from its slot with no loan behind it. */
  removed(station: string, no: number): void {
    const { db, now } = this.ctx;
    const s = this.slot(station, no);
    if (s.hang_id !== null) {
      const pending = db.get<RentalRow>("SELECT * FROM rentals WHERE from_station = ? AND from_slot = ? AND status = 'reserved'", station, no);
      if (pending) return this.pickedUp(pending.id);
      const service = s.disabled || this.serviceSlots.has(`${station}/${no}`) || db.get(`SELECT 1 FROM slots s WHERE s.station = ? AND s.no = ? AND ${DAMAGED}`, station, no);
      if (!service) {
        db.run("INSERT INTO alerts (kind, station, detail, at) VALUES ('forced_removal', ?, ?, ?)", station, `slot ${no}`, now());
        this.ctx.emit({ type: 'alert', kind: 'forced_removal', station, detail: `${no}` });
      }
    }
    this.emptied(station, no, null);
    this.serviceSlots.delete(`${station}/${no}`);
    this.changed(station, null);
  }

  setState(station: string, no: number, state: 'empty' | 'docked' | 'fault'): void {
    this.ctx.db.run('UPDATE slots SET state = ?, updated_at = ? WHERE station = ? AND no = ?', state, this.ctx.now(), station, no);
  }

  // --- trouble ---

  declareLost(rentalId: string, actor: string): void {
    const { db, now } = this.ctx;
    const r = db.get<RentalRow>('SELECT * FROM rentals WHERE id = ?', rentalId);
    if (!r || r.status !== 'active') throw new AppError('not_found', 404);
    const model = models(this.ctx, true).find((m) => m.id === r.model_id)!;
    db.tx(() => {
      db.run("UPDATE rentals SET status = 'lost', claim_station = NULL, claim_at = NULL WHERE id = ?", rentalId);
      if (model.replacementCost > 0) this.charge(r.user_id, r.id, 'replacement', model.replacementCost, now());
      this.ctx.audit(actor, 'rental.lost', rentalId);
    });
    this.ctx.emit({ type: 'notify', userId: r.user_id, kind: 'lost_charged', data: { ...this.modelName(r.model_id), amount: model.replacementCost } });
    this.changed(r.from_station, r.user_id);
  }

  /** Something is wrong with the umbrella in this slot. It isn't lent again until someone has looked at it, unless it is only dirty. */
  reportSlot(station: string, no: number, userId: string | null, kind: ReportKind, note = ''): void {
    const s = this.slot(station, no);
    if (s.hang_id === null) throw new AppError('not_found', 404);
    const last = this.ctx.db.get<HangRow>('SELECT * FROM hangs WHERE id = ?', s.hang_id)?.rental_id ?? null;
    this.addReport({ rentalId: last, station, no, userId, kind, note });
  }

  /** The student who has it, or has just hung it up, says what is wrong. */
  reportLoan(rentalId: string, userId: string, kind: ReportKind, note = ''): void {
    const { db } = this.ctx;
    const r = db.get<RentalRow>("SELECT * FROM rentals WHERE id = ? AND user_id = ? AND status != 'cancelled'", rentalId, userId);
    if (!r) throw new AppError('not_found', 404);
    const at = db.get<{ station: string; no: number }>('SELECT s.station, s.no FROM slots s JOIN hangs h ON h.id = s.hang_id WHERE h.rental_id = ?', rentalId);
    this.addReport({ rentalId, station: at?.station ?? null, no: at?.no ?? null, userId, kind, note });
  }

  private addReport(p: { rentalId: string | null; station: string | null; no: number | null; userId: string | null; kind: ReportKind; note: string }): void {
    const { db, now } = this.ctx;
    const same = p.no === null
      ? db.get('SELECT 1 FROM reports WHERE rental_id = ? AND kind = ? AND resolved_at IS NULL', p.rentalId, p.kind)
      : db.get('SELECT 1 FROM reports WHERE station = ? AND slot = ? AND kind = ? AND resolved_at IS NULL', p.station, p.no, p.kind);
    if (same) return;
    db.run('INSERT INTO reports (id, rental_id, station, slot, user_id, kind, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', randomId('rep'), p.rentalId, p.station, p.no, p.userId, p.kind, p.note.slice(0, 500), now());
    this.ctx.emit({ type: 'alert', kind: 'damage', station: p.station, detail: `${p.no ?? ''} ${p.kind}`.trim() });
    if (p.station) {
      this.ctx.emit({ type: 'station', code: p.station });
      this.ctx.emit({ type: 'catalog' });
    }
  }

  // --- every now and then ---

  /** Run every minute: lapse stale holds, remind, chase. */
  sweep(): void {
    const { db, now } = this.ctx;
    const holdMs = this.ctx.policy().pickupSeconds * 1000 + MINUTE;
    for (const r of db.all<RentalRow>("SELECT * FROM rentals WHERE status = 'reserved' AND created_at < ?", now() - holdMs)) this.cancel(r.id);
    const notice = (r: RentalRow, kind: 'due_soon' | 'overdue') => {
      if (db.run('INSERT INTO notices (rental_id, kind, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', r.id, kind, now()) === 0) return;
      this.ctx.emit({ type: 'notify', userId: r.user_id, kind, data: { ...this.modelName(r.model_id), dueAt: r.due_at } });
    };
    // Someone who says it hangs in a station already is waiting for us, not the other way round
    for (const r of db.all<RentalRow>("SELECT * FROM rentals WHERE status = 'active' AND claim_at IS NULL")) {
      if (now() > r.due_at) notice(r, 'overdue');
      else if (r.due_at - now() < 2 * 60 * MINUTE) notice(r, 'due_soon');
    }
    this.stationAlerts();
    db.run('DELETE FROM codes WHERE expires_at < ?', now());
    db.run('DELETE FROM sessions WHERE expires_at < ?', now());
    db.run('DELETE FROM station_events WHERE at < ?', now() - 30 * DAY);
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
      db.run('DELETE FROM hangs WHERE at < ? AND id NOT IN (SELECT hang_id FROM slots WHERE hang_id IS NOT NULL)', old);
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

  /** One alert when a rack runs empty or full, or holds umbrellas nobody tapped for. Withdrawn by itself once that is over. */
  private stationAlerts(): void {
    const { db, now } = this.ctx;
    for (const s of stationViews(this.ctx)) {
      const unclaimed = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM hangs WHERE station = ? AND settled_at IS NULL AND at < ?', s.code, now() - CLAIM_WITHIN)!.n;
      for (const [kind, bad] of [['station_low', s.online && s.available === 0], ['station_full', s.online && s.free === 0], ['unclaimed', unclaimed > 0]] as const) {
        if (!s.online && kind !== 'unclaimed') continue;
        const open = db.get('SELECT 1 FROM alerts WHERE kind = ? AND station = ? AND cleared_at IS NULL', kind, s.code);
        if (bad && !open) {
          db.run('INSERT INTO alerts (kind, station, detail, at) VALUES (?, ?, ?, ?)', kind, s.code, '', now());
          this.ctx.emit({ type: 'alert', kind, station: s.code, detail: s.nameZh });
        } else if (!bad && open) db.run('UPDATE alerts SET cleared_at = ? WHERE kind = ? AND station = ? AND cleared_at IS NULL', now(), kind, s.code);
      }
    }
  }

  private defaultModel(): string {
    return this.ctx.db.get<{ id: string }>('SELECT id FROM models WHERE is_default = 1')!.id;
  }

  private modelName(id: string): { zh: string; en: string } {
    const m = this.ctx.db.get<{ zh: string; en: string }>('SELECT name_zh AS zh, name_en AS en FROM models WHERE id = ?', id)!;
    return { zh: m.zh, en: m.en };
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
