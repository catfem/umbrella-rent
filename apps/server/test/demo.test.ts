import { DEFAULT_POLICY, Engine } from '../src/engine/engine.ts';
import { expect, it } from 'vitest';
import { openDb } from '../src/db-node.ts';
import { seedDemo } from '../src/demo-data.ts';

it('seeds a world that hangs together', () => {
  const e = new Engine({ db: openDb(':memory:'), publicUrl: 'http://localhost', cardKey: 'k'.repeat(64) });
  const w = seedDemo(e);
  const s = e.status('x');
  expect(s.stations.map((x) => x.available)).toEqual([6, 4, 7]);
  // The simulator hangs exactly what the database believes in
  w.stations.forEach((st, i) => expect(st.tags.map((t) => t !== null)).toEqual(s.stations[i]!.slots.map((x) => x.state === 'docked')));
  const me = e.users.byCard(e.users.cardHash(w.cards[0]!.uid))!;
  expect(e.users.checkPin(me.student_no!, '246813').id).toBe(me.id);
  expect(e.rentals.greet(me, 'CK1', 'card').kind).toBe('choose');
  expect(e.users.byCard(e.users.cardHash(w.cards.at(-1)!.uid))).toBeUndefined();
  expect(e.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM rentals WHERE status = 'active'")!.n).toBe(4);
  expect(DEFAULT_POLICY.loanSchoolDays).toBe(1);
});
