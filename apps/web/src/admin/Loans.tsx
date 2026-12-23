import { useState } from 'react';
import { duration, friendlyTime, money, type RentalView } from '@ckasa/core';
import { Icon, useLang } from '@ckasa/ui';
import { Confirm, nav, Problem, useAction, useNow, useStatus } from '../lib.tsx';
import { List } from '../List.tsx';
import { adm, useData } from './Admin.tsx';

type Row = RentalView & { user: { id: string; name: string; studentNo: string | null; className: string | null }; seen: { station: string; at: number } | null };
const FILTERS = [['out', '外借中', 'Out now'], ['overdue', '逾期', 'Overdue'], ['all', '全部', 'All']] as const;

export function Loans() {
  const { t, lang, pick } = useLang();
  const now = useNow();
  const [filter, setFilter] = useState(() => nav.query().get('f') ?? 'out');
  const { data, error, reload } = useData<{ rentals: Row[] }>(`rentals?filter=${filter}`, 20_000);
  const { status } = useStatus();
  const act = useAction();
  const station = (c: string | null) => { const s = status?.stations.find((x) => x.code === c); return s ? pick(s) : c === 'OFFICE' ? t('學務處', 'Office') : c; };
  const model = (r: Row) => status?.models.find((x) => x.id === r.modelId);
  const send = (path: string) => act.run(async () => { await adm('POST', path, {}); await reload(); });
  return (
    <>
      <div className="bar"><h1>{t('借還紀錄', 'Loans')}</h1><a className="btn quiet" href="/api/admin/rentals.csv" download>{t('下載 CSV', 'Download CSV')}</a></div>
      <div className="chips" role="radiogroup">{FILTERS.map(([id, zh, en]) => <button key={id} type="button" role="radio" aria-checked={filter === id} onClick={() => setFilter(id)}>{t(zh, en)}</button>)}</div>
      <Problem text={error ?? act.error} />
      <List rows={data?.rentals} late={(r) => r.overdue} empty={filter === 'overdue' ? t('沒有人逾期。', 'Nobody is late.') : t('目前沒有傘在外面。', 'No umbrellas are out.')}
        cols={[
          { head: t('學生', 'Student'), main: true, cell: (r) => <><b>{r.user.name}</b> {r.user.className}</> },
          { head: t('學號', 'Number'), num: true, cell: (r) => r.user.studentNo },
          { head: t('傘', 'Umbrella'), cell: (r) => <><i className="dot" style={{ background: model(r)?.color }} /><b className="num">{r.umbrella}</b></> },
          { head: t('借出', 'Borrowed'), cell: (r) => `${station(r.fromStation)}${t('，', ', ')}${friendlyTime(r.startedAt, lang, now)}` },
          {
            head: t('狀況', 'Status'), cell: (r) => (
              <>
                {r.status === 'active' ? r.overdue ? <span className="bad"><Icon name="alert" size={16} />{t(`逾期 ${duration(now - r.dueAt, lang)}`, `${duration(now - r.dueAt, lang)} late`)}</span> : t(`${friendlyTime(r.dueAt, lang, now)} 到期`, `due ${friendlyTime(r.dueAt, lang, now)}`)
                  : r.status === 'lost' ? <span className="bad">{t('遺失', 'Lost')}</span>
                  : r.returnedAt && t(`還到${station(r.toStation)}，借了 ${duration(r.returnedAt - r.startedAt, lang)}`, `back at ${station(r.toStation)} after ${duration(r.returnedAt - r.startedAt, lang)}`)}
                {r.seen && <small><Icon name="signal" size={16} />{t(`最後在${station(r.seen.station)}附近，${friendlyTime(r.seen.at, lang, now)}`, `Last heard near ${station(r.seen.station)}, ${friendlyTime(r.seen.at, lang, now)}`)}</small>}
              </>
            ),
          },
          { head: t('費用', 'Fees'), sum: true, cell: (r) => r.price + r.lateFee > 0 && money(r.price + r.lateFee, lang) },
        ]}
        acts={filter === 'all' ? undefined : (r) => (
          <>
            <Confirm busy={act.busy} label={t('已收到傘', 'Got it back')} sure={t('傘已經交到學務處？借用現在結束，逾期費照算。', 'Is the umbrella here in the office? The loan ends now, and any late fee applies.')} onYes={() => send(`rentals/${r.id}/return`)} />
            <Confirm busy={act.busy} label={t('記為遺失', 'Mark lost')} sure={t(`會向${r.user.name}收 ${money(model(r)?.replacementCost ?? 0, lang)}。`, `${r.user.name} will be charged ${money(model(r)?.replacementCost ?? 0, lang)}.`)} onYes={() => send(`rentals/${r.id}/lost`)} />
          </>
        )} />
    </>
  );
}
