import {
  AppError, normalizeStudentNo, parseSchoolEmail, schoolEmailFor, studentNoMatchesEmail, uidCandidates,
  type Me, type Role, type UserStatus,
} from '@ckasa/core';
import { hashSecret, hmacHex, randomCode, randomId, randomToken, sha256Hex, verifySecret } from '../platform.ts';
import type { Ctx } from './context.ts';
import { openRentalView } from './views.ts';

export interface UserRow {
  id: string;
  student_no: string | null;
  name: string;
  class_name: string | null;
  seat: number | null;
  email: string | null;
  role: Role;
  status: UserStatus;
  pin_hash: string | null;
  activation_hash: string | null;
  lang: string;
  low: number;
  created_at: number;
}

export interface SchoolIdentity {
  provider: 'google' | 'tpsso';
  subject: string;
  name: string;
  email: string | null;
  studentNo: string | null;
  className: string | null;
  seat: number | null;
  isStaff: boolean;
}

export interface RosterRow {
  studentNo: string;
  name: string;
  className: string | null;
  seat: number | null;
  email: string | null;
  card: string | null;
}

const PIN_WINDOW = 15 * 60_000;
const PIN_TRIES = 5;

export class Users {
  constructor(private ctx: Ctx) {}

  get(id: string): UserRow {
    const u = this.ctx.db.get<UserRow>('SELECT * FROM users WHERE id = ?', id);
    if (!u) throw new AppError('not_found', 404);
    return u;
  }

  byStudentNo(no: string): UserRow | undefined {
    return this.ctx.db.get<UserRow>('SELECT * FROM users WHERE student_no = ?', no);
  }

  owes(userId: string): number {
    return this.ctx.db.get<{ s: number }>('SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE user_id = ?', userId)!.s;
  }

  me(id: string): Me {
    const u = this.get(id);
    return {
      id: u.id,
      name: u.name,
      studentNo: u.student_no,
      className: u.class_name,
      seat: u.seat,
      email: u.email,
      role: u.role,
      status: u.status,
      owes: this.owes(id),
      hasPin: u.pin_hash !== null,
      low: u.low === 1,
      cards: this.ctx.db.all<{ id: string; label: string; linkedAt: number }>(
        'SELECT card_id AS id, MIN(label) AS label, MIN(linked_at) AS linkedAt FROM cards WHERE user_id = ? GROUP BY card_id ORDER BY linkedAt', id),
      active: openRentalView(this.ctx, id),
      needsStudentNo: u.role === 'student' && u.student_no === null,
    };
  }

  // --- student cards ---

  cardHash(uid: string): string {
    return hmacHex(this.ctx.cardKey, uid);
  }

  byCard(hash: string): UserRow | undefined {
    return this.ctx.db.get<UserRow>('SELECT u.* FROM cards c JOIN users u ON u.id = c.user_id WHERE c.hash = ?', hash);
  }

  /** A head that lent without us only kept the first eight bytes of the card's hash. */
  cardByPrefix(prefix: string): string | null {
    if (!/^[0-9a-f]{16}$/.test(prefix)) return null;
    return this.ctx.db.get<{ hash: string }>('SELECT hash FROM cards WHERE hash >= ? AND hash < ?', prefix, `${prefix}g`)?.hash ?? null;
  }

  /** Links a card already hashed by a station. Replacing a lost card is one tap, so old cards are dropped. */
  linkCard(userId: string, hash: string, label = '數位學生證'): void {
    const { db } = this.ctx;
    db.tx(() => {
      const owner = this.byCard(hash);
      if (owner && owner.id !== userId) throw new AppError('card_taken', 409);
      db.run('DELETE FROM cards WHERE user_id = ?', userId);
      db.run('INSERT INTO cards (hash, card_id, user_id, label, linked_at) VALUES (?, ?, ?, ?, ?)', hash, randomId('card'), userId, label, this.ctx.now());
      this.ctx.audit(userId, 'card.link');
    });
    this.ctx.emit({ type: 'passes' });
    this.ctx.emit({ type: 'user', id: userId });
    this.ctx.emit({ type: 'notify', userId, kind: 'card_linked', data: {} });
  }

  unlinkCards(userId: string, actor: string): void {
    this.ctx.db.run('DELETE FROM cards WHERE user_id = ?', userId);
    this.ctx.audit(actor, 'card.unlink', userId);
    this.ctx.emit({ type: 'passes' });
    this.ctx.emit({ type: 'user', id: userId });
  }

  startCardLink(hash: string, station: string): { linkCode: string; linkUrl: string; expiresAt: number } {
    const linkCode = randomCode(8);
    const expiresAt = this.ctx.now() + 5 * 60_000;
    this.ctx.db.run("INSERT INTO codes (hash, kind, data, expires_at) VALUES (?, 'card', ?, ?)", sha256Hex(linkCode), JSON.stringify({ hash, station }), expiresAt);
    return { linkCode, linkUrl: `${this.ctx.publicUrl}/link/${linkCode}`, expiresAt };
  }

  finishCardLink(userId: string, linkCode: string): { station: string; card: string } {
    const { db } = this.ctx;
    const key = sha256Hex(linkCode.trim().toUpperCase());
    const row = db.get<{ data: string; expires_at: number }>("SELECT data, expires_at FROM codes WHERE hash = ? AND kind = 'card'", key);
    if (!row || row.expires_at < this.ctx.now()) throw new AppError('link_expired', 410);
    const { hash, station } = JSON.parse(row.data) as { hash: string; station: string };
    this.linkCard(userId, hash);
    db.run('DELETE FROM codes WHERE hash = ?', key);
    return { station, card: hash };
  }

  // --- student number + PIN ---

  setPin(userId: string, pin: string): void {
    if (!/^\d{6}$/.test(pin) || /^(\d)\1{5}$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin)) throw new AppError('weak_pin');
    const u = this.get(userId);
    if (u.student_no?.includes(pin)) throw new AppError('weak_pin');
    this.ctx.db.run('UPDATE users SET pin_hash = ?, activation_hash = NULL WHERE id = ?', hashSecret(pin), userId);
    this.ctx.audit(userId, 'pin.set');
    this.ctx.emit({ type: 'user', id: userId });
  }

  private guard(key: string): void {
    const { db, now } = this.ctx;
    db.run('DELETE FROM attempts WHERE at < ?', now() - PIN_WINDOW);
    if (db.get<{ n: number }>('SELECT COUNT(*) AS n FROM attempts WHERE key = ?', key)!.n >= PIN_TRIES) throw new AppError('locked_out', 429);
  }

  /** Counts a failure against the student number, so guessing from many phones doesn't help. */
  checkPin(studentNo: string, pin: string): UserRow {
    const no = normalizeStudentNo(studentNo);
    if (!no) throw new AppError('bad_credentials', 401);
    const key = `pin:${no}`;
    this.guard(key);
    const u = this.byStudentNo(no);
    if (u && u.pin_hash === null) throw new AppError('pin_not_set', 401);
    if (!u || !verifySecret(pin, u.pin_hash!)) {
      this.ctx.db.run('INSERT INTO attempts (key, at) VALUES (?, ?)', key, this.ctx.now());
      throw new AppError('bad_credentials', 401);
    }
    this.ctx.db.run('DELETE FROM attempts WHERE key = ?', key);
    return u;
  }

  /** First sign-in for a student without the school Google account: a one-time code printed by the office. */
  activate(studentNo: string, code: string, pin: string): UserRow {
    const no = normalizeStudentNo(studentNo);
    if (!no) throw new AppError('bad_credentials', 401);
    const key = `act:${no}`;
    this.guard(key);
    const u = this.byStudentNo(no);
    if (!u?.activation_hash || !verifySecret(code.trim().toUpperCase(), u.activation_hash)) {
      this.ctx.db.run('INSERT INTO attempts (key, at) VALUES (?, ?)', key, this.ctx.now());
      throw new AppError('bad_credentials', 401);
    }
    this.setPin(u.id, pin);
    return this.get(u.id);
  }

  newActivationCode(userId: string, actor: string): string {
    const code = randomCode(8);
    this.ctx.db.run('UPDATE users SET activation_hash = ? WHERE id = ?', hashSecret(code), userId);
    this.ctx.audit(actor, 'activation.new', userId);
    return code;
  }

  // --- school accounts ---

  /** Google Workspace or Taipei campus SSO said who this is: find or create the matching user. */
  signIn(id: SchoolIdentity): UserRow {
    const { db } = this.ctx;
    return db.tx(() => {
      const known = db.get<{ user_id: string }>('SELECT user_id FROM identities WHERE provider = ? AND subject = ?', id.provider, id.subject);
      let u = known ? this.get(known.user_id) : undefined;
      if (!u && id.studentNo) u = this.byStudentNo(id.studentNo);
      if (!u && id.email && id.provider === 'google') u = db.get<UserRow>('SELECT * FROM users WHERE email = ?', id.email.toLowerCase());
      if (!u) u = this.rosterMatch(id);
      if (!u) {
        if (!this.ctx.policy().autoRegister) throw new AppError('not_on_roster', 403);
        const uid = randomId('u');
        db.run('INSERT INTO users (id, student_no, name, class_name, seat, email, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          uid, id.studentNo, id.name, id.className, id.seat, id.email?.toLowerCase() ?? null, id.isStaff ? 'staff' : 'student', this.ctx.now());
        u = this.get(uid);
      } else {
        db.run('UPDATE users SET email = COALESCE(email, ?), student_no = COALESCE(student_no, ?), class_name = COALESCE(?, class_name), seat = COALESCE(?, seat) WHERE id = ?',
          id.email?.toLowerCase() ?? null, id.studentNo, id.className, id.seat, u.id);
        u = this.get(u.id);
      }
      if (u.status === 'left') throw new AppError('suspended', 403);
      db.run('INSERT INTO identities (provider, subject, user_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', id.provider, id.subject, u.id);
      return u;
    });
  }

  /** ck1121251@ matches 學號 11201251 when the roster has exactly one such student. */
  private rosterMatch(id: SchoolIdentity): UserRow | undefined {
    const p = id.email ? parseSchoolEmail(id.email, this.ctx.emailDomain) : null;
    if (!p) return undefined;
    const rows = this.ctx.db.all<UserRow>('SELECT * FROM users WHERE student_no LIKE ? AND email IS NULL', `${p.entryYear}_${p.last4}`);
    return rows.length === 1 ? rows[0] : undefined;
  }

  /** The email hides one digit of the 學號, so a student not on the roster types it once and we check it fits. */
  claimStudentNo(userId: string, input: string): void {
    const no = normalizeStudentNo(input);
    if (!no) throw new AppError('bad_request');
    const u = this.get(userId);
    if (u.student_no) throw new AppError('conflict', 409);
    if (!u.email || !studentNoMatchesEmail(no, u.email, this.ctx.emailDomain)) throw new AppError('student_no_mismatch');
    if (this.byStudentNo(no)) throw new AppError('student_no_taken', 409);
    this.ctx.db.run('UPDATE users SET student_no = ? WHERE id = ?', no, userId);
    this.ctx.emit({ type: 'user', id: userId });
  }

  // --- sessions ---

  openSession(userId: string, kind: 'web' | 'app'): { token: string; expiresAt: number } {
    const token = randomToken();
    const expiresAt = this.ctx.now() + (kind === 'app' ? 180 : 30) * 86_400_000;
    this.ctx.db.run('INSERT INTO sessions (hash, user_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?)', sha256Hex(token), userId, kind, this.ctx.now(), expiresAt);
    return { token, expiresAt };
  }

  bySession(token: string): UserRow | undefined {
    const u = this.ctx.db.get<UserRow>('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?', sha256Hex(token), this.ctx.now());
    return u && u.status !== 'left' ? u : undefined;
  }

  closeSession(token: string): void {
    this.ctx.db.run('DELETE FROM sessions WHERE hash = ?', sha256Hex(token));
  }

  /**
   * A one-time code that carries a browser sign-in back into the phone app. Another app could
   * claim our link scheme and catch it, so it only works with the secret behind `challenge`.
   */
  issueHandoff(userId: string, challenge: string): string {
    const code = randomToken();
    this.ctx.db.run("INSERT INTO codes (hash, kind, data, expires_at) VALUES (?, 'handoff', ?, ?)", sha256Hex(code), JSON.stringify({ userId, challenge }), this.ctx.now() + 2 * 60_000);
    return code;
  }

  redeemHandoff(code: string, verifier: string): string {
    const key = sha256Hex(code);
    const row = this.ctx.db.get<{ data: string; expires_at: number }>("SELECT data, expires_at FROM codes WHERE hash = ? AND kind = 'handoff'", key);
    this.ctx.db.run('DELETE FROM codes WHERE hash = ?', key);
    if (!row || row.expires_at < this.ctx.now()) throw new AppError('link_expired', 410);
    const { userId, challenge } = JSON.parse(row.data) as { userId: string; challenge: string };
    if (sha256Hex(verifier) !== challenge) throw new AppError('bad_credentials', 401);
    return userId;
  }

  // --- roster ---

  importRoster(rows: RosterRow[], actor: string, opts: { markLeavers: boolean }): { added: number; updated: number; cards: number; left: number; conflicts: string[] } {
    const { db } = this.ctx;
    const out = { added: 0, updated: 0, cards: 0, left: 0, conflicts: [] as string[] };
    db.tx(() => {
      const seen = new Set<string>();
      for (const r of rows) {
        seen.add(r.studentNo);
        const email = (r.email ?? schoolEmailFor(r.studentNo, this.ctx.emailDomain)).toLowerCase();
        const emailOwner = db.get<UserRow>('SELECT * FROM users WHERE email = ?', email);
        let u = this.byStudentNo(r.studentNo) ?? (emailOwner?.student_no === null ? emailOwner : undefined);
        const safeEmail = !emailOwner || emailOwner.id === u?.id ? email : null;
        if (u) {
          db.run("UPDATE users SET student_no = ?, name = ?, class_name = ?, seat = ?, email = COALESCE(email, ?), status = CASE status WHEN 'left' THEN 'active' ELSE status END WHERE id = ?",
            r.studentNo, r.name, r.className, r.seat, safeEmail, u.id);
          out.updated++;
        } else {
          const id = randomId('u');
          db.run('INSERT INTO users (id, student_no, name, class_name, seat, email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, r.studentNo, r.name, r.className, r.seat, safeEmail, this.ctx.now());
          u = this.get(id);
          out.added++;
        }
        if (r.card) {
          const hashes = uidCandidates(r.card).map((c) => this.cardHash(c));
          if (hashes.length === 0 || hashes.some((h) => { const o = this.byCard(h); return o !== undefined && o.id !== u!.id; })) {
            out.conflicts.push(r.studentNo);
          } else {
            db.run('DELETE FROM cards WHERE user_id = ?', u.id);
            const cardId = randomId('card');
            for (const h of hashes) db.run('INSERT INTO cards (hash, card_id, user_id, label, linked_at) VALUES (?, ?, ?, ?, ?)', h, cardId, u.id, '數位學生證', this.ctx.now());
            out.cards++;
          }
        }
      }
      if (opts.markLeavers) {
        for (const s of db.all<{ id: string; student_no: string }>("SELECT id, student_no FROM users WHERE role = 'student' AND status != 'left' AND student_no IS NOT NULL")) {
          if (!seen.has(s.student_no)) {
            db.run("UPDATE users SET status = 'left' WHERE id = ?", s.id);
            db.run('DELETE FROM sessions WHERE user_id = ?', s.id);
            out.left++;
          }
        }
      }
      this.ctx.audit(actor, 'roster.import', JSON.stringify({ ...out, conflicts: out.conflicts.length }));
    });
    this.ctx.emit({ type: 'passes' });
    return out;
  }

  setStatus(userId: string, status: UserStatus, actor: string): void {
    this.ctx.db.run('UPDATE users SET status = ? WHERE id = ?', status, userId);
    if (status === 'left') this.ctx.db.run('DELETE FROM sessions WHERE user_id = ?', userId);
    this.ctx.audit(actor, `user.${status}`, userId);
    this.ctx.emit({ type: 'passes' });
    this.ctx.emit({ type: 'user', id: userId });
  }

  /** At the student's own request. The loans stay for the statistics, with nobody's name on them. */
  erase(userId: string): void {
    const { db } = this.ctx;
    const u = this.get(userId);
    if (u.role !== 'student') throw new AppError('forbidden', 403);
    if (db.get("SELECT 1 FROM rentals WHERE user_id = ? AND status IN ('reserved','active')", userId) || this.owes(userId) > 0) throw new AppError('account_in_use', 409);
    db.tx(() => {
      for (const t of ['cards', 'identities', 'sessions', 'push_tokens']) db.run(`DELETE FROM ${t} WHERE user_id = ?`, userId);
      db.run("UPDATE users SET name = '已刪除', student_no = NULL, class_name = NULL, seat = NULL, email = NULL, pin_hash = NULL, activation_hash = NULL, status = 'left' WHERE id = ?", userId);
      this.ctx.audit(null, 'user.erase', userId);
    });
    this.ctx.emit({ type: 'passes' });
  }

  setRole(userId: string, role: Role, actor: string | null): void {
    this.ctx.db.run('UPDATE users SET role = ? WHERE id = ?', role, userId);
    this.ctx.audit(actor, 'user.role', `${userId} ${role}`);
    this.ctx.emit({ type: 'user', id: userId });
  }

  /** Money taken at the counter is negative debt. */
  settle(userId: string, amount: number, note: string, actor: string): number {
    if (!Number.isInteger(amount) || amount === 0) throw new AppError('bad_request');
    this.get(userId);
    this.ctx.db.run('INSERT INTO ledger (user_id, kind, amount, note, by_user, at) VALUES (?, ?, ?, ?, ?, ?)', userId, amount > 0 ? 'payment' : 'adjust', -amount, note, actor, this.ctx.now());
    this.ctx.audit(actor, 'ledger.settle', `${userId} ${amount}`);
    this.ctx.emit({ type: 'user', id: userId });
    return this.owes(userId);
  }
}
