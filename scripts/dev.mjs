// Everything on one computer, no hardware: `npm run dev`
//   http://localhost:5173  web          http://localhost:5174  kiosk screen of station CK1
//   http://localhost:8080  API (serves the built web app too, if there is one)
// Demo students and data live in ./data-demo. Delete that folder to start over.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const built = process.argv.includes('--built');
const dir = process.env.DATA_DIR ?? `${root}data-demo`;
mkdirSync(dir, { recursive: true });
const port = process.env.PORT ?? '8080';
const env = {
  ...process.env, NODE_NO_WARNINGS: '1', DEMO: '1', DATA_DIR: dir, STATE_DIR: dir, PORT: port,
  // Phones and cookies need the address people really open
  PUBLIC_URL: process.env.PUBLIC_URL ?? (built ? `http://localhost:${port}` : 'http://localhost:5173'),
  SERVER_URL: `http://localhost:${port}`,
};
const kids = [];
let ending = false;
const end = (code = 0) => {
  if (ending) return;
  ending = true;
  for (const k of kids) k.kill('SIGTERM');
  setTimeout(() => process.exit(code), 400);
};
function run(name, colour, args, more = {}, cwd = root) {
  const p = spawn(process.execPath, args, { cwd, env: { ...env, ...more }, stdio: ['ignore', 'pipe', 'pipe'] });
  const out = (d) => { for (const line of String(d).split('\n')) if (line.trim()) console.log(`\x1b[${colour}m${name.padEnd(8)}\x1b[0m ${line}`); };
  p.stdout.on('data', out);
  p.stderr.on('data', out);
  p.on('exit', (code) => { if (!ending) { console.error(`${name} stopped (${code})`); end(1); } });
  kids.push(p);
}
process.on('SIGINT', () => end());
process.on('SIGTERM', () => end());

const tsx = ['--import', 'tsx'];
run('server', 36, [...tsx, 'apps/server/src/main.ts']);
for (let i = 0; i < 100 && !(existsSync(`${dir}/demo.json`) && (await fetch(`http://localhost:${port}/healthz`).catch(() => null))?.ok); i++) await new Promise((r) => setTimeout(r, 100));
['CK1', 'CK2', 'CK3'].forEach((code, i) => run(code, 33, [...tsx, 'apps/station/src/main.ts', '--sim', code], { KIOSK_PORT: String(Number(process.env.KIOSK_PORT ?? 8090) + i) }));
if (!built) {
  const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
  run('web', 35, [vite], {}, `${root}apps/web`);
  run('kiosk', 32, [vite], {}, `${root}apps/kiosk`);
}
