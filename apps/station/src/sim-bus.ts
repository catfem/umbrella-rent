import { ADDR_KIOSK, Cmd, encodeStatus, Flag, Light, type LightName } from '@ckasa/core';
import type { Bus } from './bus-types.ts';

interface SimSlot {
  seated: boolean;
  hookOpenUntil: number;
  events: number;
  light: LightName;
  dead: boolean;
  jammed: boolean;
  latchBroken: boolean;
}

const lightName = (n: number): LightName => (Object.keys(Light) as LightName[]).find((k) => Light[k] === n) ?? 'Off';

/** Behaves like the real slots, including the ways they fail. Used by the tests, `--sim` and the demo. */
export class SimBus implements Bus {
  readonly slots: SimSlot[];
  ok = true;
  beeps: number[] = [];
  private card: string | null = null;
  private cardEvents = 0;
  readerDead = false;
  readerBad = false;

  constructor(held: boolean[], private now: () => number = Date.now, private onChange: () => void = () => {}) {
    this.slots = held.map((seated) => ({ seated, hookOpenUntil: 0, events: 0, light: 'Off', dead: false, jammed: false, latchBroken: false }));
  }

  private at(no: number): SimSlot {
    const s = this.slots[no - 1];
    if (!s) throw new Error('no such slot');
    return s;
  }

  isOpen(no: number): boolean {
    return this.now() < this.at(no).hookOpenUntil;
  }

  // --- what a student can do ---

  tap(uid: string): void {
    this.card = uid;
    this.cardEvents = (this.cardEvents + 1) & 0xff;
  }

  /** False if the hook holds it, or there is nothing. */
  pull(no: number, force = false): boolean {
    const s = this.at(no);
    if (!s.seated || (!this.isOpen(no) && !force)) return false;
    s.seated = false;
    s.events++;
    this.onChange();
    return true;
  }

  hang(no: number): boolean {
    const s = this.at(no);
    if (s.seated) return false;
    s.seated = true;
    s.events++;
    this.onChange();
    return true;
  }

  // --- the bus ---

  request(addr: number, cmd: number, payload: ArrayLike<number> = []): Promise<Uint8Array> {
    if (!this.ok) return Promise.reject(new Error('bus down'));
    if (addr === ADDR_KIOSK) {
      if (this.readerDead) return Promise.reject(new Error('timeout'));
      if (cmd === Cmd.Status) return Promise.resolve(encodeStatus({ flags: this.readerBad ? Flag.ReaderFault : 0, events: this.cardEvents, uid: this.card }));
      if (cmd === Cmd.Beep) this.beeps.push(payload[0] ?? 0);
      return Promise.resolve(new Uint8Array());
    }
    const s = this.slots[addr - 1];
    if (!s || s.dead) return Promise.reject(new Error('timeout'));
    if (cmd === Cmd.Unlock) s.hookOpenUntil = this.now() + (payload[0] ?? 15) * 1000;
    if (cmd === Cmd.Relock) s.hookOpenUntil = 0;
    if (cmd === Cmd.Light) s.light = lightName(payload[0] ?? 0);
    if (cmd !== Cmd.Status) this.onChange();
    if (cmd !== Cmd.Status) return Promise.resolve(new Uint8Array());
    const open = this.now() < s.hookOpenUntil;
    const flags = (s.seated ? Flag.Seated : 0) | (!open && !s.latchBroken ? Flag.Locked : 0) | (open ? Flag.Unlocking : 0) | (s.jammed ? Flag.Fault : 0);
    return Promise.resolve(encodeStatus({ flags, events: s.events, uid: null }));
  }

  send(): Promise<void> {
    return Promise.resolve();
  }

  close(): void {
    this.ok = false;
  }
}
