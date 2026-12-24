import type { RentalView, SlotState, StationView, UmbrellaModel } from '@ckasa/core';
import type { Ctx } from './context.ts';

interface ModelRow {
  id: string; name_zh: string; name_en: string; desc_zh: string; desc_en: string; color: string;
  price: number; late_fee: number; replacement: number; is_long: number; is_default: number; sort: number; active: number;
}

export function models(ctx: Ctx, all = false): UmbrellaModel[] {
  return ctx.db.all<ModelRow>(`SELECT * FROM models ${all ? '' : 'WHERE active = 1'} ORDER BY sort, id`).map((m) => ({
    id: m.id, nameZh: m.name_zh, nameEn: m.name_en, descZh: m.desc_zh, descEn: m.desc_en, color: m.color,
    price: m.price, lateFeePerDay: m.late_fee, replacementCost: m.replacement,
    long: m.is_long === 1, isDefault: m.is_default === 1, sort: m.sort, active: m.active === 1,
  }));
}

export interface RentalRow {
  id: string; user_id: string; model_id: string; status: RentalView['status']; source: string;
  from_station: string; from_slot: number; to_station: string | null; to_slot: number | null;
  price: number; late_fee: number; created_at: number; picked_up_at: number | null; due_at: number; returned_at: number | null;
  claim_station: string | null; claim_at: number | null;
}

export function rentalView(ctx: Ctx, r: RentalRow): RentalView {
  return {
    id: r.id, status: r.status, modelId: r.model_id,
    startedAt: r.picked_up_at ?? r.created_at, dueAt: r.due_at, returnedAt: r.returned_at,
    fromStation: r.from_station, fromSlot: r.from_slot, toStation: r.to_station,
    price: r.price, lateFee: r.late_fee,
    overdue: r.status === 'active' && ctx.now() > r.due_at,
    claimed: r.claim_at !== null,
  };
}

export function openRentalView(ctx: Ctx, userId: string): RentalView | null {
  const r = ctx.db.get<RentalRow>("SELECT * FROM rentals WHERE user_id = ? AND status IN ('reserved','active')", userId);
  return r ? rentalView(ctx, r) : null;
}

export const ONLINE_WITHIN = 45_000;

/** SQL about a slot `s`: what hangs there was reported broken. Dirt can wait. */
export const DAMAGED = "EXISTS (SELECT 1 FROM reports p WHERE p.station = s.station AND p.slot = s.no AND p.resolved_at IS NULL AND p.kind != 'dirty')";

interface StationRow { code: string; name_zh: string; name_en: string; location_zh: string; location_en: string; capacity: number; upper: number; last_seen_at: number | null }

export function stationViews(ctx: Ctx, only?: string): StationView[] {
  const stations = ctx.db.all<StationRow>(`SELECT * FROM stations WHERE active = 1 ${only ? 'AND code = ?' : ''} ORDER BY sort, code`, ...(only ? [only] : []));
  const slots = ctx.db.all<{ station: string; no: number; state: SlotState; disabled: number; model_id: string | null; damaged: number; reserved: number }>(
    `SELECT s.station, s.no, s.state, s.disabled, s.model_id, ${DAMAGED} AS damaged,
            EXISTS (SELECT 1 FROM rentals r WHERE r.from_station = s.station AND r.from_slot = s.no AND r.status = 'reserved') AS reserved
     FROM slots s ORDER BY s.station, s.no`);
  const list = models(ctx);
  return stations.map((st) => {
    const mine = slots.filter((s) => s.station === st.code);
    const views = mine.map((s) => ({
      no: s.no,
      // A damaged umbrella waiting for repair takes its slot out of service, as far as students can tell
      state: s.disabled || s.damaged ? ('disabled' as const) : s.state,
      modelId: s.model_id,
    }));
    const lendable = mine.filter((s, i) => views[i]!.state === 'docked' && !s.reserved);
    return {
      code: st.code, nameZh: st.name_zh, nameEn: st.name_en, locationZh: st.location_zh, locationEn: st.location_en,
      online: st.last_seen_at !== null && ctx.now() - st.last_seen_at < ONLINE_WITHIN,
      lastSeenAt: st.last_seen_at, capacity: st.capacity, upper: st.upper,
      available: lendable.length,
      free: views.filter((v) => v.state === 'empty').length,
      models: list.map((m) => ({ modelId: m.id, available: lendable.filter((s) => s.model_id === m.id).length })),
      slots: views,
    };
  });
}
