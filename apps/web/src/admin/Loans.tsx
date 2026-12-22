import { useState } from 'react';
import { duration, friendlyTime, money, type RentalView } from '@ckasa/core';
import { Icon, useLang } from '@ckasa/ui';
import { Confirm, Problem, useAction, useNow, useStatus } from '../lib.tsx';
import { adm, useData } from './Admin.tsx';

type Row = RentalView & { user: { id: string; name: string; studentNo: string | null; className: string | null }; seen: { station: string; at: number } | null };
const FILTERS = [['out', '外借中', 'Out now'], ['overdue', '逾期', 'Overdue'], ['all', '全部', 'All']] as const;

export function Loans() {
  const { t, lang, pick } = useLang();
  const now = useNow();
  const [filter, setFilter] = useState(() => new URLSearchParams(location.search).get('f') ?? 'out');
  const { data, error, reload } = useData<{ rentals: Row[] }>(`rentals?filter=${filter}`, 20_000);
  const { status } = useStatus();
  const act = useAction();
  const station = (c: string | null) => { const s = status?.stations.find((x) => x.code === c); return s ? pick(s) : c === 'OFFICE' ? t('學務處', 'Office') : c; };
  const send = (path: string) => act.run(async () => { await adm('POST', path, {}); await reload(); });
  return (
    <>
      <div className="bar"><h1>{t('借還紀錄', 'Loans')}</h1><a className="btn quiet" href="/api/admin/rentals.csv" download>{t('下載 CSV', 'Download CSV')}</a></div>
      <div className="chips" role="radiogroup">{FILTERS.map(([id, zh, en]) => <button key={id} type="button" role="radio" aria-checked={filter === id} onClick={() => setFilter(id)}>{t(zh, en)}</button>)}</div>
      <Problem text={error ?? act.error} />
      {data && data.rentals.length === 0 && <p className="empty">{filter === 'overdue' ? t('沒有人逾期。', 'Nobody is late.') : t('目前沒有傘在外面。', 'No umbrellas are out.')}</p>}
      <ul className="rows">{data?.rentals.map((r) => {
        const m = status?.models.find((x) => x.id === r.modelId);
        return (
          <li key={r.id} className={r.overdue ? 'late' : ''}>
            <i className="dot" style={{ background: m?.color }} />
            <div className="grow">
              <b>{r.user.name}</b> <span className="num">{r.user.studentNo}</span> {r.user.className}
              <small><b className="num">{r.umbrella}</b> {station(r.fromStation)}{r.toStation && ` → ${station(r.toStation)}`}{t('，', ', ')}{friendlyTime(r.startedAt, lang, now)}
                {r.status === 'returned' && r.returnedAt && t(`，借了 ${duration(r.returnedAt - r.startedAt, lang)}`, `, for ${duration(r.returnedAt - r.startedAt, lang)}`)}
                {r.status === 'lost' && t('，遺失', ', lost')}{r.price + r.lateFee > 0 && `, ${money(r.price + r.lateFee, lang)}`}</small>
              {r.status === 'active' && <small className={r.overdue ? 'bad' : ''}>{r.overdue && <Icon name="alert" size={16} />}{r.overdue ? t(`逾期 ${duration(now - r.dueAt, lang)}`, `${duration(now - r.dueAt, lang)} late`) : t(`${friendlyTime(r.dueAt, lang, now)} 到期`, `due ${friendlyTime(r.dueAt, lang, now)}`)}</small>}
              {r.seen && <small><Icon name="signal" size={16} />{t(`最後在${station(r.seen.station)}附近，${friendlyTime(r.seen.at, lang, now)}`, `Last heard near ${station(r.seen.station)}, ${friendlyTime(r.seen.at, lang, now)}`)}</small>}
            </div>
            {r.status === 'active' && (
              <div className="acts">
                <Confirm busy={act.busy} label={t('已收到傘', 'Got it back')} sure={t('傘已經交到學務處？借用會立刻結束，不加逾期費。', 'Is the umbrella here in the office? The loan ends now, with no late fee.')} onYes={() => send(`rentals/${r.id}/return`)} />
                <Confirm busy={act.busy} label={t('記為遺失', 'Mark lost')} sure={t(`會向${r.user.name}收 ${money(m?.replacementCost ?? 0, lang)}。`, `${r.user.name} will be charged ${money(m?.replacementCost ?? 0, lang)}.`)} onYes={() => send(`rentals/${r.id}/lost`)} />
              </div>
            )}
          </li>
        );
      })}</ul>
    </>
  );
}
