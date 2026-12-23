import type { Down, Up } from '../shared.ts';

type Body<T> = T extends { ckasa: true } ? Omit<T, 'ckasa'> : never;
const listeners = new Set<(m: Down) => void>();

export const up = (m: Body<Up>): void => parent.postMessage({ ckasa: true, ...m }, '*');
export function onDown(fn: (m: Down) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

addEventListener('message', (e) => {
  if (e.source !== parent || (e.data as Down)?.ckasa !== true) return;
  listeners.forEach((l) => l(e.data as Down));
});

/** Starting language and page come in the frame's own address */
export const start = new URLSearchParams(location.hash.slice(1));
const theme = (t: string) => { document.documentElement.dataset.theme = t; };
theme(start.get('theme') ?? '');
onDown((m) => { if (m.t === 'look') theme(m.theme); });
