import { useState } from 'react';
import { friendlyTime, layerOf, REPORT_KINDS, reportText, type ReportKind, type SlotState } from '@ckasa/core';
import { Icon, useLang } from '@ckasa/ui';
import { Problem, useAction, useStatus } from '../lib.tsx';
import { List } from '../List.tsx';
import { adm, useData } from './Admin.tsx';

export interface Who { name: string; className: string | null; studentNo: string | null }
export interface Report { id: string; kind: ReportKind; note: string; at: number }
export interface SlotRow { station: string; no: number; state: SlotState; disabled: boolean; modelId: string | null; since: number | null; unclaimed: boolean; last: Who | null; reports: Report[] }
interface Hang { id: number; station: string; slot: number; at: number; still: number }
interface Loan extends Who { id: string; modelId: string; status: 'active' | 'lost'; since: number; saidStation: string | null; saidAt: number | null }
interface Data { slots: SlotRow[]; unclaimed: Hang[]; loans: Loan[]; reports: (Report & { name: string | null; className: string | null })[] }

/** Nothing on an umbrella says which one it is, so this page is about slots and people. */
export function Umbrellas() {
  const { t, lang, pick } = useLang();
  const { data, error, reload } = useData<Data>('racks', 10_000);
  const { status } = useStatus();
  const act = useAction();
  const [only, setOnly] = useState<'' | 'broken' | 'free'>('');
  const [open, setOpen] = useState<string | null>(null);
  const [who, setWho] = useState<Record<number, string>>({});
  const models = status?.models ?? [];
  const model = (id: string | null) => models.find((x) => x.id === id);
  const at = (c: string) => status?.stations.find((x) => x.code === c);
  const station = (c: string) => { const s = at(c); return s ? pick(s) : c; };
  const place = (c: string, no: number) => { const l = layerOf(no, at(c)?.upper ?? 0); return `${station(c)} ${l === 'upper' ? t('上層 ', 'upper ') : l ? t('下層 ', 'lower ') : ''}${t(`${no} 號`, `slot ${no}`)}`; };
  const send = (method: 'POST' | 'PUT', path: string, body: object = {}) => act.run(async () => { await adm(method, path, body); await reload(); });
  /** Whose it could be: out at the time. Whoever told us they hung one up there comes first. */
  const could = (h: Hang) => (data?.loans ?? []).filter((l) => l.since < h.at).sort((a, b) => Number(b.saidStation === h.station) - Number(a.saidStation === h.station));
  const row = (s: SlotRow) => `${s.station}/${s.no}`;
  const hanging = (data?.slots ?? []).filter((s) => s.since !== null);
  const list = only === 'broken' ? hanging.filter((s) => s.reports.length > 0) : only === 'free' ? (data?.slots ?? []).filter((s) => s.since === null) : hanging;
  const stations = [...new Set((data?.unclaimed ?? []).map((h) => h.station))];
  const chips = [['', t('掛著的', 'Hanging'), hanging.length], ['broken', t('要修的', 'To repair'), hanging.filter((s) => s.reports.length > 0).length], ['free', t('空格', 'Free slots'), (data?.slots.length ?? 0) - hanging.length]] as const;
  return (
    <>
      <h1>{t('雨傘', 'Umbrellas')}</h1>
      <Problem text={error ?? act.error} />
      {data && data.unclaimed.length > 0 && (
        <section className="panel">
          <h2>{t(`${data.unclaimed.length} 把掛上去時沒有嗶卡`, `${data.unclaimed.length} hung up without a card`)}</h2>
          <p>{t('可能是有人忘了嗶，也可能是你們自己補上去的。認得出是誰就選名字，那筆借用會在掛上去的時間結束。', 'Someone forgot to tap, or you put it there yourselves. If you know whose it was, pick the name: their loan then ends at the time it was hung up.')}</p>
          <ul className="alerts">{data.unclaimed.map((h) => {
            const names = could(h);
            const said = names.filter((l) => l.saidStation === h.station);
            const chosen = who[h.id] ?? (said.length === 1 ? said[0]!.id : '');
            return (
              <li key={h.id}>
                <span><b>{place(h.station, h.slot)}</b><small>{friendlyTime(h.at, lang)}{t(' 掛上', ' hung up')}{!h.still && t('，後來又借走了', ', since borrowed again')}{said.length > 0 && t(`，${said.map((l) => l.name).join('、')}說是自己還的`, `, ${said.map((l) => l.name).join(', ')} said it was theirs`)}</small></span>
                <select id={`h-${h.id}`} aria-label={t('是誰還的', 'Who returned it')} value={chosen} onChange={(e) => setWho({ ...who, [h.id]: e.target.value })}>
                  <option value="">{t('是誰還的？', 'Who was it?')}</option>
                  {names.map((l) => <option key={l.id} value={l.id}>{`${l.saidStation === h.station ? '★ ' : ''}${l.className ?? ''} ${l.name}${t('，', ', ')}${friendlyTime(l.since, lang)}${t('借', '')}${l.status === 'lost' ? t('，已記遺失', ', marked lost') : ''}`}</option>)}
                </select>
                <button type="button" className="btn" disabled={act.busy || !chosen} onClick={() => send('POST', `hangs/${h.id}/match`, { rentalId: chosen })}>{t('就是這位', 'Yes, theirs')}</button>
                <button type="button" className="btn quiet" disabled={act.busy} onClick={() => send('POST', `stations/${h.station}/accept`, { id: h.id })}>{t('不是學生還的', "Not a student's")}</button>
              </li>
            );
          })}</ul>
          {stations.filter((c) => data.unclaimed.filter((h) => h.station === c).length > 2).map((c) => <button key={c} type="button" className="btn quiet" disabled={act.busy} onClick={() => send('POST', `stations/${c}/accept`)}>{t(`${station(c)}全都是我們補的`, `We filled ${station(c)} ourselves`)}</button>)}
        </section>
      )}
      {data && data.reports.length > 0 && (
        <section className="panel">
          <h2>{t('壞了，還沒掛回來', 'Broken, not back yet')}</h2>
          <ul className="rows slim">{data.reports.map((p) => <li key={p.id}><span className="grow"><b>{reportText(p.kind, lang)}</b> {[p.className, p.name].filter(Boolean).join(' ')}<small>{friendlyTime(p.at, lang)}{p.note && `${t('，', ', ')}${p.note}`}</small></span><button type="button" className="btn quiet" disabled={act.busy} onClick={() => send('POST', `reports/${p.id}/fixed`)}>{t('修好了', 'Fixed')}</button></li>)}</ul>
        </section>
      )}
      <div className="chips" role="radiogroup">{chips.map(([id, name, n]) => <button key={id} type="button" role="radio" aria-checked={only === id} onClick={() => setOnly(id)}>{name} <span className="num">{n}</span></button>)}</div>
      <List rows={data ? list.map((s) => ({ ...s, id: row(s) })) : undefined} empty={only === 'broken' ? t('沒有要修的傘。', 'Nothing to repair.') : t('沒有符合的格子。', 'No slots match.')}
        cols={[
          { head: t('哪一格', 'Slot'), main: true, cell: (s) => <b>{place(s.station, s.no)}</b> },
          { head: t('款式', 'Model'), cell: (s) => { const m = model(s.modelId); return s.since !== null && m && <><i className="dot" style={{ background: m.color }} />{pick(m)}</>; } },
          { head: t('掛上的時間', 'Since'), cell: (s) => s.since !== null && friendlyTime(s.since, lang) },
          { head: t('上次是誰還的', 'Last returned by'), cell: (s) => (s.last ? `${s.last.className ?? ''} ${s.last.name}`.trim() : s.unclaimed ? <span className="bad">{t('沒嗶卡', 'no card')}</span> : s.since !== null && t('我們補的', 'us')) },
          { head: t('狀況', 'Condition'), cell: (s) => s.reports.length > 0 ? <span className="bad"><Icon name="tool" size={16} />{s.reports.map((p) => reportText(p.kind, lang) + (p.note && `（${p.note}）`)).join(t('、', ', '))}</span> : s.disabled ? t('停用', 'Switched off') : s.state === 'fault' && <span className="bad">{t('插槽故障', 'Slot fault')}</span> },
        ]}
        acts={(s) => s.since !== null && (
          <>
            {s.reports.map((p) => <button key={p.id} type="button" className="btn" disabled={act.busy} onClick={() => send('POST', `reports/${p.id}/fixed`)}>{s.reports.length > 1 ? t(`${reportText(p.kind, lang)}：修好了`, `${reportText(p.kind, lang)}: fixed`) : t('修好了', 'Fixed')}</button>)}
            <button type="button" className="btn quiet" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>{t('更多', 'More')}</button>
          </>
        )}
        detail={(s) => open === s.id && s.since !== null && (
          <div className="more">
            <label className="inline">{t('其實是哪一款', 'It is really a')}<select id={`m-${s.id}`} value={s.modelId ?? ''} onChange={(e) => send('PUT', `stations/${s.station}/slots/${s.no}/model`, { modelId: e.target.value })}>{models.map((x) => <option key={x.id} value={x.id}>{pick(x)}</option>)}</select></label>
            <div className="chips">{REPORT_KINDS.map((k) => <button key={k} type="button" disabled={act.busy} onClick={() => act.run(async () => { await adm('POST', `stations/${s.station}/slots/${s.no}/report`, { kind: k }); setOpen(null); await reload(); })}>{reportText(k, lang)}</button>)}</div>
            <p className="fine">{t('回報之後，這格就不會再借出，修好再按「修好了」。要拿下來修，到「站點」開鎖。', 'Once reported, this slot stops lending until you press Fixed. To take the umbrella out, unlock the slot under Stations.')}</p>
          </div>
        )} />
    </>
  );
}
