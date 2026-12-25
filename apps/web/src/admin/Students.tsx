import { useEffect, useRef, useState } from 'react';
import { ApiError, duration, friendlyTime, money, type LedgerLine, type Me, type RentalView, type Role, type UserStatus } from '@ckasa/core';
import { Icon, useLang } from '@ckasa/ui';
import { Confirm, nav, Problem, useAction, useSession, useStatus } from '../lib.tsx';
import { List } from '../List.tsx';
import { adm, useData } from './Admin.tsx';

interface Row { id: string; studentNo: string | null; name: string; className: string | null; seat: number | null; email: string | null; role: Role; status: UserStatus; hasPin: number; cards: number; owes: number; out: string | null }
interface Preview { dry: boolean; total: number; added: number; updated: number; cards: number; leavers: number; left?: number; errors: { line: number; reason: string }[]; sample: { studentNo: string; name: string; className: string | null; seat: number | null; card: string | null }[] }

const ROLE: Record<Role, [string, string]> = { student: ['學生', 'Student'], staff: ['值班人員', 'Staff'], admin: ['管理員', 'Admin'] };

/** What a model is called, in the reader's language */
function useName(): (id: string) => string {
  const { pick } = useLang();
  const { status } = useStatus();
  return (id) => { const m = status?.models.find((x) => x.id === id); return m ? pick(m) : id; };
}

function Person({ id, onClose, changed }: { id: string; onClose: () => void; changed: () => void }) {
  const { t, lang } = useLang();
  const { me } = useSession();
  const name = useName();
  const { data, error, reload } = useData<{ user: Me; rentals: RentalView[]; ledger: LedgerLine[] }>(`users/${id}`);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const act = useAction();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);
  const u = data?.user;
  useEffect(() => { if (u && u.owes > 0) setAmount(String(u.owes)); }, [u?.owes]);
  const after = async () => { await reload(); changed(); };
  if (!u) return <div className="person" ref={box}><Problem text={error} /></div>;
  return (
    <div className="person" ref={box}>
      <div className="bar"><h2>{u.name} <small className="num">{u.studentNo}</small></h2><button type="button" className="btn quiet" onClick={onClose}><Icon name="close" size={18} />{t('關閉', 'Close')}</button></div>
      <p>{[u.className && t(`${u.className} 班 ${u.seat ?? ''} 號`, `Class ${u.className}, no. ${u.seat ?? ''}`), u.email, u.cards.length ? t('已綁學生證', 'card linked') : t('未綁學生證', 'no card linked'), u.active && t(`借了一把${name(u.active.modelId)}`, `has a ${name(u.active.modelId)} umbrella`)].filter(Boolean).join(t('，', ', '))}</p>
      <Problem text={act.error} />
      <form className="fields" onSubmit={(e) => { e.preventDefault(); void act.run(async () => { await adm('POST', `users/${id}/payment`, { amount: Number(amount), note }); setAmount(''); setNote(''); await after(); }); }}>
        <label>{t(`收款（未繳 ${u.owes > 0 ? money(u.owes, lang) : 'NT$0'}）`, `Take a payment (owes ${u.owes > 0 ? money(u.owes, lang) : 'NT$0'})`)}<input id="pay" type="number" step={1} value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
        <label>{t('備註', 'Note')}<input id="pay-note" value={note} maxLength={100} placeholder={t('現金', 'Cash')} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn" disabled={act.busy || !Number(amount)}>{t('記下收款', 'Record payment')}</button>
      </form>
      <div className="row">
        {u.studentNo && <button type="button" className="btn quiet" disabled={act.busy} onClick={() => act.run(async () => setCode((await adm<{ code: string }>('POST', `users/${id}/activation`, {})).code))}>{t('給啟用碼（沒有學校帳號時）', 'Activation code (no school account)')}</button>}
        {u.cards.length > 0 && <Confirm busy={act.busy} label={t('解除學生證', 'Unlink card')} sure={t('卡片遺失或換發時使用。', 'For a lost or replaced card.')} onYes={() => act.run(async () => { await adm('DELETE', `users/${id}/cards`, {}); await after(); })} />}
        {u.status === 'active' ? <Confirm busy={act.busy} label={t('暫停借用', 'Pause borrowing')} sure={t('暫停後仍然可以還傘。', 'They can still return what they have.')} onYes={() => act.run(async () => { await adm('PATCH', `users/${id}`, { status: 'suspended' }); await after(); })} />
          : <button type="button" className="btn quiet" onClick={() => act.run(async () => { await adm('PATCH', `users/${id}`, { status: 'active' }); await after(); })}>{t('恢復借用', 'Allow borrowing again')}</button>}
        {me?.role === 'admin' && me.id !== u.id && <label className="inline">{t('身分', 'Role')}<select id="role" value={u.role} onChange={(e) => act.run(async () => { await adm('POST', `users/${id}/role`, { role: e.target.value }); await after(); })}>{(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r][lang === 'zh' ? 0 : 1]}</option>)}</select></label>}
      </div>
      {code && <p className="secret">{t('啟用碼：', 'Activation code: ')}<code className="num">{code}</code> {t('請學生在登入頁選「我有學務處的啟用碼」。只能用一次。', 'The student picks "I have a code from the office" on the sign-in page. Works once.')}</p>}
      {data.rentals.length > 0 && <ul className="rows slim">{data.rentals.slice(0, 8).map((r) => <li key={r.id}><b>{name(r.modelId)}</b><span className="grow">{friendlyTime(r.startedAt, lang)}{r.returnedAt ? t(`，${duration(r.returnedAt - r.startedAt, lang)}`, `, ${duration(r.returnedAt - r.startedAt, lang)}`) : t('，還沒還', ', still out')}</span><span className="num">{money(r.price + r.lateFee, lang)}</span></li>)}</ul>}
    </div>
  );
}

function Roster({ done }: { done: () => void }) {
  const { t } = useLang();
  const [file, setFile] = useState<File | null>(null);
  const [pre, setPre] = useState<Preview | null>(null);
  const [leavers, setLeavers] = useState(false);
  const [missing, setMissing] = useState(false);
  const act = useAction();
  const look = (f: File) => act.run(async () => {
    setFile(f); setPre(null); setMissing(false);
    try {
      setPre(await adm<Preview>('POST', 'roster?dry=1', new Blob([await f.arrayBuffer()])));
    } catch (e) {
      if (e instanceof ApiError && (e.detail as { missing?: string[] } | undefined)?.missing) { setMissing(true); return; }
      throw e;
    }
  });
  return (
    <div className="panel">
      <h2>{t('匯入學生名單', 'Import the student list')}</h2>
      <p>{t('從校務系統匯出 CSV（Big5 或 UTF-8 都可以），需要「學號」和「姓名」欄；有「班級、座號、卡號」更好。', 'Export a CSV from the school system (Big5 or UTF-8). It needs 學號 and 姓名 columns; 班級, 座號 and 卡號 are welcome.')}</p>
      <input id="roster" type="file" accept=".csv,text/csv,text/plain" aria-label={t('名單檔案', 'List file')} onChange={(e) => { const f = e.target.files?.[0]; if (f) void look(f); }} />
      <Problem text={missing ? t('檔案裡找不到「學號」或「姓名」欄。', "Couldn't find a 學號 or 姓名 column in that file.") : act.error} />
      {pre && (pre.dry ? (
        <>
          <p className="lead">{t(`${pre.total} 位學生：新增 ${pre.added}、更新 ${pre.updated}、含卡號 ${pre.cards}。`, `${pre.total} students: ${pre.added} new, ${pre.updated} updated, ${pre.cards} with a card number.`)}</p>
          <div className="scroll"><table><thead><tr><th>{t('學號', 'Number')}</th><th>{t('姓名', 'Name')}</th><th>{t('班級', 'Class')}</th><th>{t('座號', 'Seat')}</th><th>{t('卡號', 'Card')}</th></tr></thead><tbody>{pre.sample.map((r) => <tr key={r.studentNo}><td className="num">{r.studentNo}</td><td>{r.name}</td><td>{r.className}</td><td>{r.seat}</td><td>{r.card}</td></tr>)}</tbody></table></div>
          {pre.errors.length > 0 && <p className="bad">{t(`略過 ${pre.errors.length} 列：第 `, `Skipping ${pre.errors.length} rows: line `)}{pre.errors.slice(0, 10).map((e) => e.line).join(t('、', ', '))}</p>}
          {pre.leavers > 0 && <label className="check"><input id="leavers" type="checkbox" checked={leavers} onChange={(e) => setLeavers(e.target.checked)} />{t(`把不在名單上的 ${pre.leavers} 位標為離校（這份是全校名單才勾）`, `Mark the ${pre.leavers} people not on this list as having left (only for a whole-school list)`)}</label>}
          <button type="button" className="btn" disabled={act.busy} onClick={() => act.run(async () => { setPre(await adm<Preview>('POST', `roster?leavers=${leavers ? 1 : 0}`, new Blob([await file!.arrayBuffer()]))); done(); })}>{t('匯入', 'Import')}</button>
        </>
      ) : <p className="ok"><Icon name="check" size={20} />{t(`完成：新增 ${pre.added}、更新 ${pre.updated}、離校 ${pre.left ?? 0}。`, `Done: ${pre.added} added, ${pre.updated} updated, ${pre.left ?? 0} left.`)}</p>)}
    </div>
  );
}

export function Students() {
  const { t, lang } = useLang();
  const name = useName();
  const { me } = useSession();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [owing, setOwing] = useState(() => nav.query().get('owing') === '1');
  const [who, setWho] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  useEffect(() => { const x = setTimeout(() => setTerm(q), 250); return () => clearTimeout(x); }, [q]);
  const { data, error, reload } = useData<{ users: Row[] }>(`users?q=${encodeURIComponent(term)}&owing=${owing ? 1 : 0}`);
  return (
    <>
      <div className="bar"><h1>{t('學生', 'Students')}</h1>{me?.role === 'admin' && <button type="button" className="btn" aria-expanded={importing} onClick={() => setImporting(!importing)}>{t('匯入名單', 'Import list')}</button>}</div>
      {importing && <Roster done={reload} />}
      <div className="bar">
        <input id="s-search" className="search" type="search" placeholder={t('學號、姓名或班級', 'Number, name or class')} aria-label={t('搜尋學生', 'Search students')} value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="check"><input id="owing" type="checkbox" checked={owing} onChange={(e) => setOwing(e.target.checked)} />{t('只看未繳費', 'Only those who owe')}</label>
      </div>
      <Problem text={error} />
      <List rows={data?.users} empty={owing ? t('沒有人欠款。', 'Nobody owes anything.') : t('找不到符合的學生。', 'No students match.')}
        cols={[
          {
            head: t('姓名', 'Name'), main: true, cell: (u) => (
              <button type="button" className="who" aria-expanded={who === u.id} onClick={() => setWho(who === u.id ? null : u.id)}>
                <b>{u.name}</b>{u.role !== 'student' && <em>{ROLE[u.role][lang === 'zh' ? 0 : 1]}</em>}{u.status !== 'active' && <em className="bad">{u.status === 'suspended' ? t('暫停', 'Paused') : t('離校', 'Left')}</em>}
              </button>
            ),
          },
          { head: t('學號', 'Number'), num: true, cell: (u) => u.studentNo },
          { head: t('班級', 'Class'), num: true, cell: (u) => u.className },
          { head: t('座號', 'Seat'), num: true, tell: true, cell: (u) => u.seat },
          { head: t('學生證', 'Card'), cell: (u) => (u.role !== 'student' && !u.cards ? null : u.cards ? t('已綁卡', 'linked') : <span className="soft">{t('未綁卡', 'not linked')}</span>) },
          { head: t('手上的傘', 'Has'), cell: (u) => u.out && name(u.out) },
          { head: t('未繳', 'Owes'), sum: true, cell: (u) => u.owes > 0 && <b>{money(u.owes, lang)}</b> },
        ]}
        detail={(u) => who === u.id && <Person id={u.id} onClose={() => setWho(null)} changed={reload} />} />
      {data?.users.length === 100 && <p className="fine">{t('只顯示前 100 位，請縮小搜尋範圍。', 'Showing the first 100. Narrow your search.')}</p>}
    </>
  );
}
