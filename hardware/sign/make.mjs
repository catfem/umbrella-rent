// The paper sign above the slots: node hardware/sign/make.mjs
// Writes sign.pdf: four pieces of 320 x 42 mm on one A3 sheet, two for each layer. Print at 100 %, laminate, cut out.
import { rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');

const font = (f) => pathToFileURL(`${import.meta.dirname}/../../node_modules/@fontsource/${f}`).href;
const steps = (list) => list.map(([zh, en], i) => `<li><b>${i + 1}</b><span>${zh}<i>${en}</i></span></li>`).join('');
const html = `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="${font('noto-serif-tc/900.css')}"><link rel="stylesheet" href="${font('noto-serif-tc/700.css')}"><link rel="stylesheet" href="${font('barlow-semi-condensed/600.css')}">
<style>
@page { size: 420mm 297mm; margin: 0 }
* { box-sizing: border-box; margin: 0; padding: 0 }
body { width: 420mm; height: 296mm; background: #fff; color: #17262b; font-family: 'Noto Serif TC'; -webkit-print-color-adjust: exact }
.piece { position: absolute; left: 50mm; width: 320mm; height: 42mm; background: #f3ead6; display: flex; align-items: center; padding: 0 9mm; gap: 7mm }
h1 { font-weight: 900; font-size: 17.5mm; line-height: 1; color: #a63d2f; display: flex; flex-direction: column; align-items: center; gap: 1.6mm }
h1 i, li i { font: 600 5.6mm/1.1 'Barlow Semi Condensed'; letter-spacing: .02em; color: #17363d; font-style: normal }
h1 i { font-size: 6.4mm; letter-spacing: .06em }
.return h1 { color: #1b626b }
ol { list-style: none; display: flex; flex: 1; justify-content: space-evenly }
li { display: flex; align-items: center; gap: 4mm }
li b { width: 14mm; height: 14mm; border-radius: 50%; background: #17363d; color: #f3ead6; font: 600 9.6mm/14mm 'Barlow Semi Condensed'; text-align: center; flex: none }
li span { font-weight: 900; font-size: 12.6mm; line-height: 1.15; white-space: nowrap } li i { display: block; margin-top: .6mm; font-size: 7mm }
.rule { width: .6mm; height: 27mm; background: #c2a878; flex: none }
.note { position: absolute; top: 246mm; left: 50mm; font: 600 5mm/1.5 'Barlow Semi Condensed', 'Noto Serif TC'; color: #666 }
</style>
${[0, 1].map((layer) => [
    ['borrow', '借傘', 'BORROW', [['嗶學生證', 'Tap your card'], ['拉走亮綠燈的', 'Pull the one lit green']]],
    ['return', '還傘', 'RETURN', [['掛進空格', 'Hang it in a free slot'], ['再嗶學生證', 'Tap your card']]],
  ].map(([id, zh, en, list], i) => `<div class="piece ${id}" id="${id}-${layer}" style="top:${26 + (layer * 2 + i) * 53}mm"><h1>${zh}<i>${en}</i></h1><div class="rule"></div><ol>${steps(list)}</ol></div>`).join('')).join('')}
<p class="note">A3，實際大小 100 % 列印，護貝後沿米色邊緣裁下。每一層貼兩張：左邊「借傘」，右邊「還傘」。<br>Print on A3 at 100 %, laminate, cut along the cream edge. Two pieces for each layer: borrow on the left, return on the right.</p>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1588, height: 1123 }, deviceScaleFactor: Number(process.env.SCALE ?? 2) });
// Written to a file first, so that the page may load the fonts from disk
const tmp = `${import.meta.dirname}/sign.html`;
writeFileSync(tmp, html);
await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: `${import.meta.dirname}/sign.pdf`, preferCSSPageSize: true, printBackground: true });
if (process.env.SHOTS) for (const id of ['borrow', 'return']) await page.locator(`#${id}-0`).screenshot({ path: `${process.env.SHOTS}/sign-${id}.png` });
rmSync(tmp);
await browser.close();
