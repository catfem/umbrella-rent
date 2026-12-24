// Builds everything the server and the stations need into ./dist
//   dist/server   main.js, cli.js, web/, assets/ (fonts for the station screens)
//   dist/station  main.js, kiosk/
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
process.chdir(root);
rmSync('dist', { recursive: true, force: true });
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
for (const app of ['web', 'kiosk']) execFileSync(process.execPath, [vite, 'build', '--logLevel', 'warn'], { cwd: `apps/${app}`, stdio: 'inherit' });

const common = {
  bundle: true, platform: 'node', target: 'node22', format: 'esm', sourcemap: true, logLevel: 'warning',
  // Some packages still call require(); give them one
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  alias: { '@ckasa/core': './packages/core/src/index.ts' },
};
await build({ ...common, entryPoints: ['apps/server/src/main.ts', 'apps/server/src/cli.ts'], outdir: 'dist/server' });
// serialport is native, so it is installed next to the bundle instead of inside it
await build({ ...common, entryPoints: ['apps/station/src/main.ts'], outdir: 'dist/station', external: ['serialport'] });
for (const d of ['server', 'station']) writeFileSync(`dist/${d}/package.json`, JSON.stringify({ type: 'module', private: true, ...(d === 'station' ? { dependencies: { serialport: '^13.0.0' } } : {}) }, null, 2));
mkdirSync('dist/server/web', { recursive: true });
cpSync('apps/web/dist', 'dist/server/web', { recursive: true });
cpSync('apps/server/assets', 'dist/server/assets', { recursive: true });
cpSync('node_modules/@resvg/resvg-wasm/index_bg.wasm', 'dist/server/assets/resvg.wasm');
cpSync('apps/kiosk/dist', 'dist/station/kiosk', { recursive: true });
console.log('Built dist/server and dist/station');
