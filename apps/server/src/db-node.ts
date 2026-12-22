import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { migrate, type Db, type Param } from './db.ts';

export function openDb(path: string): Db & { close(): void; backup(to: string): void } {
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const cache = new Map<string, StatementSync>();
  const prep = (sql: string) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = raw.prepare(sql)));
    return s;
  };
  let depth = 0;
  const db: Db & { close(): void; backup(to: string): void } = {
    exec: (sql) => raw.exec(sql),
    run: (sql, ...p: Param[]) => Number(prep(sql).run(...p).changes),
    get: <T>(sql: string, ...p: Param[]) => prep(sql).get(...p) as T | undefined,
    all: <T>(sql: string, ...p: Param[]) => prep(sql).all(...p) as T[],
    tx: (fn) => {
      const name = `sp${depth}`;
      raw.exec(depth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${name}`);
      depth++;
      try {
        const out = fn();
        depth--;
        raw.exec(depth === 0 ? 'COMMIT' : `RELEASE ${name}`);
        return out;
      } catch (e) {
        depth--;
        raw.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${name}; RELEASE ${name}`);
        throw e;
      }
    },
    close: () => raw.close(),
    backup: (to) => raw.exec(`VACUUM INTO '${to.replace(/'/g, "''")}'`),
  };
  migrate(db);
  return db;
}
