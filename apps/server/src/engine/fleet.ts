import { AppError, type ReturnReceipt, type UmbrellaModel } from '@ckasa/core';
import type { Ctx } from './context.ts';
import type { HangRow, Rentals } from './rentals.ts';
import type { RentalRow } from './views.ts';

/** Models and racks, as the office manages them. */
export class Fleet {
  constructor(private ctx: Ctx, private rentals: Rentals) {}

  saveModel(m: UmbrellaModel, actor: string | null): void {
    const { db } = this.ctx;
    if (!/^[a-z0-9-]{2,20}$/.test(m.id) || !/^#[0-9a-fA-F]{6}$/.test(m.color)) throw new AppError('bad_request');
    // The promise to students: there is always a free umbrella to ask for.
    if (m.isDefault && (m.price !== 0 || !m.active)) throw new AppError('bad_request', 400, 'default_must_be_free');
    db.tx(() => {
      const current = db.get<{ id: string }>('SELECT id FROM models WHERE is_default = 1')?.id;
      if (current === m.id && !m.isDefault) throw new AppError('bad_request', 400, 'need_a_default');
      if (m.isDefault && current && current !== m.id) db.run('UPDATE models SET is_default = 0 WHERE id = ?', current);
      db.run(`INSERT INTO models (id, name_zh, name_en, desc_zh, desc_en, color, price, late_fee, replacement, is_long, is_default, sort, active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET name_zh = excluded.name_zh, name_en = excluded.name_en, desc_zh = excluded.desc_zh, desc_en = excluded.desc_en,
                color = excluded.color, price = excluded.price, late_fee = excluded.late_fee, replacement = excluded.replacement,
                is_long = excluded.is_long, is_default = excluded.is_default, sort = excluded.sort, active = excluded.active`,
        m.id, m.nameZh, m.nameEn, m.descZh, m.descEn, m.color, m.price, m.lateFeePerDay, m.replacementCost, m.long ? 1 : 0, m.isDefault ? 1 : 0, m.sort, m.active ? 1 : 0);
      this.ctx.audit(actor, 'model.save', m.id);
    });
    this.ctx.emit({ type: 'catalog' });
  }

  /** What hangs in this slot. The base can't see it, so new umbrellas other than the basic kind are told once. */
  setSlotModel(station: string, no: number, modelId: string, actor: string | null): void {
    const { db } = this.ctx;
    if (this.rentals.slot(station, no).hang_id === null) throw new AppError('not_found', 404);
    if (!db.get('SELECT 1 FROM models WHERE id = ? AND active = 1', modelId)) throw new AppError('model_unavailable', 404);
    db.run('UPDATE slots SET model_id = ? WHERE station = ? AND no = ?', modelId, station, no);
    this.ctx.audit(actor, 'slot.model', `${station}/${no} ${modelId}`);
    this.ctx.emit({ type: 'station', code: station });
    this.ctx.emit({ type: 'catalog' });
  }

  /** An umbrella nobody tapped for: it was this student's, and their loan ended when it was hung up. */
  match(hangId: number, rentalId: string, actor: string): ReturnReceipt {
    const { db } = this.ctx;
    const h = db.get<HangRow>('SELECT * FROM hangs WHERE id = ? AND settled_at IS NULL', hangId);
    const r = db.get<RentalRow>("SELECT * FROM rentals WHERE id = ? AND status IN ('active','lost')", rentalId);
    if (!h || !r) throw new AppError('not_found', 404);
    this.ctx.audit(actor, 'hang.match', `${h.station}/${h.slot} ${rentalId}`);
    const receipt = this.rentals.claim(h, r);
    this.ctx.emit({ type: 'catalog' });
    return receipt;
  }

  /** Nobody's: umbrellas the office has just put there itself, or one a student gave us. */
  accept(station: string, hangId: number | null, actor: string | null): number {
    const n = this.ctx.db.run(`UPDATE hangs SET settled_at = ? WHERE station = ? AND settled_at IS NULL ${hangId === null ? '' : 'AND id = ?'}`, this.ctx.now(), station, ...(hangId === null ? [] : [hangId]));
    if (n > 0) this.ctx.audit(actor, 'hang.accept', `${station} ${n}`);
    this.ctx.emit({ type: 'station', code: station });
    return n;
  }

  /** Repaired, cleaned, or swapped for another one. */
  fixed(reportId: string, actor: string): void {
    const { db, now } = this.ctx;
    const p = db.get<{ station: string | null; kind: string }>('SELECT station, kind FROM reports WHERE id = ? AND resolved_at IS NULL', reportId);
    if (!p) throw new AppError('not_found', 404);
    db.run('UPDATE reports SET resolved_at = ? WHERE id = ?', now(), reportId);
    this.ctx.audit(actor, 'report.fixed', `${p.station ?? ''} ${p.kind}`.trim());
    if (p.station) this.ctx.emit({ type: 'station', code: p.station });
    this.ctx.emit({ type: 'catalog' });
  }
}
