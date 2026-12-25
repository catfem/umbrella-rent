// Plays through the built demo in a sandboxed frame, the way a published page runs it.
//   node scripts/demo-check.mjs [--shots dir]
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = (() => { for (const from of [root, '/']) { try { return createRequire(from)('playwright'); } catch { /* next */ } } throw new Error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium'); })();
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const dist = join(root, 'apps/demo/dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = createServer((q, r) => {
  const path = q.url.split('?')[0];
  if (path === '/outer') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta name="viewport" content="width=device-width"><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block}</style><iframe sandbox="allow-scripts allow-forms" src="/index.html"></iframe>');
  const f = join(dist, path);
  if (!f.startsWith(dist) || !existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'access-control-allow-origin': '*', 'content-security-policy': "default-src 'none'; script-src 'self' 'unsafe-inline' http://127.0.0.1:*; style-src 'self' 'unsafe-inline' http://127.0.0.1:*; font-src 'self' data: http://127.0.0.1:*; img-src data: blob:; frame-src 'self' http://127.0.0.1:*; connect-src 'self'" });
  createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.on('listening', r));
const url = `http://127.0.0.1:${server.address().port}/outer`;
const browser = await chromium.launch();
const problems = [];

async function visit(name, opts, run) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, locale: 'zh-TW', ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  await page.goto(url);
  const demo = page.frameLocator('iframe');
  const head = demo.locator('.glass');
  const phone = demo.frameLocator('.phone iframe');
  const shot = (n) => shots && page.screenshot({ path: join(shots, `${name}-${n}.png`) });
  try {
    await demo.locator('.rail .slot').first().waitFor({ timeout: 20_000 });
    await demo.locator('.glass[data-screen=idle]').waitFor({ timeout: 10_000 });
    await run({ page, demo, head, phone, shot });
  } catch (e) {
    problems.push(`${name}: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: join(shots ?? '/tmp', `${name}-failed.png`) });
  }
  await ctx.close();
}

await Promise.all([
  visit('desktop', { viewport: { width: 1360, height: 900 } }, async ({ page, demo, head, phone, shot }) => {
    await shot('1-start');
    await demo.locator('.rail .slot button').nth(0).click();
    await demo.locator('.say').waitFor();
    // By card, out at one station and back at another
    await demo.locator('.idcard').first().click();
    await head.locator('[data-act=choose]').nth(1).click();
    await demo.locator('.glass[data-screen=take]').waitFor();
    await shot('2-take');
    await demo.locator('.rail .take button').click();
    await demo.locator('.held b').waitFor();
    await demo.locator('.glass[data-screen=taken]').waitFor();
    await shot('3-taken');
    await demo.locator('.places button').nth(1).click();
    await demo.locator('.rail .slot.free button').last().click();
    await demo.locator('.glass[data-screen=claim]').waitFor();
    await shot('4-hung');
    await demo.locator('.idcard').first().click();
    await demo.locator('.glass[data-screen=returned]').waitFor();
    await demo.locator('.won').waitFor();
    await shot('4-returned');
    // By phone
    await demo.locator('.scan-it').click();
    await phone.locator('.choices button').first().click();
    await demo.locator('.rail .take button').click();
    await phone.locator('.taken').waitFor({ timeout: 8000 });
    await shot('5-phone');
    await demo.locator('.idcard').first().click();
    await demo.locator('.glass[data-screen=hang]').waitFor();
    await shot('6-hang');
    await demo.locator('.rail .slot.spot button').last().click();
    await demo.locator('.glass[data-screen=returned]').waitFor();
    // Without the network the card still works. The stations hear who may borrow half a second after each return.
    await page.waitForTimeout(1200);
    await demo.locator('.switches .pair button').nth(3).click();
    await demo.locator('.glass:not([data-online])').waitFor({ timeout: 25_000 });
    await demo.locator('.idcard').first().click();
    await demo.locator('.rail .take button').click({ timeout: 15_000 });
    await demo.locator('.glass[data-screen=taken]').waitFor();
    await demo.locator('.switches .pair button').nth(2).click();
    await demo.locator('.glass[data-online]').waitFor({ timeout: 25_000 });
    // And the office saw it all
    await demo.locator('.desk').scrollIntoViewIfNeeded();
    const office = demo.frameLocator('.desk iframe');
    await office.locator('h1').first().waitFor();
    await page.waitForTimeout(700);
    await shot('7-office');
  }),
  visit('pane', { viewport: { width: 720, height: 900 }, colorScheme: 'dark', locale: 'en-US' }, async ({ page, demo, head, phone, shot }) => {
    await shot('1-start');
    // A card nobody has linked yet
    await demo.locator('.idcard').nth(1).click();
    await demo.locator('.glass[data-screen=link]').waitFor();
    await demo.locator('.scan-it').click();
    await page.waitForTimeout(900);
    await shot('2-link');
    const wide = await demo.locator('body').evaluate((b) => b.ownerDocument.documentElement.scrollWidth - innerWidth);
    if (wide > 0) problems.push(`pane: ${wide}px too wide`);
    await phone.locator('main').first().waitFor();
  }),
  visit('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, async ({ page, demo, head, shot }) => {
    await shot('1-start');
    await demo.locator('.idcard').first().click();
    await demo.locator('.glass[data-screen=choose]').waitFor();
    await page.waitForTimeout(700);
    await shot('2-choose');
    const wide = await demo.locator('body').evaluate((b) => b.ownerDocument.documentElement.scrollWidth - innerWidth);
    if (wide > 0) problems.push(`phone: ${wide}px too wide`);
  }),
]);
await browser.close();
server.close();
console.log(problems.length ? problems.join('\n') : 'demo: all good');
process.exit(problems.length ? 1 : 0);
