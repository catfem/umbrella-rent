import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { KioskIntent, KioskState } from '@ckasa/core';
import '@ckasa/ui/base.css';
import './kiosk.css';
import { Kiosk } from './Kiosk.tsx';

/** The station agent on this same machine decides everything. We draw, and pass on what is touched. */
function App() {
  const [state, setState] = useState<KioskState | null>(null);
  const ws = useRef<WebSocket | null>(null);
  useEffect(() => {
    let stop = false;
    let retry: ReturnType<typeof setTimeout>;
    const dial = () => {
      const s = new WebSocket(`ws://${location.host}/ws`);
      ws.current = s;
      s.onmessage = (e) => setState(JSON.parse(String(e.data)) as KioskState);
      s.onclose = () => {
        setState(null);
        if (!stop) retry = setTimeout(dial, 1000);
      };
    };
    dial();
    return () => {
      stop = true;
      clearTimeout(retry);
      ws.current?.close();
    };
  }, []);
  return <Kiosk state={state} send={(i: KioskIntent) => ws.current?.readyState === 1 && ws.current.send(JSON.stringify(i))} />;
}

// It is a machine in a hallway, not a web page
addEventListener('contextmenu', (e) => e.preventDefault());
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
