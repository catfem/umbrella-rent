import { atTaipei } from '@ckasa/core';
import { openDb } from '../src/db-node.ts';
import { Engine, type EngineEvent } from '../src/engine/engine.ts';
import { seedModels } from '../src/seed.ts';

/** Which slots of CK1 hold an umbrella at the start: basic ones, and a storm umbrella in 5. */
export const HELD = [1, 2, 3, 5, 6];

/** A Tuesday morning with one station of two layers, slots 1-4 above 5-8. CK2 is a single row, and empty. */
export function world() {
  const clock = { t: atTaipei('2026-12-22', 8) };
  const db = openDb(':memory:');
  const engine = new Engine({ db, publicUrl: 'https://kasa.test', cardKey: 'k'.repeat(64), now: () => clock.t });
  seedModels(engine);
  const events: EngineEvent[] = [];
  engine.ctx.on((e) => events.push(e));
  const { secret } = engine.stations.create({ code: 'CK1', nameZh: '紅樓', nameEn: 'Red House', locationZh: '', locationEn: '', capacity: 8, upper: 4, sort: 0 }, null);
  engine.stations.create({ code: 'CK2', nameZh: '校門口', nameEn: 'Gate', locationZh: '', locationEn: '', capacity: 8, upper: 0, sort: 1 }, null);
  HELD.forEach((no, i) => engine.rentals.hung('CK1', no, clock.t - (30 - i) * 60_000, null));
  engine.fleet.accept('CK1', null, null);
  engine.fleet.setSlotModel('CK1', 5, 'storm', null);
  engine.users.importRoster([
    { studentNo: '11301001', name: '陳柏翰', className: '301', seat: 1, email: null, card: '04A1B2C3' },
    { studentNo: '11401002', name: '林冠宇', className: '205', seat: 2, email: null, card: null },
  ], 'test', { markLeavers: false });
  const a = engine.users.byStudentNo('11301001')!;
  const b = engine.users.byStudentNo('11401002')!;
  let n = 0;
  const ev = <K extends Parameters<typeof engine.stations.handle>[2]>(type: K, data: unknown, station = 'CK1', at = clock.t, id = `e${n++}`) =>
    engine.stations.handle(station, id, type, data as never, at);
  const borrow = (userId: string, model: string | null = null) => {
    const o = engine.rentals.reserve(userId, 'CK1', model, 'card');
    ev('rental.picked_up', { rentalId: o.rentalId, slot: o.slot });
    return o;
  };
  /** Hang one up without a word, then tap. */
  const hang = (slot: number, station = 'CK1', at = clock.t, id?: string) => ev('umbrella.hung', { slot, rentalId: null }, station, at, id);
  const tap = (user: { id: string }, station = 'CK1') => engine.rentals.greet(engine.users.get(user.id), station, 'card');
  const bring = (user: { id: string }, slot: number, station = 'CK1') => {
    hang(slot, station);
    const t = tap(user, station);
    if (t.kind !== 'returned') throw new Error(`not returned: ${JSON.stringify(t)}`);
    return t.receipt;
  };
  const slot = (no: number, station = 'CK1') => {
    const s = engine.rentals.slot(station, no);
    return { state: s.state, model: s.model_id, unclaimed: s.hang_id !== null && !db.get('SELECT 1 FROM hangs WHERE id = ? AND settled_at IS NOT NULL', s.hang_id) };
  };
  const active = (user: { id: string } = a) => engine.users.me(user.id).active;
  return { engine, db, clock, events, secret, a, b, ev, borrow, hang, tap, bring, slot, active };
}
