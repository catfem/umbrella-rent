import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clock, duration, friendlyTime, money, type PublicStatus, type SlotView, type StationView } from '@ckasa/core';
import { useLang, useNow, useSession } from '../../lib/session.tsx';
import { Icon, Scene, skyFor, Umbrella } from '../../ui/art.tsx';
import { Card, T, Wait } from '../../ui/kit.tsx';
import { Rack } from '../../ui/Rack.tsx';
import { brand, tint, useColors } from '../../ui/theme.ts';

function headline(s: PublicStatus, t: (zh: string, en: string) => string): string {
  const n = s.stations.reduce((a, x) => a + (x.online ? x.available : 0), 0);
  const w = s.weather;
  const have = n === 0 ? t('現在傘都借出去了。', 'Every umbrella is out right now.') : t(`現在有 ${n} 把傘等你。`, `${n} umbrellas are waiting.`);
  if (!w) return have;
  const sky = w.rainNow ? t('下雨了。', "It's raining.") : w.rainAt ? t(`${clock(w.rainAt)} 可能下雨。`, `Rain likely at ${clock(w.rainAt)}.`) : w.rainChance >= 40 ? t('帶把傘比較安心。', 'It might rain.') : t('今天不太會下雨。', 'No rain in sight.');
  return `${sky}\n${have}`;
}

function Count({ label, n }: { label: string; n: number | null }) {
  return <View style={{ alignItems: 'flex-end' }} accessible accessibilityLabel={`${label} ${n ?? ''}`}><T kind="small" size={13}>{label}</T><T kind="num" size={36}>{n ?? '–'}</T></View>;
}

function Station({ s, status }: { s: StationView; status: PublicStatus }) {
  const { t, lang, pick } = useLang();
  const c = useColors();
  const now = useNow();
  const [slot, setSlot] = useState<SlotView | null>(null);
  const m = status.models.find((x) => x.id === slot?.modelId);
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <View style={{ flex: 1 }}><T kind="head" size={27}>{pick(s)}</T><T kind="small">{lang === 'zh' ? s.locationZh : s.locationEn}</T></View>
        <Count label={t('可借', 'To borrow')} n={s.online ? s.available : null} />
        <Count label={t('可還', 'Free slots')} n={s.online ? s.free : null} />
      </View>
      <View style={{ opacity: s.online ? 1 : 0.4 }}><Rack slots={s.slots} upper={s.upper} models={status.models} onSlot={(x) => setSlot(slot?.no === x.no ? null : x)} /></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2, minHeight: 24 }} accessibilityLiveRegion="polite">
        {!s.online ? <T size={15}>{s.lastSeenAt ? t(`離線 ${duration(now - s.lastSeenAt, lang)}，還傘照常`, `Offline for ${duration(now - s.lastSeenAt, lang)}. Returns still work.`) : t('尚未啟用', 'Not running yet')}</T>
          : slot ? <T size={15} bold>{t(`${slot.no} 號：`, `Slot ${slot.no}: `)}{slot.state === 'docked' && m ? `${pick(m)}${t('，', ', ')}${money(m.price, lang)}` : slot.state === 'empty' ? t('空的，把傘掛上去、嗶一下學生證就還好了', 'free, hang an umbrella here and tap your card to return it') : t('維修中', 'out of use')}</T>
          : status.models.filter((x) => s.models.some((a) => a.modelId === x.id)).map((x) => (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: x.color }} /><T size={15}>{pick(x)} <T kind="num" size={16}>{s.models.find((a) => a.modelId === x.id)!.available}</T></T></View>
          ))}
      </View>
    </Card>
  );
}

export default function Home() {
  const { t, lang, pick } = useLang();
  const { status, live, me, refresh } = useSession();
  const c = useColors();
  const now = useNow();
  const top = useSafeAreaInsets().top;
  const [pulling, setPulling] = useState(false);
  const { sky, raining } = skyFor(status?.weather ?? null, now);
  const w = status?.weather;
  const a = me?.active;
  const mine = status?.models.find((m) => m.id === a?.modelId);
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" progressViewOffset={top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
      <View style={{ minHeight: 400 + top, paddingTop: top + 24, paddingHorizontal: 22, overflow: 'hidden' }}>
        <Scene sky={sky} raining={raining} />
        <T kind="title" size={34} color="#fff">{status ? headline(status, t) : t('看看哪裡有傘', 'Finding umbrellas')}</T>
        {w && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}><Icon name={w.rainNow || w.rainChance >= 40 ? 'rain' : 'sun'} size={22} color="#fff" /><T kind="num" color="#fff">{w.tempC}°</T><T color="#fff">{t(`幾小時內降雨機率 ${w.rainChance}%`, `${w.rainChance}% chance of rain soon`)}</T></View>}
      </View>
      {a && (
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/me')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: a.overdue ? brand.brick : brand.go }}>
          <Icon name="clock" color="#fff" /><T color="#fff" bold style={{ flex: 1 }}>{a.overdue ? t('你借的傘逾期了，還到任何一站都可以', 'Your umbrella is overdue. Any station will take it.') : t(`你借了一把${mine ? pick(mine) : '傘'}，${friendlyTime(a.dueAt, lang, now)} 前還`, `You have a ${mine ? pick(mine) : ''} umbrella, due ${friendlyTime(a.dueAt, lang, now)}`)}</T><Icon name="next" color="#fff" />
        </Pressable>
      )}
      <View style={{ padding: 16, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        {status && !live && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="signal" size={18} color={c.soft} /><T kind="small" style={{ flex: 1 }}>{t(`連不上網路，這是 ${clock(status.updatedAt)} 的狀況`, `No connection. This is how it looked at ${clock(status.updatedAt)}.`)}</T></View>}
        {!status && (live ? <Wait /> : <T center style={{ padding: 40 }}>{t('連不上網路，往下拉再試一次。', "Can't reach the network. Pull down to try again.")}</T>)}
        {status?.stations.map((s) => <Station key={s.code} s={s} status={status} />)}
        {status && <T kind="head" size={24} style={{ marginTop: 16 }}>{t('基本款永遠免費', 'The basic one is always free')}</T>}
        {status?.models.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', borderRadius: 18, overflow: 'hidden', backgroundColor: c.card, minHeight: 170 }}>
            <View style={{ width: 92, backgroundColor: tint(m.color, c.card), overflow: 'hidden', alignItems: 'center' }}><Umbrella color={m.color} storm={m.long} style={{ position: 'absolute', top: 10, width: 72, height: 270 }} /></View>
            <View style={{ flex: 1, padding: 16, gap: 2 }}>
              <T kind="head">{pick(m)}</T>
              <T kind="num" size={24}>{money(m.price, lang)}{m.price > 0 && <T kind="small">{t(' / 次', ' a loan')}</T>}</T>
              <T size={15}>{lang === 'zh' ? m.descZh : m.descEn}</T>
              <T kind="small" size={13}>{t(`逾期每上課日 ${money(m.lateFeePerDay, lang)}，遺失賠 ${money(m.replacementCost, lang)}`, `Late: ${money(m.lateFeePerDay, lang)} per school day. Lost: ${money(m.replacementCost, lang)}.`)}</T>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
