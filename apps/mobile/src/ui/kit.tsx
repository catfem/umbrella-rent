import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { buzz, useLang } from '../lib/session.tsx';
import { Icon, type IconName } from './art.tsx';
import { brand, HEAD, NUM, useColors } from './theme.ts';

type Kind = 'body' | 'head' | 'title' | 'num' | 'small';
export function T({ kind = 'body', size, color, bold, center, style, ...p }: TextProps & { kind?: Kind; size?: number; color?: string; bold?: boolean; center?: boolean }) {
  const c = useColors();
  const s = size ?? { body: 16, head: 22, title: 32, num: 17, small: 14 }[kind];
  const head = kind === 'head' || kind === 'title';
  return (
    <RNText
      accessibilityRole={head ? 'header' : undefined} maxFontSizeMultiplier={kind === 'title' ? 1.3 : 1.8}
      style={[{ color: color ?? (kind === 'small' ? c.soft : c.ink), fontSize: s, lineHeight: s * (head ? 1.3 : kind === 'num' ? 1.15 : 1.5) }, head && { fontFamily: HEAD }, kind === 'num' && { fontFamily: NUM }, bold && { fontWeight: '600' }, center && { textAlign: 'center' }, style]}
      {...p}
    />
  );
}

export function Btn({ label, onPress, kind = 'main', icon, busy, disabled, grow }: { label: string; onPress: () => void; kind?: 'main' | 'quiet' | 'second' | 'light' | 'onDeep'; icon?: IconName; busy?: boolean; disabled?: boolean; grow?: boolean }) {
  const c = useColors();
  const bg = { main: brand.brick, quiet: 'transparent', second: brand.deep, light: '#ffffff', onDeep: 'transparent' }[kind];
  const fg = { main: '#ffffff', quiet: c.ink, second: '#ffffff', light: brand.goDeep, onDeep: '#ffffff' }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off}
      onPress={() => { buzz('light'); onPress(); }} android_ripple={{ color: '#ffffff33' }}
      style={({ pressed }) => [styles.btn, { backgroundColor: kind === 'main' && pressed ? brand.brickDown : bg, opacity: off ? 0.5 : pressed && kind !== 'main' ? 0.7 : 1 }, (kind === 'quiet' || kind === 'onDeep') && { borderWidth: 1.5, borderColor: kind === 'quiet' ? c.line : '#ffffff66' }, grow && { flex: 1 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon && <Icon name={icon} size={22} color={fg} />}
      <T color={fg} bold style={{ flexShrink: 1, textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
}

/** A plain text link, still a full-size target. */
export function Link({ label, onPress, color }: { label: string; onPress: () => void; color?: string }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'center' }}><T color={color ?? c.teal} style={{ textDecorationLine: 'underline' }} center>{label}</T></Pressable>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.card, borderRadius: 18, padding: 18, gap: 12 }, style]}>{children}</View>;
}

export function Problem({ text }: { text: string | null }) {
  const c = useColors();
  if (!text) return null;
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.note, { backgroundColor: c.alarmBg }]}><Icon name="alert" size={20} color={c.alarm} /><T color={c.alarm} style={{ flex: 1 }}>{text}</T></View>;
}

export function Field({ label, ...p }: TextInputProps & { label: string }) {
  const c = useColors();
  const [on, setOn] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T bold size={15}>{label}</T>
      <TextInput
        accessibilityLabel={label} placeholderTextColor={c.soft} onFocus={() => setOn(true)} onBlur={() => setOn(false)}
        style={{ minHeight: 50, borderWidth: 1.5, borderColor: on ? c.teal : c.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 17, color: c.ink, backgroundColor: c.bg }}
        {...p}
      />
    </View>
  );
}

/** Asks once more in place, so nobody loses an umbrella to a slipped thumb. */
export function Confirm({ label, sure, onYes, busy, onDeep }: { label: string; sure: string; onYes: () => void; busy?: boolean; onDeep?: boolean }) {
  const { t } = useLang();
  const c = useColors();
  const [ask, setAsk] = useState(false);
  if (!ask) return <Btn kind={onDeep ? 'onDeep' : 'quiet'} label={label} onPress={() => setAsk(true)} />;
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: 14, backgroundColor: onDeep ? '#ffffff1c' : c.sunk, alignSelf: 'stretch' }}>
      <T color={onDeep ? '#fff' : undefined}>{sure}</T>
      <Btn kind={onDeep ? 'light' : 'main'} busy={busy} label={label} onPress={onYes} />
      <Btn kind={onDeep ? 'onDeep' : 'quiet'} label={t('先不要', 'Keep it')} onPress={() => setAsk(false)} />
    </View>
  );
}

export function Chips<K extends string>({ items, on, pick, disabled }: { items: { id: K; label: string }[]; on: K | null; pick: (k: K) => void; disabled?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup">
      {items.map((i) => {
        const sel = on === i.id;
        return <Pressable key={i.id} disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: sel }} onPress={() => { buzz('light'); pick(i.id); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, borderWidth: 1.5, borderColor: sel ? c.ink : c.line, backgroundColor: sel ? c.ink : c.card }}><T color={sel ? c.bg : undefined}>{i.label}</T></Pressable>;
      })}
    </View>
  );
}

/** A page with a title: scrolls, keeps clear of the keyboard, and stays readable on an iPad. */
export function Page({ title, children, onClose, footer }: { title: string; children: ReactNode; onClose?: () => void; footer?: ReactNode }) {
  const c = useColors();
  const { t } = useLang();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 18, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <T kind="title" style={{ flex: 1 }}>{title}</T>
            {onClose && <Pressable accessibilityRole="button" accessibilityLabel={t('關閉', 'Close')} onPress={onClose} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: c.card }}><Icon name="close" color={c.ink} /></Pressable>}
          </View>
          {children}
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const Wait = () => {
  const { t } = useLang();
  const c = useColors();
  return <View style={{ padding: 40, alignItems: 'center', gap: 12 }}><ActivityIndicator color={c.teal} /><T kind="small">{t('載入中…', 'Loading…')}</T></View>;
};

const styles = StyleSheet.create({
  btn: { minHeight: 52, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 12, alignItems: 'center' },
});
