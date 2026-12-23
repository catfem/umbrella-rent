import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';
import type { KioskIntent, KioskState } from '@ckasa/core';
import { WebSocketServer, type WebSocket } from 'ws';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };

/** Serves the touch screen, to this machine only. */
export function startScreen(o: { port: number; dir: string | null; state: () => KioskState; intent: (i: KioskIntent) => void; extra?: (path: string) => boolean }): { changed(): void; server: Server } {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]!);
    if (o.extra && req.method === 'POST') {
      res.writeHead(o.extra(path) ? 204 : 409).end();
      return;
    }
    if (!o.dir) return void res.writeHead(503).end('Kiosk screen not built: npm run build');
    let file = normalize(join(o.dir, path));
    if (!file.startsWith(o.dir) || !existsSync(file) || statSync(file).isDirectory()) file = join(o.dir, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': file.includes('/assets/') ? 'max-age=31536000' : 'no-cache' });
    createReadStream(file).pipe(res);
  });
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, verifyClient: ({ origin }: { origin?: string }) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin ?? '') });
  const clients = new Set<WebSocket>();
  let pending = false;
  const push = () => {
    pending = false;
    const msg = JSON.stringify(o.state());
    for (const c of clients) c.send(msg);
  };
  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify(o.state()));
    ws.on('message', (m) => {
      try {
        o.intent(JSON.parse(String(m)) as KioskIntent);
      } catch {
        /* ignore garbage */
      }
    });
    ws.on('close', () => clients.delete(ws));
    ws.on('error', () => clients.delete(ws));
  });
  // The QR code turns over even when nothing else happens
  setInterval(push, 10_000).unref();
  server.listen(o.port, '127.0.0.1');
  return {
    server,
    changed() {
      if (pending) return;
      pending = true;
      setImmediate(push);
    },
  };
}
