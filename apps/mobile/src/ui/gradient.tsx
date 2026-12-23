import Svg, { Defs, LinearGradient as Gradient, Rect, Stop } from 'react-native-svg';
import { StyleSheet } from 'react-native';

/** Top-to-bottom shading that fills its parent. */
export function LinearGradient({ top, bottom, radius }: { top: string; bottom: string; radius: number }) {
  const id = `g${top.slice(1)}${bottom.slice(1)}`;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs><Gradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={top} /><Stop offset="1" stopColor={bottom} /></Gradient></Defs>
      <Rect width="100%" height="100%" rx={radius} fill={`url(#${id})`} />
    </Svg>
  );
}
