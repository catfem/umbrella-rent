import { encodeFrame, FrameParser, REPLY, type Frame } from '@ckasa/core';
import type { Bus } from './bus-types.ts';

/** The part of a serial port we use, so tests can pass a fake line with noise on it. */
export interface SerialLike {
  write(data: Uint8Array): void;
  onData(fn: (chunk: Uint8Array) => void): void;
  onClose(fn: () => void): void;
  close(): void;
}

const REPLY_MS = 40;
/** Longer than USB splits a frame, shorter than giving up */
const QUIET_MS = 20;
const TRIES = 3;

/** Half duplex: exactly one question on the wire at a time, retried when the answer is lost or garbled. */
export class SerialBus implements Bus {
  ok = false;
  private port: SerialLike | null = null;
  private parser = new FrameParser();
  private queue: Promise<unknown> = Promise.resolve();
  private expect: { addr: number; seq: number; cmd: number; done(f: Frame): void } | null = null;
  private seq = 0;
  private closed = false;
  /** Why there is no bus, while there is none */
  problem: string | null = null;

  constructor(private open: () => Promise<SerialLike>, private log: (m: string) => void = () => {}) {
    void this.connect();
  }

  private async connect(): Promise<void> {
    while (!this.closed) {
      try {
        const port = await this.open();
        this.port = port;
        this.parser = new FrameParser();
        this.ok = true;
        this.problem = null;
        this.log('bus connected');
        let quiet: ReturnType<typeof setTimeout> | undefined;
        const take = (frames: Frame[]) => {
          for (const f of frames) {
            const e = this.expect;
            // Some adapters echo what we send: a question never looks like its own answer
            if (e && f.addr === e.addr && f.seq === e.seq && f.cmd === (e.cmd | REPLY)) e.done(f);
          }
        };
        port.onData((chunk) => {
          clearTimeout(quiet);
          take(this.parser.push(chunk));
          if (this.expect) quiet = setTimeout(() => take(this.parser.settle()), QUIET_MS);
        });
        await new Promise<void>((resolve) => port.onClose(resolve));
        this.log('bus lost');
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        // Tried every two seconds, but said once
        if (why !== this.problem) this.log(`bus: ${why}`);
        this.problem = why;
      }
      this.ok = false;
      this.port = null;
      if (!this.closed) await new Promise((r) => setTimeout(r, 2000));
    }
  }

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }

  request(addr: number, cmd: number, payload: ArrayLike<number> = []): Promise<Uint8Array> {
    return this.exclusive(async () => {
      for (let i = 0; i < TRIES; i++) {
        const port = this.port;
        if (!port) throw new Error('bus down');
        this.seq = (this.seq + 1) & 0xff;
        const seq = this.seq;
        const reply = await new Promise<Frame | null>((resolve) => {
          const timer = setTimeout(() => resolve(null), REPLY_MS);
          this.expect = { addr, seq, cmd, done: (f) => { clearTimeout(timer); resolve(f); } };
          port.write(encodeFrame({ addr, seq, cmd, payload }));
        });
        this.expect = null;
        if (reply) return reply.payload;
      }
      throw new Error(`no reply from ${addr}`);
    });
  }

  send(addr: number, cmd: number, payload: ArrayLike<number> = []): Promise<void> {
    return this.exclusive(async () => {
      this.seq = (this.seq + 1) & 0xff;
      this.port?.write(encodeFrame({ addr, seq: this.seq, cmd, payload }));
      await new Promise((r) => setTimeout(r, 5));
    });
  }

  close(): void {
    this.closed = true;
    this.port?.close();
  }
}

/** Any USB to RS-485 dongle: by explicit path, or the only one plugged in. */
export function openSerial(path: string): () => Promise<SerialLike> {
  return async () => {
    const { SerialPort } = await import('serialport');
    let device = path;
    if (path === 'auto') {
      const found = (await SerialPort.list()).filter((p) => p.vendorId);
      if (found.length !== 1) throw new Error(found.length === 0 ? 'no USB RS-485 adapter found' : `several USB serial devices, set SERIAL_PORT to one of: ${found.map((p) => p.path).join(', ')}`);
      device = found[0]!.path;
    }
    const port = new SerialPort({ path: device, baudRate: 115200, autoOpen: false });
    await new Promise<void>((resolve, reject) => port.open((e) => (e ? reject(e) : resolve())));
    return {
      write: (d) => void port.write(d),
      onData: (fn) => port.on('data', fn),
      onClose: (fn) => { port.on('close', fn); port.on('error', () => port.close(() => {})); },
      close: () => port.close(() => {}),
    };
  };
}
