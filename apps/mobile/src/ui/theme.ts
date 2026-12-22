import { useColorScheme } from 'react-native';

const light = { ink: '#17262b', soft: '#4b5f65', bg: '#e3eaea', card: '#ffffff', sunk: '#eef3f3', line: '#cbd6d7', teal: '#1b626b', brickText: '#9a3427', goText: '#0c6b48', amber: '#5d3f00', amberBg: '#f6ead1', alarm: '#7d261b', alarmBg: '#f7e3df' };
const dark: typeof light = { ink: '#e9f0ef', soft: '#a3b6b9', bg: '#0d1a1e', card: '#16282e', sunk: '#102025', line: '#2b4249', teal: '#7cc4cc', brickText: '#f0958a', goText: '#63d6a4', amber: '#f0d9a4', amberBg: '#38301a', alarm: '#f7b8af', alarmBg: '#3a201c' };

/** The same in both themes */
export const brand = { brick: '#a63d2f', brickDown: '#8f3225', go: '#0f7d54', goDeep: '#0c6b48', deep: '#17363d', onDeep: '#eef4f3' };
export type Colors = typeof light;
export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light);

export const HEAD = 'Head';
export const NUM = 'Num';

/** A quiet tint of a model's own colour, for the panel behind its picture. */
export function tint(hex: string, onto: string, k = 0.3): string {
  const [a, b] = [hex, onto].map((h) => parseInt(h.slice(1), 16));
  return `#${[16, 8, 0].map((s) => Math.round(((a! >> s) & 255) * k + ((b! >> s) & 255) * (1 - k)).toString(16).padStart(2, '0')).join('')}`;
}
