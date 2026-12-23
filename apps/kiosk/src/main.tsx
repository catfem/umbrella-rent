import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { KioskState, Lang } from '@ckasa/core';
import '@ckasa/ui/base.css';
import './kiosk.css';
import { Kiosk } from './Kiosk.tsx';
import { connect } from './link.ts';

function App() {
  const [state, setState] = useState<KioskState | null>(null);
  const [home, setHome] = useState<Lang>('zh');
  const link = useRef<ReturnType<typeof connect> | null>(null);
  useEffect(() => {
    link.current = connect(setState, setHome);
    return () => link.current?.close();
  }, []);
  return <Kiosk state={state} send={(i) => link.current?.send(i)} home={home} />;
}

// It is a machine in a hallway, not a web page
addEventListener('contextmenu', (e) => e.preventDefault());
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
