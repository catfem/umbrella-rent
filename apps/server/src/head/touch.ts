/** What a finger on the station's screen does. Shared by the real head and the demo page. */
import type { KioskIntent, KioskScreen } from '@ckasa/core';
import type { Act, Hot, Ui } from './draw.ts';

export const FRESH: Ui = { lang: 'zh', no: '', pin: '' };

export const hit = (hot: Hot[], x: number, y: number): Act | undefined => hot.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h)?.act;

/** A fresh keypad starts empty, and a wrong PIN is typed again. */
export function settle(ui: Ui, s: KioskScreen, last: string): Ui {
  const cleared = (s.s === 'keypad' ? last !== 'keypad' : ui.no) ? { ...ui, no: '', pin: '' } : ui;
  return s.s === 'keypad' && s.error && cleared.pin.length === 6 ? { ...cleared, pin: '' } : cleared;
}

/** What is typed and which language is on belongs to the screen. Everything else is for the station. */
export function press(ui: Ui, a: Act): { ui: Ui; intent?: KioskIntent } {
  if ('i' in a) return { ui, intent: a };
  if (a.ui === 'lang') return { ui: { ...ui, lang: ui.lang === 'zh' ? 'en' : 'zh' } };
  let { no, pin } = ui;
  if (a.k === '<') {
    if (pin) pin = pin.slice(0, -1);
    else no = no.slice(0, -1);
  } else if (no.length < 8) no += a.k;
  else if (pin.length < 6) pin += a.k;
  const full = pin.length === 6 && ui.pin.length < 6;
  return { ui: { ...ui, no, pin }, ...(full && { intent: { i: 'login' as const, studentNo: no, pin } }) };
}
