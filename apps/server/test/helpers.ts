import { atTaipei } from '@ckasa/core';
import { openDb } from '../src/db-node.ts';
import { Engine, type EngineEvent } from '../src/engine/engine.ts';
import { seedModels } from '../src/seed.ts';

/** A Tuesday morning with one station: A001-A003 basic, S001 storm, F001 finder, slots 6-8 empty. */
export function world() {
  const clock = { t: atTaipei('2026-12-22', 8) };
  const db = openDb(':memory:');
  const engine = new Engine({ db, publicUrl: 'https://kasa.test', cardKey: 'k'.repeat(64), now: () => clock.t });
  seedModels(engine);
  const events: EngineEvent[] = [];
  engine.ctx.on((e) => events.push(e));
  const { secret } = engine.stations.create({ code: 'CK1', nameZh: '紅樓', nameEn: 'Red House', locationZh: '', locationEn: '', capacity: 8, sort: 0 }, null);
  engine.stations.create({ code: 'CK2', nameZh: '校門口', nameEn: 'Gate', locationZh: '', locationEn: '', capacity: 8, sort: 1 }, null);
  const tag = (n: number) => `04AA00000000${String(n).padStart(2, '0')}`;
  ['A001:basic', 'A002:basic', 'A003:basic', 'S001:storm', 'F001:finder'].forEach((s, i) => {
    const [label, model] = s.split(':') as [string, string];
    engine.fleet.addUmbrella(label, model, [tag(i + 1), `04BB0000000${i + 1}FF`], model === 'finder' ? 'C4A5B6100001' : null, null);
    engine.rentals.docked('CK1', i + 1, tag(i + 1), clock.t - (10 - i) * 60_000);
  });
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
  const status = (label: string) => db.get<{ status: string; station: string | null; slot: number | null }>('SELECT status, station, slot FROM umbrellas WHERE label = ?', label)!;
  return { engine, db, clock, events, secret, tag, a, b, ev, borrow, status };
}
