import type { SlotView, UmbrellaModel } from '@ckasa/core';
import { useLang } from './lang.tsx';
import { Umbrella } from './Umbrella.tsx';

interface Props {
  slots: SlotView[];
  models: UmbrellaModel[];
  /** Slot to point at: "take this one" */
  take?: number | null;
  /** Slot where something has just arrived */
  arrived?: number | null;
  onSlot?: (slot: SlotView) => void;
}

/** The station itself, slot for slot: what you see here is what hangs there. */
export function Rack({ slots, models, take = null, arrived = null, onSlot }: Props) {
  const { t, pick } = useLang();
  const say = (s: SlotView) => {
    const m = models.find((x) => x.id === s.modelId);
    if (s.state === 'docked') return m ? pick(m) : t('雨傘', 'umbrella');
    if (s.state === 'empty') return t('空格，可以還傘', 'free, return here');
    return t('暫停使用', 'out of use');
  };
  return (
    <ol className={`rack${take !== null ? ' rack-pick' : ''}`} style={{ ['--n' as string]: slots.length }}>
      {slots.map((s) => {
        const m = models.find((x) => x.id === s.modelId);
        const hangs = s.state === 'docked';
        const cls = ['slot', hangs ? 'full' : s.state === 'empty' ? 'free' : 'shut', take === s.no && 'take', arrived === s.no && 'arrived'].filter(Boolean).join(' ');
        const body = (
          <>
            <span className="unit" />
            {hangs && <Umbrella className="brolly" color={m?.color ?? '#7f8f93'} storm={m?.id === 'storm'} beacon={m?.hasBeacon} />}
            <span className="no">{s.no}</span>
          </>
        );
        const label = `${t(`${s.no} 號`, `Slot ${s.no}`)}: ${say(s)}`;
        return (
          <li key={s.no} className={cls}>
            {onSlot ? <button type="button" aria-label={label} title={label} onClick={() => onSlot(s)}>{body}</button> : <span role="img" aria-label={label}>{body}</span>}
          </li>
        );
      })}
    </ol>
  );
}
