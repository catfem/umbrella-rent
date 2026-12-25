import { atTaipei, DAY, HOUR, MINUTE, type UmbrellaModel } from '@ckasa/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_MODELS } from '../src/seed.ts';
import { HELD, world } from './helpers.ts';

/** What each model costs on a new server */
const [basic, storm] = DEFAULT_MODELS as [UmbrellaModel, UmbrellaModel];

let w: ReturnType<typeof world>;
beforeEach(() => { w = world(); });
const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as { code: string }).code; } return 'ok'; };
const alerts = () => w.db.all<{ kind: string }>('SELECT kind FROM alerts WHERE cleared_at IS NULL').map((x) => x.kind);

describe('borrowing', () => {
  it('hands out the umbrella that has dried longest, due next school day at closing', () => {
    const o = w.borrow(w.a.id);
    expect(o).toMatchObject({ slot: 1, modelId: 'basic', name: '陳○翰', price: 0, dueAt: atTaipei('2026-12-23', 17) });
    expect(w.active()).toMatchObject({ status: 'active', modelId: 'basic', overdue: false });
    expect(w.slot(1)).toEqual({ state: 'empty', model: null, unclaimed: false });
  });
  it('allows one umbrella each', () => {
    w.borrow(w.a.id);
    expect(code(() => w.engine.rentals.reserve(w.a.id, 'CK1', null, 'app'))).toBe('already_renting');
  });
  it('never promises one umbrella to two people', () => {
    expect(w.engine.rentals.reserve(w.a.id, 'CK1', 'storm', 'app').slot).toBe(5);
    expect(code(() => w.engine.rentals.reserve(w.b.id, 'CK1', 'storm', 'app'))).toBe('model_unavailable');
  });
  it('puts it back when nobody pulls it out', () => {
    const o = w.engine.rentals.reserve(w.a.id, 'CK1', null, 'card');
    w.ev('rental.timeout', { rentalId: o.rentalId, slot: o.slot });
    expect(w.active()).toBeNull();
    expect(w.slot(1).state).toBe('docked');
    expect(w.engine.users.owes(w.a.id)).toBe(0);
  });
  it('lapses a hold the station never answered, but honours a late pickup', () => {
    const o = w.engine.rentals.reserve(w.a.id, 'CK1', null, 'app');
    w.clock.t += 2 * MINUTE;
    w.engine.rentals.sweep();
    expect(w.active()).toBeNull();
    w.ev('rental.picked_up', { rentalId: o.rentalId, slot: 1 });
    expect(w.active()?.status).toBe('active');
  });
  it('refuses suspended students at every door, but takes their umbrella back', () => {
    w.borrow(w.b.id);
    for (const u of [w.a, w.b]) w.engine.users.setStatus(u.id, 'suspended', 'x');
    expect(w.tap(w.a)).toMatchObject({ kind: 'blocked', reason: 'suspended' });
    expect(code(() => w.engine.rentals.reserve(w.a.id, 'CK1', null, 'app'))).toBe('suspended');
    expect(w.tap(w.b).kind).toBe('return');
  });
});

describe('two layers', () => {
  it('offers the lower layer to someone who cannot reach the upper one', () => {
    const o = w.engine.rentals.reserve(w.a.id, 'CK1', null, 'card');
    expect(o).toMatchObject({ slot: 1, lower: true });
    const low = w.engine.rentals.lowerInstead(o.rentalId, 'CK1');
    expect(low).toMatchObject({ slot: 6, lower: false });
    w.ev('rental.picked_up', { rentalId: low.rentalId, slot: 6 });
    expect([w.slot(1).state, w.slot(6).state]).toEqual(['docked', 'empty']);
  });
  it('keeps the first one held when there is nothing below', () => {
    w.borrow(w.b.id);
    w.db.run('UPDATE slots SET disabled = 1 WHERE no = 6');
    const o = w.engine.rentals.reserve(w.a.id, 'CK1', null, 'card');
    expect(o.lower).toBe(false);
    expect(code(() => w.engine.rentals.lowerInstead(o.rentalId, 'CK1'))).toBe('model_unavailable');
    expect(w.active()).toMatchObject({ id: o.rentalId, status: 'reserved' });
  });
  it('gives the lower layer first to those who asked for it once', () => {
    w.db.run('UPDATE users SET low = 1 WHERE id = ?', w.a.id);
    expect(w.borrow(w.a.id).slot).toBe(6);
    expect(w.tap(w.a)).toMatchObject({ kind: 'return', ticket: { layer: 'lower' } });
  });
  it('sends long umbrellas down, short ones up, and says nothing where there is one row', () => {
    w.borrow(w.a.id, 'storm');
    w.borrow(w.b.id);
    expect(w.tap(w.a)).toMatchObject({ kind: 'return', ticket: { modelId: 'storm', layer: 'lower' } });
    expect(w.tap(w.b)).toMatchObject({ kind: 'return', ticket: { modelId: 'basic', layer: 'upper' } });
    expect(w.tap(w.a, 'CK2')).toMatchObject({ kind: 'return', ticket: { layer: null } });
  });
});

describe('returning', () => {
  it('hang it up anywhere, then tap', () => {
    w.borrow(w.a.id);
    w.clock.t += 3 * HOUR;
    expect(w.hang(4, 'CK2')).toBeNull();
    expect(w.slot(4, 'CK2')).toEqual({ state: 'docked', model: 'basic', unclaimed: true });
    w.clock.t += 20_000;
    expect(w.tap(w.a, 'CK2')).toEqual({ kind: 'returned', slot: 4, receipt: { modelId: 'basic', name: '陳○翰', minutes: 180, price: 0, lateFee: 0 } });
    expect(w.active()).toBeNull();
    expect(w.slot(4, 'CK2').unclaimed).toBe(false);
  });
  it('or tap first, then hang it up', () => {
    w.borrow(w.a.id, 'storm');
    w.clock.t += HOUR;
    const t = w.tap(w.a);
    if (t.kind !== 'return') throw new Error(t.kind);
    expect(t.ticket).toMatchObject({ name: '陳○翰', modelId: 'storm', overdue: false });
    expect(w.ev('umbrella.hung', { slot: 8, rentalId: t.ticket.rentalId })).toMatchObject({ minutes: 60, lateFee: 0, modelId: 'storm' });
    // And now we know what hangs there
    expect(w.slot(8)).toEqual({ state: 'docked', model: 'storm', unclaimed: false });
  });
  it('two in a queue: first to hang, first to tap', () => {
    w.borrow(w.a.id, 'storm');
    w.borrow(w.b.id);
    w.clock.t += HOUR;
    w.hang(7);
    w.clock.t += 5000;
    w.hang(4);
    w.clock.t += 5000;
    expect(w.tap(w.a)).toMatchObject({ kind: 'returned', slot: 7 });
    expect(w.tap(w.b)).toMatchObject({ kind: 'returned', slot: 4 });
    expect([w.slot(7).model, w.slot(4).model]).toEqual(['storm', 'basic']);
  });
  it('does not hand yesterday’s forgotten umbrella to someone who still has theirs', () => {
    w.borrow(w.a.id);
    w.hang(7);
    w.clock.t += 11 * MINUTE;
    expect(w.tap(w.a).kind).toBe('return');
    expect(w.active()).not.toBeNull();
  });
  it('applies a resent event once', () => {
    w.borrow(w.a.id, 'storm');
    const t = w.tap(w.a);
    w.clock.t += 10 * DAY;
    const send = () => w.ev('umbrella.hung', { slot: 7, rentalId: t.kind === 'return' ? t.ticket.rentalId : '' }, 'CK1', w.clock.t, 'same-id');
    const first = send();
    expect(send()).toEqual(first);
    expect(w.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'late'")!.n).toBe(1);
  });
  it('counts from when it was hung up, not from when the card was tapped', () => {
    w.borrow(w.a.id);
    w.clock.t = atTaipei('2026-12-23', 17, 5);
    w.hang(4, 'CK1', atTaipei('2026-12-23', 16, 58));
    expect(w.tap(w.a)).toMatchObject({ kind: 'returned', receipt: { lateFee: 0 } });
  });
  it('ignores a station clock that runs ahead', () => {
    w.borrow(w.a.id);
    w.hang(4, 'CK1', w.clock.t + 9 * DAY);
    expect(w.tap(w.a)).toMatchObject({ kind: 'returned', receipt: { minutes: 0, lateFee: 0 } });
  });
});

describe('hung up and walked off', () => {
  it('tells the office, lends that one last, and lets the student say so', () => {
    w.borrow(w.a.id);
    w.clock.t += HOUR;
    w.hang(1);
    w.clock.t += 30 * MINUTE;
    w.engine.rentals.sweep();
    expect(alerts()).toEqual(['unclaimed']);
    expect(w.borrow(w.b.id).slot).toBe(2);
    const r = w.active()!;
    expect(code(() => w.engine.rentals.forgot(w.a.id, r.id, 'CK2'))).toBe('nothing_hung');
    expect(code(() => w.engine.rentals.forgot(w.b.id, r.id, 'CK1'))).toBe('not_found');
    w.engine.rentals.forgot(w.a.id, r.id, 'CK1');
    expect(w.active()).toMatchObject({ claimed: true });
    // Nobody is chased while the office has yet to look
    w.clock.t += 9 * DAY;
    w.engine.rentals.sweep();
    expect(w.events.some((e) => e.type === 'notify' && e.kind === 'overdue' && e.userId === w.a.id)).toBe(false);
    // The office says yes: it ended when it was hung up
    const hang = w.db.get<{ id: number }>('SELECT id FROM hangs WHERE settled_at IS NULL')!;
    expect(w.engine.fleet.match(hang.id, r.id, 'x')).toMatchObject({ minutes: 60, lateFee: 0 });
    w.engine.rentals.sweep();
    expect(alerts()).toEqual([]);
    expect(w.active()).toBeNull();
  });
  it('still counts for its student after it has gone out again', () => {
    w.borrow(w.a.id);
    w.clock.t += HOUR;
    w.hang(4);
    w.db.run('UPDATE slots SET disabled = 1 WHERE no != 4');
    w.clock.t += MINUTE;
    expect(w.borrow(w.b.id).slot).toBe(4);
    expect(w.tap(w.a)).toMatchObject({ kind: 'returned', slot: 4 });
    expect(w.slot(4).state).toBe('empty');
    expect(w.active(w.b)?.status).toBe('active');
  });
  it('is settled in one go when the office hangs up new ones', () => {
    w.hang(7); w.hang(8);
    expect(w.engine.fleet.accept('CK1', null, 'x')).toBe(2);
    expect([w.slot(7).unclaimed, w.slot(8).unclaimed]).toEqual([false, false]);
  });
});

describe('prices', () => {
  it('charges per model and gives a swift swap back for free', () => {
    w.borrow(w.a.id, 'storm');
    expect(w.engine.users.owes(w.a.id)).toBe(storm.price);
    w.clock.t += 2 * MINUTE;
    expect(w.bring(w.a, 7)).toMatchObject({ price: 0 });
    expect(w.engine.users.owes(w.a.id)).toBe(0);
  });
  it('adds late fees per school day, capped at the price of a new one', () => {
    w.borrow(w.a.id);
    w.clock.t = atTaipei('2026-12-28', 9);
    // Due Wed 17:00: Wed, Thu, Fri have begun, the weekend is free
    expect(w.bring(w.a, 7)).toMatchObject({ lateFee: 3 * basic.lateFeePerDay });
    w.borrow(w.b.id);
    w.clock.t += 200 * DAY;
    expect(w.bring(w.b, 8)).toMatchObject({ lateFee: basic.replacementCost });
  });
  it('always leaves the free model open to someone who owes money', () => {
    w.engine.users.settle(w.a.id, -150, 'old debt', 'x');
    const g = w.tap(w.a);
    expect(g.kind === 'choose' && g.options.map((o) => [o.modelId, o.blocked])).toEqual([['basic', null], ['storm', 'owes_too_much']]);
    expect(code(() => w.engine.rentals.reserve(w.a.id, 'CK1', 'storm', 'app'))).toBe('owes_too_much');
    expect(w.borrow(w.a.id).slot).toBe(1);
  });
  it('will not let the default model cost money or disappear', () => {
    expect(code(() => w.engine.fleet.saveModel({ ...basic, price: 5 }, 'x'))).toBe('bad_request');
    expect(code(() => w.engine.fleet.saveModel({ ...basic, active: false }, 'x'))).toBe('bad_request');
    expect(code(() => w.engine.fleet.saveModel({ ...basic, isDefault: false }, 'x'))).toBe('bad_request');
  });
});

describe('when the hardware and the database disagree', () => {
  const snap = (over: Record<number, boolean>, more: { fault?: number; age?: number } = {}) => ({
    slots: Array.from({ length: 8 }, (_, i) => ({ no: i + 1, held: over[i + 1] ?? HELD.includes(i + 1), fault: i + 1 === more.fault, ...(over[i + 1] && more.age !== undefined && { age: more.age }) })),
  });
  it('finds an umbrella hung up while the station was off, and still takes a tap for it', () => {
    w.borrow(w.a.id);
    w.clock.t += 3 * HOUR;
    w.ev('snapshot', snap({ 1: false, 7: true }, { age: 2 * MINUTE }));
    expect(w.slot(7)).toEqual({ state: 'docked', model: 'basic', unclaimed: true });
    expect(w.tap(w.a)).toMatchObject({ kind: 'returned', slot: 7, receipt: { minutes: 178 } });
  });
  it('raises an alert when an umbrella vanishes', () => {
    w.ev('snapshot', snap({ 2: false }));
    expect(w.slot(2).state).toBe('empty');
    expect(alerts()).toEqual(['forced_removal']);
  });
  it('takes the student who had it reserved for the one who pulled it out', () => {
    w.engine.rentals.reserve(w.a.id, 'CK1', null, 'app');
    w.ev('snapshot', snap({ 1: false }));
    expect(w.active()?.status).toBe('active');
    expect(alerts()).toEqual([]);
  });
  it('believes nothing a broken slot says', () => {
    w.ev('snapshot', snap({ 2: false }, { fault: 2 }));
    expect(w.db.get('SELECT hang_id FROM slots WHERE no = 2 AND state = \'fault\' AND hang_id IS NOT NULL')).toBeTruthy();
    w.ev('snapshot', snap({}));
    expect(w.slot(2)).toEqual({ state: 'docked', model: 'basic', unclaimed: false });
  });
  it('changes nothing when they agree', () => {
    const before = w.db.all('SELECT * FROM slots ORDER BY station, no');
    w.clock.t += HOUR;
    w.ev('snapshot', snap({}));
    expect(w.db.all('SELECT * FROM slots ORDER BY station, no')).toEqual(before);
  });
  it('books what happened while the network was down', () => {
    const at = w.clock.t;
    const card = w.engine.users.cardHash('04A1B2C3');
    w.clock.t += 5 * DAY;
    w.ev('offline.rental', { slot: 1, card }, 'CK1', at);
    w.ev('offline.rental', { slot: 1, card }, 'CK1', at + 1000);
    expect(w.active()).toMatchObject({ modelId: 'basic', startedAt: at, price: 0 });
    w.ev('offline.return', { slot: 7, card }, 'CK1', at + 2 * HOUR);
    w.ev('offline.return', { slot: 7, card }, 'CK1', at + 2 * HOUR);
    expect(w.active()).toBeNull();
    expect(w.db.all('SELECT returned_at - picked_up_at AS ms, late_fee FROM rentals')).toEqual([{ ms: 2 * HOUR, late_fee: 0 }]);
  });
  it('never lends one umbrella to a card twice', () => {
    w.borrow(w.a.id);
    w.ev('offline.rental', { slot: 2, card: w.engine.users.cardHash('04A1B2C3') });
    expect(w.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM rentals WHERE status = 'active'")!.n).toBe(1);
    expect(alerts()).toEqual(['forced_removal']);
  });
});

describe('damage', () => {
  const fixed = () => w.engine.fleet.fixed(w.db.get<{ id: string }>('SELECT id FROM reports WHERE resolved_at IS NULL')!.id, 'x');
  it('takes a broken umbrella out of circulation until someone fixes it', () => {
    w.engine.rentals.reportSlot('CK1', 1, null, 'broken_rib');
    expect(w.borrow(w.a.id).slot).toBe(2);
    expect(w.engine.status('').stations[0]!.slots[0]!.state).toBe('disabled');
    fixed();
    expect(w.borrow(w.b.id).slot).toBe(1);
  });
  it('a report made during the loan follows the umbrella to its slot', () => {
    w.borrow(w.a.id);
    w.engine.rentals.reportLoan(w.active()!.id, w.a.id, 'wont_open');
    w.bring(w.a, 4);
    expect(w.engine.status('').stations[0]!.slots[3]!.state).toBe('disabled');
    fixed();
    expect(w.engine.status('').stations[0]!.slots[3]!.state).toBe('docked');
  });
  it('takes no word from someone who never had it', () => {
    w.borrow(w.a.id);
    expect(code(() => w.engine.rentals.reportLoan(w.active()!.id, w.b.id, 'torn'))).toBe('not_found');
  });
  it('still lends a dirty one, and the stain goes along', () => {
    w.engine.rentals.reportSlot('CK1', 1, null, 'dirty');
    expect(w.borrow(w.a.id).slot).toBe(1);
    w.bring(w.a, 7);
    expect(w.db.get('SELECT station, slot FROM reports WHERE resolved_at IS NULL')).toEqual({ station: 'CK1', slot: 7 });
  });
  it('is over when staff take the broken one away, without crying theft', () => {
    w.engine.rentals.reportSlot('CK1', 1, null, 'broken_rib');
    w.ev('umbrella.removed', { slot: 1 });
    expect(w.db.all('SELECT * FROM reports WHERE resolved_at IS NULL')).toEqual([]);
    expect(alerts()).toEqual([]);
  });
});

describe('handing in at the office', () => {
  it('ends the loan on the same terms as a station', () => {
    const o = w.borrow(w.a.id, 'storm');
    w.clock.t += 3 * DAY;
    // Due Wednesday 17:00, handed in on Friday morning: two school days begun
    expect(w.engine.rentals.returnedToOffice(o.rentalId, 'x')).toMatchObject({ price: storm.price, lateFee: 2 * storm.lateFeePerDay });
    expect(w.active()).toBeNull();
    expect(w.engine.users.owes(w.a.id)).toBe(storm.price + 2 * storm.lateFeePerDay);
  });
  it('refunds one that had been declared lost', () => {
    const o = w.borrow(w.a.id);
    w.engine.rentals.declareLost(o.rentalId, w.a.id);
    expect(w.engine.users.owes(w.a.id)).toBe(basic.replacementCost);
    // Their account is free for another one meanwhile
    w.borrow(w.a.id);
    w.engine.rentals.returnedToOffice(o.rentalId, 'x');
    expect(w.engine.users.owes(w.a.id)).toBe(0);
    expect(w.active()?.status).toBe('active');
  });
});

describe('forgetting', () => {
  it('erases a student who asks, once nothing is open', () => {
    w.borrow(w.a.id);
    expect(code(() => w.engine.users.erase(w.a.id))).toBe('account_in_use');
    w.bring(w.a, 1);
    w.engine.users.erase(w.a.id);
    expect(w.engine.users.byStudentNo('11301001')).toBeUndefined();
    expect(w.db.all('SELECT * FROM cards WHERE user_id = ?', w.a.id)).toEqual([]);
    expect(JSON.stringify(w.db.all('SELECT * FROM users'))).not.toContain('陳柏翰');
  });
  it('drops loans after a year but not what is owed, nor what hangs there now', () => {
    w.borrow(w.a.id, 'storm');
    w.clock.t += 10 * 60_000;
    w.bring(w.a, 7);
    w.borrow(w.b.id);
    w.clock.t += 366 * DAY;
    w.engine.rentals.forget();
    expect(w.db.all<{ user_id: string }>('SELECT user_id FROM rentals').map((r) => r.user_id)).toEqual([w.b.id]);
    expect(w.engine.users.owes(w.a.id)).toBe(storm.price);
    expect(w.slot(7)).toEqual({ state: 'docked', model: 'storm', unclaimed: false });
  });
  it('removes a graduate completely when nothing is left to settle', () => {
    w.borrow(w.a.id);
    w.bring(w.a, 1);
    w.engine.users.setStatus(w.a.id, 'left', 'x');
    w.engine.rentals.forget();
    expect(w.db.get('SELECT 1 FROM users WHERE id = ?', w.a.id)).toBeDefined();
    w.clock.t += 366 * DAY;
    w.engine.rentals.forget();
    expect(w.db.get('SELECT 1 FROM users WHERE id = ?', w.a.id)).toBeUndefined();
  });
});

describe('alerts for the office', () => {
  it('come once and withdraw themselves', () => {
    w.db.run('UPDATE stations SET last_seen_at = ? WHERE code = ?', w.clock.t, 'CK1');
    w.db.run("UPDATE slots SET disabled = 1 WHERE station = 'CK1' AND state = 'docked'");
    w.engine.rentals.sweep(); w.engine.rentals.sweep();
    expect(alerts()).toEqual(['station_low']);
    w.db.run('UPDATE slots SET disabled = 0');
    w.engine.rentals.sweep();
    expect(alerts()).toEqual([]);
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
