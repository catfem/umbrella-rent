import { layerOf, type SlotView, type UmbrellaModel } from '@ckasa/core';
import { useLang } from './lang.tsx';
import { Umbrella } from './Umbrella.tsx';

interface Props {
  slots: SlotView[];
  /** Slots 1 to this one hang in the upper layer. 0: just one layer. */
  upper: number;
  models: UmbrellaModel[];
  /** Slot to point at: "take this one" */
  take?: number | null;
  /** Free slots to point at: "hang it here" */
  hang?: number[] | null;
  /** Hung up here, and nobody has said whose it is */
  ask?: number | null;
  /** Slot where something has just arrived */
  arrived?: number | null;
  onSlot?: (slot: SlotView) => void;
}

/** The station itself, slot for slot and layer for layer: what you see here is what hangs there. */
export function Rack({ slots, upper, models, take = null, hang = null, ask = null, arrived = null, onSlot }: Props) {
  const { t, pick } = useLang();
  const two = upper > 0 && upper < slots.length;
  const rows = two ? [slots.slice(0, upper), slots.slice(upper)] : [slots];
  const say = (s: SlotView) => {
    const m = models.find((x) => x.id === s.modelId);
    if (s.state === 'docked') return m ? pick(m) : t('雨傘', 'umbrella');
    if (s.state === 'empty') return t('空格，可以還傘', 'free, return here');
    return t('暫停使用', 'out of use');
  };
  return (
    <div className={['rack', two && 'two', (take !== null || hang !== null || ask !== null) && 'pick'].filter(Boolean).join(' ')} style={{ ['--n' as string]: Math.max(...rows.map((r) => r.length)) }}>
      {rows.map((row, i) => (
        <ol key={i} aria-label={two ? (i === 0 ? t('上層', 'Upper layer') : t('下層', 'Lower layer')) : undefined}>
          {row.map((s) => {
            const m = models.find((x) => x.id === s.modelId);
            const hangs = s.state === 'docked';
            const cls = ['slot', hangs ? 'full' : s.state === 'empty' ? 'free' : 'shut', take === s.no && 'take', hang?.includes(s.no) && 'spot', ask === s.no && 'ask', arrived === s.no && 'arrived'].filter(Boolean).join(' ');
            const body = (
              <>
                <span className="unit" />
                {hangs && <Umbrella className="brolly" color={m?.color ?? '#7f8f93'} storm={m?.long} short={two} />}
                {hangs && <span className="hook" />}
                <span className="no">{s.no}</span>
              </>
            );
            const layer = layerOf(s.no, upper);
            const label = `${layer === 'upper' ? t('上層 ', 'Upper layer, ') : layer ? t('下層 ', 'Lower layer, ') : ''}${t(`${s.no} 號`, `Slot ${s.no}`)}: ${say(s)}`;
            return (
              <li key={s.no} className={cls}>
                {onSlot ? <button type="button" aria-label={label} title={label} onClick={() => onSlot(s)}>{body}</button> : <span role="img" aria-label={label}>{body}</span>}
              </li>
            );
          })}
        </ol>
      ))}
    </div>
  );
}
