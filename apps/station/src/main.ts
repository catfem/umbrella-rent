import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ADDR_KIOSK, Cmd } from '@ckasa/core';
import WebSocket from 'ws';
import type { Wire } from './link.ts';
import { startScreen } from './screen-server.ts';
import { openSerial, SerialBus } from './serial-bus.ts';
import { endSetup, setupSlots } from './setup.ts';
import { SimBus } from './sim-bus.ts';
import { Station } from './station.ts';
import { fileStore } from './store.ts';

const { values: opt, positionals: [cmd] } = parseArgs({
  allowPositionals: true,
  options: { sim: { type: 'string' }, only: { type: 'string' } },
});

const log = (m: string) => console.log(`${new Date().toISOString()} ${m}`);
const env = process.env;
const slots = Number(env.SLOTS || 8);

function wire(url: string, key: string): Wire {
  const ws = new WebSocket(url, { headers: { authorization: `Bearer ${key}` }, handshakeTimeout: 8000, maxPayload: 4 * 1024 * 1024 });
  const w: Wire = {
    onopen: null, onmessage: null, onclose: null,
    send: (d) => { if (ws.readyState === WebSocket.OPEN) ws.send(d); },
    // A dead line never finishes a polite goodbye
    close: () => ws.terminate(),
  };
  ws.on('open', () => w.onopen?.());
  ws.on('message', (d) => w.onmessage?.(String(d)));
  ws.on('close', () => w.onclose?.());
  ws.on('unexpected-response', (_q, res) => {
    log(res.statusCode === 401 ? 'the server refused this station key: check STATION_KEY' : `server answered ${res.statusCode}`);
    ws.terminate();
  });
  ws.on('error', (e) => log(`server: ${e.message}`));
  return w;
}

async function main(): Promise<void> {
  if (cmd === 'setup' || cmd === 'check') {
    const bus = new SerialBus(openSerial(env.SERIAL_PORT || 'auto'), () => {});
    for (const end = Date.now() + 6000; !bus.ok;) {
      if (Date.now() > end) throw new Error(`Can't reach the slots: ${bus.problem ?? 'the adapter does not answer'}. Is the USB RS-485 adapter plugged in?`);
      await new Promise((r) => setTimeout(r, 200));
    }
    if (cmd === 'setup') {
      for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(s, () => void endSetup(bus).finally(() => process.exit(130)));
      await setupSlots(bus, opt.only ? [Number(opt.only)] : Array.from({ length: slots }, (_, i) => i + 1),
        ({ s, slot }) => console.log({ press: `Press the switch at the back of slot ${slot}...`, again: '  It did not take the number, press it again.', done: `  Slot ${slot} is numbered` }[s]));
      console.log('Done.');
    } else {
      for (const a of [...Array.from({ length: slots }, (_, i) => i + 1), ADDR_KIOSK]) {
        const name = a === ADDR_KIOSK ? 'card reader' : `slot ${a}`;
        console.log(await bus.request(a, Cmd.Info).then((p) => `ok       ${name}  firmware ${p[6]}.${p[7]}`, () => `MISSING  ${name}`));
      }
    }
    bus.close();
    process.exit(0);
  }

  let key = env.STATION_KEY ?? '';
  const url = (env.SERVER_URL || 'http://localhost:8080').replace(/^http/, 'ws').replace(/\/$/, '') + '/station';
  let tags: (string | null)[] = Array.from({ length: slots }, () => null);
  if (opt.sim) {
    const demo = JSON.parse(readFileSync(resolve(env.DATA_DIR || './data', 'demo.json'), 'utf8')) as { stations: { code: string; secret: string; tags: (string | null)[] }[] };
    const st = demo.stations.find((s) => s.code === opt.sim);
    if (!st) throw new Error(`no station ${opt.sim} in demo.json`);
    key = `${st.code}.${st.secret}`;
    tags = st.tags;
  }
  const code = key.split('.')[0];
  if (!code || !key.includes('.')) throw new Error('STATION_KEY is missing. The server prints it: ckasa station:add');

  const bus = opt.sim ? new SimBus(tags) : new SerialBus(openSerial(env.SERIAL_PORT || 'auto'), log);
  const here = dirname(fileURLToPath(import.meta.url));
  const dir = [env.KIOSK_DIR, join(here, 'kiosk'), join(here, '../../kiosk/dist')].find((d) => d && existsSync(d)) ?? null;
  const station = new Station({
    code, slots: opt.sim ? tags.length : slots, bus, log,
    connect: () => wire(url, key),
    store: fileStore(resolve(env.STATE_DIR || './data', `outbox-${code}.json`), log),
    onChange: () => screen.changed(),
  });
  const screen = startScreen({
    port: Number(env.KIOSK_PORT || 8090), dir: dir && resolve(dir), state: () => station.state(), intent: (i) => station.intent(i),
    // Hands for the simulator: POST /sim/tap/04A1B2C0, /sim/pull/3, /sim/push/5/<tag>
    extra: bus instanceof SimBus ? (path) => {
      const [, sim, verb, a, b] = path.split('/');
      if (sim !== 'sim') return false;
      if (verb === 'tap' && a) return bus.tap(a), true;
      if (verb === 'pull') return bus.pull(Number(a)) !== null;
      if (verb === 'push' && b) return bus.push(Number(a), b);
      return false;
    } : undefined,
  });
  station.start();
  log(`station ${code}, ${opt.sim ? 'simulated' : 'hardware'}, screen on http://localhost:${env.KIOSK_PORT || 8090}`);
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { station.stop(); process.exit(0); });
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
