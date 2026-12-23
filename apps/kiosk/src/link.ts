import type { KioskIntent, KioskState, Lang } from '@ckasa/core';

/** The station agent on this same machine decides everything. We draw, and pass on what is touched. The demo swaps this file. */
export function connect(onState: (s: KioskState | null) => void, _onHome: (l: Lang) => void): { send(i: KioskIntent): void; close(): void } {
  let ws: WebSocket;
  let retry: ReturnType<typeof setTimeout>;
  let stop = false;
  const dial = () => {
    ws = new WebSocket(`ws://${location.host}/ws`);
    ws.onmessage = (e) => onState(JSON.parse(String(e.data)) as KioskState);
    ws.onclose = () => {
      onState(null);
      if (!stop) retry = setTimeout(dial, 1000);
    };
  };
  dial();
  return {
    send: (i) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(i)); },
    close() {
      stop = true;
      clearTimeout(retry);
      ws.close();
    },
  };
}
