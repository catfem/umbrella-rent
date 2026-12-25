import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, duration, errorText, friendlyTime, layerOf, money, type Layer, type ModelOption, type Proof, type RentalView } from '@ckasa/core';
import { allowNotices } from '../../lib/notify.ts';
import { api } from '../../lib/server.ts';
import { buzz, useAction, useLang, useNow, useSession } from '../../lib/session.tsx';
import { Icon, OpenUmbrella, Rain, Umbrella } from '../../ui/art.tsx';
import { Btn, Page, Problem, T, Wait } from '../../ui/kit.tsx';
import { Rack } from '../../ui/Rack.tsx';
import { StudentNo } from '../../ui/StudentNo.tsx';
import { brand, tint, useColors } from '../../ui/theme.ts';

export default function Borrow() {
  const { t, lang, pick } = useLang();
  const { me, status, refresh } = useSession();
  const c = useColors();
  const q = useLocalSearchParams<{ station: string; k?: string; e?: string; c?: string }>();
  const now = useNow(500);
  const [pass, setPass] = useState<{ station: string; presence: string } | null>(null);
  const [options, setOptions] = useState<ModelOption[] | null>(null);
  const [online, setOnline] = useState(true);
  const [taking, setTaking] = useState<{ rental: RentalView; slot: number; until: number; done: 'taken' | 'missed' | null } | null>(null);
  /** Bringing one back: waiting for it to be hung up, or done */
  const [giving, setGiving] = useState<{ rental: RentalView; layer: Layer | null; until: number; done: boolean } | null>(null);
  const act = useAction();
  const station = pass?.station ?? q.station;
  const fail = (e: unknown) => act.setCode(e instanceof ApiError ? e.code : 'internal');
  const close = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

  // Standing at the station is proven once, by the code on the screen or the tap on the sticker
  const spent = useRef(false);
  useEffect(() => {
    const proof: Proof | null = q.k ? { station: q.station, k: q.k } : q.e && q.c ? { e: q.e, c: q.c } : null;
    if (!proof || spent.current) return;
    spent.current = true;
    api.presence(proof).then(setPass).catch(fail);
  }, []);

  const ready = Boolean(me && !me.needsStudentNo);
  useEffect(() => {
    if (ready && pass) api.options(pass.station).then((o) => { setOptions(o.options); setOnline(o.online); }).catch(fail);
  }, [ready, pass]);

  const waiting = taking && !taking.done ? taking.rental.id : null;
  // The slot has locked again by now. No answer means no network, and nobody should be stuck here.
  const lost = Boolean(waiting) && now > (taking?.until ?? 0) + 6000;
  useEffect(() => {
    if (!waiting) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => !lost);
    const timer = setInterval(async () => {
      try {
        const { rental } = await api.rental(waiting);
        if (rental.status === 'reserved') return;
        const done = rental.status === 'cancelled' ? 'missed' : 'taken';
        buzz(done === 'taken' ? 'good' : 'bad');
        setTaking((x) => x && { ...x, rental, done });
        void refresh();
      } catch { /* next second */ }
    }, 900);
    return () => { clearInterval(timer); back.remove(); };
  }, [waiting, lost, refresh]);

  // The same for an umbrella on its way back
  const hanging = giving && !giving.done ? giving.rental.id : null;
  useEffect(() => {
    if (!hanging) return;
    const timer = setInterval(async () => {
      try {
        const { rental } = await api.rental(hanging);
        if (rental.status === 'returned') {
          buzz('good');
          setGiving((x) => x && { ...x, rental, done: true });
        }
      } catch { /* next second */ }
      setGiving((x) => (x && !x.done && Date.now() > x.until ? null : x));
    }, 1000);
    return () => clearInterval(timer);
  }, [hanging]);
  const giveBack = (rental: RentalView) => void act.run(async () => {
    try {
      const r = await api.giveBack(station, pass!.presence);
      const done = r.receipt !== null;
      buzz('good');
      setGiving({ rental: done ? (await api.rental(rental.id)).rental : rental, layer: r.layer, until: Date.now() + 45_000, done });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'presence_expired') setPass(null);
      throw e;
    }
  });

  const s = status?.stations.find((x) => x.code === station);
  const model = (id: string) => status?.models.find((m) => m.id === id);
  const borrow = (modelId: string) => void act.run(async () => {
    try {
      const r = await api.borrow(station, modelId, pass!.presence);
      buzz('good');
      setTaking({ rental: r.rental, slot: r.slot, until: Date.now() + r.pickupSeconds * 1000, done: null });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'presence_expired') setPass(null);
      if (e instanceof ApiError && e.code === 'model_unavailable') setOptions((await api.options(station)).options);
      throw e;
    }
  });

  if (taking && !taking.done && s && status) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: brand.goDeep, padding: 20, alignItems: 'center', justifyContent: 'space-between' }}>
        <T kind="title" size={38} color="#fff" center>{t('拉出這一把', 'Pull this one out')}</T>
        <T kind="num" size={190} color="#fff" allowFontScaling={false} accessibilityLabel={t(`${taking.slot} 號`, `Slot ${taking.slot}`)}>{taking.slot}</T>
        <View style={{ alignSelf: 'stretch', padding: 14, borderRadius: 18, backgroundColor: '#ffffff1f' }}><Rack slots={s.slots} upper={s.upper} models={status.models} take={taking.slot} /></View>
        <T color="#fff" size={19} center>{t('握住把手，往自己的方向拉', 'Hold the handle and pull it towards you')}</T>
        {lost ? (
          <View style={{ alignSelf: 'stretch', gap: 12 }}>
            <T color="#fff" size={18} center>{t('連不上網路，還不知道結果。拉出來了就是借好了，沒拉出來就沒有借走。', "No connection, so we can't tell yet. If you pulled it out, it's yours. If not, nothing was borrowed.")}</T>
            <Btn kind="light" label={t('看我的傘', 'See my umbrella')} onPress={() => { void refresh(); router.replace('/me'); }} />
          </View>
        ) : <T kind="num" size={36} color="#fff" accessibilityRole="timer">{Math.max(0, Math.ceil((taking.until - now) / 1000))}</T>}
      </SafeAreaView>
    );
  }
  if (taking?.done === 'taken') {
    return (
      <View style={{ flex: 1, backgroundColor: brand.goDeep, overflow: 'hidden' }}>
        <Rain />
        <SafeAreaView style={{ flex: 1, padding: 24, gap: 14, alignItems: 'center' }}>
          <T kind="title" size={36} color="#fff" center style={{ marginTop: 24 }}>{t('借好了，路上小心', 'All yours. Stay dry!')}</T>
          <T color="#fff" size={18} center>{t(`${friendlyTime(taking.rental.dueAt, lang)} 前，還到任何一站`, `Return it to any station by ${friendlyTime(taking.rental.dueAt, lang)}`)}</T>
          <Btn kind="light" icon="clock" label={t('到期前提醒我', 'Remind me before it is due')} onPress={() => { void allowNotices(taking.rental, lang).then(refresh).finally(() => router.replace('/me')); }} />
          <Btn kind="onDeep" label={t('不用，謝謝', 'No thanks')} onPress={() => router.replace('/me')} />
        </SafeAreaView>
        <OpenUmbrella color={model(taking.rental.modelId)?.color ?? '#c2a878'} style={{ position: 'absolute', bottom: -40, left: '-10%', width: '120%', aspectRatio: 640 / 420 }} />
      </View>
    );
  }

  if (giving?.done) {
    const { rental: r } = giving;
    const cost = r.price + r.lateFee;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#1b626b', padding: 24, gap: 18, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 130, height: 130, borderRadius: 65, backgroundColor: '#ffffff26', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={76} color="#fff" /></View>
        <T kind="title" size={36} color="#fff" center>{t('還好了，謝謝你', 'Returned. Thank you!')}</T>
        <T color="#fff" size={18} center>{t(`借了${(r.returnedAt ?? 0) - r.startedAt < 60_000 ? '' : ' '}${duration((r.returnedAt ?? Date.now()) - r.startedAt, lang)}`, `Out for ${duration((r.returnedAt ?? Date.now()) - r.startedAt, lang)}`)}{cost > 0 && t(`，費用 ${money(cost, lang)}`, `, ${money(cost, lang)}`)}</T>
        <Btn kind="light" label={t('好', 'Done')} onPress={() => { void refresh(); router.replace('/'); }} />
      </SafeAreaView>
    );
  }
  if (giving && s && status) {
    const long = model(giving.rental.modelId)?.long;
    const free = s.slots.filter((x) => x.state === 'empty').map((x) => x.no);
    const there = free.filter((no) => layerOf(no, s.upper) === giving.layer);
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#1b626b', padding: 20, gap: 20, alignItems: 'center', justifyContent: 'center' }}>
        <T kind="title" size={36} color="#fff" center>{t('把傘掛進空格', 'Hang it in a free slot')}</T>
        <View style={{ alignSelf: 'stretch', padding: 14, borderRadius: 18, backgroundColor: '#ffffff1f' }}><Rack slots={s.slots} upper={s.upper} models={status.models} hang={there.length > 0 || long ? there : free} /></View>
        <T color="#fff" size={19} center>{long && giving.layer === 'lower' ? t('這把比較長，請掛下層，聽到「喀」就好', 'This one is long: use the lower layer, until it clicks') : t('握把在上，傘桿往裡推，聽到「喀」就好', 'Handle on top, push the shaft in until it clicks')}</T>
        <T kind="num" size={36} color="#fff" accessibilityRole="timer">{Math.max(0, Math.ceil((giving.until - now) / 1000))}</T>
        <Btn kind="onDeep" label={t('取消', 'Cancel')} onPress={() => setGiving(null)} />
      </SafeAreaView>
    );
  }

  const scanAgain = <Btn icon="qr" label={t('重新掃描', 'Scan again')} onPress={() => router.replace('/scan')} />;
  let body: ReactNode;
  if (me === undefined) body = <Wait />;
  else if (taking?.done === 'missed') body = <><T size={18}>{t('時間到了沒拉出來，已經鎖回去，沒有借走也不收錢。', 'Time ran out, so it is locked again. Nothing was borrowed or charged.')}</T>{scanAgain}</>;
  else if (!me) body = <><T size={18}>{t('登入學校帳號，就能從這一站借傘。', 'Sign in with your school account to borrow from this station.')}</T><Btn label={t('登入', 'Sign in')} onPress={() => router.push('/login')} /></>;
  else if (me.needsStudentNo) body = <StudentNo />;
  else if (act.code && !pass) body = scanAgain;
  else if (!pass) body = q.k || q.e ? <Wait /> : <><T size={18}>{t('掃描站點螢幕上的 QR code，就能在這裡借還。', 'Scan the QR code on the station screen to borrow or return here.')}</T>{scanAgain}</>;
  else if (!online) body = <T size={18}>{errorText('station_offline', lang)}</T>;
  else if (me.active) {
    const mine = me.active;
    const m = model(mine.modelId);
    body = (
      <>
        <T size={18}>{t(`你手上有一把${m ? pick(m) : '傘'}。先掛上去再按，或先按再掛，都可以。`, `You have a ${m ? pick(m) : ''} umbrella out. Hang it up first or press first, either way works.`)}</T>
        <Btn busy={act.busy} label={t('還在這一站', 'Return it here')} onPress={() => giveBack(mine)} />
        <Btn kind="quiet" label={t('看我的傘', 'See my umbrella')} onPress={() => router.replace('/me')} />
      </>
    );
  }
  else if (!options) body = <Wait />;
  else body = (
    <>
      {options.map((o) => {
        const m = model(o.modelId);
        if (!m) return null;
        const off = act.busy || o.available === 0 || o.blocked !== null;
        return (
          <Pressable key={o.modelId} accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={() => borrow(o.modelId)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 124, borderRadius: 18, overflow: 'hidden', backgroundColor: c.card, opacity: off ? 0.55 : pressed ? 0.8 : 1 })}>
            <View style={{ width: 88, alignSelf: 'stretch', backgroundColor: tint(m.color, c.card), alignItems: 'center', overflow: 'hidden' }}><Umbrella color={m.color} storm={m.long} style={{ position: 'absolute', top: 8, width: 66, height: 248 }} /></View>
            <View style={{ flex: 1, padding: 14 }}><T kind="head">{pick(m)}</T><T kind="small">{lang === 'zh' ? m.descZh : m.descEn}</T><T kind="small">{o.available === 0 ? t('這站沒有了', 'None left here') : o.blocked ? errorText(o.blocked, lang) : t(`還有 ${o.available} 把`, `${o.available} left`)}</T></View>
            <T kind="num" size={23} style={{ paddingRight: 16 }}>{money(o.price, lang)}</T>
          </Pressable>
        );
      })}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="alert" size={18} color={c.soft} /><T kind="small" style={{ flex: 1 }}>{t('按下去就會開鎖，請站在站點前面。', 'It unlocks as soon as you tap, so stand at the station.')}</T></View>
    </>
  );
  return <Page title={me?.active ? (s ? t(`還到${s.nameZh}`, `Return at ${s.nameEn}`) : t('還傘', 'Return')) : s ? t(`從${s.nameZh}借傘`, `Borrow at ${s.nameEn}`) : t('借傘', 'Borrow')} onClose={close}><Problem text={act.error} />{body}</Page>;
}
