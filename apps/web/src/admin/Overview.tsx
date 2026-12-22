import { useState } from 'react';
import { friendlyTime, money, type StationView, type UmbrellaModel } from '@ckasa/core';
import { Icon, Rack, useLang } from '@ckasa/ui';
import { A, Problem, useAction, useStatus } from '../lib.tsx';
import { adm, useData } from './Admin.tsx';

interface Day { day: string; total: number; [model: string]: number | string }
interface Data {
  stations: (StationView & { linked: boolean })[];
  out: number; overdue: number; openReports: number; owed: number;
  fleet: Record<string, number>;
  loansPerDay: Day[];
  byHour: number[];
  alerts: { id: number; kind: string; station: string | null; detail: string; at: number; umbrella: string | null }[];
}

const ALERTS: Record<string, [string, string]> = {
  forced_removal: ['傘被強行拉走', 'Umbrella pulled out by force'],
  missing: ['傘不見了', 'Umbrella missing'],
  slot_fault: ['插槽故障', 'Slot fault'],
  station_offline: ['站點離線', 'Station offline'],
  unknown_tag: ['有沒登記過的傘', 'Unregistered umbrella'],
  damage: ['傘壞了', 'Damaged umbrella'],
  beacon_seen: ['找到遺失傘的訊號', 'Lost umbrella heard nearby'],
  station_full: ['站點滿了，還不進來', 'Station is full'],
  station_low: ['站點沒傘了', 'Station is empty'],
};
const FAULTS: Record<string, [string, string]> = { no_reply: ['沒有回應', 'not answering'], jammed: ['卡榫卡住', 'hook is stuck'], reader: ['感應器異常', 'reader fault'], no_tag: ['讀不到標籤', "can't read the tag"], not_latched: ['沒有扣緊', 'not latched'] };

const nice = (max: number) => { for (const s of [4, 8, 12, 20, 40, 60, 80, 120, 200, 400, 800, 2000]) if (max <= s) return s; return Math.ceil(max / 1000) * 1000; };

interface Bar { key: string; label: string; tip: string; parts: { cls: string; name: string; value: number }[]; total: number }

/** Columns in plain HTML: each one is a button-sized target with its own readout. */
function Columns({ bars, every, caption }: { bars: Bar[]; every: number; caption: string }) {
  const [on, setOn] = useState<number | null>(null);
  const top = nice(Math.max(1, ...bars.map((b) => b.total)));
  const peak = bars.reduce((a, b, i) => (b.total > bars[a]!.total ? i : a), 0);
  return (
    <figure className="columns" aria-label={caption}>
      <div className="plot" onPointerLeave={() => setOn(null)}>
        {[1, 0.5, 0].map((f) => <span className="grid" key={f} style={{ bottom: `${f * 100}%` }}><i className="num">{top * f}</i></span>)}
        {bars.map((b, i) => (
          <div key={b.key} className={`col${on === i ? ' on' : ''}`} tabIndex={0} aria-label={`${b.tip}: ${b.total}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
            <span className="bar" style={{ height: `${(b.total / top) * 100}%` }}>
              {i === peak && b.total > 0 && <b className="num">{b.total}</b>}
              {b.parts.filter((p) => p.value > 0).map((p) => <i key={p.cls} className={p.cls} style={{ flexGrow: p.value }} />)}
            </span>
            {on === i && (
              <span className={`tip${i > bars.length * 0.6 ? ' left' : ''}`}><span><strong className="num">{b.total}</strong> {b.tip}</span>
                {b.parts.length > 1 && b.parts.map((p) => <span key={p.cls}><i className={p.cls} /><b className="num">{p.value}</b> {p.name}</span>)}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="axis" aria-hidden="true">{bars.map((b, i) => <span key={b.key}>{(bars.length - 1 - i) % every === 0 ? b.label : ''}</span>)}</div>
    </figure>
  );
}

export function Overview() {
  const { t, lang, pick } = useLang();
  const { data, error, reload } = useData<Data>('overview', 15_000);
  const { status } = useStatus();
  const act = useAction();
  if (!data) return <><h1>{t('總覽', 'Overview')}</h1><Problem text={error} /></>;
  const models: UmbrellaModel[] = status?.models ?? [];
  const named = models.slice(0, 3);
  const nameOf = (code: string | null) => { const s = data.stations.find((x) => x.code === code); return s ? pick(s) : code; };
  const dayParts = (d: Day) => {
    const parts = named.map((m, i) => ({ cls: `c${i + 1}`, name: pick(m), value: Number(d[m.id] ?? 0) }));
    const rest = d.total - parts.reduce((a, p) => a + p.value, 0);
    return models.length > 3 || rest > 0 ? [...parts, { cls: 'c0', name: t('其他', 'Other'), value: rest }] : parts;
  };
  const days: Bar[] = data.loansPerDay.map((d) => ({ key: d.day, label: `${Number(d.day.slice(5, 7))}/${Number(d.day.slice(8))}`, tip: t(`次，${Number(d.day.slice(5, 7))}/${Number(d.day.slice(8))}`, `on ${Number(d.day.slice(5, 7))}/${Number(d.day.slice(8))}`), parts: dayParts(d), total: d.total }));
  const hours: Bar[] = data.byHour.map((n, h) => ({ key: String(h), label: String(h), tip: t(`次，${h}:00 到 ${h + 1}:00`, `from ${h}:00 to ${h + 1}:00`), parts: [{ cls: 'c3', name: '', value: n }], total: n })).slice(6, 21);
  const explain = (a: Data['alerts'][number]) => {
    const [, slot, code] = /^slot (\d+)(?:: (.*))?$/.exec(a.detail) ?? [];
    return [a.umbrella, nameOf(a.station), slot && t(`${slot} 號`, `slot ${slot}`), code && (FAULTS[code]?.[lang === 'zh' ? 0 : 1] ?? code)].filter(Boolean).join(t('，', ', '));
  };
  const offline = data.stations.filter((s) => !s.linked);
  return (
    <>
      <h1>{data.alerts.length ? t(`有 ${data.alerts.length} 件事要處理`, `${data.alerts.length} ${data.alerts.length === 1 ? 'thing needs' : 'things need'} you`) : offline.length ? t(`${offline.map((s) => s.nameZh).join('、')}離線`, `${offline.map((s) => s.nameEn).join(', ')} ${offline.length === 1 ? 'is' : 'are'} offline`) : t('一切正常', 'All is well')}</h1>
      <Problem text={error ?? act.error} />
      {data.alerts.length > 0 && (
        <ul className="alerts">{data.alerts.map((a) => (
          <li key={a.id}><Icon name="alert" /><span><b>{(ALERTS[a.kind] ?? [a.kind, a.kind])[lang === 'zh' ? 0 : 1]}</b><small>{explain(a)}{t('，', ', ')}{friendlyTime(a.at, lang)}</small></span>
            <button type="button" className="btn quiet" disabled={act.busy} onClick={() => act.run(async () => { await adm('POST', `alerts/${a.id}/clear`, {}); await reload(); })}>{t('處理好了', 'Done')}</button></li>
        ))}</ul>
      )}
      <dl className="tiles">
        <div><dt>{t('外借中', 'Out now')}</dt><dd className="num">{data.out}</dd></div>
        <div><dt>{t('逾期', 'Overdue')}</dt><dd className="num">{data.overdue}</dd>{data.overdue > 0 && <A href="/admin/loans?f=overdue">{t('看是誰', 'See who')}</A>}</div>
        <div><dt>{t('待修', 'To repair')}</dt><dd className="num">{data.openReports}</dd>{data.openReports > 0 && <A href="/admin/umbrellas">{t('看是哪些', 'See which')}</A>}</div>
        <div><dt>{t('未繳總額', 'Unpaid')}</dt><dd className="num">{data.owed === 0 ? 'NT$0' : money(data.owed, lang)}</dd>{data.owed > 0 && <A href="/admin/students?owing=1">{t('看名單', 'See the list')}</A>}</div>
      </dl>
      <section className="racks">{data.stations.map((s) => (
        <div key={s.code}>
          <h2>{pick(s)}<small className={s.linked ? '' : 'off'}>{s.linked ? t(`${s.available} 把可借，${s.free} 格可還`, `${s.available} to borrow, ${s.free} free`) : t('離線', 'offline')}</small></h2>
          <Rack slots={s.slots} models={models} />
        </div>
      ))}</section>
      <section className="charts">
        <div>
          <h2>{t('每天借出次數，近兩週', 'Loans per day, last two weeks')}</h2>
          <p className="legend">{(days[0]?.parts ?? []).map((p) => <span key={p.cls}><i className={p.cls} />{p.name}</span>)}</p>
          <Columns bars={days} every={3} caption={t('每天借出次數', 'Loans per day')} />
        </div>
        <div>
          <h2>{t('幾點最多人借，近兩週合計', 'Busiest hours, two weeks together')}</h2>
          <Columns bars={hours} every={2} caption={t('各時段借出次數', 'Loans by hour')} />
        </div>
      </section>
      <details>
        <summary>{t('用表格看', 'Show as a table')}</summary>
        <div className="scroll"><table><thead><tr><th>{t('日期', 'Date')}</th>{(days[0]?.parts ?? []).map((p) => <th key={p.cls}>{p.name}</th>)}<th>{t('合計', 'Total')}</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.key}><td className="num">{d.label}</td>{d.parts.map((p) => <td key={p.cls} className="num">{p.value}</td>)}<td className="num">{d.total}</td></tr>)}</tbody></table></div>
      </details>
    </>
  );
}
