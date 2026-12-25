// Drives the real thing in a real browser: server, three simulated stations, kiosk, web and office console.
//   npm run build && npm run e2e            needs Playwright with Chromium
//   npm run e2e -- --shots some/folder      also saves a picture of every screen
// The student half and the office half each get their own server and run side by side.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = (() => { for (const from of [root, '/']) { try { return createRequire(from)('playwright'); } catch { /* next */ } } throw new Error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium'); })();
const flag = process.argv.indexOf('--shots');
const shots = flag > 0 ? process.argv[flag + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const only = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : null;
if (!only) {
  const codes = await Promise.all(['students', 'office'].map((part) => new Promise((done) => {
    spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), '--part', part], { stdio: 'inherit' }).on('exit', done);
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}

const dir = mkdtempSync(join(tmpdir(), 'ckasa-e2e-'));
const PORT = only === 'office' ? 8280 : 8180;
const KIOSK = PORT + 10;
const web = `http://localhost:${PORT}`;
const kioskUrl = `http://localhost:${KIOSK}`;
const dev = spawn(process.execPath, ['scripts/dev.mjs', '--built'], { cwd: root, env: { ...process.env, DATA_DIR: dir, PORT: String(PORT), KIOSK_PORT: String(KIOSK) }, stdio: ['ignore', 'pipe', 'inherit'] });
let log = '';
dev.stdout.on('data', (d) => { log += d; });
const wait = async (what, f, ms = 15_000) => {
  for (const end = Date.now() + ms; Date.now() < end;) { try { const v = await f(); if (v) return v; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(`timed out waiting for ${what}\n${log.split('\n').slice(-15).join('\n')}`);
};
const sim = async (x) => { const r = await fetch(`${kioskUrl}/sim/${x}`, { method: 'POST' }); assert.equal(r.status, 204, `sim ${x}`); };

const problems = [];
let browser;
let step = 'start';
try {
  await wait('stations', async () => (await (await fetch(`${web}/healthz`)).json()).stations.every((s) => s.online));
  const demo = JSON.parse(readFileSync(join(dir, 'demo.json'), 'utf8'));
  browser = await chromium.launch();
  const page = async (width, height, more = {}) => {
    const c = await browser.newContext({ viewport: { width, height }, locale: 'zh-TW', deviceScaleFactor: shots ? 2 : 1, ...more });
    const p = await c.newPage();
    p.on('pageerror', (e) => problems.push(`${step}: ${e}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`${step}: ${m.text()}`); });
    return p;
  };
  const wide = async (p, where) => {
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) problems.push(`${step}: ${where} scrolls sideways by ${over}px`);
  };
  const shot = async (p, name, full = false) => { if (shots) { await p.waitForTimeout(450); await p.screenshot({ path: join(shots, `${name}.png`), fullPage: full }); } };

  if (only === 'students') {
  // --- the kiosk ---
  const k = await page(720, 1280);
  await k.goto(kioskUrl);
  const on = (s) => k.waitForSelector(`[data-screen="${s}"]`, { timeout: 15_000 });
  await on('idle');
  const held = demo.stations[0].held.map((h, i) => (h ? i + 1 : 0)).filter(Boolean);
  const room = demo.stations[0].held.map((h, i) => (h ? 0 : i + 1)).filter(Boolean);
  const free = () => k.locator('.rack .free .no').allInnerTexts().then((x) => x.map(Number));
  assert.equal(await k.locator('.rack ol').count(), 2, 'two layers');
  assert.equal(await k.locator('.rack .full').count(), held.length);
  await shot(k, 'kiosk-idle');

  step = 'card borrows the free umbrella without touching the screen';
  await sim('tap/04A1B2C0');
  await on('choose');
  await shot(k, 'kiosk-choose');
  await on('take');
  assert.match(await k.locator('main').innerText(), /拉出這一把/);
  await shot(k, 'kiosk-take');
  const slot = Number(await k.locator('.giant').innerText());
  await sim(`pull/${slot}`);
  await on('taken');
  await shot(k, 'kiosk-taken');
  await on('idle');

  step = 'the web shows it at once';
  const p = await page(390, 844);
  await p.goto(web);
  await p.waitForSelector('.station .rack');
  assert.match(await p.locator('.station').first().innerText(), new RegExp(`可借\\s*${held.length - 1}\\b`));
  await shot(p, 'web-home', true);
  await wide(p, 'home');

  step = 'sign in with student number and PIN';
  await p.goto(`${web}/login`);
  await shot(p, 'web-login', true);
  await p.fill('#no', '11301001');
  await p.fill('#pin', '000001');
  await p.click('form .btn');
  await p.waitForSelector('.problem');
  await p.fill('#pin', '246813');
  await p.click('form .btn');
  await p.waitForSelector('.current');
  assert.match(await p.locator('.current').innerText(), /前還/);
  await shot(p, 'web-me', true);
  await wide(p, 'me');

  step = 'tap first, then hang it up';
  await sim('tap/04A1B2C0');
  await on('hang');
  await wait('lit slots', async () => (await k.locator('.rack .spot').count()) > 0);
  await shot(k, 'kiosk-hang');
  await sim(`hang/${room[0]}`);
  await on('returned');
  await wait('the loan to end', async () => !(await p.evaluate(() => fetch('/api/me').then((r) => r.json()))).me.active);

  step = 'borrow with the phone';
  await wait('idle kiosk', () => k.locator('[data-screen="idle"]').count());
  const qrNow = () => wait('qr', async () => k.evaluate(() => new Promise((res) => { const s = new WebSocket(`ws://${location.host}/ws`); s.onmessage = (e) => { s.close(); res(JSON.parse(e.data).qrUrl); }; })));
  await p.goto(await qrNow());
  await p.waitForSelector('.choices button');
  assert.ok(!p.url().includes('k='), 'the code must not stay in the address');
  await shot(p, 'web-choose', true);
  await p.locator('.choices button').nth(1).click();
  await p.waitForSelector('.giant');
  const mine = Number(await p.locator('.giant').innerText());
  await shot(p, 'web-take');
  await on('take');
  await sim(`pull/${mine}`);
  await p.waitForSelector('.taken');
  await shot(p, 'web-taken');
  await on('taken');

  step = 'hang it up first, then tap, and report damage at the kiosk';
  await wait('idle kiosk', () => k.locator('[data-screen="idle"]').count());
  await sim(`hang/${mine}`);
  await on('claim');
  await shot(k, 'kiosk-claim');
  await sim('tap/04A1B2C0');
  await on('returned');
  await wait('receipt', async () => /謝謝陳/.test(await k.locator('main').innerText()));
  await shot(k, 'kiosk-returned');
  await k.locator('.ask-fault button').first().click();
  await wait('thanks', async () => /修好/.test(await k.locator('main').innerText()));

  step = 'bring one back with the phone';
  await wait('idle kiosk', () => k.locator('[data-screen="idle"]').count(), 20_000);
  await sim('tap/04A1B2C0');
  await on('take');
  await sim(`pull/${Number(await k.locator('.giant').innerText())}`);
  await on('taken');
  await wait('idle kiosk', () => k.locator('[data-screen="idle"]').count(), 20_000);
  await p.goto(`${web}/me`);
  await p.waitForSelector('.current .btn');
  await shot(p, 'web-active', true);
  await p.goto(await qrNow());
  await p.locator('.narrow .btn.big').click();
  await p.waitForSelector('.taking.back .spot');
  await shot(p, 'web-hang');
  await sim(`hang/${(await free())[0]}`);
  await p.waitForSelector('.taking.back .tick');
  await shot(p, 'web-returned');

  step = 'link a new card with a second student';
  await wait('idle kiosk', () => k.locator('[data-screen="idle"]').count(), 20_000);
  await sim('tap/04DEAD01');
  await on('link');
  await shot(k, 'kiosk-link');
  const code = (await k.locator('.code').innerText()).replace(/\s/g, '');
  await p.goto(`${web}/link/${code}`);
  await p.waitForSelector('.narrow .btn.big');
  await shot(p, 'web-link', true);
  await p.locator('.narrow .btn.big').click();
  await p.waitForSelector('.tick');
  await on('choose');
  await k.locator('.cancel').click();

  step = 'number pad';
  await on('idle');
  await k.locator('.plain').click();
  await on('keypad');
  for (const d of '11301001') await k.locator('.pad button', { hasText: d }).first().dispatchEvent('pointerdown');
  await shot(k, 'kiosk-keypad');
  for (const d of '246813') await k.locator('.pad button', { hasText: d }).first().dispatchEvent('pointerdown');
  await on('choose');
  await k.locator('.cancel').click();

  } else {
  // --- the office ---
  // Someone hangs one up and forgets to tap
  const [gap] = demo.stations[0].held.map((h, i) => (h ? 0 : i + 1)).filter(Boolean);
  await sim(`hang/${gap}`);
  step = 'office';
  const a = await page(1280, 860);
  await a.goto(`${web}/login`);
  await a.locator('.demo .btn').nth(1).click();
  await a.waitForSelector('.tiles');
  await a.waitForSelector('.racks .rack');
  await shot(a, 'admin-overview', true);
  await wide(a, 'overview');
  await a.locator('.col').nth(8).hover();
  await a.waitForSelector('.tip');
  await shot(a, 'admin-tip');
  for (const tab of ['loans', 'umbrellas', 'stations', 'students', 'settings']) {
    step = `office ${tab}`;
    await a.goto(`${web}/admin/${tab}`);
    await a.waitForSelector(tab === 'stations' ? '.unit-card .rack' : tab === 'settings' ? '.model' : '.list tbody tr');
    await shot(a, `admin-${tab}`, true);
    await wide(a, tab);
  }
  step = 'office says whose it was';
  await a.goto(`${web}/admin/umbrellas`);
  const hung = a.locator('.alerts li').first();
  await hung.waitFor();
  const before = await a.locator('.alerts li').count();
  await hung.locator('select').selectOption({ index: 1 });
  await hung.locator('.btn').first().click();
  await wait('one less', async () => (await a.locator('.alerts li').count()) === before - 1);

  step = 'office opens a slot by hand';
  await a.goto(`${web}/admin/stations`);
  const two = demo.stations[0].held.indexOf(true, 1) + 1;
  await a.locator('.unit-card').first().locator('.slot button').nth(two - 1).click();
  await shot(a, 'admin-slot');
  await a.locator('.slot-card .btn').first().click();
  await wait('unlock', async () => { try { await sim(`pull/${two}`); return true; } catch { return false; } });
  await wait('no false alarm', async () => (await a.evaluate(() => fetch('/api/admin/racks').then((r) => r.json()))).slots.some((x) => x.station === demo.stations[0].code && x.no === two && x.state === 'empty'));
  assert.ok(!(await a.evaluate(() => fetch('/api/admin/overview').then((r) => r.json()))).alerts.some((x) => x.kind === 'forced_removal'), 'staff taking one out is no theft');
  step = 'office takes a payment';
  await a.goto(`${web}/admin/students`);
  await a.fill('#s-search', '11301001');
  await wait('one student', async () => (await a.locator('.list tbody tr').count()) === 1);
  await a.locator('.list .who').click();
  await a.waitForSelector('.person #pay');
  await shot(a, 'admin-person', true);
  await a.fill('#pay', '10');
  await a.locator('.person form .btn').click();
  await wait('payment', async () => (await a.evaluate(() => fetch('/api/admin/users?q=11301001').then((r) => r.json()))).users[0].owes <= 0);

  step = 'office on a phone, dark, in English';
  const m = await page(375, 740, { colorScheme: 'dark', locale: 'en-US' });
  await m.goto(`${web}/login`);
  await m.locator('.demo .btn').nth(1).click();
  await m.waitForSelector('.racks .rack');
  for (const tab of ['', '/loans', '/umbrellas', '/stations', '/students', '/settings']) {
    await m.goto(`${web}/admin${tab}`);
    await m.waitForTimeout(500);
    await wide(m, `phone admin${tab}`);
    if (!tab) await shot(m, 'dark-admin', true);
  }
  await m.goto(web);
  await m.waitForSelector('.station .rack');
  await shot(m, 'dark-home', true);
  await wide(m, 'phone home');

  }
  step = 'console errors and sideways scrolling';
  assert.deepEqual(problems, []);
  console.log(`End to end, ${only}: all good`);
} catch (e) {
  console.error(`FAILED at: ${step}`);
  console.error(e);
  if (problems.length) console.error(problems);
  process.exitCode = 1;
} finally {
  await browser?.close();
  dev.kill('SIGTERM');
  setTimeout(() => { rmSync(dir, { recursive: true, force: true }); process.exit(); }, 700);
}
