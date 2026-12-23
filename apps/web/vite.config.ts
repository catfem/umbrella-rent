import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const api = { target: 'http://localhost:8080', changeOrigin: false };

export default defineConfig({
  plugins: [react()],
  resolve: { alias: [
    { find: '@ckasa/ui/base.css', replacement: at('../../packages/ui/src/base.css') },
    { find: '@ckasa/ui', replacement: at('../../packages/ui/src/index.ts') },
    { find: '@ckasa/core', replacement: at('../../packages/core/src/index.ts') },
  ] },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  server: { port: 5173, strictPort: true, proxy: { '/api': api, '/auth': api } },
});
