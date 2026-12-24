import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { friendlyTime, layerOf } from '@ckasa/core';
import { adm } from '../lib/server.ts';
import { buzz, useAction, useLang, useSession } from '../lib/session.tsx';
import { Btn, Card, Chips, Page, Problem, T } from '../ui/kit.tsx';

interface Who { name: string; className: string | null; studentNo: string | null }
interface Hang { id: number; station: string; slot: number; at: number }
interface Loan extends Who { id: string; since: number; saidStation: string | null }
interface Late { id: string; modelId: string; dueAt: number; user: Who }

/** What staff do while standing at a station: say whose umbrella it was, and see who is late. */
export default function Staff() {
  const { t, lang, pick } = useLang();
  const { status, me } = useSession();
  const [hangs, setHangs] = useState<Hang[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [late, setLate] = useState<Late[]>([]);
  const [who, setWho] = useState<Record<number, string>>({});
  const [all, setAll] = useState<number | null>(null);
  const act = useAction();

  const load = useCallback(async () => {
    const [r, o] = await Promise.all([adm<{ unclaimed: Hang[]; loans: Loan[] }>('GET', 'racks'), adm<{ rentals: Late[] }>('GET', 'rentals?filter=overdue')]);
    setHangs(r.unclaimed);
    setLoans(r.loans);
    setLate(o.rentals);
  }, []);
  useEffect(() => { void act.run(load); }, [load]);
  const send = (path: string, body: object) => void act.run(async () => { await adm('POST', path, body); buzz('good'); await load(); });
  const place = (h: Hang) => {
    const s = status?.stations.find((x) => x.code === h.station);
    const layer = layerOf(h.slot, s?.upper ?? 0);
    return `${s ? pick(s) : h.station} ${layer === 'upper' ? t('上層 ', 'upper ') : layer ? t('下層 ', 'lower ') : ''}${t(`${h.slot} 號`, `slot ${h.slot}`)}`;
  };
  const model = (id: string) => { const m = status?.models.find((x) => x.id === id); return m ? pick(m) : id; };

  if (!me || me.role === 'student') return <Page title={t('值班工具', 'Staff tools')} onClose={() => router.back()}><T>{t('你的帳號沒有權限。', "Your account doesn't have access.")}</T></Page>;
  return (
    <Page title={t('值班工具', 'Staff tools')} onClose={() => router.back()}>
      <Problem text={act.error} />
      <Card>
        <T kind="head">{hangs.length ? t(`${hangs.length} 把沒嗶卡`, `${hangs.length} hung up without a card`) : t('每一把都知道是誰還的', 'Every return has a name')}</T>
        {hangs.length > 0 && <T kind="small">{t('選出是誰還的，那筆借用會在掛上去的時間結束。', 'Pick whose it was. Their loan then ends at the time it was hung up.')}</T>}
        {hangs.map((h) => {
          const could = loans.filter((l) => l.since < h.at).sort((a, b) => Number(b.saidStation === h.station) - Number(a.saidStation === h.station));
          const shown = all === h.id ? could : could.slice(0, 4);
          return (
            <View key={h.id} style={{ gap: 10, paddingVertical: 10 }}>
              <T bold>{place(h)}{t('，', ', ')}{friendlyTime(h.at, lang)}</T>
              <Chips items={shown.map((l) => ({ id: l.id, label: `${l.saidStation === h.station ? '★ ' : ''}${l.className ?? ''} ${l.name}`.trim() }))} on={who[h.id] ?? null} disabled={act.busy} pick={(id) => setWho({ ...who, [h.id]: id })} />
              {could.length > shown.length && <Btn kind="quiet" label={t(`還有 ${could.length - shown.length} 位`, `${could.length - shown.length} more`)} onPress={() => setAll(h.id)} />}
              {who[h.id] && <Btn busy={act.busy} label={t('就是這位', 'Yes, theirs')} onPress={() => send(`hangs/${h.id}/match`, { rentalId: who[h.id] })} />}
              <Btn kind="quiet" label={t('不是學生還的', "Not a student's")} onPress={() => send(`stations/${h.station}/accept`, { id: h.id })} />
            </View>
          );
        })}
      </Card>
      <Card>
        <T kind="head">{late.length ? t(`逾期 ${late.length} 把`, `${late.length} overdue`) : t('沒有人逾期', 'Nobody is late')}</T>
        {late.map((r) => <View key={r.id}><T>{r.user.name} <T kind="num">{r.user.studentNo}</T> {r.user.className}</T><T kind="small">{model(r.modelId)}{t('，應在 ', ', was due ')}{friendlyTime(r.dueAt, lang)}{t(' 前還', '')}</T></View>)}
      </Card>
    </Page>
  );
}
