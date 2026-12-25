import { useEffect, useState } from 'react';
import { friendlyTime, money, type UmbrellaModel } from '@ckasa/core';
import { Umbrella, useLang } from '@ckasa/ui';
import { Problem, useAction, useSession } from '../lib.tsx';
import { adm, useData } from './Admin.tsx';

interface Policy { loanSchoolDays: number; dueHour: number; freeSwapMinutes: number; maxDebt: number; pickupSeconds: number; chooseSeconds: number; holidays: string[]; makeupDays: string[]; requirePresence: boolean; autoRegister: boolean }
interface Data { policy: Policy; models: UmbrellaModel[]; audit: { id: number; action: string; detail: string; at: number; actor: string | null }[] }

const ACTIONS: Record<string, [string, string]> = {
  'policy.update': ['改了規則', 'changed the rules'], 'model.save': ['改了款式', 'changed a model'], 'roster.import': ['匯入名單', 'imported the list'], 'station.create': ['新增站點', 'added a station'], 'station.update': ['改了站點', 'edited a station'],
  'station.rotate_secret': ['換了站點金鑰', 'changed a station key'], 'station.number': ['重新編號插槽', 'numbered the slots'], 'station.phone_tag': ['登記手機感應貼紙', 'registered a phone tag'], 'slot.unlock': ['手動開鎖', 'unlocked a slot'], 'slot.disable': ['停用插槽', 'switched a slot off'], 'slot.enable': ['恢復插槽', 'switched a slot on'],
  'rental.lost': ['記為遺失', 'marked a loan lost'], 'rental.return': ['在學務處收回傘', 'took an umbrella back'], 'rentals.export': ['下載借還紀錄', 'downloaded the loans'], 'hang.match': ['確認是誰還的傘', 'matched a return'], 'hang.accept': ['點收沒嗶卡的傘', 'accepted umbrellas without a card'], 'report.fixed': ['修好一把傘', 'fixed an umbrella'], 'slot.model': ['改了格子裡的款式', 'changed the model in a slot'],
  'ledger.settle': ['記下收款', 'recorded a payment'], 'user.role': ['改了身分', 'changed a role'], 'user.active': ['恢復借用', 'allowed borrowing again'], 'user.suspended': ['暫停借用', 'paused borrowing'], 'user.left': ['標為離校', 'marked someone as left'], 'user.erase': ['刪除個人資料', 'erased personal data'], 'card.unlink': ['解除學生證', 'unlinked a card'], 'card.link': ['綁定學生證', 'linked a card'], 'pin.set': ['設定密碼', 'set a PIN'], 'activation.new': ['給了啟用碼', 'gave an activation code'],
};

function ModelForm({ m, isNew, onDone }: { m: UmbrellaModel; isNew?: boolean; onDone: () => Promise<void> }) {
  const { t } = useLang();
  const [v, setV] = useState(m);
  const [saved, setSaved] = useState(false);
  const act = useAction();
  const set = (p: Partial<UmbrellaModel>) => { setSaved(false); setV({ ...v, ...p }); };
  const n = (k: 'price' | 'lateFeePerDay' | 'replacementCost', label: string, off = false) => <label>{label}<input id={`${m.id}-${k}`} type="number" min={0} step={1} disabled={off} value={v[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} /></label>;
  return (
    <form className="panel model" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { await adm('PUT', `models/${v.id}`, v); setSaved(true); await onDone(); }); }}>
      <span className="art" style={{ background: `color-mix(in oklab, ${v.color} 30%, var(--card))` }}><Umbrella color={/^#[0-9a-f]{6}$/i.test(v.color) ? v.color : '#888888'} storm={v.long} /></span>
      <div>
        <div className="fields">
          {isNew && <label>{t('代碼（小寫英數）', 'Code (lowercase letters)')}<input id="new-id" pattern="[a-z0-9]{2,20}" required value={v.id} onChange={(e) => set({ id: e.target.value })} /></label>}
          <label>{t('中文名稱', 'Name in Chinese')}<input id={`${m.id}-zh`} required maxLength={20} value={v.nameZh} onChange={(e) => set({ nameZh: e.target.value })} /></label>
          <label>{t('英文名稱', 'Name in English')}<input id={`${m.id}-en`} required maxLength={30} value={v.nameEn} onChange={(e) => set({ nameEn: e.target.value })} /></label>
          {n('price', v.isDefault ? t('租金（基本款固定免費）', 'Price (basic is always free)') : t('每次租金 NT$', 'Price per loan, NT$'), v.isDefault)}
          {n('lateFeePerDay', t('逾期每日 NT$', 'Late fee per day, NT$'))}
          {n('replacementCost', t('遺失賠償 NT$', 'If lost, NT$'))}
          <label>{t('顏色', 'Colour')}<input id={`${m.id}-color`} type="color" value={v.color} onChange={(e) => set({ color: e.target.value })} /></label>
          <label className="full">{t('中文說明', 'Description in Chinese')}<input id={`${m.id}-dzh`} maxLength={80} value={v.descZh} onChange={(e) => set({ descZh: e.target.value })} /></label>
          <label className="full">{t('英文說明', 'Description in English')}<input id={`${m.id}-den`} maxLength={120} value={v.descEn} onChange={(e) => set({ descEn: e.target.value })} /></label>
        </div>
        <div className="row">
          <label className="check"><input id={`${m.id}-long`} type="checkbox" checked={v.long} onChange={(e) => set({ long: e.target.checked })} />{t('比較長，只掛下層', 'Long: lower layer only')}</label>
          {!v.isDefault && <label className="check"><input id={`${m.id}-active`} type="checkbox" checked={v.active} onChange={(e) => set({ active: e.target.checked })} />{t('開放借用', 'Can be borrowed')}</label>}
          <button className="btn" disabled={act.busy}>{t('存起來', 'Save')}</button>{saved && <span className="ok">{t('存好了', 'Saved')}</span>}
        </div>
        <Problem text={act.error} />
      </div>
    </form>
  );
}

export function Settings() {
  const { t, lang } = useLang();
  const { me } = useSession();
  const { data, error, reload } = useData<Data>('settings');
  const [p, setP] = useState<Policy | null>(null);
  const [days, setDays] = useState({ holidays: '', makeupDays: '' });
  const [saved, setSaved] = useState(false);
  const [adding, setAdding] = useState(false);
  const act = useAction();
  useEffect(() => { if (data) { setP(data.policy); setDays({ holidays: data.policy.holidays.join('\n'), makeupDays: data.policy.makeupDays.join('\n') }); } }, [data]);
  if (!data || !p) return <><h1>{t('設定', 'Settings')}</h1><Problem text={error} /></>;
  const admin = me?.role === 'admin';
  const num = (k: 'loanSchoolDays' | 'dueHour' | 'freeSwapMinutes' | 'maxDebt' | 'pickupSeconds' | 'chooseSeconds', label: string, min: number, max: number) => <label>{label}<input id={k} type="number" min={min} max={max} value={p[k]} onChange={(e) => { setSaved(false); setP({ ...p, [k]: Number(e.target.value) }); }} /></label>;
  const list = (s: string) => s.split(/[\s,，、]+/).filter(Boolean).map((d) => d.replace(/\//g, '-'));
  return (
    <>
      <h1>{t('設定', 'Settings')}</h1>
      <Problem text={error ?? act.error} />
      {!admin && <p className="lead">{t('只有管理員可以修改，這裡供你查看。', 'Only admins can change these. You can look.')}</p>}
      <fieldset disabled={!admin}>
        <form className="panel" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { await adm('PATCH', 'settings', { ...p, holidays: list(days.holidays), makeupDays: list(days.makeupDays) }); setSaved(true); await reload(); }); }}>
          <h2>{t('借用規則', 'Loan rules')}</h2>
          <div className="fields">
            {num('loanSchoolDays', t('可以借幾個上課日', 'Loan length in school days'), 1, 14)}
            {num('dueHour', t('到期當天幾點前還', 'Due by this hour'), 8, 22)}
            {num('freeSwapMinutes', t('幾分鐘內歸還不收費', 'Free if returned within (minutes)'), 0, 30)}
            {num('maxDebt', t('欠費超過多少只能借基本款 NT$', 'Above this debt, basic only, NT$'), 0, 10000)}
            {num('pickupSeconds', t('開鎖後幾秒內要拉出', 'Seconds to pull it out'), 8, 60)}
            {num('chooseSeconds', t('選傘畫面等幾秒', 'Seconds to choose'), 3, 30)}
          </div>
          <div className="fields pair">
            <label>{t('放假日，一行一天', 'Days off, one per line')}<textarea id="holidays" rows={5} placeholder="2027-01-01" value={days.holidays} onChange={(e) => { setSaved(false); setDays({ ...days, holidays: e.target.value }); }} /></label>
            <label>{t('補課的週末，一行一天', 'Weekend school days, one per line')}<textarea id="makeup" rows={5} value={days.makeupDays} onChange={(e) => { setSaved(false); setDays({ ...days, makeupDays: e.target.value }); }} /></label>
          </div>
          <label className="check"><input id="presence" type="checkbox" checked={p.requirePresence} onChange={(e) => setP({ ...p, requirePresence: e.target.checked })} />{t('用手機借時，必須先掃站點的 QR code（建議開啟）', 'Phones must scan the station QR code first (recommended)')}</label>
          <label className="check"><input id="auto" type="checkbox" checked={p.autoRegister} onChange={(e) => setP({ ...p, autoRegister: e.target.checked })} />{t('名單上還沒有的人，用學校帳號登入就能使用', "Let school accounts in even if they aren't on the list yet")}</label>
          <div className="row"><button className="btn" disabled={act.busy}>{t('存起來', 'Save')}</button>{saved && <span className="ok">{t('存好了', 'Saved')}</span>}</div>
        </form>
        <div className="bar"><h2>{t('雨傘款式與價格', 'Models and prices')}</h2>{!adding && <button type="button" className="btn quiet" onClick={() => setAdding(true)}>{t('新增款式', 'Add a model')}</button>}</div>
        {adding && <ModelForm isNew m={{ id: '', nameZh: '', nameEn: '', descZh: '', descEn: '', color: '#5b7fa6', price: 10, lateFeePerDay: 5, replacementCost: 300, long: false, isDefault: false, sort: data.models.length, active: true }} onDone={async () => { setAdding(false); await reload(); }} />}
        {data.models.map((m) => <ModelForm key={m.id} m={m} onDone={reload} />)}
      </fieldset>
      <h2>{t('操作紀錄', 'Who did what')}</h2>
      <ul className="rows slim">{data.audit.map((a) => <li key={a.id}><span className="grow"><b>{a.actor ?? t('系統', 'System')}</b> {(ACTIONS[a.action] ?? [a.action, a.action])[lang === 'zh' ? 0 : 1]}<small>{friendlyTime(a.at, lang)}{a.detail && !/^(\{|[a-z]+_)/.test(a.detail) ? `, ${a.detail}` : ''}</small></span></li>)}</ul>
      <p className="fine">{t(`基本款租金：${money(0, lang)}。系統不允許把它改成收費或下架。`, `Basic is ${money(0, lang)}. The system won't let anyone charge for it or withdraw it.`)}</p>
    </>
  );
}
