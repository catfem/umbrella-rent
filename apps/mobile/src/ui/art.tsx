import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { WeatherView } from '@ckasa/core';

// The drawings match packages/ui, which draws them for the web and the kiosk.

/** Mixes a hex colour towards black (k < 0) or white (k > 0). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = k < 0 ? 0 : 255;
  const f = Math.abs(k);
  const c = [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - f) + to * f));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export interface UmbrellaProps {
  color: string;
  /** Bigger, with the second canopy of the storm model */
  storm?: boolean;
  /** Shows the locator pod under the collar */
  beacon?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Open, seen from the front: the dome over somebody's head. */
export function OpenUmbrella({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  const dark = shade(color, -0.22);
  return (
    <Svg viewBox="0 0 640 420" style={style}>
      <Path d="M320 214v176a30 30 0 0 1-60 0v-8" fill="none" stroke="#3b2c24" strokeWidth="15" strokeLinecap="round" />
      <Path d="M320 214v96" stroke="#9aa7aa" strokeWidth="9" />
      <Path d="M316 14h8l3 26h-14z" fill="#9aa7aa" />
      <Path d="M20 252C36 124 160 36 320 34s284 90 300 218c-30-28-78-28-104-2-28-26-72-26-98 0-26-26-72-26-98 0-26-26-72-26-98 0-26-26-70-26-98 0-26-26-74-26-104 2z" fill={color} />
      <Path d="M320 34c160 2 284 90 300 218-30-28-78-28-104-2C500 150 420 60 320 34z" fill={shade(color, -0.36)} />
      <Path d="M320 34c100 26 180 116 196 216-28-26-72-26-98 0C412 150 380 70 320 34zM320 34c-60 36-92 116-98 216 26-26 72-26 98 0z" fill={dark} />
      <Path d="M58 208C88 128 170 70 262 54" fill="none" stroke={shade(color, 0.35)} strokeWidth="7" strokeLinecap="round" />
    </Svg>
  );
}

/** A folded umbrella hanging by its collar, exactly as it hangs in the station. Light comes from the left. */
export function Umbrella({ color, storm = false, beacon = false, style }: UmbrellaProps) {
  const dark = shade(color, -0.28);
  const deep = shade(color, -0.45);
  const lit = shade(color, 0.22);
  const w = storm ? 21 : 16;
  return (
    <Svg viewBox="0 0 80 300" style={style}>
      {/* handle and shaft */}
      <Path d="M40 74V26a13 13 0 0 1 26 0v7" fill="none" stroke="#3b2c24" strokeWidth="8.5" strokeLinecap="round" />
      <Path d="M38 70V26a15 15 0 0 1 15-15" fill="none" stroke="#7d6353" strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M40 60v38" stroke="#8d9a9d" strokeWidth="4" />
      {/* collar: the part the station holds */}
      <Rect x="31" y="66" width="18" height="4" rx="1.5" fill={deep} />
      <Rect x="26" y="69" width="28" height="19" rx="4" fill={color} />
      <Path d="M43 69h7a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4h-7z" fill={dark} />
      <Circle cx="35" cy="78.5" r="5" fill="none" stroke={lit} strokeWidth="1.6" />
      {beacon && (
        <G>
          <Rect x="30" y="91" width="20" height="9" rx="4.5" fill={deep} />
          <Circle cx="40" cy="95.5" r="1.9" fill="#8ff0c0" />
        </G>
      )}
      {/* folded canopy: narrow at the collar, full below it, running down to the tip */}
      <Path d={`M37 103h6C${46 + w * 0.5} 112 ${40 + w} 122 ${40 + w} 142C${40 + w} 176 47 232 43 266h-6C33 232 ${40 - w} 176 ${40 - w} 142C${40 - w} 122 ${34 - w * 0.5} 112 37 103z`} fill={color} />
      <Path d={`M41 103h2C${46 + w * 0.5} 112 ${40 + w} 122 ${40 + w} 142C${40 + w} 176 47 232 43 266h-2C46 224 ${43 + w * 0.3} 176 ${43 + w * 0.3} 142C${43 + w * 0.3} 124 45 112 41 103z`} fill={dark} />
      <Path d={`M${36 - w * 0.25} 116C${40 - w * 0.62} 128 ${40 - w * 0.62} 138 ${40 - w * 0.6} 148C${40 - w * 0.55} 186 35 226 38 258`} fill="none" stroke={lit} strokeWidth="1.8" strokeLinecap="round" opacity=".8" />
      {storm && (
        <G>
          <Path d={`M37 103h6C${48 + w * 0.5} 109 ${44 + w} 118 ${45 + w} 130C${40 + w * 0.7} 137 ${40 - w * 0.7} 137 ${35 - w} 130C${36 - w} 118 ${32 - w * 0.5} 109 37 103z`} fill={shade(color, 0.1)} />
          <Path d={`M41 103h2C${48 + w * 0.5} 109 ${44 + w} 118 ${45 + w} 130C${40 + w * 0.7} 134 ${44 + w * 0.3} 135 ${42 + w * 0.3} 135C${44 + w * 0.3} 120 45 110 41 103z`} fill={dark} />
        </G>
      )}
      {/* strap */}
      <Path d={`M${40 - w * 0.93} 168C${40 - w * 0.4} 174 ${40 + w * 0.4} 174 ${40 + w * 0.93} 168l-1 8C${40 + w * 0.4} 181 ${40 - w * 0.4} 181 ${41 - w * 0.93} 176z`} fill={deep} />
      <Path d="M39 262h2.6l-.6 24h-1.6z" fill="#8d9a9d" />
    </Svg>
  );
}

export type Sky = 'rain' | 'cloud' | 'clear' | 'night';

export function skyFor(w: WeatherView | null, now = Date.now()): { sky: Sky; raining: boolean } {
  const hour = new Date(now + 8 * 3600_000).getUTCHours();
  const raining = w?.rainNow ?? false;
  if (hour >= 18 || hour < 5) return { sky: 'night', raining };
  return { sky: raining ? 'rain' : w && w.rainChance < 40 ? 'clear' : 'cloud', raining };
}

const SKY: Record<Sky, [string, string]> = {
  rain: ['#24464f', '#86a5a8'],
  cloud: ['#3f6b75', '#b9cccb'],
  clear: ['#2f7f94', '#c4dfdf'],
  night: ['#0c2027', '#2c535c'],
};

const arches = (x: number, y: number, n: number, step: number, w: number, h: number) =>
  Array.from({ length: n }, (_, i) => {
    const cx = x + i * step;
    return `M${cx} ${y + h}v${-(h - w / 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z`;
  }).join('');

/** The Red House behind the rain. The sky follows the real weather and the hour. */
export function Scene({ sky, raining }: { sky: Sky; raining: boolean }) {
  const [top, low] = SKY[sky];
  const night = sky === 'night';
  const pane = night ? '#f3c46b' : '#33525a';
  const brick = night ? '#7a2c22' : '#a63d2f';
  const shadow = night ? '#5a1f18' : '#852f24';
  const stone = night ? '#a8a196' : '#ece4d8';
  const id = `sky-${sky}`;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: top, overflow: 'hidden' }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg viewBox="0 0 1200 560" preserveAspectRatio="xMidYMax slice" width="100%" height="64%" style={{ position: 'absolute', bottom: 0 }}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="1" stopColor={low} />
          </LinearGradient>
        </Defs>
        <Rect width="1200" height="560" fill={`url(#${id})`} />
        {/* the city, far off */}
        <G fill={night ? '#173740' : '#5d7f86'} opacity={night ? 1 : 0.45}>
          {[[0, 322, 74], [74, 286, 56], [130, 336, 60], [206, 262, 48], [254, 318, 96], [350, 290, 66], [416, 330, 60], [718, 312, 76], [794, 268, 58], [852, 326, 64], [930, 246, 54], [984, 300, 90], [1074, 276, 62], [1136, 318, 64]].map(([x, y, w]) => <Path key={x} d={`M${x} ${y}h${w}V482h-${w}z`} />)}
          <Path d="M938 246l12-26h14l12 26zM955 190h4v32h-4z" />
        </G>
        {/* trees either side */}
        <G fill={night ? '#12343a' : '#2d5f5c'}>
          <Path d="M0 470V372c22-22 52-24 70-4 30-22 66 0 66 34 26 6 30 34 14 50v26z" />
          <Path d="M1200 470V356c-26-20-60-14-72 10-34-12-62 14-56 42-24 8-28 34-10 48v22z" />
        </G>
        {/* the wings */}
        <Path d="M130 300h940v182H130z" fill={brick} />
        <Path d="M118 290h964l-22-26H140z" fill={night ? '#20383e' : '#4d6468'} />
        <Path d="M118 288h964v10H118zM130 384h940v8H130zM130 470h940v12H130z" fill={stone} />
        <Path d="M130 298h940v12H130zM130 392h940v9H130z" fill={shadow} />
        <Path d={arches(158, 318, 7, 46, 28, 58) + arches(738, 318, 7, 46, 28, 58)} fill={pane} />
        <Path d={arches(158, 412, 7, 46, 30, 58) + arches(738, 412, 7, 46, 30, 58)} fill={night ? '#c9913f' : '#27434a'} />
        <Path d={Array.from({ length: 14 }, (_, i) => `M${(i < 7 ? 158 : 738 - 322) + i * 46 - 4} 377h36v5h-36z`).join('')} fill={stone} />
        {/* the porch in the middle */}
        <Path d="M486 482V262l24-14V226c0-50 40-84 90-84s90 34 90 84v22l24 14v220z" fill={brick} />
        <Path d="M640 482V160c30 14 50 38 50 66v22l24 14v220z" fill={shadow} />
        <Path d="M498 226c0-58 46-96 102-96s102 38 102 96h-14c0-48-38-82-88-82s-88 34-88 82zM478 256h244v11H478zM478 378h244v10H478z" fill={stone} />
        <Circle cx="600" cy="204" r="25" fill={stone} />
        <Circle cx="600" cy="204" r="19" fill={night ? '#ffe2a6' : '#f7f4ee'} />
        <Path d="M600 190v14l9 6" fill="none" stroke="#17262b" strokeWidth="3.5" strokeLinecap="round" />
        <Path d={arches(516, 284, 3, 60, 48, 84)} fill={pane} />
        <Path d="M556 482v-46a44 44 0 0 1 88 0v46z" fill={stone} />
        <Path d="M564 482v-45a36 36 0 0 1 72 0v45z" fill={night ? '#f3c46b' : '#1b3238'} />
        <Path d="M504 482v-58a18 18 0 0 1 36 0v58zM660 482v-58a18 18 0 0 1 36 0v58z" fill={night ? '#c9913f' : '#27434a'} />
        {/* wet ground with the building in it */}
        <Path d="M0 482h1200v78H0z" fill={night ? '#10262c' : raining ? '#46656b' : '#7d9698'} />
        <Path d="M150 488h900l-24 26H174zM500 488h200l-10 46H510z" fill={brick} opacity={raining || night ? 0.38 : 0.14} />
        <Path d="M564 488h72l-4 40h-64z" fill={night ? '#f3c46b' : stone} opacity=".35" />
      </Svg>
      {raining && <Rain />}
    </View>
  );
}

const DROPS = 'M30 10l-5 26M88 60l-4 20M140 30l-5 28M60 120l-5 26M118 150l-4 22M20 165l-5 24M190 20l-5 26M248 80l-4 20M300 40l-5 28M220 130l-5 26M278 160l-4 22M180 175l-5 24M350 15l-5 26M408 65l-4 20M460 35l-5 28M380 125l-5 26M438 155l-4 22M340 170l-5 24';
/** One sheet of drops, drawn twice and slid by exactly its own height, so the loop never shows. */
export function Rain({ color = '#ffffff' }: { color?: string }) {
  const still = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    y.value = withRepeat(withTiming(200, { duration: 750, easing: Easing.linear }), -1);
    return () => cancelAnimation(y);
  }, [still, y]);
  const fall = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', top: -200, left: 0, right: 0, height: 1000 }, fall]} pointerEvents="none">
      {[0, 200, 400, 600, 800].map((top) => <Svg key={top} viewBox="0 0 480 200" width="100%" height={200} preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', top }}><Path d={DROPS} stroke={color} strokeOpacity={0.5} strokeWidth={1.4} strokeLinecap="round" /></Svg>)}
    </Animated.View>
  );
}

const PATHS = {
  card: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5zM3 10h18M7 15h4',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v2h-2M14 18v2h2M18 20h2v-2',
  map: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.800 3.800-6 7.5-6s6.700 2.2 7.5 6',
  check: 'M4.5 12.5l5 5 10-11',
  alert: 'M12 4l9 16H3zM12 10v4.5M12 17.5v.2',
  back: 'M14.5 5l-7 7 7 7',
  next: 'M9.5 5l7 7-7 7',
  down: 'M12 4v15M5.5 12.5L12 19l6.5-6.5',
  key: 'M8 15a4 4 0 1 1 3.400-6H20v3h-2v3h-3v-3h-3.600A4 4 0 0 1 8 15zM8 11v.1',
  rain: 'M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8a3.5 3.5 0 0 1 .5 7M9 17l-1 3M13 17l-1 3M17 17l-1 3',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400',
  tool: 'M14.5 6.5a4 4 0 0 1 5-1l-2.700 2.700 1 2 2 .2a4 4 0 0 1-5.800 3L8 19.5a2.100 2.100 0 0 1-3-3l6-6a4 4 0 0 1 3.5-4z',
  close: 'M6 6l12 12M18 6L6 18',
  erase: 'M9 6h11v12H9l-5.5-6zM12 9.5l5 5M17 9.5l-5 5',
  phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  signal: 'M12 13.5v6.5M12 12a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8 14.5a5.5 5.5 0 1 1 8 0M5.300 17a9.300 9.300 0 1 1 13.400 0',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={PATHS[name]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
