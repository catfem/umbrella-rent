import { useState } from 'react';
import { friendlyTime, reportText, type ReportKind, type UmbrellaStatus } from '@ckasa/core';
import { Icon, useLang } from '@ckasa/ui';
import { Confirm, Problem, useAction, useStatus } from '../lib.tsx';
import { List } from '../List.tsx';
import { adm, useData } from './Admin.tsx';

interface Row { id: string; label: string; modelId: string; status: UmbrellaStatus; station: string | null; slot: number | null; loans: number; beacon: string | null; note: string; seenStation: string | null; seenAt: number | null; tags: number; reports: string | null }
interface Data { umbrellas: Row[]; unknown: { station: string; slot: number; tag: string }[] }

const STATUS: Record<UmbrellaStatus, [string, string]> = {
  docked: ['在站上', 'Docked'], rented: ['外借中', 'Out'], maintenance: ['待修', 'To repair'], missing: ['不見了', 'Missing'], lost: ['遺失', 'Lost'], retired: ['已報廢', 'Retired'], storage: ['庫存', 'In storage'],
};

export function Umbrellas() {
  const { t, lang, pick } = useLang();
  const { data, error, reload } = useData<Data>('umbrellas', 10_000);
  const { status } = useStatus();
  const act = useAction();
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<string>('');
  const [form, setForm] = useState<{ label: string; modelId: string; beacon: string } | null>(null);
  const [tag, setTag] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const models = status?.models ?? [];
  const station = (c: string | null) => { const s = status?.stations.find((x) => x.code === c); return s ? pick(s) : c; };
  const unknown = data?.unknown ?? [];
  const rows = (data?.umbrellas ?? []).filter((u) => (!only || u.status === only) && (!q || u.label.toLowerCase().includes(q.toLowerCase()) || u.note.includes(q)));
  const nextLabel = (modelId: string) => {
    const letter = { basic: 'A', storm: 'S', finder: 'F' }[modelId] ?? 'U';
    const max = Math.max(0, ...(data?.umbrellas ?? []).filter((u) => u.label.startsWith(letter)).map((u) => Number(u.label.slice(letter.length)) || 0));
    return `${letter}${String(max + 1).padStart(3, '0')}`;
  };
  const start = (withTag = '') => { const m = models[0]?.id ?? 'basic'; setForm({ label: nextLabel(m), modelId: m, beacon: '' }); setTag(withTag); };
  const model = (u: Row) => models.find((x) => x.id === u.modelId);
  const change = (u: Row, patch: object) => act.run(async () => { await adm('PATCH', `umbrellas/${u.id}`, patch); await reload(); });
  return (
    <>
      <div className="bar"><h1>{t('雨傘', 'Umbrellas')}</h1><button type="button" className="btn" onClick={() => start()}>{t('登記新傘', 'Register one')}</button></div>
      <Problem text={error ?? act.error} />
      {unknown.length > 0 && !form && <ul className="alerts">{unknown.map((x) => <li key={x.tag}><Icon name="rain" /><span><b>{t(`${station(x.station)} ${x.slot} 號有一把沒登記的傘`, `Unregistered umbrella at ${station(x.station)}, slot ${x.slot}`)}</b><small className="num">{x.tag}</small></span><button type="button" className="btn quiet" onClick={() => start(x.tag)}>{t('登記這把', 'Register it')}</button></li>)}</ul>}
      {form && (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { await adm('POST', 'umbrellas', { label: form.label, modelId: form.modelId, tags: tag ? [tag] : [], beacon: form.beacon || null }); setForm(null); await reload(); }); }}>
          <h2>{t('登記新傘', 'Register an umbrella')}</h2>
          <p>{t('把貼好標籤的傘推進任何一格，這裡就會出現標籤號碼。四面貼紙轉四次都登記，之後怎麼插都讀得到。', 'Push the tagged umbrella into any slot and its tag shows up here. Register all four faces so it reads whichever way round it goes in.')}</p>
          <div className="fields">
            <label>{t('款式', 'Model')}<select id="u-model" value={form.modelId} onChange={(e) => setForm({ ...form, modelId: e.target.value, label: nextLabel(e.target.value) })}>{models.map((m) => <option key={m.id} value={m.id}>{pick(m)}</option>)}</select></label>
            <label>{t('傘號', 'Label')}<input id="u-label" maxLength={12} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required /></label>
            <label>{t('標籤', 'Tag')}<input id="u-tag" list="tags" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="04…" /><datalist id="tags">{unknown.map((x) => <option key={x.tag} value={x.tag}>{`${x.station}/${x.slot}`}</option>)}</datalist></label>
            {models.find((m) => m.id === form.modelId)?.hasBeacon && <label>{t('定位器位址', 'Beacon address')}<input id="u-beacon" value={form.beacon} onChange={(e) => setForm({ ...form, beacon: e.target.value })} placeholder="C4:A5:B6:10:00:01" /></label>}
          </div>
          <div className="row"><button className="btn" disabled={act.busy}>{t('登記', 'Register')}</button><button type="button" className="btn quiet" onClick={() => setForm(null)}>{t('取消', 'Cancel')}</button></div>
        </form>
      )}
      <div className="bar">
        <input id="u-search" className="search" type="search" placeholder={t('找傘號', 'Find a label')} aria-label={t('找傘號', 'Find a label')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" role="radiogroup">{(['', 'docked', 'rented', 'maintenance', 'missing', 'storage'] as const).map((s) => <button key={s} type="button" role="radio" aria-checked={only === s} onClick={() => setOnly(s)}>{s ? STATUS[s][lang === 'zh' ? 0 : 1] : t('全部', 'All')} <span className="num">{s ? (data?.umbrellas ?? []).filter((u) => u.status === s).length : data?.umbrellas.length ?? 0}</span></button>)}</div>
      </div>
      <List rows={data ? rows : undefined} empty={t('沒有符合的傘。', 'No umbrellas match.')}
        cols={[
          { head: t('傘號', 'Label'), main: true, cell: (u) => <><i className="dot" style={{ background: model(u)?.color }} /><b className="num">{u.label}</b></> },
          { head: t('款式', 'Model'), cell: (u) => { const m = model(u); return m && pick(m); } },
          {
            head: t('狀態', 'Status'), cell: (u) => (
              <>
                {u.status === 'missing' || u.status === 'lost' || u.status === 'maintenance' ? <span className="bad">{STATUS[u.status][lang === 'zh' ? 0 : 1]}</span> : STATUS[u.status][lang === 'zh' ? 0 : 1]}
                {u.reports && <small><Icon name="tool" size={16} />{u.reports.split(',').map((k) => reportText(k as ReportKind, lang)).join(t('、', ', '))}</small>}
                {u.seenStation && <small><Icon name="signal" size={16} />{t(`最後在${station(u.seenStation)}附近，${friendlyTime(u.seenAt!, lang)}`, `Last heard near ${station(u.seenStation)}, ${friendlyTime(u.seenAt!, lang)}`)}</small>}
              </>
            ),
          },
          { head: t('位置', 'Where'), cell: (u) => u.station && `${station(u.station)} ${t(`${u.slot} 號`, `slot ${u.slot}`)}` },
          { head: t('借過', 'Loans'), num: true, tell: true, cell: (u) => u.loans },
          { head: t('標籤', 'Tags'), num: true, tell: true, cell: (u) => (u.tags < 4 ? <span className="bad">{u.tags}/4</span> : '4/4') },
          { head: t('備註', 'Note'), cell: (u) => u.note },
        ]}
        acts={(u) => (
          <>
            {u.status === 'maintenance' && <button type="button" className="btn" disabled={act.busy} onClick={() => change(u, { status: u.station ? 'docked' : 'storage' })}>{t('修好了', 'Repaired')}</button>}
            {u.status === 'docked' && <button type="button" className="btn quiet" disabled={act.busy} onClick={() => change(u, { status: 'maintenance' })}>{t('送修', 'Needs repair')}</button>}
            <button type="button" className="btn quiet" aria-expanded={open === u.id} onClick={() => { setOpen(open === u.id ? null : u.id); setTag(''); }}>{t('更多', 'More')}</button>
          </>
        )}
        detail={(u) => open === u.id && (
          <div className="more">
            <form className="row" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { await adm('POST', `umbrellas/${u.id}/tags`, { tag }); setTag(''); await reload(); }); }}>
              <input id={`t-${u.id}`} list="tags2" aria-label={t('加一面標籤', 'Add a tag')} placeholder={t('加一面標籤 04…', 'Add a tag 04…')} value={tag} onChange={(e) => setTag(e.target.value)} required /><datalist id="tags2">{unknown.map((x) => <option key={x.tag} value={x.tag} />)}</datalist>
              <button className="btn quiet" disabled={act.busy}>{t('加上', 'Add')}</button>
            </form>
            <label className="inline">{t('款式', 'Model')}<select id={`m-${u.id}`} value={u.modelId} onChange={(e) => change(u, { modelId: e.target.value })}>{models.map((x) => <option key={x.id} value={x.id}>{pick(x)}</option>)}</select></label>
            <Confirm busy={act.busy} label={t('報廢', 'Retire')} sure={t(`${u.label} 會從清單移除，紀錄保留。`, `${u.label} leaves the list. Its history stays.`)} onYes={() => change(u, { status: 'retired' })} />
          </div>
        )} />
    </>
  );
}
