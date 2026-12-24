import { useEffect, useState, type ReactNode } from 'react';
import {
  ApiError, duration, errorText, friendlyTime, layerOf, money, readLink,
  type Me, type ModelOption, type PublicStatus, type RentalView, type ReturnReceipt,
} from '@ckasa/core';
import { Icon, OpenUmbrella, Rack, Umbrella, useLang } from '@ckasa/ui';
import { A, api, keep, nav, Problem, useAction, useNow, useSession } from './lib.tsx';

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
  /** Bringing one back: waiting for it to be hung up, or done */
  const [back, setBack] = useState<{ id: string; layer: 'upper' | 'lower' | null; until: number; receipt: ReturnReceipt | null; done: boolean } | null>(null);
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

  // The same for an umbrella on its way back. The free slots change while we wait, so look at those too.
  const hanging = back && !back.done ? back.id : null;
  useEffect(() => {
    if (!hanging) return;
    const timer = setInterval(async () => {
      try {
        const [{ rental: r }, now] = await Promise.all([api.rental(hanging), api.status()]);
        setStatus(now);
        if (r.status === 'returned') {
          setBack((x) => x && { ...x, done: true, receipt: { modelId: r.modelId, name: '', minutes: Math.round(((r.returnedAt ?? Date.now()) - r.startedAt) / 60_000), price: r.price, lateFee: r.lateFee } });
          void refresh();
        } else setBack((x) => (x && Date.now() > x.until ? null : x));
      } catch { /* next second */ }
    }, 1000);
    return () => clearInterval(timer);
  }, [hanging, refresh]);

  const s = status?.stations.find((x) => x.code === station);
  const giveBack = (rental: RentalView) => act.run(async () => {
    try {
      const r = await api.giveBack(station, pass!.presence);
      if (r.receipt) {
        keep.drop(KEY);
        setMe(r.me);
      }
      setBack({ id: rental.id, layer: r.layer, until: Date.now() + 45_000, receipt: r.receipt, done: r.receipt !== null });
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'presence_expired' || e.code === 'presence_required')) setPass(null);
      throw e;
    }
  });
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
        <div className="show"><Rack slots={s.slots} upper={s.upper} models={status.models} take={taking.slot} /></div>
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

  if (back?.done) {
    const cost = (back.receipt?.price ?? 0) + (back.receipt?.lateFee ?? 0);
    return (
      <main className="taking back">
        <span className="tick"><Icon name="check" size={64} /></span>
        <h1>{t('還好了，謝謝你', 'Returned. Thank you!')}</h1>
        {back.receipt && <p>{t(`借了${back.receipt.minutes < 1 ? '' : ' '}${duration(back.receipt.minutes * 60_000, lang)}`, `Out for ${duration(back.receipt.minutes * 60_000, lang)}`)}{cost > 0 && t(`，費用 ${money(cost, lang)}`, `, ${money(cost, lang)}`)}</p>}
        <A href="/" className="btn light">{t('雨傘現況', 'See the umbrellas')}</A>
      </main>
    );
  }
  if (back && s && status) {
    const free = s.slots.filter((x) => x.state === 'empty').map((x) => x.no);
    const there = free.filter((no) => layerOf(no, s.upper) === back.layer);
    const long = me?.active && model(me.active.modelId)?.long;
    return (
      <main className="taking back">
        <h1>{t('把傘掛進空格', 'Hang it in a free slot')}</h1>
        <div className="show"><Rack slots={s.slots} upper={s.upper} models={status.models} hang={there.length > 0 || long ? there : free} /></div>
        <p>{long && back.layer === 'lower' ? t('這把比較長，請掛下層，聽到「喀」就好', 'This one is long: use the lower layer, until it clicks') : t('握把在上，傘桿往裡推，聽到「喀」就好', 'Handle on top, push the shaft in until it clicks')}</p>
        <p className="num secs" role="timer">{Math.max(0, Math.ceil((back.until - now) / 1000))}</p>
      </main>
    );
  }

  let body: ReactNode;
  if (me === undefined) body = <p className="wait">{t('載入中…', 'Loading…')}</p>;
  else if (taking?.done === 'missed') body = <><p className="lead">{t('時間到了沒拉出來，已經鎖回去，沒有借走也不收錢。', 'Time ran out, so it is locked again. Nothing was borrowed or charged.')}</p><p className="scan"><Icon name="qr" size={40} />{t('還要借的話，再掃一次站點螢幕。', 'Still want it? Scan the station screen again.')}</p></>;
  else if (!me) body = <SignInFirst why={t('登入學校帳號，就能從這一站借傘。', 'Sign in with your school account to borrow from this station.')} next={`/s/${station}`} />;
  else if (me.needsStudentNo) body = <StudentNo />;
  else if (!pass) body = <><p className="scan"><Icon name="qr" size={40} />{me.active ? t('打開相機，掃描站點螢幕上的 QR code，就能還在這裡。', 'Open your camera and scan the QR code on the station screen to return it here.') : t('打開相機，掃描站點螢幕上的 QR code，就能從這裡借。', 'Open your camera and scan the QR code on the station screen to borrow here.')}</p>{me.active && <A href="/me" className="btn quiet">{t('看我的傘', 'See my umbrella')}</A>}</>;
  else if (!online) body = <p className="lead">{errorText('station_offline', lang)}</p>;
  else if (me.active) {
    const mine = me.active;
    const m = model(mine.modelId);
    body = (
      <>
        <p className="lead">{t(`你手上有一把${m ? pick(m) : '傘'}。先掛上去再按，或先按再掛，都可以。`, `You have a ${m ? pick(m) : ''} umbrella out. Hang it up first or press first, either way works.`)}</p>
        <button type="button" className="btn big" disabled={act.busy} onClick={() => giveBack(mine)}>{t('還在這一站', 'Return it here')}</button>
        <A href="/me" className="btn quiet">{t('看我的傘', 'See my umbrella')}</A>
      </>
    );
  }
  else body = (
    <>
      {s && status && <Rack slots={s.slots} upper={s.upper} models={status.models} />}
      <ul className="choices">
        {(options ?? []).map((o) => {
          const m = model(o.modelId);
          return m && (
            <li key={o.modelId}>
              <button type="button" disabled={act.busy || o.available === 0 || o.blocked !== null} onClick={() => borrow(o.modelId)}>
                <span className="art" style={{ background: `color-mix(in oklab, ${m.color} 30%, var(--card))` }}><Umbrella color={m.color} storm={m.long} /></span>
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
      <h1>{me?.active ? (s ? t(`還到${s.nameZh}`, `Return at ${s.nameEn}`) : t('還傘', 'Return')) : s ? t(`從${s.nameZh}借傘`, `Borrow at ${s.nameEn}`) : t('借傘', 'Borrow')}</h1>
      <Problem text={act.error} />
      {body}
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
