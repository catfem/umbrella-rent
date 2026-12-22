import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LinearGradient } from './gradient.tsx';
import type { SlotView, UmbrellaModel } from '@ckasa/core';
import { useLang } from '../lib/session.tsx';
import { Umbrella } from './art.tsx';
import { T } from './kit.tsx';

/** The station itself, slot for slot: what you see here is what hangs there. */
export function Rack({ slots, models, take = null, onSlot }: { slots: SlotView[]; models: UmbrellaModel[]; take?: number | null; onSlot?: (s: SlotView) => void }) {
  const { t, pick } = useLang();
  const [width, setWidth] = useState(0);
  const w = slots.length ? (width - 3 * (slots.length - 1)) / slots.length : 0;
  const h = (w * 290) / 80;
  return (
    <View style={{ flexDirection: 'row', gap: 3, minHeight: 90 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {w > 0 && slots.map((s) => {
        const m = models.find((x) => x.id === s.modelId);
        const label = `${t(`${s.no} 號`, `Slot ${s.no}`)}: ${s.state === 'docked' ? (m ? pick(m) : t('雨傘', 'umbrella')) : s.state === 'empty' ? t('空格，可以還傘', 'free, return here') : t('暫停使用', 'out of use')}`;
        return (
          <Pressable key={s.no} disabled={!onSlot} accessible accessibilityRole={onSlot ? 'button' : 'image'} accessibilityLabel={label} onPress={() => onSlot?.(s)} style={{ width: w, height: h, opacity: take === null || take === s.no ? 1 : 0.35 }}>
            <Unit w={w} h={h} lit={take === s.no} state={s.state} />
            {s.state === 'docked' && <Hanging tug={take === s.no}><Umbrella color={m?.color ?? '#7f8f93'} storm={m?.id === 'storm'} beacon={m?.hasBeacon} style={{ width: w, height: h }} /></Hanging>}
            <T kind="num" allowFontScaling={false} color="#eef4f3" size={Math.max(12, w * 0.24)} style={{ position: 'absolute', left: w * 0.06, top: h * 0.265 - Math.max(12, w * 0.24) * 0.575 }}>{s.no}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

function Unit({ w, h, lit, state }: { w: number; h: number; lit: boolean; state: SlotView['state'] }) {
  const glow = lit ? '#5dffb4' : state === 'docked' ? '#6fc3c4' : state === 'empty' ? '#f4ead2' : '#d9a441';
  return (
    <View style={[{ position: 'absolute', top: h * 0.195, width: w, height: h * 0.155 }, lit && { boxShadow: '0 0 0 3px #5dffb4, 0 0 24px 4px #5dffb488', borderRadius: w * 0.09 }]}>
      <LinearGradient top="#3b525a" bottom="#22353c" radius={w * 0.09} />
      <View style={{ position: 'absolute', left: w * 0.27, right: w * 0.27, top: h * 0.031, bottom: 0, backgroundColor: '#0b161a', borderTopLeftRadius: w * 0.06, borderTopRightRadius: w * 0.06 }} />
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
