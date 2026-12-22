import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** The demo runs the real code. Only these files, the ones that touch a machine, are exchanged. */
const SWAP: Record<string, string> = {
  [at('../server/src/platform.ts')]: at('./src/world/platform.ts'),
  [at('../station/src/platform.ts')]: at('./src/world/platform.ts'),
  [at('../web/src/platform.ts')]: at('./src/frame/web-platform.ts'),
  [at('../kiosk/src/link.ts')]: at('./src/frame/kiosk-link.ts'),
};
const swap: Plugin = {
  name: 'swap-platform',
  enforce: 'pre',
  async resolveId(id, from, o) {
    if (id === '@fontsource/noto-serif-tc/900.css') return at('./src/fonts/fonts.css');
    if (id === '@fontsource/barlow-semi-condensed/600.css') return at('./src/fonts/empty.css');
    if (!from || id[0] !== '.') return null;
    const r = await this.resolve(id, from, { ...o, skipSelf: true });
    return r && SWAP[r.id] ? SWAP[r.id] : r;
  },
};

export default defineConfig({
  base: './',
  plugins: [swap, react()],
  resolve: { alias: [
    { find: '@fontsource/noto-serif-tc/900.css', replacement: at('./src/fonts/fonts.css') },
    { find: '@fontsource/barlow-semi-condensed/600.css', replacement: at('./src/fonts/empty.css') },
    { find: '@ckasa/ui/base.css', replacement: at('../../packages/ui/src/base.css') },
    { find: '@ckasa/ui', replacement: at('../../packages/ui/src/index.ts') },
    { find: '@ckasa/core', replacement: at('../../packages/core/src/index.ts') },
  ] },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 2500, modulePreload: { polyfill: false },
    rollupOptions: { input: { index: at('./index.html'), web: at('./web.html'), kiosk: at('./kiosk.html') } },
  },
  server: { port: 5175 },
});
