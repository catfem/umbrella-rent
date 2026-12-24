import { atTaipei, DAY, HOUR, MINUTE, type UmbrellaModel } from '@ckasa/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_MODELS } from '../src/seed.ts';
import { world } from './helpers.ts';

/** What each model costs on a new server */
const [basic, storm, finder] = DEFAULT_MODELS as [UmbrellaModel, UmbrellaModel, UmbrellaModel];

let w: ReturnType<typeof world>;
beforeEach(() => { w = world(); });
const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as { code: string }).code; } return 'ok'; };

describe('borrowing', () => {
  it('hands out the umbrella that has dried longest, due next school day at closing', () => {
    const o = w.borrow(w.a.id);
    expect(o).toMatchObject({ slot: 1, umbrella: 'A001', name: '陳○翰', price: 0, dueAt: atTaipei('2026-12-23', 17) });
    expect(w.engine.users.me(w.a.id).active).toMatchObject({ status: 'active', umbrella: 'A001', overdue: false });
    expect(w.status('A001')).toEqual({ status: 'rented', station: null, slot: null });
  });
  it('allows one umbrella each', () => {
    w.borrow(w.a.id);
    expect(code(() => w.engine.rentals.reserve(w.a.id, 'CK1', null, 'app'))).toBe('already_renting');
  });
  it('never promises one umbrella to two people', () => {
    const o1 = w.engine.rentals.reserve(w.a.id, 'CK1', 'storm', 'app');
    expect(o1.umbrella).toBe('S001');
    expect(code(() => w.engine.rentals.reserve(w.b.id, 'CK1', 'storm', 'app'))).toBe('model_unavailable');
  });
  it('puts it back when nobody pulls it out', () => {
    const o = w.engine.rentals.reserve(w.a.id, 'CK1', null, 'card');
    w.ev('rental.timeout', { rentalId: o.rentalId, slot: o.slot });
    expect(w.engine.users.me(w.a.id).active).toBeNull();
    expect(w.status('A001').status).toBe('docked');
    expect(w.engine.users.owes(w.a.id)).toBe(0);
  });
  it('lapses a hold the station never answered, but honours a late pickup', () => {
    const o = w.engine.rentals.reserve(w.a.id, 'CK1', null, 'app');
    w.clock.t += 2 * MINUTE;
    w.engine.rentals.sweep();
    expect(w.engine.users.me(w.a.id).active).toBeNull();
    w.ev('rental.picked_up', { rentalId: o.rentalId, slot: 1 });
    expect(w.engine.users.me(w.a.id).active?.umbrella).toBe('A001');
  });
  it('refuses suspended students at every door', () => {
    w.engine.users.setStatus(w.a.id, 'suspended', 'x');
    expect(w.engine.rentals.greet(w.engine.users.get(w.a.id), 'CK1', 'card')).toMatchObject({ kind: 'blocked', reason: 'suspended' });
    expect(code(() => w.engine.rentals.reserve(w.a.id, 'CK1', null, 'app'))).toBe('suspended');
  });
});

describe('returning', () => {
  it('ends the loan at any station, whichever of the four tags is read', () => {
    w.borrow(w.a.id);
    w.clock.t += 3 * HOUR;
    const r = w.ev('umbrella.returned', { slot: 4, tag: '04BB00000001FF' }, 'CK2');
    expect(r).toMatchObject({ kind: 'returned', umbrella: 'A001', name: '陳○翰', minutes: 180, price: 0, lateFee: 0 });
    expect(w.engine.users.me(w.a.id).active).toBeNull();
    expect(w.status('A001')).toEqual({ status: 'docked', station: 'CK2', slot: 4 });
  });
  it('applies a resent event once', () => {
    w.borrow(w.a.id, 'storm');
    w.clock.t += 10 * DAY;
    const send = () => w.ev('umbrella.returned', { slot: 6, tag: w.tag(4) }, 'CK1', w.clock.t, 'same-id');
    const first = send();
    expect(send()).toEqual(first);
    expect(w.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'late'")!.n).toBe(1);
  });
  it('counts from when it was hung up, not from when the network came back', () => {
    w.borrow(w.a.id);
    const hung = w.clock.t + 2 * HOUR;
    w.clock.t += 5 * DAY;
    expect(w.ev('umbrella.returned', { slot: 6, tag: w.tag(1) }, 'CK1', hung)).toMatchObject({ minutes: 120, lateFee: 0 });
  });
  it('ignores a station clock that runs ahead', () => {
    w.borrow(w.a.id);
    expect(w.ev('umbrella.returned', { slot: 6, tag: w.tag(1) }, 'CK1', w.clock.t + 9 * DAY)).toMatchObject({ minutes: 0, lateFee: 0 });
  });
});

describe('prices', () => {
  it('charges per model and gives a swift swap back for free', () => {
    w.borrow(w.a.id, 'storm');
    expect(w.engine.users.owes(w.a.id)).toBe(storm.price);
    w.clock.t += 2 * MINUTE;
    expect(w.ev('umbrella.returned', { slot: 6, tag: w.tag(4) })).toMatchObject({ price: 0 });
    expect(w.engine.users.owes(w.a.id)).toBe(0);
  });
  it('adds late fees per school day, capped at the price of a new one', () => {
    w.borrow(w.a.id);
    w.clock.t = atTaipei('2026-12-28', 9);
    // Due Wed 17:00: Wed, Thu, Fri have begun, the weekend is free
    expect(w.ev('umbrella.returned', { slot: 6, tag: w.tag(1) })).toMatchObject({ lateFee: 3 * basic.lateFeePerDay });
    w.borrow(w.b.id);
    w.clock.t += 200 * DAY;
    expect(w.ev('umbrella.returned', { slot: 7, tag: w.tag(2) })).toMatchObject({ lateFee: basic.replacementCost });
  });
  it('always leaves the free model open to someone who owes money', () => {
    w.engine.users.settle(w.a.id, -150, 'old debt', 'x');
    const g = w.engine.rentals.greet(w.a, 'CK1', 'card');
    expect(g.kind === 'choose' && g.options.map((o) => [o.modelId, o.blocked])).toEqual([['basic', null], ['storm', 'owes_too_much'], ['finder', 'owes_too_much']]);
    expect(code(() => w.engine.rentals.reserve(w.a.id, 'CK1', 'storm', 'app'))).toBe('owes_too_much');
    expect(w.borrow(w.a.id).umbrella).toBe('A001');
  });
  it('will not let the default model cost money or disappear', () => {
    expect(code(() => w.engine.fleet.saveModel({ ...basic, price: 5 }, 'x'))).toBe('bad_request');
    expect(code(() => w.engine.fleet.saveModel({ ...basic, active: false }, 'x'))).toBe('bad_request');
    expect(code(() => w.engine.fleet.saveModel({ ...basic, isDefault: false }, 'x'))).toBe('bad_request');
  });
  it('refunds a lost umbrella that turns up', () => {
    const o = w.borrow(w.a.id, 'finder');
    w.engine.rentals.declareLost(o.rentalId, w.a.id);
    expect(w.engine.users.owes(w.a.id)).toBe(finder.price + finder.replacementCost);
    w.borrow(w.a.id);
    w.clock.t += 4 * HOUR;
    w.ev('umbrella.returned', { slot: 6, tag: w.tag(5) });
    expect(w.engine.users.owes(w.a.id)).toBe(finder.price);
    expect(w.engine.users.me(w.a.id).active?.umbrella).toBe('A001');
  });
});

describe('when the hardware and the database disagree', () => {
  const snap = (over: Record<number, string | null>) => ({
    slots: Array.from({ length: 8 }, (_, i) => {
      const tag = i + 1 in over ? over[i + 1]! : i < 5 ? w.tag(i + 1) : null;
      return { no: i + 1, seated: tag !== null, locked: true, fault: false, tag };
    }),
  });
  it('closes a loan whose return event was lost', () => {
    w.borrow(w.a.id);
    w.ev('snapshot', snap({ 1: null, 6: w.tag(1) }));
    expect(w.engine.users.me(w.a.id).active).toBeNull();
    expect(w.status('A001')).toMatchObject({ status: 'docked', slot: 6 });
  });
  it('raises an alert when an umbrella vanishes, and clears it when it returns', () => {
    w.ev('snapshot', snap({ 2: null }));
    expect(w.status('A002').status).toBe('missing');
    expect(w.db.all('SELECT * FROM alerts WHERE cleared_at IS NULL')).toHaveLength(1);
    w.ev('umbrella.returned', { slot: 2, tag: w.tag(2) });
    expect(w.db.all('SELECT * FROM alerts WHERE cleared_at IS NULL')).toHaveLength(0);
  });
  it('does not cry theft when staff move umbrellas between slots', () => {
    w.ev('snapshot', snap({ 1: w.tag(2), 2: w.tag(1) }));
    expect(w.db.all('SELECT * FROM alerts')).toHaveLength(0);
    expect([w.status('A001').slot, w.status('A002').slot]).toEqual([2, 1]);
  });
  it('changes nothing when they agree', () => {
    const before = w.db.all('SELECT * FROM umbrellas ORDER BY id');
    w.clock.t += HOUR;
    w.ev('snapshot', snap({}));
    expect(w.db.all('SELECT * FROM umbrellas ORDER BY id')).toEqual(before);
  });
  it('books a loan made while the network was down', () => {
    const at = w.clock.t;
    w.clock.t += 3 * HOUR;
    w.ev('offline.rental', { slot: 1, tag: w.tag(1), card: w.engine.users.cardHash('04A1B2C3') }, 'CK1', at);
    expect(w.engine.users.me(w.a.id).active).toMatchObject({ umbrella: 'A001', startedAt: at, price: 0 });
  });
});

describe('damage', () => {
  it('takes a broken umbrella out of circulation until someone fixes it', () => {
    const id = w.engine.rentals.byTag(w.tag(1))!.id;
    w.engine.rentals.report(id, null, 'broken_rib', '');
    expect(w.borrow(w.a.id).umbrella).toBe('A002');
    expect(w.engine.status('').stations[0]!.slots[0]!.state).toBe('disabled');
    w.engine.fleet.updateUmbrella(id, { status: 'docked' }, 'x');
    expect(w.borrow(w.b.id).umbrella).toBe('A001');
  });
});

describe('who to believe about damage', () => {
  it('keeps an umbrella its borrower called broken off the rack until it is fixed', () => {
    w.borrow(w.a.id);
    const id = w.engine.rentals.byTag(w.tag(1))!.id;
    w.engine.rentals.report(id, w.a.id, 'wont_open', '');
    w.ev('umbrella.returned', { slot: 1, tag: w.tag(1) });
    expect(w.status('A001').status).toBe('maintenance');
    w.engine.fleet.updateUmbrella(id, { status: 'docked' }, 'x');
    expect(w.status('A001').status).toBe('docked');
  });
  it('lets one stranger move it to the back of the queue, and two take it out', () => {
    const id = w.engine.rentals.byTag(w.tag(1))!.id;
    w.engine.rentals.report(id, w.a.id, 'torn', '');
    expect(w.status('A001').status).toBe('docked');
    const o = w.engine.rentals.reserve(w.b.id, 'CK1', null, 'app');
    expect(o.umbrella).toBe('A002');
    w.engine.rentals.cancel(o.rentalId);
    w.engine.rentals.report(id, w.b.id, 'torn', '');
    expect(w.status('A001').status).toBe('maintenance');
  });
  it('still lends a dirty one', () => {
    w.engine.rentals.report(w.engine.rentals.byTag(w.tag(1))!.id, null, 'dirty', '');
    expect(w.borrow(w.a.id).umbrella).toBe('A001');
  });
});

describe('handing in at the office', () => {
  it('ends the loan on the same terms as a station', () => {
    const o = w.borrow(w.a.id, 'storm');
    w.clock.t += 3 * DAY;
    // Due Wednesday 17:00, handed in on Friday morning: two school days begun
    expect(w.engine.rentals.returnedToOffice(o.rentalId, 'x')).toMatchObject({ kind: 'returned', price: storm.price });
    expect(w.status('S001')).toEqual({ status: 'storage', station: null, slot: null });
    expect(w.engine.users.me(w.a.id)).toMatchObject({ active: null });
    expect(w.engine.users.owes(w.a.id)).toBe(storm.price + 2 * storm.lateFeePerDay);
  });
  it('refunds one that had been declared lost', () => {
    const o = w.borrow(w.a.id);
    w.engine.rentals.declareLost(o.rentalId, w.a.id);
    expect(w.engine.users.owes(w.a.id)).toBe(basic.replacementCost);
    w.engine.rentals.returnedToOffice(o.rentalId, 'x');
    expect(w.engine.users.owes(w.a.id)).toBe(0);
  });
});

describe('forgetting', () => {
  it('erases a student who asks, once nothing is open', () => {
    const o = w.borrow(w.a.id);
    expect(code(() => w.engine.users.erase(w.a.id))).toBe('account_in_use');
    w.ev('umbrella.returned', { slot: o.slot, tag: w.tag(1) });
    w.engine.users.erase(w.a.id);
    expect(w.engine.users.byStudentNo('11301001')).toBeUndefined();
    expect(w.db.all('SELECT * FROM cards WHERE user_id = ?', w.a.id)).toEqual([]);
    expect(JSON.stringify(w.db.all('SELECT * FROM users'))).not.toContain('陳柏翰');
  });
  it('drops loans after a year but not what is owed', () => {
    w.borrow(w.a.id, 'storm');
    w.clock.t += 10 * 60_000;
    w.ev('umbrella.returned', { slot: 6, tag: w.tag(4) });
    w.borrow(w.b.id);
    w.clock.t += 366 * DAY;
    w.engine.rentals.forget();
    expect(w.db.all<{ user_id: string }>('SELECT user_id FROM rentals').map((r) => r.user_id)).toEqual([w.b.id]);
    expect(w.engine.users.owes(w.a.id)).toBe(storm.price);
  });
  it('removes a graduate completely when nothing is left to settle', () => {
    w.borrow(w.a.id);
    w.ev('umbrella.returned', { slot: 1, tag: w.tag(1) });
    w.engine.users.setStatus(w.a.id, 'left', 'x');
    w.engine.rentals.forget();
    expect(w.db.get('SELECT 1 FROM users WHERE id = ?', w.a.id)).toBeDefined();
    w.clock.t += 366 * DAY;
    w.engine.rentals.forget();
    expect(w.db.get('SELECT 1 FROM users WHERE id = ?', w.a.id)).toBeUndefined();
  });
});

describe('alerts for the office', () => {
  const open = () => w.db.all<{ kind: string }>('SELECT kind FROM alerts WHERE cleared_at IS NULL').map((a) => a.kind);
  it('come once and withdraw themselves', () => {
    w.db.run('UPDATE stations SET last_seen_at = ? WHERE code = ?', w.clock.t, 'CK1');
    w.db.run("UPDATE umbrellas SET status = 'maintenance' WHERE station = 'CK1'");
    w.engine.rentals.sweep(); w.engine.rentals.sweep();
    expect(open()).toEqual(['station_low']);
    w.db.run("UPDATE umbrellas SET status = 'docked' WHERE station = 'CK1'");
    w.engine.rentals.sweep();
    expect(open()).toEqual([]);
  });
  it('point out a tag nobody registered, until somebody does', () => {
    w.ev('umbrella.returned', { slot: 7, tag: '04CCCCCCCCCCCC' });
    expect(open()).toEqual(['unknown_tag']);
    w.engine.fleet.addUmbrella('A009', 'basic', ['04CCCCCCCCCCCC'], null, null);
    w.ev('snapshot', { slots: [{ no: 7, seated: true, locked: true, fault: false, tag: '04CCCCCCCCCCCC' }] });
    expect(open()).toEqual([]);
  });
});

describe('locator beacon privacy', () => {
  const seen = () => w.db.get<{ s: string | null }>("SELECT seen_station AS s FROM umbrellas WHERE label = 'F001'")!.s;
  it('stores nothing during a normal loan, and only then starts to look', () => {
    w.borrow(w.a.id, 'finder');
    w.ev('beacons', { seen: [{ id: 'C4A5B6100001', rssi: -60 }] }, 'CK2');
    expect(seen()).toBeNull();
    w.clock.t += 5 * DAY;
    w.ev('beacons', { seen: [{ id: 'C4A5B6100001', rssi: -60 }] }, 'CK2');
    expect(seen()).toBe('CK2');
    w.ev('umbrella.returned', { slot: 6, tag: w.tag(5) });
    expect(seen()).toBeNull();
  });
});

describe('student cards and numbers', () => {
  it('links an unknown card once, and a new card replaces the old one', () => {
    const { users } = w.engine;
    const link = users.startCardLink(users.cardHash('04FFFFFF'), 'CK1');
    users.finishCardLink(w.a.id, link.linkCode.toLowerCase());
    expect(users.byCard(users.cardHash('04FFFFFF'))?.id).toBe(w.a.id);
    expect(users.byCard(users.cardHash('04A1B2C3'))).toBeUndefined();
    expect(code(() => users.finishCardLink(w.b.id, link.linkCode))).toBe('link_expired');
  });
  it('will not move a card that belongs to someone else', () => {
    const { users } = w.engine;
    expect(code(() => users.finishCardLink(w.b.id, users.startCardLink(users.cardHash('04A1B2C3'), 'CK1').linkCode))).toBe('card_taken');
  });
  it('never stores a card number in the clear', () => {
    expect(JSON.stringify(w.db.all('SELECT * FROM cards'))).not.toMatch(/04A1B2C3/i);
  });
  it('locks a student number after five wrong PINs', () => {
    const { users } = w.engine;
    users.setPin(w.a.id, '246813');
    expect(users.checkPin('11301001', '246813').id).toBe(w.a.id);
    for (let i = 0; i < 5; i++) expect(code(() => users.checkPin('11301001', '111112'))).toBe('bad_credentials');
    expect(code(() => users.checkPin('11301001', '246813'))).toBe('locked_out');
    w.clock.t += 16 * MINUTE;
    expect(code(() => users.checkPin('11301001', '246813'))).toBe('ok');
  });
  it('rejects PINs anyone would guess', () => {
    for (const p of ['111111', '123456', '654321', '301001', '12345', 'abcdef']) expect(code(() => w.engine.users.setPin(w.a.id, p))).toBe('weak_pin');
  });
  it('activates with the office code, once', () => {
    const c = w.engine.users.newActivationCode(w.b.id, 'x');
    expect(w.engine.users.activate('11401002', c, '802461').id).toBe(w.b.id);
    expect(code(() => w.engine.users.activate('11401002', c, '802462'))).toBe('bad_credentials');
  });
});

describe('school accounts', () => {
  const g = { provider: 'google' as const, subject: 'g1', name: '陳柏翰', className: null, seat: null, studentNo: null, isStaff: false };
  it('matches a Google account to the roster', () => {
    expect(w.engine.users.signIn({ ...g, email: 'ck1131001@gl.ck.tp.edu.tw' }).id).toBe(w.a.id);
  });
  it('lets a new student in, then checks the number they type against the account', () => {
    const { users } = w.engine;
    const u = users.signIn({ ...g, email: 'ck1155678@gl.ck.tp.edu.tw' });
    expect(users.me(u.id).needsStudentNo).toBe(true);
    expect(code(() => users.claimStudentNo(u.id, '11505679'))).toBe('student_no_mismatch');
    users.claimStudentNo(u.id, '11505678');
    expect(users.me(u.id)).toMatchObject({ studentNo: '11505678', needsStudentNo: false });
  });
  it('matches the campus SSO by student number', () => {
    expect(w.engine.users.signIn({ ...g, provider: 'tpsso', subject: 'uuid', email: null, studentNo: '11401002', className: '205' }).id).toBe(w.b.id);
  });
  it('merges a later roster import into an account that signed in first', () => {
    const { users } = w.engine;
    const u = users.signIn({ ...g, email: 'ck1155678@gl.ck.tp.edu.tw' });
    const r = users.importRoster([{ studentNo: '11505678', name: '新同學', className: '101', seat: 3, email: null, card: null }], 'x', { markLeavers: true });
    expect(r).toMatchObject({ added: 0, updated: 1, left: 2 });
    expect(users.me(u.id)).toMatchObject({ studentNo: '11505678', className: '101' });
  });
});

describe('reminders', () => {
  it('sends each one once', () => {
    w.borrow(w.a.id);
    const kinds = () => w.events.filter((e) => e.type === 'notify').map((e) => (e as { kind: string }).kind);
    w.clock.t = atTaipei('2026-12-23', 15, 30);
    w.engine.rentals.sweep(); w.engine.rentals.sweep();
    w.clock.t = atTaipei('2026-12-23', 17, 1);
    w.engine.rentals.sweep(); w.engine.rentals.sweep();
    expect(kinds()).toEqual(['picked_up', 'due_soon', 'overdue']);
  });
});
