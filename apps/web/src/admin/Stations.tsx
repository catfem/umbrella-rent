import { useState } from 'react';
import { duration, friendlyTime, type SlotState, type StationView } from '@ckasa/core';
import { Icon, Rack, useLang } from '@ckasa/ui';
import { Confirm, Problem, useAction, useSession, useStatus } from '../lib.tsx';
import { adm, useData } from './Admin.tsx';
import type { SlotRow } from './Umbrellas.tsx';

interface Detail { station: StationView; linked: boolean; head: string | null; slots: SlotRow[]; phoneTags: { uid: string }[] }

const STATE: Record<SlotState, [string, string]> = { empty: ['空的', 'Free'], docked: ['有傘', 'Has an umbrella'], fault: ['故障', 'Fault'], disabled: ['停用', 'Switched off'] };
const BLANK = { code: '', nameZh: '', nameEn: '', locationZh: '', locationEn: '', capacity: 16, upper: 8, sort: 0 };

function One({ code, onSecret }: { code: string; onSecret: (code: string, secret: string) => void }) {
  const { t, lang, pick } = useLang();
  const { me } = useSession();
  const { data, error, reload } = useData<Detail>(`stations/${code}`, 5000);
  const { status } = useStatus();
  const [no, setNo] = useState<number | null>(null);
  const [edit, setEdit] = useState<typeof BLANK | null>(null);
  const [uid, setUid] = useState('');
  const act = useAction();
  if (!data) return <section className="unit-card"><Problem text={error} /></section>;
  const s = data.station;
  const slot = data.slots.find((x) => x.no === no);
  const m = status?.models.find((x) => x.id === slot?.modelId);
  const admin = me?.role === 'admin';
  const slotDo = (what: string) => act.run(async () => { await adm('POST', `stations/${code}/slots/${no}/${what}`, {}); await reload(); });
  return (
    <section className="unit-card">
      <div className="bar">
        <h2>{pick(s)} <small className="num">{code}</small></h2>
        <p className={data.linked ? 'ok' : 'bad'}><Icon name="signal" size={18} />{data.linked ? t('連線中', 'Online') : s.lastSeenAt ? t(`離線 ${duration(Date.now() - s.lastSeenAt, lang)}`, `Offline ${duration(Date.now() - s.lastSeenAt, lang)}`) : t('從未連線', 'Never connected')}</p>
      </div>
      <Rack slots={s.slots} upper={s.upper} models={status?.models ?? []} onSlot={(x) => setNo(no === x.no ? null : x.no)} />
      {!slot && <p className="fine">{t('點一格來開鎖、閃燈或停用。', 'Tap a slot to unlock it, blink it or switch it off.')}</p>}
      <Problem text={error ?? act.error} />
      {slot && (
        <div className="slot-card">
          <p><b>{t(`${slot.no} 號`, `Slot ${slot.no}`)}</b>{t('，', ', ')}{slot.since !== null && m ? pick(m) : STATE[slot.disabled ? 'disabled' : slot.state][lang === 'zh' ? 0 : 1]}{slot.since !== null && t(`，${friendlyTime(slot.since, lang)} 掛上`, `, since ${friendlyTime(slot.since, lang)}`)}{slot.last && t(`，${slot.last.name}還的`, `, returned by ${slot.last.name}`)}</p>
          <div className="row">
            <button type="button" className="btn" disabled={act.busy || !data.linked} onClick={() => slotDo('unlock')}>{t('開鎖 20 秒', 'Unlock for 20 s')}</button>
            <button type="button" className="btn quiet" disabled={act.busy || !data.linked} onClick={() => slotDo('identify')}>{t('閃燈', 'Blink')}</button>
            <button type="button" className="btn quiet" disabled={act.busy} onClick={() => act.run(async () => { await adm('PATCH', `stations/${code}/slots/${no}`, { disabled: !slot.disabled }); await reload(); })}>{slot.disabled ? t('恢復使用', 'Switch on') : t('停用', 'Switch off')}</button>
            {admin && data.head && <Confirm busy={act.busy} label={t('換了新板子', 'New board')} sure={t(`先把新板子裝在 ${slot.no} 號，螢幕會請你按一下裡面的開關。`, `Fit the new board in slot ${slot.no} first. The screen then asks you to press the switch inside.`)} onYes={() => act.run(async () => { await adm('POST', `stations/${code}/number`, { only: slot.no }); })} />}
          </div>
        </div>
      )}
      {admin && !edit && (
        <div className="row">
          <button type="button" className="btn quiet" onClick={() => setEdit({ code, nameZh: s.nameZh, nameEn: s.nameEn, locationZh: s.locationZh, locationEn: s.locationEn, capacity: s.capacity, upper: s.upper, sort: status?.stations.findIndex((x) => x.code === code) ?? 0 })}>{t('改名稱與位置', 'Edit name and place')}</button>
          {data.head && <Confirm busy={act.busy} label={t('重新編號', 'Number the slots')} sure={t('站點會暫停，螢幕請你先上層、再下層，從左到右各按一次插槽裡的開關。', 'The station pauses, and its screen asks you to press the switch in each slot: upper layer first, left to right.')} onYes={() => act.run(async () => { await adm('POST', `stations/${code}/number`, { only: null }); })} />}
          <Confirm busy={act.busy} label={t('換新金鑰', 'New station key')} sure={t('舊金鑰會立刻失效，站點要改用新的才能連線。', 'The old key stops working at once. The station needs the new one to reconnect.')} onYes={() => act.run(async () => onSecret(code, (await adm<{ secret: string }>('POST', `stations/${code}/secret`, {})).secret))} />
        </div>
      )}
      {edit && (
        <form className="more" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { await adm('POST', `stations/${code}/phone-tag`, { uid }); setUid(''); await reload(); }); }}>
          <label>{t('手機感應貼紙的 UID（NTAG 424 DNA）', 'UID of the phone sticker (NTAG 424 DNA)')}<input id={`uid-${code}`} value={uid} required pattern="[0-9A-Fa-f]{14}" maxLength={14} placeholder="04…" onChange={(e) => setUid(e.target.value)} /></label>
          <button className="btn quiet" disabled={act.busy}>{t('登記', 'Register')}</button>
          {data.phoneTags.length > 0 && <p className="fine">{t('已登記：', 'Registered: ')}<span className="num">{data.phoneTags.map((x) => x.uid).join(', ')}</span></p>}
        </form>
      )}
      {edit && <StationForm value={edit} busy={act.busy} onCancel={() => setEdit(null)} onSave={(v) => act.run(async () => { const { code: _c, ...body } = v; await adm('PATCH', `stations/${code}`, body); setEdit(null); await reload(); })} />}
    </section>
  );
}

function StationForm({ value, isNew = false, busy, onSave, onCancel }: { value: typeof BLANK; isNew?: boolean; busy: boolean; onSave: (v: typeof BLANK) => void; onCancel: () => void }) {
  const { t } = useLang();
  const [v, setV] = useState(value);
  const field = (k: 'nameZh' | 'nameEn' | 'locationZh' | 'locationEn', label: string, required = false) => <label>{label}<input id={`st-${k}`} value={v[k]} required={required} maxLength={60} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <div className="fields">
        {isNew && <label>{t('代碼（英數，之後不能改）', 'Code (letters and digits, permanent)')}<input id="st-code" value={v.code} required pattern="[A-Za-z0-9]{2,8}" placeholder="CK4" onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase() })} /></label>}
        {field('nameZh', t('中文名稱', 'Name in Chinese'), true)}{field('nameEn', t('英文名稱', 'Name in English'), true)}
        {field('locationZh', t('中文位置', 'Place in Chinese'))}{field('locationEn', t('英文位置', 'Place in English'))}
        <label>{t('格數', 'Slots')}<input id="st-cap" type="number" min={1} max={30} value={v.capacity} onChange={(e) => setV({ ...v, capacity: Number(e.target.value) })} /></label>
        <label>{t('其中上層幾格（只有一層填 0）', 'Of these, in the upper layer (0: one layer)')}<input id="st-upper" type="number" min={0} max={Math.max(0, v.capacity - 1)} value={v.upper} onChange={(e) => setV({ ...v, upper: Number(e.target.value) })} /></label>
      </div>
      <div className="row"><button className="btn" disabled={busy}>{t('存起來', 'Save')}</button><button type="button" className="btn quiet" onClick={onCancel}>{t('取消', 'Cancel')}</button></div>
    </form>
  );
}

/** What the small screen asks for on its first start */
const pairing = (s: { code: string; secret: string }) => `${location.origin}/head#${s.code}.${s.secret}`;

export function Stations() {
  const { t } = useLang();
  const { me } = useSession();
  const { status } = useStatus();
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<{ code: string; secret: string } | null>(null);
  const act = useAction();
  return (
    <>
      <div className="bar"><h1>{t('站點', 'Stations')}</h1>{me?.role === 'admin' && !adding && <button type="button" className="btn" onClick={() => setAdding(true)}>{t('新增站點', 'Add a station')}</button>}</div>
      <Problem text={act.error} />
      {secret && (
        <div className="panel secret">
          <h2>{t(`${secret.code} 的連線碼，只會出現這一次`, `Pairing line for ${secret.code}, shown only once`)}</h2>
          <p>{t('用手機連上站點螢幕顯示的 Wi-Fi，在跳出的頁面貼上整行。', 'Join the Wi-Fi shown on the station’s screen with your phone, and paste the whole line into the page that opens.')}</p>
          <code>{pairing(secret)}</code>
          <p className="fine">{t('大螢幕版（Raspberry Pi）只要 # 後面那一段。', 'The big-screen version on a Raspberry Pi only needs the part after the #.')}</p>
          <div className="row"><button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(pairing(secret))}>{t('複製', 'Copy')}</button><button type="button" className="btn quiet" onClick={() => setSecret(null)}>{t('我存好了', "I've saved it")}</button></div>
        </div>
      )}
      {adding && <StationForm isNew value={{ ...BLANK, sort: status?.stations.length ?? 0 }} busy={act.busy} onCancel={() => setAdding(false)} onSave={(v) => act.run(async () => { const r = await adm<{ secret: string }>('POST', 'stations', v); setSecret({ code: v.code, secret: r.secret }); setAdding(false); })} />}
      <div className="units">{(status?.stations ?? []).map((s) => <One key={s.code} code={s.code} onSecret={(code, sec) => { setSecret({ code, secret: sec }); scrollTo(0, 0); }} />)}</div>
    </>
  );
}
