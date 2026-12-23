import type { KioskIntent, KioskState, Lang } from '@ckasa/core';
import { onDown, start, up } from './port.ts';

/** Stands in for apps/kiosk/src/link.ts */
export function connect(onState: (s: KioskState | null) => void, onHome: (l: Lang) => void): { send(i: KioskIntent): void; close(): void } {
  onHome(start.get('lang') === 'en' ? 'en' : 'zh');
  const close = onDown((m) => {
    if (m.t === 'state') onState(m.state);
    if (m.t === 'look') onHome(m.lang);
  });
  up({ t: 'hello' });
  return { send: (intent) => up({ t: 'intent', intent }), close };
}
