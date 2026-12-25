import { useEffect, useState } from 'react';
import { duration, friendlyTime, money, REPORT_KINDS, reportText, type LedgerLine, type PublicStatus, type RentalView } from '@ckasa/core';
import { Icon, Umbrella, useLang } from '@ckasa/ui';
import { StudentNo } from './Borrow.tsx';
import { A, api, Confirm, go, Problem, useAction, useNow, useSession } from './lib.tsx';

const LEDGER: Record<LedgerLine['kind'], [string, string]> = {
  loan: ['租金', 'Loan'], late: ['逾期費', 'Late fee'], replacement: ['遺失賠償', 'Replacement'], refund: ['退費', 'Refund'], payment: ['繳費', 'Payment'], adjust: ['調整', 'Adjustment'],
};

function Active({ r, status }: { r: RentalView; status: PublicStatus | null }) {
  const { t, lang, pick } = useLang();
  const { setMe } = useSession();
  const now = useNow();
  const act = useAction();
  const [reported, setReported] = useState(false);
  const [open, setOpen] = useState<'broken' | 'forgot' | null>(null);
  const m = status?.models.find((x) => x.id === r.modelId);
  const free = (status?.stations ?? []).filter((s) => s.free > 0);
  return (
    <section className={`current${r.overdue ? ' late' : ''}`}>
      {m && <Umbrella color={m.color} storm={m.long} />}
      <div>
        <h1>{r.overdue ? t('這把傘逾期了', 'This umbrella is overdue') : t(`${friendlyTime(r.dueAt, lang, now)} 前還`, `Due ${friendlyTime(r.dueAt, lang, now)}`)}</h1>
        <p>{m ? pick(m) : ''}{t(`，借了${now - r.startedAt < 60_000 ? '' : ' '}${duration(now - r.startedAt, lang)}`, `, out for ${duration(now - r.startedAt, lang)}`)}</p>
        {r.overdue && m && <p><b>{t(`原本 ${friendlyTime(r.dueAt, lang, now)} 前要還。每個上課日加 ${money(m.lateFeePerDay, lang)}。`, `It was due ${friendlyTime(r.dueAt, lang, now)}. Each school day adds ${money(m.lateFeePerDay, lang)}.`)}</b></p>}
        <p>{t('掛進空格，再嗶學生證就還好了。沒帶卡，就用手機掃站點螢幕。', 'Hang it in a free slot, then tap your card. No card? Scan the station screen with your phone.')}<br />{free.map((s) => t(`${s.nameZh}（${s.free} 格）`, `${s.nameEn} (${s.free})`)).join(t('、', ', '))}</p>
        <Problem text={act.error} />
        {r.claimed && <p className="ok"><Icon name="check" size={20} />{t('收到，學務處確認後就結清，不會多算你的錢。', "Got it. Once the office has checked, the loan ends when you hung it up, and you won't pay for the wait.")}</p>}
        {reported && <p className="ok"><Icon name="check" size={20} />{t('收到，還回來後我們會修。', "Got it. We'll fix it once it's back.")}</p>}
        {open === 'broken' && <div className="chips">{REPORT_KINDS.map((k) => <button type="button" key={k} disabled={act.busy} onClick={() => act.run(async () => { await api.report(r.id, k, ''); setReported(true); setOpen(null); })}>{reportText(k, lang)}</button>)}</div>}
        {open === 'forgot' && (
          <>
            <p>{t('你掛在哪一站？', 'Which station did you hang it up at?')}</p>
            <div className="chips">{(status?.stations ?? []).map((s) => <button type="button" key={s.code} disabled={act.busy} onClick={() => act.run(async () => { setMe((await api.forgot(r.id, s.code)).me); setOpen(null); })}>{pick(s)}</button>)}</div>
          </>
        )}
        <div className="row">
          {!r.claimed && open !== 'forgot' && <button type="button" className="btn quiet" onClick={() => setOpen('forgot')}>{t('我還了，忘了嗶卡', 'I returned it but forgot to tap')}</button>}
          {!reported && open !== 'broken' && <button type="button" className="btn quiet" onClick={() => setOpen('broken')}>{t('傘壞了', "It's broken")}</button>}
          {m && <Confirm busy={act.busy} label={t('傘不見了', "It's lost")}
            sure={t(`會收遺失賠償 ${money(m.replacementCost, lang)}。之後找到、還回任何一站，就全額退還。`, `You'll be charged ${money(m.replacementCost, lang)}. If it turns up and goes back to any station, you get it all back.`)}
            onYes={() => act.run(async () => setMe((await api.lost(r.id)).me))} />}
        </div>
      </div>
    </section>
  );
}

function Pin({ has }: { has: boolean }) {
  const { t } = useLang();
  const { setMe } = useSession();
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [saved, setSaved] = useState(false);
  const act = useAction();
  if (!open) return <><p>{saved ? t('存好了。', 'Saved.') : has ? t('已設定。忘記帶學生證時，在站點輸入學號和密碼。', 'Set. Forgot your card? Type your number and PIN at the station.') : t('設定後，沒帶學生證也能借。', 'Set one to borrow without your card.')}</p><button type="button" className="btn quiet" onClick={() => setOpen(true)}>{has ? t('換密碼', 'Change PIN') : t('設定密碼', 'Set a PIN')}</button></>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act.run(async () => { setMe((await api.setPin(pin)).me); setOpen(false); setPin(''); setSaved(true); }); }}>
      <label>{t('6 位數字', '6 digits')}<input id="new-pin" type="password" inputMode="numeric" autoComplete="new-password" minLength={6} maxLength={6} pattern="[0-9]{6}" value={pin} onChange={(e) => setPin(e.target.value)} required autoFocus /></label>
      <Problem text={act.error} />
      <div className="row"><button className="btn" disabled={act.busy}>{t('存起來', 'Save')}</button><button type="button" className="btn quiet" onClick={() => setOpen(false)}>{t('取消', 'Cancel')}</button></div>
    </form>
  );
}

export function Mine() {
  const { t, lang, pick } = useLang();
  const { me, setMe, refresh } = useSession();
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [hist, setHist] = useState<{ rentals: RentalView[]; ledger: LedgerLine[] } | null>(null);
  const act = useAction();
  const id = me?.id;
  const active = me?.active?.id;

  useEffect(() => { if (me === null) go('/login?next=/me', true); }, [me]);
  useEffect(() => { api.status().then(setStatus).catch(() => {}); }, []);
  useEffect(() => { if (id) api.history().then(setHist).catch(() => {}); }, [id, active]);
  useEffect(() => {
    // Coming back to this page after returning the umbrella should show that it worked
    const on = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', on);
    const timer = active ? setInterval(on, 10_000) : undefined;
    return () => { document.removeEventListener('visibilitychange', on); clearInterval(timer); };
  }, [active, refresh]);

  if (!me) return <main className="wide"><p className="wait">{t('載入中…', 'Loading…')}</p></main>;
  const nameOf = (code: string | null) => { const s = status?.stations.find((x) => x.code === code); return s ? pick(s) : code === 'OFFICE' ? t('學務處', 'Office') : code ?? ''; };
  const card = me.cards[0];
  return (
    <main className="wide mine">
      <div className="side">
        <section>
          <div className={`sid${card ? '' : ' off'}`}>
            <small>{t('數位學生證', 'Student card')}</small>
            <b className="head">{me.name}</b>
            <span>{me.studentNo && <span className="num">{me.studentNo}</span>}{me.className && <span>{t(`${me.className} 班 ${me.seat ?? ''} 號`, `Class ${me.className}, no. ${me.seat ?? ''}`)}</span>}</span>
            <em>{card ? <><Icon name="check" size={18} />{t('嗶一下就能借', 'Just tap to borrow')}</> : t('還沒綁定', 'Not linked yet')}</em>
          </div>
          {card ? <Confirm label={t('卡片掉了，解除綁定', 'Lost it? Unlink')} sure={t('解除後，這張卡就不能借傘了。', "This card won't borrow any more.")} busy={act.busy} onYes={() => act.run(async () => setMe((await api.unlinkCards()).me))} />
            : <p>{t('第一次在站點嗶卡時，掃描螢幕上的 QR code 就會綁好。', 'Tap it at a station and scan the QR code that appears. You only do this once.')}</p>}
        </section>
        <section><h2>{t('沒帶卡片時用的密碼', 'PIN, for days without your card')}</h2>{me.studentNo ? <Pin has={me.hasPin} /> : <p>{t('先填學號才能設定。', 'Add your student number first.')}</p>}</section>
        <section>
          <h2>{t('拿不到上層？', "Can't reach the upper layer?")}</h2>
          <label className="check"><input id="low" type="checkbox" checked={me.low} disabled={act.busy} onChange={(e) => { const low = e.target.checked; void act.run(async () => setMe((await api.setLow(low)).me)); }} />{t('借和還都給我下層的格子', 'Always give me the lower layer')}</label>
        </section>
        <section>
          <h2>{t('帳號', 'Account')}</h2>
          {me.email && <p>{me.email}</p>}
          <div className="row">
            <button type="button" className="btn quiet" onClick={() => act.run(async () => { await api.logout(); setMe(null); go('/', true); })}>{t('登出', 'Sign out')}</button>
            {me.role === 'student' && <Confirm label={t('刪除帳號', 'Delete my account')} busy={act.busy}
              sure={t('姓名、學號、學生證綁定和密碼會立刻刪除，不能復原。', 'Your name, number, card link and PIN are deleted at once. This cannot be undone.')}
              onYes={() => act.run(async () => { await api.erase(); setMe(null); go('/', true); })} />}
          </div>
          <p><A href="/privacy">{t('我們怎麼處理你的資料', 'How we handle your data')}</A></p>
        </section>
      </div>
      <div className="main">
        {me.active ? <Active r={me.active} status={status} /> : (
          <section className="current none"><div><h1>{t('現在沒有借傘', 'No umbrella out')}</h1><p>{t('在站點嗶學生證就能借。', 'Tap your student card at a station to borrow one.')}</p><A href="/" className="btn">{t('哪一站有傘', 'Find an umbrella')}</A></div></section>
        )}
        <Problem text={act.error} />
        {me.needsStudentNo && <StudentNo />}
        {me.owes > 0 && <p className="owes"><Icon name="alert" /><span>{t('未繳', 'You owe')} <b className="num">{money(me.owes, lang)}</b>{t('，請到學務處繳。', '. Pay at the Student Affairs Office.')}</span></p>}
        <section>
          <h2>{t('借傘紀錄', 'Past loans')}</h2>
          {hist && hist.rentals.length === 0 && <p className="fine">{t('還沒有紀錄。', 'Nothing yet.')}</p>}
          <ul className="log">{hist?.rentals.map((r) => (
            <li key={r.id}>
              <i style={{ background: status?.models.find((m) => m.id === r.modelId)?.color }} />
              <span>{nameOf(r.fromStation)}{r.toStation ? ` → ${nameOf(r.toStation)}` : ''}<small>{friendlyTime(r.startedAt, lang)}{r.returnedAt ? t(`，${duration(r.returnedAt - r.startedAt, lang)}`, `, ${duration(r.returnedAt - r.startedAt, lang)}`) : r.status === 'lost' ? t('，遺失', ', lost') : t('，使用中', ', out now')}</small></span>
              <span className="num">{money(r.price + r.lateFee, lang)}</span>
            </li>
          ))}</ul>
        </section>
        {hist && hist.ledger.length > 0 && (
          <section>
            <h2>{t('費用', 'Money')}</h2>
            <ul className="log">{hist.ledger.map((l) => <li key={l.id}><i /><span>{LEDGER[l.kind][lang === 'zh' ? 0 : 1]}<small>{friendlyTime(l.at, lang)}{l.note ? `, ${l.note}` : ''}</small></span><span className="num">{l.amount < 0 ? '−' : ''}NT${Math.abs(l.amount)}</span></li>)}</ul>
          </section>
        )}
      </div>
    </main>
  );
}
