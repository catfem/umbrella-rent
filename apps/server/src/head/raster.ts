import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEAD_H, HEAD_W } from '@ckasa/core';
import { initWasm, Resvg } from '@resvg/resvg-wasm';

const here = dirname(fileURLToPath(import.meta.url));
let ready: Promise<Uint8Array[]> | null = null;

/** Next to the built server, or in the source tree. */
function load(): Promise<Uint8Array[]> {
  ready ??= (async () => {
    const dir = [process.env.HEAD_ASSETS ?? '', join(here, 'assets'), join(here, '../../assets')].find((d) => existsSync(join(d, 'NotoSansTC-500.ttf')));
    if (!dir) throw new Error('the fonts for the station screens are missing: run "npm run build" again');
    const wasm = [join(dir, 'resvg.wasm')].find(existsSync) ?? createRequire(import.meta.url).resolve('@resvg/resvg-wasm/index_bg.wasm');
    await initWasm(readFileSync(wasm));
    return ['500', '700'].map((w) => readFileSync(join(dir, `NotoSansTC-${w}.ttf`)));
  })();
  return ready;
}

function render(svg: string, fonts: Uint8Array[], scale: number) {
  return new Resvg(svg, { font: { fontBuffers: fonts, defaultFontFamily: 'Noto Sans TC' }, fitTo: { mode: 'zoom', value: scale }, textRendering: 1 }).render();
}

export type Painter = (svg: string) => Uint16Array;

/** SVG in, the panel's own RGB565 pixels out. */
export async function painter(): Promise<Painter> {
  const fonts = await load();
  return (svg) => {
    const img = render(svg, fonts, 1);
    const p = img.pixels;
    const out = new Uint16Array(HEAD_W * HEAD_H);
    for (let i = 0; i < out.length; i++) out[i] = ((p[i * 4]! & 0xf8) << 8) | ((p[i * 4 + 1]! & 0xfc) << 3) | (p[i * 4 + 2]! >> 3);
    img.free();
    return out;
  };
}

/** For documents and tests. */
export async function png(svg: string, scale = 1): Promise<Uint8Array> {
  return render(svg, await load(), scale).asPng();
}
