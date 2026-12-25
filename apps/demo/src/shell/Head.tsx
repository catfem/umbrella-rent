import { useEffect, useMemo, useRef, useState } from 'react';
import type { KioskIntent, KioskState, Lang } from '@ckasa/core';
import { useLang } from '@ckasa/ui';
import { draw, type Act } from '../../../server/src/head/draw.ts';
import { FRESH, press, settle } from '../../../server/src/head/touch.ts';

const W = 320;
const H = 240;

/** The station's 2.8 inch screen: the server's own drawing, with the same places to touch. */
export function Head({ state, lang, onIntent, onLang }: { state: KioskState; lang: Lang; onIntent: (i: KioskIntent) => void; onLang: (l: Lang) => void }) {
  const { t, pick } = useLang();
  const [typed, setTyped] = useState(FRESH);
  const last = useRef('');
  const s = state.screen;
  const ui = { ...settle(typed, s, last.current), lang };
  useEffect(() => {
    setTyped((u) => settle(u, s, last.current));
    last.current = s.s;
  }, [s]);
  const pic = useMemo(() => draw(state, ui), [state, lang, ui.no, ui.pin]);

  const touch = (a: Act) => {
    const next = press(ui, a);
    setTyped(next.ui);
    if (next.ui.lang !== lang) onLang(next.ui.lang);
    onIntent({ i: 'activity' });
    if (next.intent) onIntent(next.intent);
  };
  const name = (a: Act) => {
    if ('ui' in a) return a.ui === 'lang' ? t('Switch to English', '換成中文') : a.k === '<' ? t('刪除', 'Delete') : a.k;
    const m = a.i === 'choose' ? state.models.find((x) => x.id === a.modelId) : null;
    return m ? pick(m) : { cancel: t('取消', 'Cancel'), keypad: t('用學號', 'Use your student number'), lower: t('換下層的', 'One from the lower layer') }[a.i as string] ?? t('回報', 'Report');
  };
  return (
    <div className="glass" data-screen={s.s} data-online={state.online || undefined}>
      <div dangerouslySetInnerHTML={{ __html: pic.svg }} />
      {pic.hot.map((h, i) => (
        <button key={i} type="button" aria-label={name(h.act)} data-act={'i' in h.act ? h.act.i : h.act.ui} onClick={() => touch(h.act)}
          style={{ left: `${(100 * h.x) / W}%`, top: `${(100 * h.y) / H}%`, width: `${(100 * h.w) / W}%`, height: `${(100 * h.h) / H}%` }} />
      ))}
    </div>
  );
}
