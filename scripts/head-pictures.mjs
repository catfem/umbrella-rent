// The two pictures the head has built in, for before it has met the server.
//   npm run head-pictures      writes firmware/head/include/pictures.h
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const out = 'apps/server/.cache/head-pictures.mjs';
mkdirSync('apps/server/.cache', { recursive: true });
await build({
  stdin: { resolveDir: 'apps/server/src/head', contents: "export { drawMessages } from '@ckasa/core'; export { firstPicture, offlinePicture } from './draw.ts'; export { painter } from './raster.ts';", loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'warning', alias: { '@ckasa/core': './packages/core/src/index.ts' },
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
process.env.HEAD_ASSETS = 'apps/server/assets';
const { drawMessages, firstPicture, offlinePicture, painter } = await import(pathToFileURL(out).href);
const paint = await painter();
const array = (name, svg) => {
  const bytes = drawMessages(paint(svg), null).flatMap((m) => Array.from(m.slice(3)));
  return `static const uint8_t ${name}[] = {\n${(bytes.join(',').match(/.{1,240}(?:,|$)/g) ?? []).join('\n')}\n};\n`;
};
writeFileSync('firmware/head/include/pictures.h', `// Made by scripts/head-pictures.mjs\n#pragma once\n#include <stdint.h>\n\n${array('PIC_CONNECTING', offlinePicture('connecting', ''))}\n${array('PIC_SETUP', firstPicture())}`);
