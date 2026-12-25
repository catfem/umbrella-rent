import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LinearGradient } from './gradient.tsx';
import { layerOf, type SlotView, type UmbrellaModel } from '@ckasa/core';
import { useLang } from '../lib/session.tsx';
import { Umbrella } from './art.tsx';
import { T } from './kit.tsx';

interface Props {
  slots: SlotView[];
  /** Slots 1 to this one hang in the upper layer. 0: just one layer. */
  upper: number;
  models: UmbrellaModel[];
  /** "Take this one" */
  take?: number | null;
  /** "Hang it in one of these" */
  hang?: number[] | null;
  onSlot?: (s: SlotView) => void;
}

/** The station itself, slot for slot and layer for layer: what you see here is what hangs there. */
export function Rack({ slots, upper, models, take = null, hang = null, onSlot }: Props) {
  const { t, pick } = useLang();
  const [width, setWidth] = useState(0);
  const two = upper > 0 && upper < slots.length;
  const rows = two ? [slots.slice(0, upper), slots.slice(upper)] : [slots];
  const n = Math.max(...rows.map((r) => r.length));
  const w = n ? (width - 3 * (n - 1)) / n : 0;
  const h = (w * (two ? 215 : 290)) / 80;
  return (
    <View style={{ gap: 12, minHeight: 90 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {w > 0 && rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 3 }}>
          {row.map((s) => {
            const m = models.find((x) => x.id === s.modelId);
            const layer = layerOf(s.no, upper);
            const lit = take === s.no || (hang?.includes(s.no) ?? false);
            const label = `${layer === 'upper' ? t('上層 ', 'Upper layer, ') : layer ? t('下層 ', 'Lower layer, ') : ''}${t(`${s.no} 號`, `Slot ${s.no}`)}: ${s.state === 'docked' ? (m ? pick(m) : t('雨傘', 'umbrella')) : s.state === 'empty' ? t('空格，可以還傘', 'free, return here') : t('暫停使用', 'out of use')}`;
            return (
              <Pressable key={s.no} disabled={!onSlot} accessible accessibilityRole={onSlot ? 'button' : 'image'} accessibilityLabel={label} onPress={() => onSlot?.(s)} style={{ width: w, height: h, opacity: (take === null && hang === null) || lit ? 1 : 0.35 }}>
                <Unit w={w} lit={lit} state={s.state} />
                {s.state === 'docked' && <Hanging tug={take === s.no}><Umbrella color={m?.color ?? '#7f8f93'} storm={m?.long} short={two} style={{ width: w, height: (w * (two ? 222 : 300)) / 80 }} /></Hanging>}
                {s.state === 'docked' && <View style={{ position: 'absolute', left: take === s.no ? w * 0.18 : w * 0.31, top: w * 0.97, width: take === s.no ? w * 0.08 : w * 0.38, height: w * 0.09, borderRadius: w * 0.03, backgroundColor: '#a63d2f' }} />}
                <T kind="num" allowFontScaling={false} color="#17262b" size={Math.max(12, w * 0.24)} style={{ position: 'absolute', left: w * 0.06, top: w * 0.99 - Math.max(12, w * 0.24) * 0.575 }}>{s.no}</T>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Unit({ w, lit, state }: { w: number; lit: boolean; state: SlotView['state'] }) {
  const glow = lit ? '#5dffb4' : state === 'docked' ? '#6fc3c4' : state === 'empty' ? '#f4ead2' : '#d9a441';
  return (
    <View style={[{ position: 'absolute', top: w * 0.71, width: w, height: w * 0.56 }, lit && { boxShadow: '0 0 0 3px #5dffb4, 0 0 24px 4px #5dffb488', borderRadius: w * 0.09 }]}>
      <LinearGradient top="#ece7db" bottom="#cfc6b3" radius={w * 0.09} />
      <View style={{ position: 'absolute', left: w * 0.35, right: w * 0.35, top: 0, bottom: 0, backgroundColor: '#0b161a', borderBottomLeftRadius: w * 0.04, borderBottomRightRadius: w * 0.04 }} />
      {state === 'empty' && !lit
        ? [{ left: w * 0.08 }, { right: w * 0.08 }].map((side, i) => <View key={i} style={{ position: 'absolute', bottom: -w * 0.015, width: w * 0.15, height: w * 0.05, borderRadius: w * 0.03, backgroundColor: glow, ...side }} />)
        : <View style={{ position: 'absolute', bottom: -w * 0.015, left: w * 0.08, right: w * 0.08, height: w * 0.05, borderRadius: w * 0.03, backgroundColor: glow }} />}
    </View>
  );
}

function Hanging({ tug, children }: { tug: boolean; children: React.ReactNode }) {
  const still = useReducedMotion();
  const k = useSharedValue(0);
  useEffect(() => {
    if (tug && !still) k.value = withRepeat(withSequence(withTiming(1, { duration: 550, easing: Easing.inOut(Easing.ease) }), withTiming(0, { duration: 550, easing: Easing.inOut(Easing.ease) })), -1);
    else k.value = 0;
  }, [tug, still, k]);
  const pull = useAnimatedStyle(() => ({ transform: [{ translateY: k.value * 8 }, { scale: 1 + k.value * 0.06 }] }));
  return <Animated.View style={[{ position: 'absolute', top: 0, left: 0 }, pull]}>{children}</Animated.View>;
}
