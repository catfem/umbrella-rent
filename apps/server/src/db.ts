/** A tiny synchronous interface over SQLite, so the engine runs on node:sqlite and, in the demo, on sql.js. */
export type Param = string | number | null;

export interface Db {
  exec(sql: string): void;
  run(sql: string, ...params: Param[]): number;
  get<T>(sql: string, ...params: Param[]): T | undefined;
  all<T>(sql: string, ...params: Param[]): T[];
  tx<T>(fn: () => T): T;
}

export const MIGRATIONS: string[] = [
  /* 1 */ `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    student_no TEXT UNIQUE,
    name TEXT NOT NULL,
    class_name TEXT,
    seat INTEGER,
    email TEXT UNIQUE,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','staff','admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','left')),
    pin_hash TEXT,
    activation_hash TEXT,
    lang TEXT NOT NULL DEFAULT 'zh',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE identities (
    provider TEXT NOT NULL,
    subject TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (provider, subject)
  );
  CREATE TABLE cards (
    hash TEXT PRIMARY KEY,
    card_id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    linked_at INTEGER NOT NULL
  );
  CREATE INDEX cards_user ON cards(user_id);
  CREATE TABLE sessions (
    hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE models (
    id TEXT PRIMARY KEY,
    name_zh TEXT NOT NULL, name_en TEXT NOT NULL,
    desc_zh TEXT NOT NULL, desc_en TEXT NOT NULL,
    color TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0),
    late_fee INTEGER NOT NULL CHECK (late_fee >= 0),
    replacement INTEGER NOT NULL CHECK (replacement >= 0),
    has_beacon INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    sort INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    CHECK (is_default = 0 OR (price = 0 AND active = 1))
  );
  CREATE UNIQUE INDEX one_default_model ON models(is_default) WHERE is_default = 1;
  CREATE TABLE stations (
    code TEXT PRIMARY KEY,
    name_zh TEXT NOT NULL, name_en TEXT NOT NULL,
    location_zh TEXT NOT NULL DEFAULT '', location_en TEXT NOT NULL DEFAULT '',
    secret_hash TEXT NOT NULL,
    qr_key TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 30),
    sort INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    last_seen_at INTEGER
  );
  CREATE TABLE umbrellas (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL UNIQUE,
    model_id TEXT NOT NULL REFERENCES models(id),
    status TEXT NOT NULL CHECK (status IN ('docked','rented','maintenance','missing','lost','retired','storage')),
    station TEXT REFERENCES stations(code),
    slot INTEGER,
    docked_at INTEGER,
    loans INTEGER NOT NULL DEFAULT 0,
    beacon TEXT UNIQUE,
    seen_station TEXT, seen_at INTEGER, seen_rssi INTEGER,
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX one_umbrella_per_slot ON umbrellas(station, slot) WHERE slot IS NOT NULL;
  CREATE TABLE tags (
    uid TEXT PRIMARY KEY,
    umbrella_id TEXT NOT NULL REFERENCES umbrellas(id) ON DELETE CASCADE
  );
  CREATE TABLE slots (
    station TEXT NOT NULL REFERENCES stations(code) ON DELETE CASCADE,
    no INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'empty',
    unknown_tag TEXT,
    disabled INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (station, no)
  );
  CREATE TABLE rentals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    umbrella_id TEXT NOT NULL REFERENCES umbrellas(id),
    model_id TEXT NOT NULL REFERENCES models(id),
    status TEXT NOT NULL CHECK (status IN ('reserved','active','returned','cancelled','lost')),
    source TEXT NOT NULL,
    from_station TEXT NOT NULL, from_slot INTEGER NOT NULL,
    to_station TEXT, to_slot INTEGER,
    price INTEGER NOT NULL,
    late_fee INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    picked_up_at INTEGER,
    due_at INTEGER NOT NULL,
    returned_at INTEGER
  );
  CREATE UNIQUE INDEX one_open_rental_per_user ON rentals(user_id) WHERE status IN ('reserved','active');
  CREATE UNIQUE INDEX one_open_rental_per_umbrella ON rentals(umbrella_id) WHERE status IN ('reserved','active');
  CREATE INDEX rentals_user ON rentals(user_id, created_at);
  CREATE INDEX rentals_created ON rentals(created_at);
  CREATE TABLE ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id),
    rental_id TEXT REFERENCES rentals(id),
    kind TEXT NOT NULL CHECK (kind IN ('loan','late','replacement','payment','refund','adjust')),
    amount INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    by_user TEXT,
    at INTEGER NOT NULL
  );
  CREATE INDEX ledger_user ON ledger(user_id);
  CREATE UNIQUE INDEX one_charge_per_kind ON ledger(rental_id, kind) WHERE kind IN ('loan','late','replacement');
  CREATE TABLE reports (
    id TEXT PRIMARY KEY,
    umbrella_id TEXT NOT NULL REFERENCES umbrellas(id),
    user_id TEXT REFERENCES users(id),
    kind TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    at INTEGER NOT NULL,
    resolved_at INTEGER
  );
  CREATE TABLE station_events (
    id TEXT PRIMARY KEY,
    station TEXT NOT NULL,
    type TEXT NOT NULL,
    result TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX station_events_at ON station_events(at);
  CREATE TABLE alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    station TEXT, umbrella_id TEXT, detail TEXT NOT NULL DEFAULT '',
    at INTEGER NOT NULL,
    cleared_at INTEGER
  );
  CREATE TABLE codes (
    hash TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    data TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE attempts (key TEXT NOT NULL, at INTEGER NOT NULL);
  CREATE INDEX attempts_key ON attempts(key, at);
  CREATE TABLE notices (rental_id TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (rental_id, kind));
  CREATE TABLE push_tokens (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL);
  CREATE TABLE phone_tags (uid TEXT PRIMARY KEY, station TEXT NOT NULL REFERENCES stations(code), counter INTEGER NOT NULL DEFAULT -1);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE audit (id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
  `,
  /* 2: did the report come from someone who has held the umbrella? */ `
  ALTER TABLE reports ADD COLUMN trusted INTEGER NOT NULL DEFAULT 1;
  `,
];

export function migrate(db: Db): void {
  db.exec('CREATE TABLE IF NOT EXISTS schema_version (v INTEGER NOT NULL)');
  const current = db.get<{ v: number }>('SELECT v FROM schema_version')?.v ?? 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.tx(() => {
      db.exec(MIGRATIONS[v]!);
      db.run('DELETE FROM schema_version');
      db.run('INSERT INTO schema_version (v) VALUES (?)', v + 1);
    });
  }
}
