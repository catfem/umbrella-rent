import type { Statement } from 'sql.js';
import initSqlJs from 'sql.js/dist/sql-asm.js';
import { migrate, type Db, type Param } from '../../../server/src/db.ts';

/** The server's database interface over SQLite compiled to plain JavaScript, kept in memory. */
export async function openMemory(): Promise<Db> {
  const SQL = await initSqlJs();
  const raw = new SQL.Database();
  raw.run('PRAGMA foreign_keys = ON');
  const cache = new Map<string, Statement>();
  const prep = (sql: string) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = raw.prepare(sql)));
    return s;
  };
  const read = <T>(sql: string, p: Param[], max: number): T[] => {
    const s = prep(sql);
    const out: T[] = [];
    try {
      s.bind(p);
      while (out.length < max && s.step()) out.push(s.getAsObject() as T);
    } finally {
      s.reset();
    }
    return out;
  };
  let depth = 0;
  const db: Db = {
    exec: (sql) => void raw.exec(sql),
    run(sql, ...p) {
      prep(sql).run(p);
      return raw.getRowsModified();
    },
    get: <T>(sql: string, ...p: Param[]) => read<T>(sql, p, 1)[0],
    all: <T>(sql: string, ...p: Param[]) => read<T>(sql, p, Infinity),
    tx(fn) {
      const name = `sp${depth}`;
      raw.run(`SAVEPOINT ${name}`);
      depth++;
      try {
        const out = fn();
        raw.run(`RELEASE ${name}`);
        return out;
      } catch (e) {
        raw.run(`ROLLBACK TO ${name}`);
        raw.run(`RELEASE ${name}`);
        throw e;
      } finally {
        depth--;
      }
    },
  };
  migrate(db);
  return db;
}
