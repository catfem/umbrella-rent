import { AppError, normalizeUid, type UmbrellaModel } from '@ckasa/core';
import { randomId } from '../platform.ts';
import type { Ctx } from './context.ts';
import type { UmbrellaRow } from './rentals.ts';

/** Umbrellas and models, as the office manages them. */
export class Fleet {
  constructor(private ctx: Ctx) {}

  saveModel(m: UmbrellaModel, actor: string | null): void {
    const { db } = this.ctx;
    if (!/^[a-z0-9-]{2,20}$/.test(m.id) || !/^#[0-9a-fA-F]{6}$/.test(m.color)) throw new AppError('bad_request');
    // The promise to students: there is always a free umbrella to ask for.
    if (m.isDefault && (m.price !== 0 || !m.active)) throw new AppError('bad_request', 400, 'default_must_be_free');
    db.tx(() => {
      const current = db.get<{ id: string }>('SELECT id FROM models WHERE is_default = 1')?.id;
      if (current === m.id && !m.isDefault) throw new AppError('bad_request', 400, 'need_a_default');
      if (m.isDefault && current && current !== m.id) db.run('UPDATE models SET is_default = 0 WHERE id = ?', current);
      db.run(`INSERT INTO models (id, name_zh, name_en, desc_zh, desc_en, color, price, late_fee, replacement, has_beacon, is_default, sort, active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET name_zh = excluded.name_zh, name_en = excluded.name_en, desc_zh = excluded.desc_zh, desc_en = excluded.desc_en,
                color = excluded.color, price = excluded.price, late_fee = excluded.late_fee, replacement = excluded.replacement,
                has_beacon = excluded.has_beacon, is_default = excluded.is_default, sort = excluded.sort, active = excluded.active`,
        m.id, m.nameZh, m.nameEn, m.descZh, m.descEn, m.color, m.price, m.lateFeePerDay, m.replacementCost, m.hasBeacon ? 1 : 0, m.isDefault ? 1 : 0, m.sort, m.active ? 1 : 0);
      this.ctx.audit(actor, 'model.save', m.id);
    });
    this.ctx.emit({ type: 'catalog' });
  }

  addUmbrella(label: string, modelId: string, tags: string[], beacon: string | null, actor: string | null): string {
    const { db, now } = this.ctx;
    const clean = label.trim();
    if (!clean || clean.length > 12) throw new AppError('bad_request');
    if (!db.get('SELECT 1 FROM models WHERE id = ?', modelId)) throw new AppError('model_unavailable', 404);
    if (db.get('SELECT 1 FROM umbrellas WHERE label = ?', clean)) throw new AppError('conflict', 409, 'label');
    const id = randomId('umb');
    db.tx(() => {
      db.run("INSERT INTO umbrellas (id, label, model_id, status, beacon, created_at) VALUES (?, ?, ?, 'storage', ?, ?)", id, clean, modelId, beacon ? this.beaconId(beacon) : null, now());
      for (const t of tags) this.addTag(id, t);
      this.ctx.audit(actor, 'umbrella.add', clean);
    });
    return id;
  }

  addTag(umbrellaId: string, raw: string): void {
    const uid = normalizeUid(raw);
    if (!uid) throw new AppError('bad_request');
    const owner = this.ctx.db.get<{ umbrella_id: string }>('SELECT umbrella_id FROM tags WHERE uid = ?', uid);
    if (owner?.umbrella_id === umbrellaId) return;
    if (owner) throw new AppError('conflict', 409, 'tag');
    this.ctx.db.run('INSERT INTO tags (uid, umbrella_id) VALUES (?, ?)', uid, umbrellaId);
    this.adopt(umbrellaId, uid);
    this.ctx.emit({ type: 'catalog' });
    this.ctx.emit({ type: 'passes' });
  }

  /** The umbrella may already be hanging in a slot, waiting to be recognised. */
  private adopt(umbrellaId: string, uid: string): void {
    const { db, now } = this.ctx;
    const slot = db.get<{ station: string; no: number }>('SELECT station, no FROM slots WHERE unknown_tag = ?', uid);
    if (!slot) return;
    db.run("UPDATE umbrellas SET status = 'docked', station = ?, slot = ?, docked_at = ? WHERE id = ?", slot.station, slot.no, now(), umbrellaId);
    db.run("UPDATE slots SET state = 'docked', unknown_tag = NULL WHERE station = ? AND no = ?", slot.station, slot.no);
    this.ctx.emit({ type: 'station', code: slot.station });
  }

  private beaconId(raw: string): string {
    const id = raw.replace(/[\s:-]/g, '').toUpperCase();
    if (!/^[0-9A-F]{12}$/.test(id)) throw new AppError('bad_request', 400, 'beacon');
    return id;
  }

  updateUmbrella(id: string, p: { label?: string; modelId?: string; note?: string; beacon?: string | null; status?: 'docked' | 'maintenance' | 'retired' | 'storage' }, actor: string): void {
    const { db } = this.ctx;
    const u = db.get<UmbrellaRow>('SELECT * FROM umbrellas WHERE id = ?', id);
    if (!u) throw new AppError('umbrella_unknown', 404);
    db.tx(() => {
      if (p.label !== undefined) {
        if (db.get('SELECT 1 FROM umbrellas WHERE label = ? AND id != ?', p.label.trim(), id)) throw new AppError('conflict', 409, 'label');
        db.run('UPDATE umbrellas SET label = ? WHERE id = ?', p.label.trim(), id);
      }
      if (p.modelId !== undefined) db.run('UPDATE umbrellas SET model_id = ? WHERE id = ?', p.modelId, id);
      if (p.note !== undefined) db.run('UPDATE umbrellas SET note = ? WHERE id = ?', p.note.slice(0, 500), id);
      if (p.beacon !== undefined) db.run('UPDATE umbrellas SET beacon = ? WHERE id = ?', p.beacon ? this.beaconId(p.beacon) : null, id);
      if (p.status !== undefined) {
        if (u.status === 'rented') throw new AppError('conflict', 409, 'rented');
        // "Fixed" means back in service: on the rail if it hangs there, otherwise in storage
        const next = p.status === 'docked' || p.status === 'storage' ? (u.slot === null ? 'storage' : 'docked') : p.status;
        db.run('UPDATE umbrellas SET status = ? WHERE id = ?', next, id);
        if (next === 'docked' || next === 'storage') db.run('UPDATE reports SET resolved_at = ? WHERE umbrella_id = ? AND resolved_at IS NULL', this.ctx.now(), id);
      }
      this.ctx.audit(actor, 'umbrella.update', `${u.label} ${JSON.stringify(p)}`);
    });
    if (u.station) this.ctx.emit({ type: 'station', code: u.station });
    if (p.modelId !== undefined) this.ctx.emit({ type: 'catalog' });
    this.ctx.emit({ type: 'passes' });
  }
}
