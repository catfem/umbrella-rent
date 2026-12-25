import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { duration, friendlyTime, money, REPORT_KINDS, reportText, type LedgerLine, type Me, type RentalView } from '@ckasa/core';
import { forgetPush } from '../../lib/notify.ts';
import { api, BUILT_IN } from '../../lib/server.ts';
import { buzz, useAction, useLang, useNow, useSession } from '../../lib/session.tsx';
import { Icon, Umbrella } from '../../ui/art.tsx';
import { Btn, Card, Chips, Confirm, Field, Problem, T } from '../../ui/kit.tsx';
import { StudentNo } from '../../ui/StudentNo.tsx';
import { brand, useColors } from '../../ui/theme.ts';

const LEDGER: Record<LedgerLine['kind'], [string, string]> = {
  loan: ['租金', 'Loan'], late: ['逾期費', 'Late fee'], replacement: ['遺失賠償', 'Replacement'], refund: ['退費', 'Refund'], payment: ['繳費', 'Payment'], adjust: ['調整', 'Adjustment'],
};

function Active({ r }: { r: RentalView }) {
  const { t, lang, pick } = useLang();
  const { status, setMe } = useSession();
  const now = useNow();
  const act = useAction();
  const [step, setStep] = useState<'idle' | 'ask' | 'forgot'>('idle');
  const [sent, setSent] = useState(false);
  const m = status?.models.find((x) => x.id === r.modelId);
  const free = (status?.stations ?? []).filter((s) => s.free > 0);
  const on = '#eef4f3';
  return (
    <View style={{ flexDirection: 'row', gap: 16, padding: 20, borderRadius: 22, backgroundColor: r.overdue ? '#6e261b' : brand.deep }}>
      {m && <Umbrella color={m.color} storm={m.long} style={{ width: 64, height: 240 }} />}
      <View style={{ flex: 1, gap: 12 }}>
        <T kind="title" size={27} color="#fff">{r.overdue ? t('這把傘逾期了', 'This umbrella is overdue') : t(`${friendlyTime(r.dueAt, lang, now)} 前還`, `Due ${friendlyTime(r.dueAt, lang, now)}`)}</T>
        <T color={on}>{m && pick(m)}{t(`，借了${now - r.startedAt < 60_000 ? '' : ' '}${duration(now - r.startedAt, lang)}`, `, out for ${duration(now - r.startedAt, lang)}`)}</T>
        {r.overdue && m && <T color={on} bold>{t(`原本 ${friendlyTime(r.dueAt, lang, now)} 前要還。每個上課日加 ${money(m.lateFeePerDay, lang)}。`, `It was due ${friendlyTime(r.dueAt, lang, now)}. Each school day adds ${money(m.lateFeePerDay, lang)}.`)}</T>}
        <T color={on}>{t('掛進空格，再嗶學生證就還好了。沒帶卡，就掃站點螢幕。\n', 'Hang it in a free slot, then tap your card. No card? Scan the station screen.\n')}{free.map((s) => t(`${s.nameZh}（${s.free} 格）`, `${s.nameEn} (${s.free})`)).join(t('、', ', '))}</T>
        <Problem text={act.error} />
        {r.claimed && <T color="#8ff0c0" bold>{t('收到，學務處確認後就結清，不會多算你的錢。', "Got it. Once the office has checked, the loan ends when you hung it up, and you won't pay for the wait.")}</T>}
        {sent && <T color="#8ff0c0" bold>{t('收到，還回來後我們會修。', "Got it. We'll fix it once it's back.")}</T>}
        {step === 'ask' && <Chips items={REPORT_KINDS.map((id) => ({ id, label: reportText(id, lang) }))} on={null} disabled={act.busy} pick={(k) => void act.run(async () => { await api.report(r.id, k, ''); setSent(true); setStep('idle'); })} />}
        {step === 'forgot' && <><T color={on}>{t('你掛在哪一站？', 'Which station did you hang it up at?')}</T><Chips items={(status?.stations ?? []).map((s) => ({ id: s.code, label: pick(s) }))} on={null} disabled={act.busy} pick={(code) => void act.run(async () => { setMe((await api.forgot(r.id, code)).me); setStep('idle'); })} /></>}
        {!r.claimed && step !== 'forgot' && <Btn kind="onDeep" label={t('我還了，忘了嗶卡', 'I returned it but forgot to tap')} onPress={() => setStep('forgot')} />}
        {!sent && step !== 'ask' && <Btn kind="onDeep" label={t('傘壞了', "It's broken")} onPress={() => setStep('ask')} />}
        {m && <Confirm onDeep busy={act.busy} label={t('傘不見了', "It's lost")} sure={t(`會收遺失賠償 ${money(m.replacementCost, lang)}。之後找到、還回任何一站，就全額退還。`, `You'll be charged ${money(m.replacementCost, lang)}. If it turns up and goes back to any station, you get it all back.`)} onYes={() => void act.run(async () => setMe((await api.lost(r.id)).me))} />}
      </View>
    </View>
  );
}

function Pin() {
  const { t } = useLang();
  const { me, setMe } = useSession();
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const act = useAction();
  const has = me!.hasPin;
  return (
    <Card>
      <T kind="head">{t('密碼', 'PIN')}</T>
      <T>{!me!.studentNo ? t('先填學號才能設定。', 'Add your student number first.') : has ? t('已設定。忘記帶學生證時，在站點輸入學號和密碼。', 'Set. Forgot your card? Type your number and PIN at the station.') : t('設定後，沒帶學生證也能借。', 'Set one to borrow without your card.')}</T>
      {open ? (
        <>
          <Field label={t('6 位數字', '6 digits')} value={pin} onChangeText={setPin} secureTextEntry keyboardType="number-pad" maxLength={6} autoFocus textContentType="newPassword" />
          <Problem text={act.error} />
          <Btn busy={act.busy} disabled={pin.length !== 6} label={t('存起來', 'Save')} onPress={() => void act.run(async () => { setMe((await api.setPin(pin)).me); setOpen(false); setPin(''); buzz('good'); })} />
          <Btn kind="quiet" label={t('取消', 'Cancel')} onPress={() => { setOpen(false); setPin(''); act.setCode(null); }} />
        </>
      ) : me!.studentNo && <Btn kind="quiet" label={has ? t('換密碼', 'Change PIN') : t('設定密碼', 'Set a PIN')} onPress={() => setOpen(true)} />}
    </Card>
  );
}

/** The card they carry, as they know it */
function StudentCard({ me }: { me: Me }) {
  const { t } = useLang();
  const linked = me.cards.length > 0;
  return (
    <View style={{ aspectRatio: 1.586, width: '100%', maxWidth: 380, padding: 20, borderRadius: 16, overflow: 'hidden', backgroundColor: linked ? '#fff' : '#f8f2e4', justifyContent: 'space-between', borderWidth: 1, borderColor: '#17262b22' }}>
      <View style={{ position: 'absolute', right: -215, top: -74, width: 420, height: 240, transform: [{ rotate: '35deg' }], backgroundColor: linked ? '#cfe3e4' : '#e2d2b0' }} />
      <T kind="small" color="#3f5358">{t('數位學生證', 'Student card')}</T>
      <View>
        <T kind="title" size={30} color="#17262b">{me.name}</T>
        <T color="#17262b">{me.studentNo && <T kind="num" color="#17262b">{me.studentNo}  </T>}{me.className && t(`${me.className} 班 ${me.seat ?? ''} 號`, `Class ${me.className}, no. ${me.seat ?? ''}`)}</T>
        <T bold color={linked ? '#0c6b48' : '#6b4600'} style={{ marginTop: 6 }}>{linked ? t('嗶一下就能借', 'Just tap to borrow') : t('還沒綁定', 'Not linked yet')}</T>
      </View>
    </View>
  );
}

function Line({ color, title, sub, right }: { color: string; title: React.ReactNode; sub: string; right: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.line, alignItems: 'baseline' }}>
      <View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: color }} />
      <View style={{ flex: 1 }}><T>{title}</T><T kind="small">{sub}</T></View>
      <T kind="num">{right}</T>
    </View>
  );
}

export default function Mine() {
  const { t, lang, setLang, pick } = useLang();
  const { me, setMe, status, signOut, server } = useSession();
  const c = useColors();
  const act = useAction();
  const [hist, setHist] = useState<{ rentals: RentalView[]; ledger: LedgerLine[] } | null>(null);
  const id = me?.id;
  const active = me?.active?.id;
  useEffect(() => {
    setHist(null);
    if (id) api.history().then(setHist).catch(() => {});
  }, [id, active]);
  const nameOf = (code: string | null) => { const s = status?.stations.find((x) => x.code === code); return s ? pick(s) : code === 'OFFICE' ? t('學務處', 'Office') : code ?? ''; };
  const options = (
    <Card>
      <T kind="head">{t('設定', 'Settings')}</T>
      <Chips items={[{ id: 'zh', label: '中文' }, { id: 'en', label: 'English' }]} on={lang} pick={setLang} />
      {!BUILT_IN && <><T kind="small">{server}</T><Btn kind="quiet" label={t('換伺服器', 'Change server')} onPress={() => router.push('/server')} /></>}
      <Btn kind="quiet" label={t('我們怎麼處理你的資料', 'How we handle your data')} onPress={() => void openBrowserAsync(`${server}/privacy`)} />
    </Card>
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {!me ? (
          <>
            <T kind="title">{t('登入就能借傘', 'Sign in to borrow')}</T>
            <T>{t('用學校帳號登入，再到站點嗶學生證或掃描 QR code。基本款免費。', 'Use your school account, then tap your card or scan the code at a station. Basic umbrellas are free.')}</T>
            <Btn label={t('登入', 'Sign in')} onPress={() => router.push('/login')} />
          </>
        ) : (
          <>
            {me.active ? <Active r={me.active} /> : (
              <View style={{ padding: 22, borderRadius: 22, backgroundColor: brand.deep, gap: 12 }}>
                <T kind="title" size={27} color="#fff">{t(`${me.name}，現在沒有借傘`, `Hi ${me.name}. No umbrella out.`)}</T>
                <T color="#eef4f3">{t('在站點嗶學生證就能借，或用手機掃描。', 'Tap your student card at a station, or scan with your phone.')}</T>
                <Btn icon="qr" label={t('掃描借傘', 'Scan to borrow')} onPress={() => router.navigate('/scan')} />
              </View>
            )}
            {me.needsStudentNo && <StudentNo />}
            {me.owes > 0 && <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: 14, backgroundColor: c.amberBg }}><Icon name="alert" color={c.amber} /><T color={c.amber} style={{ flex: 1 }}>{t(`未繳 ${money(me.owes, lang)}，請到學務處繳。`, `You owe ${money(me.owes, lang)}. Pay at the Student Affairs Office.`)}</T></View>}
            {me.role !== 'student' && <Btn kind="second" icon="tool" label={t('值班工具', 'Staff tools')} onPress={() => router.push('/staff')} />}
            <StudentCard me={me} />
            {me.cards.length > 0
              ? <Confirm busy={act.busy} label={t('卡片掉了，解除綁定', 'Lost it? Unlink')} sure={t('解除後，這張卡就不能借傘了。', "This card won't borrow any more.")} onYes={() => void act.run(async () => setMe((await api.unlinkCards()).me))} />
              : <T>{t('第一次在站點嗶卡時，掃描螢幕上的 QR code 就會綁好。', 'Tap it at a station and scan the QR code that appears. You only do this once.')}</T>}
            <Pin />
            <Card>
              <T kind="head">{t('拿不到上層？', "Can't reach the upper layer?")}</T>
              <Chips items={[{ id: 'any', label: t('都可以', 'Any slot') }, { id: 'low', label: t('一律給我下層', 'Always the lower layer') }]} on={me.low ? 'low' : 'any'} disabled={act.busy} pick={(v) => void act.run(async () => setMe((await api.setLow(v === 'low')).me))} />
            </Card>
            <Card>
              <T kind="head">{t('帳號', 'Account')}</T>
              {me.email && <T>{me.email}</T>}
              <Problem text={act.error} />
              <Btn kind="quiet" busy={act.busy} label={t('登出', 'Sign out')} onPress={() => void act.run(async () => { await forgetPush(); await signOut(); })} />
              {me.role === 'student' && <Confirm busy={act.busy} label={t('刪除帳號', 'Delete my account')} sure={t('姓名、學號、學生證綁定和密碼會立刻刪除，不能復原。', 'Your name, number, card link and PIN are deleted at once. This cannot be undone.')} onYes={() => void act.run(async () => { await api.erase(); await signOut(); })} />}
            </Card>
          </>
        )}
        {options}
        {me && hist && (
          <View>
            <T kind="head">{t('借傘紀錄', 'Past loans')}</T>
            {hist.rentals.length === 0 && <T kind="small">{t('還沒有紀錄。', 'Nothing yet.')}</T>}
            {hist.rentals.map((r) => <Line key={r.id} color={status?.models.find((m) => m.id === r.modelId)?.color ?? c.line} title={<>{nameOf(r.fromStation)}{r.toStation ? ` → ${nameOf(r.toStation)}` : ''}</>} sub={`${friendlyTime(r.startedAt, lang)}${t('，', ', ')}${r.returnedAt ? duration(r.returnedAt - r.startedAt, lang) : r.status === 'lost' ? t('遺失', 'lost') : t('使用中', 'out now')}`} right={money(r.price + r.lateFee, lang)} />)}
          </View>
        )}
        {me && hist && hist.ledger.length > 0 && (
          <View>
            <T kind="head">{t('費用', 'Money')}</T>
            {hist.ledger.map((l) => <Line key={l.id} color="transparent" title={LEDGER[l.kind][lang === 'zh' ? 0 : 1]} sub={`${friendlyTime(l.at, lang)}${l.note ? `, ${l.note}` : ''}`} right={`${l.amount < 0 ? '−' : ''}NT$${Math.abs(l.amount)}`} />)}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
