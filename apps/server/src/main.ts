import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { taipeiDate } from '@ckasa/core';
import { loadConfig } from './config.ts';
import { openDb } from './db-node.ts';
import { seedDemo } from './demo-data.ts';
import { Engine } from './engine/engine.ts';
import { buildApp } from './http.ts';
import { startNotifier } from './notify.ts';
import { seedModels } from './seed.ts';
import { fetchWeather } from './weather.ts';

const config = loadConfig();
const db = openDb(join(config.dataDir, 'ckasa.db'));
const engine = new Engine({ db, publicUrl: config.PUBLIC_URL, cardKey: config.cardKey, emailDomain: config.SCHOOL_EMAIL_DOMAIN });
seedModels(engine);

if (config.DEMO && !db.get('SELECT 1 FROM stations')) {
  const world = seedDemo(engine);
  // The simulator reads this to know its secret and its cards
  writeFileSync(join(config.dataDir, 'demo.json'), JSON.stringify(world, null, 2), { mode: 0o600 });
}

const here = dirname(fileURLToPath(import.meta.url));
const webDir = [process.env.WEB_DIR, join(here, 'web'), join(here, '../../web/dist')].find((d) => d && existsSync(d));
const { app, gateway } = await buildApp({ engine, config, webDir });
startNotifier(engine, { push: config.EXPO_PUSH === 'on' && !config.DEMO, webhook: config.ALERT_WEBHOOK });

const every = (ms: number, fn: () => void | Promise<void>) => {
  const run = () => void Promise.resolve().then(fn).catch((e: unknown) => console.error('background job failed:', e));
  run();
  return setInterval(run, ms);
};

/** One copy a night, two weeks kept. */
function backup(): void {
  const dir = join(config.dataDir, 'backups');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `ckasa-${taipeiDate(Date.now())}.db`);
  if (!existsSync(file)) db.backup(file);
  for (const old of readdirSync(dir).filter((f) => /^ckasa-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -14)) unlinkSync(join(dir, old));
}

const wasOnline = new Map<string, boolean>();
const timers = [
  every(60_000, () => engine.rentals.sweep()),
  every(60 * 60_000, backup),
  every(24 * 60 * 60_000, () => engine.rentals.forget()),
  every(10_000, () => {
    for (const s of engine.status('').stations) {
      if (wasOnline.get(s.code) && !s.online) {
        engine.ctx.emit({ type: 'alert', kind: 'station_offline', station: s.code, detail: s.nameZh });
        engine.ctx.emit({ type: 'station', code: s.code });
      }
      wasOnline.set(s.code, s.online);
    }
  }),
];
if (config.WEATHER === 'open-meteo') {
  timers.push(every(10 * 60_000, async () => {
    const fresh = await fetchWeather(config.WEATHER_LAT, config.WEATHER_LON);
    if (fresh) engine.weather = fresh;
    else if (config.DEMO) engine.weather = { tempC: 17, rainNow: true, rainChance: 90, rainAt: null, updatedAt: Date.now() };
    else if (engine.weather && Date.now() - engine.weather.updatedAt > 2 * 3600_000) engine.weather = null;
    engine.ctx.emit({ type: 'station', code: '' });
    gateway.sendWeather();
  }));
}

await app.listen({ port: config.PORT, host: config.HOST });
console.log(`CKasa server on ${config.PUBLIC_URL} (port ${config.PORT})${config.DEMO ? ' DEMO DATA' : ''}`);
if (!webDir) console.warn('Web app not built: run "npm run build" first, or use the Vite dev server.');

let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    if (stopping) return;
    stopping = true;
    timers.forEach(clearInterval);
    void app.close().finally(() => {
      db.close();
      process.exit(0);
    });
  });
}
