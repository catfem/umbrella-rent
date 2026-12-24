import { AppError, DAY, normalizeStudentNo, REPORT_KINDS, taipeiDate, type StationView } from '@ckasa/core';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { HeadHub } from './head/session.ts';
import { models, rentalView, stationViews, type Engine, type Policy } from './engine/engine.ts';
import type { UserRow } from './engine/users.ts';
import type { RentalRow } from './engine/views.ts';
import type { Gateway } from './gateway.ts';
import { parseRoster } from './roster.ts';

const Id = z.object({ id: z.string().max(40) });
const Code = z.object({ code: z.string().max(8) });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const PolicyPatch = z.object({
  loanSchoolDays: z.number().int().min(1).max(14),
  dueHour: z.number().int().min(8).max(22),
  freeSwapMinutes: z.number().int().min(0).max(30),
  maxDebt: z.number().int().min(0).max(10_000),
  pickupSeconds: z.number().int().min(8).max(60),
  chooseSeconds: z.number().int().min(3).max(30),
  holidays: z.array(date).max(400),
  makeupDays: z.array(date).max(100),
  requirePresence: z.boolean(),
  autoRegister: z.boolean(),
}).partial() satisfies z.ZodType<Partial<Policy>>;

const Model = z.object({
  id: z.string(), nameZh: z.string().min(1).max(20), nameEn: z.string().min(1).max(30), descZh: z.string().max(80), descEn: z.string().max(120),
  color: z.string(), price: z.number().int().min(0).max(1000), lateFeePerDay: z.number().int().min(0).max(500), replacementCost: z.number().int().min(0).max(10_000),
  hasBeacon: z.boolean(), isDefault: z.boolean(), sort: z.number().int(), active: z.boolean(),
});

const StationBody = z.object({
  nameZh: z.string().min(1).max(30), nameEn: z.string().min(1).max(40), locationZh: z.string().max(60), locationEn: z.string().max(80),
  capacity: z.number().int().min(1).max(30), sort: z.number().int().default(0),
});

/** Excel opens a cell starting with = + - @ as a formula, so defuse names that do. */
function csv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    if (v === null) return '';
    const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export async function adminRoutes(app: FastifyInstance, engine: Engine, gateway: Gateway, heads: Pick<HeadHub, 'has' | 'number'>): Promise<void> {
  const { ctx, users, rentals, stations, fleet } = engine;
  const { db } = ctx;

  app.addHook('preHandler', async (req) => {
    if (!req.user) throw new AppError('unauthorized', 401);
    if (req.user.role === 'student') throw new AppError('forbidden', 403);
  });
  const actor = (req: FastifyRequest) => req.user!.id;
  const adminOnly = async (req: FastifyRequest) => {
    if (req.user!.role !== 'admin') throw new AppError('forbidden', 403);
  };

  app.addContentTypeParser(['text/csv', 'application/octet-stream'], { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

  app.get('/overview', async () => {
    const now = ctx.now();
    const since = now - 13 * DAY;
    const perDay = new Map<string, Record<string, number>>();
    for (let i = 13; i >= 0; i--) perDay.set(taipeiDate(now - i * DAY), {});
    const byHour = Array.from({ length: 24 }, () => 0);
    for (const r of db.all<{ picked_up_at: number; model_id: string }>("SELECT picked_up_at, model_id FROM rentals WHERE picked_up_at >= ? AND status != 'cancelled'", since - DAY)) {
      const day = perDay.get(taipeiDate(r.picked_up_at));
      if (!day) continue;
      day[r.model_id] = (day[r.model_id] ?? 0) + 1;
      byHour[new Date(r.picked_up_at + 8 * 3600_000).getUTCHours()]!++;
    }
    const count = (sql: string, ...p: (string | number)[]) => db.get<{ n: number }>(sql, ...p)!.n;
    const fleetCounts = Object.fromEntries(db.all<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM umbrellas GROUP BY status').map((r) => [r.status, r.n]));
    return {
      stations: stationViews(ctx).map((s: StationView) => ({ ...s, linked: gateway.isOnline(s.code) })),
      fleet: fleetCounts,
      out: count("SELECT COUNT(*) AS n FROM rentals WHERE status = 'active'"),
      overdue: count("SELECT COUNT(*) AS n FROM rentals WHERE status = 'active' AND due_at < ?", now),
      openReports: count('SELECT COUNT(*) AS n FROM reports WHERE resolved_at IS NULL'),
      owed: count('SELECT COALESCE(SUM(s), 0) AS n FROM (SELECT SUM(amount) AS s FROM ledger GROUP BY user_id HAVING SUM(amount) > 0)'),
      loansPerDay: [...perDay].map(([day, m]) => ({ day, ...m, total: Object.values(m).reduce((a, b) => a + b, 0) })),
      byHour,
      alerts: db.all(`SELECT a.id, a.kind, a.station, a.detail, a.at, u.label AS umbrella FROM alerts a LEFT JOIN umbrellas u ON u.id = a.umbrella_id
                      WHERE a.cleared_at IS NULL ORDER BY a.id DESC LIMIT 50`),
    };
  });

  app.post('/alerts/:id/clear', async (req) => {
    db.run('UPDATE alerts SET cleared_at = ? WHERE id = ?', ctx.now(), Number(Id.parse(req.params).id));
    return { ok: true };
  });

  // --- loans ---

  app.get('/rentals', async (req) => {
    const q = z.object({ filter: z.enum(['out', 'overdue', 'all']).default('out'), before: z.coerce.number().optional() }).parse(req.query);
    const where = { out: "r.status = 'active'", overdue: `r.status = 'active' AND r.due_at < ${ctx.now()}`, all: "r.status != 'cancelled'" }[q.filter];
    const rows = db.all<RentalRow & { label: string; user_name: string; student_no: string | null; class_name: string | null; seen_station: string | null; seen_at: number | null }>(
      `SELECT r.*, u.label, u.seen_station, u.seen_at, s.name AS user_name, s.student_no, s.class_name
       FROM rentals r JOIN umbrellas u ON u.id = r.umbrella_id JOIN users s ON s.id = r.user_id
       WHERE ${where} AND r.created_at < ? ORDER BY ${q.filter === 'all' ? 'r.created_at DESC' : 'r.due_at'} LIMIT 200`, q.before ?? Number.MAX_SAFE_INTEGER);
    return {
      rentals: rows.map((r) => ({
        ...rentalView(ctx, r),
        user: { id: r.user_id, name: r.user_name, studentNo: r.student_no, className: r.class_name },
        // The beacon only leaves a trail once a loan is late, see beaconsSeen
        seen: r.seen_station && ctx.now() > r.due_at ? { station: r.seen_station, at: r.seen_at } : null,
      })),
    };
  });

  app.post('/rentals/:id/lost', async (req) => {
    rentals.declareLost(Id.parse(req.params).id, actor(req));
    return { ok: true };
  });

  app.post('/rentals/:id/return', async (req) => {
    return rentals.returnedToOffice(Id.parse(req.params).id, actor(req));
  });

  app.get('/rentals.csv', async (req, reply) => {
    const rows = db.all<RentalRow & { label: string; name: string; student_no: string | null; class_name: string | null; model: string }>(
      `SELECT r.*, u.label, s.name, s.student_no, s.class_name, m.name_zh AS model FROM rentals r JOIN umbrellas u ON u.id = r.umbrella_id
       JOIN users s ON s.id = r.user_id JOIN models m ON m.id = r.model_id WHERE r.status != 'cancelled' ORDER BY r.created_at DESC LIMIT 50000`);
    const t = (v: number | null) => (v === null ? '' : new Date(v + 8 * 3600_000).toISOString().slice(0, 16).replace('T', ' '));
    ctx.audit(actor(req), 'rentals.export');
    return reply.type('text/csv; charset=utf-8').header('content-disposition', `attachment; filename="ckasa-${taipeiDate(ctx.now())}.csv"`)
      .send(csv([['傘號', '款式', '學號', '姓名', '班級', '借出站', '借出時間', '應還時間', '歸還站', '歸還時間', '租金', '逾期費', '狀態'],
        ...rows.map((r) => [r.label, r.model, r.student_no, r.name, r.class_name, r.from_station, t(r.picked_up_at), t(r.due_at), r.to_station, t(r.returned_at), r.price, r.late_fee, r.status])]));
  });

  // --- umbrellas ---

  app.get('/umbrellas', async () => ({
    umbrellas: db.all<Record<string, unknown> & { id: string; status: string }>(
      `SELECT u.id, u.label, u.model_id AS modelId, u.status, u.station, u.slot, u.loans, u.beacon, u.note,
              u.seen_station AS seenStation, u.seen_at AS seenAt,
              (SELECT COUNT(*) FROM tags t WHERE t.umbrella_id = u.id) AS tags,
              (SELECT GROUP_CONCAT(kind) FROM reports r WHERE r.umbrella_id = u.id AND r.resolved_at IS NULL) AS reports
       FROM umbrellas u WHERE u.status != 'retired' ORDER BY u.label`),
    unknown: db.all('SELECT station, no AS slot, unknown_tag AS tag FROM slots WHERE unknown_tag IS NOT NULL'),
  }));

  app.post('/umbrellas', async (req) => {
    const b = z.object({ label: z.string(), modelId: z.string(), tags: z.array(z.string().max(40)).max(8).default([]), beacon: z.string().max(20).nullable().default(null) }).parse(req.body);
    return { id: fleet.addUmbrella(b.label, b.modelId, b.tags, b.beacon, actor(req)) };
  });

  app.post('/umbrellas/:id/tags', async (req) => {
    fleet.addTag(Id.parse(req.params).id, z.object({ tag: z.string().max(40) }).parse(req.body).tag);
    return { ok: true };
  });

  app.patch('/umbrellas/:id', async (req) => {
    const b = z.object({
      label: z.string().min(1).max(12), modelId: z.string().max(20), note: z.string().max(500), beacon: z.string().max(20).nullable(),
      status: z.enum(['docked', 'maintenance', 'retired', 'storage']),
    }).partial().parse(req.body);
    fleet.updateUmbrella(Id.parse(req.params).id, b, actor(req));
    return { ok: true };
  });

  app.post('/umbrellas/:id/report', async (req) => {
    const b = z.object({ kind: z.enum(REPORT_KINDS), note: z.string().max(500).default('') }).parse(req.body);
    rentals.report(Id.parse(req.params).id, actor(req), b.kind, b.note);
    return { ok: true };
  });

  // --- stations ---

  app.get('/stations/:code', async (req) => {
    const { code } = Code.parse(req.params);
    const [station] = stationViews(ctx, code);
    if (!station) throw new AppError('station_unknown', 404);
    return {
      station, linked: gateway.isOnline(code), head: heads.has(code),
      slots: db.all(`SELECT s.no, s.state, s.unknown_tag AS unknownTag, s.disabled, u.id AS umbrellaId, u.label, u.model_id AS modelId, u.status, u.docked_at AS dockedAt
                     FROM slots s LEFT JOIN umbrellas u ON u.station = s.station AND u.slot = s.no WHERE s.station = ? ORDER BY s.no`, code),
      phoneTags: db.all('SELECT uid FROM phone_tags WHERE station = ?', code),
    };
  });

  app.post('/stations', { preHandler: adminOnly }, async (req) => {
    const b = StationBody.extend({ code: z.string() }).parse(req.body);
    return stations.create(b, actor(req));
  });

  app.patch('/stations/:code', { preHandler: adminOnly }, async (req) => {
    stations.update(Code.parse(req.params).code, StationBody.parse(req.body), actor(req));
    return { ok: true };
  });

  app.post('/stations/:code/secret', { preHandler: adminOnly }, async (req) => stations.rotateSecret(Code.parse(req.params).code, actor(req)));

  app.post('/stations/:code/phone-tag', { preHandler: adminOnly }, async (req) => {
    const { code } = Code.parse(req.params);
    const { uid } = z.object({ uid: z.string().regex(/^[0-9A-Fa-f]{14}$/) }).parse(req.body);
    db.run('INSERT INTO phone_tags (uid, station) VALUES (?, ?) ON CONFLICT(uid) DO UPDATE SET station = excluded.station', uid.toUpperCase(), code);
    ctx.audit(actor(req), 'station.phone_tag', code);
    return { ok: true };
  });

  /** The head then asks for the slots one after another on its screen. `only`: just this one, after swapping its board. */
  app.post('/stations/:code/number', { preHandler: adminOnly }, async (req) => {
    const { code } = Code.parse(req.params);
    const { only } = z.object({ only: z.number().int().min(1).max(30).nullable() }).parse(req.body);
    if (!heads.number(code, only)) throw new AppError('station_offline', 503);
    ctx.audit(actor(req), 'station.number', code);
    return { ok: true };
  });

  const SlotNo = Code.extend({ no: z.coerce.number().int().min(1).max(30) });

  app.post('/stations/:code/slots/:no/unlock', async (req) => {
    const { code, no } = SlotNo.parse(req.params);
    rentals.serviceSlots.add(`${code}/${no}`);
    try {
      await gateway.command(code, 'service_unlock', { slot: no });
    } catch (e) {
      rentals.serviceSlots.delete(`${code}/${no}`);
      throw e;
    }
    ctx.audit(actor(req), 'slot.unlock', `${code}/${no}`);
    // Nobody took it: a later disappearance is a real one
    setTimeout(() => rentals.serviceSlots.delete(`${code}/${no}`), 60_000).unref();
    return { ok: true };
  });

  app.post('/stations/:code/slots/:no/identify', async (req) => {
    const { code, no } = SlotNo.parse(req.params);
    await gateway.command(code, 'identify', { slot: no });
    return { ok: true };
  });

  app.patch('/stations/:code/slots/:no', async (req) => {
    const { code, no } = SlotNo.parse(req.params);
    stations.setDisabled(code, no, z.object({ disabled: z.boolean() }).parse(req.body).disabled, actor(req));
    return { ok: true };
  });

  // --- students ---

  app.get('/users', async (req) => {
    const q = z.object({ q: z.string().max(40).default(''), owing: z.enum(['0', '1']).default('0') }).parse(req.query);
    const term = `%${(normalizeStudentNo(q.q) ?? q.q.trim()).replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    return {
      users: db.all(
        `SELECT u.id, u.student_no AS studentNo, u.name, u.class_name AS className, u.seat, u.email, u.role, u.status, u.pin_hash IS NOT NULL AS hasPin,
                (SELECT COUNT(DISTINCT card_id) FROM cards c WHERE c.user_id = u.id) AS cards,
                (SELECT COALESCE(SUM(amount), 0) FROM ledger l WHERE l.user_id = u.id) AS owes,
                (SELECT x.label FROM rentals r JOIN umbrellas x ON x.id = r.umbrella_id WHERE r.user_id = u.id AND r.status = 'active') AS umbrella
         FROM users u WHERE (u.name LIKE ? ESCAPE '\\' OR u.student_no LIKE ? ESCAPE '\\' OR u.class_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')
           ${q.owing === '1' ? 'AND (SELECT COALESCE(SUM(amount), 0) FROM ledger l WHERE l.user_id = u.id) > 0' : ''}
         ORDER BY owes DESC, u.class_name, u.seat LIMIT 100`, term, term, term, term),
    };
  });

  app.get('/users/:id', async (req) => {
    const { id } = Id.parse(req.params);
    return {
      user: users.me(id),
      rentals: db.all<RentalRow & { label: string }>("SELECT r.*, u.label FROM rentals r JOIN umbrellas u ON u.id = r.umbrella_id WHERE r.user_id = ? AND r.status != 'cancelled' ORDER BY r.created_at DESC LIMIT 50", id).map((r) => rentalView(ctx, r)),
      ledger: db.all('SELECT id, kind, amount, note, at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 50', id),
    };
  });

  /** Staff run the counter. Only an admin may touch another member of staff. */
  const target = (req: FastifyRequest): UserRow => {
    const u = users.get(Id.parse(req.params).id);
    if (u.role !== 'student' && req.user!.role !== 'admin') throw new AppError('forbidden', 403);
    return u;
  };

  app.post('/users/:id/payment', async (req) => {
    const b = z.object({ amount: z.number().int().min(-10_000).max(10_000), note: z.string().max(100).default('') }).parse(req.body);
    return { owes: users.settle(target(req).id, b.amount, b.note, actor(req)) };
  });

  app.patch('/users/:id', async (req) => {
    const b = z.object({ status: z.enum(['active', 'suspended', 'left']) }).parse(req.body);
    users.setStatus(target(req).id, b.status, actor(req));
    return { ok: true };
  });

  app.post('/users/:id/role', { preHandler: adminOnly }, async (req) => {
    const b = z.object({ role: z.enum(['student', 'staff', 'admin']) }).parse(req.body);
    const { id } = Id.parse(req.params);
    if (id === actor(req)) throw new AppError('conflict', 409, 'own_role');
    users.setRole(id, b.role, actor(req));
    return { ok: true };
  });

  app.delete('/users/:id/cards', async (req) => {
    users.unlinkCards(target(req).id, actor(req));
    return { ok: true };
  });

  app.post('/users/:id/activation', async (req) => ({ code: users.newActivationCode(target(req).id, actor(req)) }));

  /** Send the file once with ?dry=1 to see what it would do. */
  app.post('/roster', { preHandler: adminOnly }, async (req) => {
    const q = z.object({ dry: z.enum(['0', '1']).default('0'), leavers: z.enum(['0', '1']).default('0') }).parse(req.query);
    if (!(req.body instanceof Uint8Array)) throw new AppError('bad_request');
    const parsed = parseRoster(req.body);
    if (parsed.missing.length > 0) throw new AppError('bad_request', 400, { missing: parsed.missing });
    if (q.dry === '1') {
      const known = parsed.rows.filter((r) => users.byStudentNo(r.studentNo)).length;
      const inFile = new Set(parsed.rows.map((r) => r.studentNo));
      const leavers = db.all<{ student_no: string }>("SELECT student_no FROM users WHERE role = 'student' AND status != 'left' AND student_no IS NOT NULL").filter((u) => !inFile.has(u.student_no)).length;
      return { dry: true, total: parsed.rows.length, added: parsed.rows.length - known, updated: known, cards: parsed.rows.filter((r) => r.card).length, leavers, errors: parsed.errors.slice(0, 50), sample: parsed.rows.slice(0, 5).map((r) => ({ ...r, card: r.card ? '●●●●' : null })) };
    }
    return { dry: false, ...users.importRoster(parsed.rows, actor(req), { markLeavers: q.leavers === '1' }), errors: parsed.errors.slice(0, 50) };
  });

  // --- settings ---

  app.get('/settings', async () => ({
    policy: ctx.policy(), models: models(ctx, true),
    audit: db.all('SELECT a.id, a.action, a.detail, a.at, u.name AS actor FROM audit a LEFT JOIN users u ON u.id = a.actor ORDER BY a.id DESC LIMIT 100'),
  }));

  app.patch('/settings', { preHandler: adminOnly }, async (req) => {
    const p = PolicyPatch.parse(req.body);
    // Drop keys the patch didn't mention, so they keep their value
    const policy = ctx.setPolicy(Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)));
    ctx.audit(actor(req), 'policy.update', JSON.stringify(p).slice(0, 500));
    return { policy };
  });

  app.put('/models/:id', { preHandler: adminOnly }, async (req) => {
    fleet.saveModel(Model.parse({ ...(req.body as object), id: Id.parse(req.params).id }), actor(req));
    return { models: models(ctx, true) };
  });
}
