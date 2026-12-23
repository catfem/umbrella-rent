import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ApiError, friendlyTime, type UmbrellaStatus } from '@ckasa/core';
import { nfcReady, readTag } from '../lib/nfc.ts';
import { adm } from '../lib/server.ts';
import { buzz, useAction, useLang, useSession } from '../lib/session.tsx';
import { Icon } from '../ui/art.tsx';
import { Btn, Card, Chips, Field, Page, Problem, T } from '../ui/kit.tsx';
import { useColors } from '../ui/theme.ts';

interface Row { id: string; label: string; modelId: string; status: UmbrellaStatus; station: string | null; slot: number | null; tags: number }
interface Late { id: string; umbrella: string; dueAt: number; user: { name: string; studentNo: string | null; className: string | null } }
const FACES = 4;

/** Registering umbrellas by holding the phone to each face of the collar, faster than typing tag numbers. */
export default function Staff() {
  const { t, lang, pick } = useLang();
  const { status, me } = useSession();
  const c = useColors();
  const [rows, setRows] = useState<Row[]>([]);
  const [late, setLate] = useState<Late[]>([]);
  const [modelId, setModelId] = useState('basic');
  const [label, setLabel] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [beacon, setBeacon] = useState('');
  const [nfc, setNfc] = useState(true);
  const [saved, setSaved] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);
  const act = useAction();
  const model = status?.models.find((m) => m.id === modelId);

  const load = useCallback(async () => {
    const [u, r] = await Promise.all([adm<{ umbrellas: Row[] }>('GET', 'umbrellas'), adm<{ rentals: Late[] }>('GET', 'rentals?filter=overdue')]);
    setRows(u.umbrellas);
    setLate(r.rentals);
  }, []);
  useEffect(() => { void act.run(load); void nfcReady().then(setNfc); }, [load]);
  const edited = useRef(false);
  useEffect(() => {
    if (edited.current) return;
    const letter = { basic: 'A', storm: 'S', finder: 'F' }[modelId] ?? 'U';
    const max = Math.max(0, ...rows.filter((u) => u.label.startsWith(letter)).map((u) => Number(u.label.slice(1)) || 0));
    setLabel(`${letter}${String(max + 1).padStart(3, '0')}`);
  }, [rows, modelId]);

  const read = () => void act.run(async () => {
    setSaved(null);
    setSeen(false);
    const tag = await readTag(t(`第 ${tags.length + 1} 面：手機貼近套環上的標籤`, `Face ${tags.length + 1}: hold the phone to the tag on the collar`));
    if (!tag?.uid) return;
    if (tags.includes(tag.uid)) { setSeen(true); buzz('bad'); return; }
    setTags([...tags, tag.uid]);
    buzz('good');
  });
  const save = () => void act.run(async () => {
    if (!tags.length) throw new ApiError('bad_request');
    await adm('POST', 'umbrellas', { label, modelId, tags, beacon: beacon || null });
    buzz('good');
    setSaved(label);
    setTags([]);
    setBeacon('');
    edited.current = false;
    await load();
  });
  if (!me || me.role === 'student') return <Page title={t('值班工具', 'Staff tools')} onClose={() => router.back()}><T>{t('你的帳號沒有權限。', "Your account doesn't have access.")}</T></Page>;
  return (
    <Page title={t('值班工具', 'Staff tools')} onClose={() => router.back()}>
      {saved && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="check" color={c.goText} /><T color={c.goText} bold>{t(`${saved} 登記好了，推進任何一格就能開始出借。`, `${saved} is registered. Push it into any slot to start lending it.`)}</T></View>}
      <Card>
        <T kind="head">{t('登記新傘', 'Register an umbrella')}</T>
        <Chips items={(status?.models ?? []).map((m) => ({ id: m.id, label: pick(m) }))} on={modelId} pick={setModelId} />
        <Field label={t('傘號', 'Label')} value={label} maxLength={12} autoCapitalize="characters" onChangeText={(x) => { edited.current = true; setLabel(x); }} />
        <T bold size={15}>{t(`標籤：已讀 ${tags.length} / ${FACES} 面`, `Tags: ${tags.length} of ${FACES} faces read`)}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>{Array.from({ length: FACES }, (_, i) => <View key={i} style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: i < tags.length ? c.goText : c.line }} />)}</View>
        {nfc ? (tags.length < FACES && <Btn icon="phone" busy={act.busy} kind={tags.length ? 'second' : 'main'} label={tags.length ? t('讀下一面', 'Read the next face') : t('讀第一面標籤', 'Read the first tag')} onPress={read} />)
          : <T kind="small">{t('這支手機不能讀 NFC，或 NFC 沒有開啟。可以改用網頁後台登記。', "This phone can't read NFC, or it's turned off. You can register umbrellas in the web console instead.")}</T>}
        {seen && <T color={c.brickText}>{t('這面讀過了，轉到下一面。', 'You have read that one. Turn to the next face.')}</T>}
        {model?.hasBeacon && <Field label={t('定位器位址（印在定位器上）', 'Beacon address (printed on it)')} value={beacon} onChangeText={setBeacon} autoCapitalize="characters" autoCorrect={false} placeholder="C4:A5:B6:10:00:01" />}
        <Problem text={act.error} />
        {tags.length > 0 && <Btn busy={act.busy} label={t('登記這把傘', 'Register this umbrella')} onPress={save} />}
      </Card>
      <Card>
        <T kind="head">{late.length ? t(`逾期 ${late.length} 把`, `${late.length} overdue`) : t('沒有人逾期', 'Nobody is late')}</T>
        {late.map((r) => <View key={r.id}><T>{r.user.name} <T kind="num">{r.user.studentNo}</T> {r.user.className}</T><T kind="small">{r.umbrella}{t('，應在 ', ', was due ')}{friendlyTime(r.dueAt, lang)}{t(' 前還', '')}</T></View>)}
      </Card>
    </Page>
  );
}
