import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  clock, duration, errorText, friendlyTime, money, reportText,
  type KioskIntent, type KioskScreen, type KioskState, type Lang, type ReportKind,
} from '@ckasa/core';
import { Icon, LangContext, OpenUmbrella, Rack, Scene, skyFor, Umbrella, useLang } from '@ckasa/ui';
import { create } from 'qrcode';

type Send = (i: KioskIntent) => void;
type On<S extends KioskScreen['s']> = { state: KioskState; screen: Extract<KioskScreen, { s: S }>; send: Send };

function useNow(state: KioskState | null): number {
  // The station's clock counts, not this browser's
  const skew = useMemo(() => (state ? state.now - Date.now() : 0), [state]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return now + skew;
}

function Qr({ text }: { text: string }) {
  const { n, d } = useMemo(() => {
    const m = create(text, { errorCorrectionLevel: 'M' }).modules;
    let path = '';
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return { n: m.size, d: path };
  }, [text]);
  return (
    <svg className="qr" viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label="QR code" shapeRendering="crispEdges">
      <rect x="-3" y="-3" width={n + 6} height={n + 6} rx="1.5" fill="#fff" />
      <path d={d} fill="#17262b" />
    </svg>
  );
}

/** A bar that empties until `until`, drawn by CSS so a slow Pi stays smooth. */
function Countdown({ until, now }: { until: number; now: number }) {
  const [left] = useState(() => Math.max(0, until - now));
  return <div className="count" key={until}><i style={{ animationDuration: `${left}ms` }} /></div>;
}

function Idle({ state, send }: { state: KioskState; send: Send }) {
  const { t } = useLang();
  const available = state.slots.filter((s) => s.state === 'docked').length;
  const free = state.slots.filter((s) => s.state === 'empty').length;
  const w = state.weather;
  const { sky, raining } = skyFor(w, state.now);
  // Nothing here can take or give an umbrella: say so, and send them on
  const dead = state.slots.length > 0 && available + free === 0;
  return (
    <main className="idle">
      <div className="stage">
        <Scene sky={sky} raining={raining} />
        <Rack slots={state.slots} upper={state.upper} models={state.models} />
      </div>
      <section className="ask">
        <h1>{dead ? t('這站維修中', 'Out of service') : available ? t('嗶學生證，借一把傘', 'Tap your card to borrow') : t('這站的傘借完了', 'All umbrellas are out')}</h1>
        {dead ? <p className="flag"><Icon name="tool" size={30} />{t('借傘、還傘請到別站，很快就修好。', 'Please borrow and return at another station.')}</p> : !state.hardwareOk && <p className="flag"><Icon name="alert" size={30} />{t('感應器維修中，請用手機掃碼借傘', 'Card reader is down. Use your phone instead.')}</p>}
        {!dead && <div className="ways">
          {state.qrUrl ? (
            <div className="way phone">
              <Qr text={state.qrUrl} />
              <p><b>{t('用手機', 'By phone')}</b>{available ? t('掃描後選傘，馬上開鎖', 'Scan to choose') : t('掃描看哪一站還有傘', 'Scan to find one elsewhere')}</p>
            </div>
          ) : (
            <div className="way phone off">
              <Icon name="signal" size={56} />
              <p><b>{t('網路中斷', 'Network is down')}</b>{t('還傘照常，學生證仍可借基本款。', 'Returns work as usual. Your card still gets you a basic umbrella.')}</p>
            </div>
          )}
          <div className="way back">
            <p><b>{t('還傘', 'Returning?')}</b>{free
              ? t('掛進空格，聽到「喀」，再嗶一下學生證。', 'Hang it in a free slot until it clicks, then tap your card.')
              : t('這站滿了，請還到別站。', 'This station is full. Please use another one.')}</p>
            <p className="free"><span className="num">{free}</span>{t('個空格', free === 1 ? 'free slot' : 'free slots')}</p>
          </div>
        </div>}
        {available > 0 && <button type="button" className="plain" onClick={() => send({ i: 'keypad' })}><Icon name="key" size={30} />{t('沒帶學生證？用學號借', 'No card? Use your student number')}</button>}
      </section>
      {!dead && state.hardwareOk && <p className="here"><Icon name="down" size={40} />{t('學生證放這裡', 'Hold your card here')}<Icon name="down" size={40} /></p>}
    </main>
  );
}

function Choose({ state, screen, send, now }: On<'choose'> & { now: number }) {
  const { t, lang, pick } = useLang();
  const auto = state.models.find((m) => m.isDefault && screen.options.some((o) => o.modelId === m.id && o.available > 0 && !o.blocked));
  const left = Math.max(0, Math.ceil((screen.until - now) / 1000));
  return (
    <main className="sheet">
      <h1>{t(`${screen.name}，要哪一把？`, `Hi ${screen.name}. Which one?`)}</h1>
      <ul className="options">
        {screen.options.map((o) => {
          const m = state.models.find((x) => x.id === o.modelId);
          if (!m) return null;
          const off = o.available === 0 || o.blocked !== null;
          return (
            <li key={o.modelId}>
              <button type="button" disabled={off} className={m.id === auto?.id ? 'auto' : ''} onClick={() => send({ i: 'choose', modelId: o.modelId })}>
                <span className="art" style={{ background: `color-mix(in oklab, ${m.color} 26%, #fff)` }}><Umbrella color={m.color} storm={m.long} /></span>
                <span className="what">
                  <b className="head">{pick(m)}</b>
                  <span>{lang === 'zh' ? m.descZh : m.descEn}</span>
                  <span className="stock">{o.available === 0 ? t('這站沒有了', 'None left here') : o.blocked ? errorText(o.blocked, lang) : t(`還有 ${o.available} 把`, `${o.available} left`)}</span>
                </span>
                <span className="price num">{money(o.price, lang)}</span>
              </button>
              {m.id === auto?.id && <Countdown until={screen.until} now={now} />}
            </li>
          );
        })}
      </ul>
      {auto && <p className="hint">{t(`沒選的話，${left} 秒後借${pick(auto)}`, `${pick(auto)} in ${left} s if you don't choose`)}</p>}
      {screen.owes > 0 && <p className="hint">{t(`目前未繳 ${money(screen.owes, lang)}，請到學務處繳清`, `You owe ${money(screen.owes, lang)}. Pay at the Student Affairs Office.`)}</p>}
      <Cancel send={send} />
    </main>
  );
}

function Take({ state, screen, now, send }: On<'take'> & { now: number }) {
  const { t, lang } = useLang();
  return (
    <main className="field go">
      <h1>{t('拉出這一把', 'Pull this one out')}</h1>
      <p className="giant num" aria-label={t(`${screen.slot} 號`, `slot ${screen.slot}`)}>{screen.slot}</p>
      <div className="show"><Rack slots={state.slots} upper={state.upper} models={state.models} take={screen.slot} /></div>
      <p className="big">{t('握住把手，往自己的方向拉', 'Hold the handle and pull it towards you')}</p>
      {screen.lower && <button type="button" className="swap" onClick={() => send({ i: 'lower' })}><Icon name="down" size={34} />{t('太高了，換下層的', 'Too high? Take one from the lower layer')}</button>}
      <Countdown until={screen.until} now={now} />
      <p className="small">
        {screen.dueAt > 0 && t(`${friendlyTime(screen.dueAt, lang, now)} 前還到任何一站`, `Return to any station by ${friendlyTime(screen.dueAt, lang, now)}`)}
        {screen.price > 0 && ` · ${money(screen.price, lang)}`}
      </p>
    </main>
  );
}

function Taken({ state, screen, now }: On<'taken'> & { now: number }) {
  const { t, lang } = useLang();
  const color = state.models.find((m) => m.id === screen.modelId)?.color ?? '#c2a878';
  return (
    <main className="field go taken">
      <i className="rain" /><i className="rain near" />
      <h1>{t('借好了，路上小心', 'All yours. Stay dry!')}</h1>
      {screen.dueAt > 0 ? <p className="big">{t(`${friendlyTime(screen.dueAt, lang, now)} 前`, `Back by ${friendlyTime(screen.dueAt, lang, now)}`)}<br />{t('還到任何一站', 'at any station')}</p>
        : <p className="big">{t('下個上課日放學前，還到任何一站', 'Return it to any station by the end of the next school day')}</p>}
      <p className="small">{t('還傘：掛進空格，再嗶學生證', 'To return: hang it up, then tap your card')}</p>
      <OpenUmbrella color={color} />
    </main>
  );
}

const FAULTS: ReportKind[] = ['broken_rib', 'torn', 'wont_open', 'wont_close', 'handle', 'dirty'];

/** Tapped with an umbrella out: hang it up. */
function Hang({ state, screen, send, now }: On<'hang'> & { now: number }) {
  const { t, lang } = useLang();
  const long = state.models.find((m) => m.id === screen.modelId)?.long && screen.layer === 'lower';
  return (
    <main className="field back">
      <h1>{screen.name ? t(`${screen.name}，把傘掛回來`, `${screen.name}, hang it up here`) : t('還傘：把傘掛上去', 'Returning? Hang it up')}</h1>
      <div className="show"><Rack slots={state.slots} upper={state.upper} models={state.models} hang={screen.slots} /></div>
      <p className="big">{long ? t('這把比較長，請掛下層亮燈的空格', 'This one is long: use a lit slot in the lower layer') : t('掛進亮燈的空格', 'Use a slot that is lit')}<br />{t('握把在上，傘桿往裡推，聽到「喀」就好', 'Handle on top, push the shaft in until it clicks')}</p>
      <Countdown until={screen.until} now={now} />
      <p className="small">{screen.dueAt > 0
        ? screen.overdue ? t(`原本該在 ${friendlyTime(screen.dueAt, lang, now)} 前還`, `It was due ${friendlyTime(screen.dueAt, lang, now)}`) : t(`${friendlyTime(screen.dueAt, lang, now)} 前還就可以`, `Not due until ${friendlyTime(screen.dueAt, lang, now)}`)
        : t('網路中斷，這張卡現在只能還傘', 'The network is down. This card can return, not borrow, for now')}
        {screen.name && <><br />{t('早就掛回去、忘了嗶卡？用手機在「我的」告訴我們', 'Hung it up before and forgot to tap? Tell us on your phone, under Me')}</>}
      </p>
      <Cancel send={send} />
    </main>
  );
}

/** Hung up without a tap. One thing left to do, so it is the only thing here. */
function Claim({ state, screen, send, now }: On<'claim'> & { now: number }) {
  const { t } = useLang();
  return (
    <main className="field ask-card">
      <h1>{t('再嗶一下\n學生證就還好了', 'Now tap your card to finish')}</h1>
      <p className="big">{t(`${screen.slot} 號收到一把傘。\n不嗶卡，我們不知道是誰還的。`, `Slot ${screen.slot} has an umbrella. Without your card we can't tell whose it was.`)}</p>
      <div className="show"><Rack slots={state.slots} upper={state.upper} models={state.models} ask={screen.slot} /></div>
      <button type="button" className="swap" onClick={() => send({ i: 'keypad' })}><Icon name="key" size={34} />{t('沒帶學生證？用學號', 'No card? Use your student number')}</button>
      <Countdown until={screen.until} now={now} />
      {state.hardwareOk && <p className="here"><Icon name="down" size={40} />{t('學生證放這裡', 'Hold your card here')}<Icon name="down" size={40} /></p>}
    </main>
  );
}

function Returned({ screen, send }: On<'returned'>) {
  const { t, lang } = useLang();
  const r = screen.receipt;
  return (
    <main className="field calm">
      <span className="badge"><Icon name="check" size={130} /></span>
      <h1>{r?.name ? t(`還好了，謝謝${r.name}`, `Returned. Thanks, ${r.name}`) : t('還好了，謝謝你', 'Returned. Thank you')}</h1>
      {r && (
        <p className="big">
          {t(`借了${r.minutes < 1 ? '' : ' '}${duration(r.minutes * 60_000, lang)}`, `Out for ${duration(r.minutes * 60_000, lang)}`)}
          {r.price + r.lateFee > 0 && <><br />{t('費用', 'Cost')} {money(r.price + r.lateFee, lang)}{r.lateFee > 0 && t(`（含逾期 ${money(r.lateFee, lang)}）`, ` (${money(r.lateFee, lang)} late)`)}</>}
        </p>
      )}
      <section className="ask-fault">
        {screen.reported ? <p className="big">{t('收到了，我們會把它修好。', "Thanks for telling us. We'll fix it.")}</p> : (
          <>
            <h2>{t('傘有問題嗎？點一下告訴我們', 'Anything wrong with it? Tap to tell us')}</h2>
            <ul>{FAULTS.map((k) => <li key={k}><button type="button" onClick={() => send({ i: 'report', kind: k })}>{reportText(k, lang)}</button></li>)}</ul>
          </>
        )}
      </section>
    </main>
  );
}

function LinkCard({ screen, send }: On<'link'>) {
  const { t } = useLang();
  return (
    <main className="sheet center">
      <h1>{t('第一次用這張學生證', 'First time with this card')}</h1>
      <p className="big">{t('用手機掃描，登入學校帳號就綁定好了。只要做一次。', 'Scan with your phone and sign in with your school account. You only do this once.')}</p>
      <Qr text={screen.url} />
      <p className="code num">{screen.code.replace(/(.{4})(?=.)/, '$1 ')}</p>
      <button type="button" className="main" onClick={() => send({ i: 'keypad' })}><Icon name="key" size={34} />{t('沒有手機？用學號和密碼', 'No phone? Use number and PIN')}</button>
      <Cancel send={send} />
    </main>
  );
}

function Keypad({ screen, send }: On<'keypad'>) {
  const { t, lang } = useLang();
  const [no, setNo] = useState('');
  const [pin, setPin] = useState('');
  const onPin = no.length === 8;
  useEffect(() => { if (screen.error) setPin(''); }, [screen.error, screen.busy]);
  const press = (k: string) => {
    send({ i: 'activity' });
    if (screen.busy) return;
    if (k === '<') {
      if (onPin && pin) setPin(pin.slice(0, -1));
      else setNo(no.slice(0, -1));
    } else if (!onPin) setNo(no + k);
    else if (pin.length < 6) {
      const next = pin + k;
      setPin(next);
      if (next.length === 6) send({ i: 'login', studentNo: no, pin: next });
    }
  };
  const boxes = (value: string, n: number, hide: boolean, on: boolean) => (
    <span className={`boxes num${on ? ' on' : ''}`}>{Array.from({ length: n }, (_, i) => <i key={i} className={i === value.length && on ? 'cur' : ''}>{value[i] ? (hide ? '●' : value[i]) : ''}</i>)}</span>
  );
  return (
    <main className="sheet">
      <h1>{screen.linking ? t('輸入學號，綁定這張卡', 'Enter your number to link this card') : t('用學號借傘', 'Borrow with your student number')}</h1>
      <div className="entry">
        <p><b>{t('學號', 'Student number')}</b>{boxes(no, 8, false, !onPin)}</p>
        <p><b>{t('6 位數密碼', '6-digit PIN')}</b>{boxes(pin, 6, true, onPin)}</p>
      </div>
      <p className={`hint${screen.error ? ' bad' : ''}`} role="status">{screen.busy ? t('確認中…', 'Checking…') : screen.error ? errorText(screen.error, lang) : t('密碼在 App 或網頁的「我的」設定', 'Set your PIN in the app or on the web, under Me')}</p>
      <div className="pad num">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].map((k, i) => (k ? (
          <button type="button" key={k} disabled={screen.busy} aria-label={k === '<' ? t('刪除', 'Delete') : k} onPointerDown={() => press(k)} onKeyDown={(e) => { if (e.key === 'Enter') press(k); }}>{k === '<' ? <Icon name="erase" size={44} /> : k}</button>
        ) : <span key={i} />))}
      </div>
      <Cancel send={send} />
    </main>
  );
}

function Message({ screen, send }: On<'message'>) {
  const { t, lang } = useLang();
  const own: Partial<Record<typeof screen.code, [string, string, string, string]>> = {
    not_taken: ['時間到，先鎖回去了', '還要借的話，再嗶一次學生證。', 'Time is up, so we locked it again', 'Still want it? Tap your card once more.'],
    offline: ['網路斷了，現在不能借傘', '還傘請先掛上去，網路恢復後再來嗶一次學生證。', 'The network is down', 'No borrowing for now. To return, hang it up, and tap your card once we are back.'],
    lower_full: ['下層剛好滿了', '這把傘比較長，上層掛不下，請還到別站。', 'The lower layer is full', 'This one is too long for the upper layer. Please use another station.'],
    jammed: ['這格卡住了，沒有借出', '我們已經通知學務處。請再嗶一次，換一把。', 'That slot is stuck', "Nothing was borrowed. We've told the office. Tap again for another."],
    starting: ['準備中', '再等幾秒鐘。', 'Starting up', 'Just a few seconds.'],
    phone_tapped: ['手機請掃 QR code', '感應區只認實體學生證。', 'Phones use the QR code', 'The reader only knows real student cards.'],
  };
  const o = own[screen.code];
  return (
    <main className={`sheet center tone-${screen.tone}`}>
      <span className={`badge ${screen.tone}`}><Icon name={screen.code === 'phone_tapped' ? 'phone' : screen.tone === 'info' ? 'clock' : 'alert'} size={120} /></span>
      <h1>{o ? t(o[0], o[2]) : screen.name ? t(`${screen.name}，現在不能借`, `Sorry ${screen.name}`) : t('現在不能借', 'Not right now')}</h1>
      <p className="big">{o ? t(o[1], o[3]) : errorText(screen.code, lang)}</p>
      <Cancel send={send} label={t('知道了', 'Got it')} />
    </main>
  );
}

const Cancel = ({ send, label }: { send: Send; label?: string }) => {
  const { t } = useLang();
  return <button type="button" className="cancel" onClick={() => send({ i: 'cancel' })}>{label ?? t('取消', 'Cancel')}</button>;
};

export function Kiosk({ state, send, home = 'zh' }: { state: KioskState | null; send: Send; home?: Lang }) {
  const [lang, setLang] = useState<Lang>(home);
  useEffect(() => setLang(home), [home]);
  const now = useNow(state);
  const screen = state?.screen;
  // The next person starts in the station's own language again
  useEffect(() => {
    if (lang === home || screen?.s !== 'idle') return;
    const t = setTimeout(() => setLang(home), 45_000);
    return () => clearTimeout(t);
  }, [lang, home, screen]);

  let body: ReactNode;
  if (!state || !screen) body = <main className="sheet center"><h1>{lang === 'zh' ? '準備中…' : 'Starting…'}</h1></main>;
  else {
    const p = { state, send };
    switch (screen.s) {
      case 'idle': body = <Idle {...p} />; break;
      case 'checking': body = <main className="sheet center"><span className="spin" /><h1>{lang === 'zh' ? '確認中' : 'One moment'}</h1></main>; break;
      case 'choose': body = <Choose {...p} screen={screen} now={now} />; break;
      case 'take': body = <Take {...p} screen={screen} now={now} />; break;
      case 'taken': body = <Taken {...p} screen={screen} now={now} />; break;
      case 'returned': body = <Returned {...p} screen={screen} />; break;
      case 'hang': body = <Hang {...p} screen={screen} now={now} key={screen.until} />; break;
      case 'claim': body = <Claim {...p} screen={screen} now={now} key={screen.until} />; break;
      case 'link': body = <LinkCard {...p} screen={screen} />; break;
      case 'keypad': body = <Keypad {...p} screen={screen} />; break;
      case 'message': body = <Message {...p} screen={screen} />; break;
    }
  }
  const w = state?.weather;
  return (
    <LangContext value={{ lang, setLang }}>
      <div className="kiosk" lang={lang === 'zh' ? 'zh-Hant' : 'en'} data-screen={screen?.s ?? 'starting'} onPointerDown={() => screen?.s === 'choose' && send({ i: 'activity' })}>
        <header>
          <p className="where head">{state ? (lang === 'zh' ? state.station.nameZh : state.station.nameEn) : 'CKasa'}</p>
          {w && <p className="sky"><Icon name={w.rainNow || w.rainChance >= 50 ? 'rain' : 'sun'} size={34} /><span className="num">{w.tempC}°</span><span>{w.rainNow ? (lang === 'zh' ? '下雨中' : 'raining') : w.rainAt ? (lang === 'zh' ? `${clock(w.rainAt)} 可能下雨` : `rain ~${clock(w.rainAt)}`) : lang === 'zh' ? `降雨 ${w.rainChance}%` : `rain ${w.rainChance}%`}</span></p>}
          <p className="time num">{clock(now)}</p>
          <button type="button" className="lang" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'English' : '中文'}</button>
        </header>
        {body}
      </div>
    </LangContext>
  );
}
