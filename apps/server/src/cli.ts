/**
 * Office tasks from the command line, for setting up before anyone can sign in.
 *
 *   ckasa station:add CK1 --zh 紅樓 --en "Red House" --slots 8
 *   ckasa station:secret CK1
 *   ckasa admin:add office@gl.ck.tp.edu.tw 學務處
 *   ckasa roster roster.csv
 *   ckasa backup /path/to/copy.db
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { AppError } from '@ckasa/core';
import { loadConfig } from './config.ts';
import { openDb } from './db-node.ts';
import { Engine } from './engine/engine.ts';
import type { UserRow } from './engine/users.ts';
import { randomId } from './platform.ts';
import { parseRoster } from './roster.ts';
import { seedModels } from './seed.ts';

const { positionals: [cmd, ...args], values: opt } = parseArgs({
  allowPositionals: true,
  options: { zh: { type: 'string' }, en: { type: 'string' }, slots: { type: 'string' }, place: { type: 'string' }, 'place-en': { type: 'string' } },
});

const USAGE = `ckasa <command>
  station:add <CODE> --zh <name> --en <name> [--slots 8] [--place <where>] [--place-en <where>]
  station:secret <CODE>          new secret, the old one stops working
  admin:add <email> [name]       give someone the admin console
  roster <file.csv>              import students (UTF-8 or Big5), - reads what is piped in
  backup <file.db>               copy the database while it runs`;

function run(): void {
  const config = loadConfig();
  const db = openDb(join(config.dataDir, 'ckasa.db'));
  const e = new Engine({ db, publicUrl: config.PUBLIC_URL, cardKey: config.cardKey, emailDomain: config.SCHOOL_EMAIL_DOMAIN });
  seedModels(e);
  // The small screen asks for the whole line, a Raspberry Pi for the part after the #
  const token = (code: string, secret: string) => console.log(`Pairing line for ${code} (shown once):\n\n  ${config.PUBLIC_URL.replace(/\/$/, '')}/head#${code}.${secret}\n`);
  switch (cmd) {
    case 'station:add': {
      const code = (args[0] ?? '').toUpperCase();
      const { secret } = e.stations.create({ code, nameZh: opt.zh ?? code, nameEn: opt.en ?? code, locationZh: opt.place ?? '', locationEn: opt['place-en'] ?? '', capacity: Number(opt.slots ?? 8), sort: 0 }, null);
      return token(code, secret);
    }
    case 'station:secret': {
      const code = (args[0] ?? '').toUpperCase();
      return token(code, e.stations.rotateSecret(code, 'cli').secret);
    }
    case 'admin:add': {
      const email = args[0]?.toLowerCase();
      if (!email?.includes('@')) break;
      const u = db.get<UserRow>('SELECT * FROM users WHERE email = ?', email);
      if (u) e.users.setRole(u.id, 'admin', null);
      else db.run("INSERT INTO users (id, name, email, role, created_at) VALUES (?, ?, ?, 'admin', ?)", randomId('u'), args[1] ?? email, email, Date.now());
      return console.log(`${email} is an admin. They sign in with their school Google account.`);
    }
    case 'roster': {
      if (!args[0]) break;
      const parsed = parseRoster(readFileSync(args[0] === '-' ? 0 : args[0]));
      if (parsed.missing.length) throw new Error(`No column found for: ${parsed.missing.join(', ')}. The file needs 學號 and 姓名.`);
      const r = e.users.importRoster(parsed.rows, 'cli', { markLeavers: false });
      console.log(`${r.added} added, ${r.updated} updated, ${r.cards} cards linked.`);
      if (parsed.errors.length) console.log(`${parsed.errors.length} rows skipped: ${parsed.errors.slice(0, 10).map((x) => `line ${x.line} (${x.reason})`).join(', ')}`);
      if (r.conflicts.length) console.log(`Card not linked for: ${r.conflicts.join(', ')}`);
      return;
    }
    case 'backup':
      if (!args[0]) break;
      db.backup(args[0]);
      return console.log(`Saved ${args[0]}`);
  }
  console.log(USAGE);
  process.exitCode = cmd ? 1 : 0;
}

try {
  run();
} catch (e) {
  console.error(e instanceof AppError ? `Failed: ${e.code}${e.detail ? ` (${JSON.stringify(e.detail)})` : ''}` : e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
