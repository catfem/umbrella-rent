import { useEffect, useState, type ReactNode } from 'react';
import {
  ApiError, errorText, friendlyTime, money, readLink, REPORT_KINDS, reportText,
  type Me, type ModelOption, type PublicStatus, type RentalView, type ReportKind,
} from '@ckasa/core';
import { Icon, OpenUmbrella, Rack, Umbrella, useLang } from '@ckasa/ui';
import { A, api, go, keep, nav, Problem, useAction, useNow, useSession } from './lib.tsx';

interface Pass { station: string; presence: string; expiresAt: number }
const KEY = 'pass';
const loadPass = (station: string): Pass | null => {
  try {
    const p = JSON.parse(keep.get(KEY) ?? 'null') as Pass | null;
    return p && p.station === station && p.expiresAt > Date.now() ? p : null;
  } catch {
    return null;
  }
};
// An NFC tap counts once, so never spend the same link twice, even if React mounts us twice
const spent = new Map<string, Promise<Pass>>();
function redeem(url: string): Promise<Pass> | null {
  const link = readLink(url, nav.origin());
  if (link?.to !== 'station') return null;
  let p = spent.get(url);
  if (!p) {
    p = api.presence(link.proof).then((r) => {
      const pass = { station: r.station, presence: r.presence, expiresAt: r.expiresAt };
      keep.set(KEY, JSON.stringify(pass));
      return pass;
    });
    spent.set(url, p);
  }
  return p;
}

export function SignInFirst({ why, next }: { why: ReactNode; next: string }) {
  const { t } = useLang();
  return <><p className="lead">{why}</p><A className="btn big" href={`/login?next=${encodeURIComponent(next)}`}>{t('登入', 'Sign in')}</A></>;
}

/** Google tells us who you are but only half of your student number, so we ask once and check it fits. */
export function StudentNo() {
  const { t } = useLang();
  const { setMe } = useSession();
  const [no, setNo] = useState('');
  const act = useAction();
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void act.run(async () => setMe((await api.setStudentNo(no)).me)); }}>
      <h2>{t('你的學號是？', "What's your student number?")}</h2>
      <p>{t('只問這一次，用來和學校名單對應。', 'We ask once, to match you to the school list.')}</p>
      <label>{t('學號（8 位數字）', 'Student number (8 digits)')}<input id="student-no" inputMode="numeric" maxLength={12} value={no} onChange={(e) => setNo(e.target.value)} required /></label>
      <Problem text={act.error} />
      <button className="btn big" disabled={act.busy}>{t('確認', 'Confirm')}</button>
    </form>
  );
}

export function Borrow({ station }: { station: string }) {
  const { t, lang, pick } = useLang();
  const { me, setMe, refresh } = useSession();
  const now = useNow(500);
  const [pass, setPass] = useState<Pass | null>(() => loadPass(station));
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [options, setOptions] = useState<ModelOption[] | null>(null);
  const [online, setOnline] = useState(true);
  const [taking, setTaking] = useState<{ rental: RentalView; slot: number; until: number; done: 'taken' | 'missed' | null } | null>(null);
  const act = useAction();

  useEffect(() => {
    api.status().then(setStatus).catch(() => {});
    const p = redeem(nav.href());
    if (!p) return;
    nav.tidy();
    p.then(setPass).catch((e: unknown) => act.setCode(e instanceof ApiError ? e.code : 'internal'));
  }, []);

  const ready = me && !me.needsStudentNo;
  useEffect(() => {
    if (!ready) return;
    api.options(station).then((o) => { setOptions(o.options); setOnline(o.online); }).catch((e: unknown) => act.setCode(e instanceof ApiError ? e.code : 'internal'));
  }, [ready, station]);

  // While the slot is open, ask how it is going
  const waiting = taking && !taking.done ? taking.rental.id : null;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(async () => {
      try {
        const { rental } = await api.rental(waiting);
        if (rental.status === 'reserved') return;
        setTaking((x) => x && { ...x, rental, done: rental.status === 'cancelled' ? 'missed' : 'taken' });
        void refresh();
      } catch { /* next second */ }
    }, 900);
    return () => clearInterval(timer);
  }, [waiting, refresh]);

  const s = status?.stations.find((x) => x.code === station);
  const model = (id: string) => status?.models.find((m) => m.id === id);
  const borrow = (modelId: string) => act.run(async () => {
    try {
      const r = await api.borrow(station, modelId, pass!.presence);
      setTaking({ rental: r.rental, slot: r.slot, until: Date.now() + r.pickupSeconds * 1000, done: null });
      keep.drop(KEY);
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'presence_expired' || e.code === 'presence_required')) setPass(null);
      if (e instanceof ApiError && e.code === 'model_unavailable') setOptions((await api.options(station)).options);
      throw e;
    }
  });

  if (taking && !taking.done && s && status) {
    return (
      <main className="taking">
        <h1>{t('拉出這一把', 'Pull this one out')}</h1>
        <p className="giant num">{taking.slot}</p>
        <div className="show"><Rack slots={s.slots} models={status.models} take={taking.slot} /></div>
        <p>{t('握住把手，往自己的方向拉', 'Hold the handle and pull it towards you')}</p>
        <p className="num secs" role="timer">{Math.max(0, Math.ceil((taking.until - now) / 1000))}</p>
      </main>
    );
  }
  if (taking?.done === 'taken') {
    return (
      <main className="taking taken">
        <h1>{t('借好了，路上小心', 'All yours. Stay dry!')}</h1>
        <p>{t(`${friendlyTime(taking.rental.dueAt, lang)} 前，還到任何一站`, `Return it to any station by ${friendlyTime(taking.rental.dueAt, lang)}`)}</p>
        <A href="/me" className="btn light">{t('看我的傘', 'See my umbrella')}</A>
        <OpenUmbrella color={model(taking.rental.modelId)?.color ?? '#c2a878'} />
      </main>
    );
  }

  let body: ReactNode;
  if (me === undefined) body = <p className="wait">{t('載入中…', 'Loading…')}</p>;
  else if (taking?.done === 'missed') body = <><p className="lead">{t('時間到了沒拉出來，已經鎖回去，沒有借走也不收錢。', 'Time ran out, so it is locked again. Nothing was borrowed or charged.')}</p><p className="scan"><Icon name="qr" size={40} />{t('還要借的話，再掃一次站點螢幕。', 'Still want it? Scan the station screen again.')}</p></>;
  else if (!me) body = <SignInFirst why={t('登入學校帳號，就能從這一站借傘。', 'Sign in with your school account to borrow from this station.')} next={`/s/${station}`} />;
  else if (me.needsStudentNo) body = <StudentNo />;
  else if (me.active) body = <><p className="lead">{errorText('already_renting', lang)}</p><A href="/me" className="btn big">{t('看我的傘', 'See my umbrella')}</A></>;
  else if (!pass) body = <p className="scan"><Icon name="qr" size={40} />{t('打開相機，掃描站點螢幕上的 QR code，就能從這裡借。', 'Open your camera and scan the QR code on the station screen to borrow here.')}</p>;
  else if (!online) body = <p className="lead">{errorText('station_offline', lang)}</p>;
  else body = (
    <>
      {s && status && <Rack slots={s.slots} models={status.models} />}
      <ul className="choices">
        {(options ?? []).map((o) => {
          const m = model(o.modelId);
          return m && (
            <li key={o.modelId}>
              <button type="button" disabled={act.busy || o.available === 0 || o.blocked !== null} onClick={() => borrow(o.modelId)}>
                <span className="art" style={{ background: `color-mix(in oklab, ${m.color} 30%, var(--card))` }}><Umbrella color={m.color} storm={m.id === 'storm'} beacon={m.hasBeacon} /></span>
                <span><b className="head">{pick(m)}</b><small>{lang === 'zh' ? m.descZh : m.descEn}</small><small>{o.available === 0 ? t('這站沒有了', 'None left here') : o.blocked ? errorText(o.blocked, lang) : t(`還有 ${o.available} 把`, `${o.available} left`)}</small></span>
                <span className="num price">{money(o.price, lang)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {options?.every((o) => o.available === 0) ? <A href="/" className="btn big">{t('看哪一站還有傘', 'Find one at another station')}</A>
        : <p className="fine">{t('按下去就會開鎖，請站在站點前面。', 'It unlocks as soon as you tap, so stand at the station.')}</p>}
    </>
  );
  return (
    <main className="narrow">
      <h1>{s ? t(`從${s.nameZh}借傘`, `Borrow at ${s.nameEn}`) : t('借傘', 'Borrow')}</h1>
      <Problem text={act.error} />
      {body}
      {me === null || !me?.active ? null : <button type="button" className="textual" onClick={() => api.me().then((r) => setMe(r.me))}>{t('我已經還了', "I've returned it")}</button>}
    </main>
  );
}

export function LinkCard({ code }: { code: string }) {
  const { t } = useLang();
  const { me, setMe } = useSession();
  const [done, setDone] = useState<Me | null>(null);
  const act = useAction();
  return (
    <main className="narrow">
      <h1>{done ? t('學生證綁好了', 'Your card is linked') : t('綁定學生證', 'Link your student card')}</h1>
      <Problem text={act.error} />
      {done ? (
        <><span className="tick"><Icon name="check" size={64} /></span><p className="lead">{t('看看站點螢幕，可以直接選傘了。下次嗶一下就能借。', 'Look at the station screen: you can choose an umbrella now. Next time, just tap.')}</p><A href="/" className="btn quiet">{t('雨傘現況', 'See the umbrellas')}</A></>
      ) : me === undefined ? <p className="wait">{t('載入中…', 'Loading…')}</p>
        : !me ? <SignInFirst why={t('登入學校帳號，把剛剛嗶的那張卡綁到你名下。', 'Sign in with your school account to link the card you just tapped.')} next={`/link/${code}`} />
        : me.needsStudentNo ? <StudentNo />
        : (
          <>
            <p className="lead">{t(`把剛剛嗶的卡綁到 ${me.name}（${me.studentNo}）？`, `Link the card you just tapped to ${me.name} (${me.studentNo})?`)}</p>
            {me.cards.length > 0 && <p className="fine">{t('你之前綁過一張卡，換成這張之後，舊的就不能用了。', 'You already have a card. This one replaces it, and the old one stops working.')}</p>}
            <button type="button" className="btn big" disabled={act.busy} onClick={() => act.run(async () => { const r = await api.linkCard(code); setMe(r.me); setDone(r.me); })}>{t('綁定這張卡', 'Link this card')}</button>
            <p className="fine">{t('不是你的卡？直接關掉這一頁就好。', 'Not your card? Just close this page.')}</p>
          </>
        )}
    </main>
  );
}

/** What the QR sticker on an umbrella's handle opens. */
export function Report({ label }: { label: string }) {
  const { t, lang, pick } = useLang();
  const { me } = useSession();
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [modelId, setModelId] = useState<string | null>(null);
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const act = useAction();
  useEffect(() => {
    api.status().then(setStatus).catch(() => {});
    api.umbrella(label).then((u) => setModelId(u.modelId)).catch((e: unknown) => act.setCode(e instanceof ApiError ? e.code : 'internal'));
  }, [label]);
  const m = status?.models.find((x) => x.id === modelId);
  return (
    <main className="narrow">
      <h1>{sent ? t('收到，謝謝你', 'Thank you') : t(`傘 ${label}`, `Umbrella ${label}`)}</h1>
      {m && !sent && <p className="lead">{pick(m)}</p>}
      <Problem text={act.error} />
      {sent ? <><p className="lead">{t('我們會把它收下來修好。', "We'll take it out and fix it.")}</p><A href="/" className="btn quiet">{t('雨傘現況', 'See the umbrellas')}</A></>
        : modelId && (
          <>
            <p>{t('撿到這把傘？推進任何一站的空格就好，不用登入。', 'Found it? Push it into a free slot at any station. No need to sign in.')}</p>
            {me === null ? <SignInFirst why={t('傘壞了？登入後可以回報。', 'Is it broken? Sign in to report it.')} next={`/u/${label}`} /> : me && (
              <form className="panel" onSubmit={(e) => { e.preventDefault(); if (kind) void act.run(async () => { await api.report(label, kind, note); setSent(true); }); }}>
                <h2>{t('哪裡壞了？', "What's wrong with it?")}</h2>
                <div className="chips" role="radiogroup">{REPORT_KINDS.map((k) => <button type="button" key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{reportText(k, lang)}</button>)}</div>
                <label>{t('補充說明（可不填）', 'Anything to add (optional)')}<textarea id="note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
                <button className="btn big" disabled={!kind || act.busy}>{t('送出', 'Send')}</button>
              </form>
            )}
          </>
        )}
      {act.code === 'umbrella_unknown' && <button type="button" className="btn quiet" onClick={() => go('/')}>{t('雨傘現況', 'See the umbrellas')}</button>}
    </main>
  );
}
