// The paper sign above the slots: node hardware/sign/make.mjs
// Writes sign.pdf, two strips of 385.5 x 70 mm on one A3 sheet. Print at 100 %, laminate, cut out.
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
.strip { position: absolute; left: 17mm; width: 385.5mm; height: 70mm; background: #f3ead6; display: flex; align-items: center; padding: 0 12mm; gap: 11mm }
#borrow { top: 40mm } #return { top: 140mm; }
h1 { font-weight: 900; font-size: 27mm; line-height: 1; color: #a63d2f; display: flex; flex-direction: column; align-items: center; gap: 2.5mm }
h1 i, li i, p i { font: 600 7.6mm/1.1 'Barlow Semi Condensed'; letter-spacing: .02em; color: #17363d }
h1 i { font-size: 9mm }
ol { list-style: none; display: flex; flex: 1; justify-content: space-between }
li { display: flex; align-items: center; gap: 4mm }
li b { width: 15mm; height: 15mm; border-radius: 50%; background: #17363d; color: #f3ead6; font: 600 10mm/15mm 'Barlow Semi Condensed'; text-align: center; flex: none }
li span, p { font-weight: 900; font-size: 11.6mm; line-height: 1.2; white-space: nowrap } li i, p i { display: block; margin-top: 1mm }
.big { display: flex; flex: 1; justify-content: space-between; align-items: center }
.rule { width: .7mm; height: 42mm; background: #c2a878 }
.note { position: absolute; top: 230mm; left: 17mm; font: 600 5mm/1.5 'Barlow Semi Condensed', 'Noto Serif TC'; color: #666 }
</style>
<div class="strip" id="borrow"><h1>借傘<i>BORROW</i></h1><div class="rule"></div><ol>${steps([['嗶學生證', 'Tap your card'], ['選一把', 'Pick a model'], ['拉走亮燈的', 'Pull the lit one']])}</ol></div>
<div class="strip" id="return"><h1>還傘<i>RETURN</i></h1><div class="rule"></div><div class="big"><p>推進任何空格，聽到「喀」就好<i>Push it into any free slot until it clicks</i></p><p style="color:#0f7d54">免卡、免手機<i>No card, no phone</i></p></div></div>
<p class="note">A3，實際大小 100 % 列印，護貝後沿米色邊緣裁下。上面這條貼在螢幕左邊，下面這條貼在右邊。<br>Print on A3 at 100 %, laminate, cut along the cream edge. The first strip goes left of the screen, the second right.</p>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1588, height: 1123 }, deviceScaleFactor: Number(process.env.SCALE ?? 2) });
// Written to a file first, so that the page may load the fonts from disk
const tmp = `${import.meta.dirname}/sign.html`;
writeFileSync(tmp, html);
await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: `${import.meta.dirname}/sign.pdf`, preferCSSPageSize: true, printBackground: true });
if (process.env.SHOTS) for (const id of ['borrow', 'return']) await page.locator(`#${id}`).screenshot({ path: `${process.env.SHOTS}/sign-${id}.png` });
rmSync(tmp);
await browser.close();
