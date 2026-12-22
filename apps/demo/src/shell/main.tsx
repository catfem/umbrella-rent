import { StrictMode, useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import type { KioskState, Lang, SlotView } from '@ckasa/core';
import { Icon, LangContext, Logo, Rack, Scene, skyFor, Umbrella, useLang, type IconName } from '@ckasa/ui';
import '@ckasa/ui/base.css';
import './shell.css';
import type { Down, Up } from '../shared.ts';
import { ORIGIN } from '../shared.ts';
import type { World } from '../world/world.ts';

type Who = 'phone' | 'office' | 'kiosk';
type Body<T> = T extends { ckasa: true } ? Omit<T, 'ckasa'> : never;
const theme = () => document.documentElement.dataset.theme ?? '';

/** A frame drawn at its true size and scaled to fit, so its own layout rules still hold. */
function Device({ who, src, w, h, title, frame }: { who: Who; src: string; w: number; h: number; title: string; frame: RefObject<HTMLIFrameElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setK(e!.contentRect.width / w));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [w]);
  return (
    <div className={`screen ${who}`} ref={box} style={{ aspectRatio: `${w} / ${h}` }}>
      <iframe ref={frame} src={src} title={title} width={w} height={h} style={{ transform: `scale(${k})` }} />
    </div>
  );
}

const RAIN = { zh: ['下雨了。', '嗶一下，拿把傘。'], en: ["It's raining.", 'Tap, and take one.'] };
/** Breaks between sentences, never inside one */
const Say = ({ lines }: { lines: string[] }) => <h1>{lines.map((l) => <span key={l}>{l} </span>)}</h1>;

interface Hand { tag: string; label: string; modelId: string; from: string }

function Demo({ world }: { world: World }) {
  const { lang, setLang, t, pick } = useLang();
  const [code, setCode] = useState('CK1');
  const [hand, setHand] = useState<Hand | null>(null);
  const [done, setDone] = useState(false);
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const [tapped, setTapped] = useState(0);
  const phone = useRef<HTMLIFrameElement>(null);
  const kiosk = useRef<HTMLIFrameElement>(null);
  const office = useRef<HTMLIFrameElement>(null);
  const rack = useRef<HTMLDivElement>(null);
  const [first] = useState(() => new URLSearchParams({ lang, theme: theme() }).toString());

  const tick = useRef(0);
  useSyncExternalStore(useCallback((fn) => world.onChange(() => { tick.current++; fn(); }), [world]), () => tick.current);
  const state: KioskState = world.kiosk(code);
  const status = world.status();
  const post = world.posts.find((p) => p.code === code)!;

  const tell = (f: RefObject<HTMLIFrameElement | null>, m: Body<Down>) => f.current?.contentWindow?.postMessage({ ckasa: true, ...m }, '*');
  useEffect(() => {
    tell(kiosk, { t: 'state', state });
    tell(phone, { t: 'status', status });
    tell(office, { t: 'status', status });
  });
  useEffect(() => {
    const look = () => [phone, kiosk, office].forEach((f) => tell(f, { t: 'look', lang, theme: theme() }));
    look();
    const mo = new MutationObserver(look);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, [lang]);

  const note = (text: string) => setSay({ text, n: Date.now() });
  useEffect(() => {
    if (!say) return;
    const id = setTimeout(() => setSay(null), 4500);
    return () => clearTimeout(id);
  }, [say]);

  useEffect(() => {
    const on = async (e: MessageEvent) => {
      const who = ([['phone', phone], ['office', office], ['kiosk', kiosk]] as const).find(([, f]) => f.current?.contentWindow === e.source)?.[0];
      const m = e.data as Up;
      if (!who || m?.ckasa !== true) return;
      const f = { phone, office, kiosk }[who];
      if (m.t === 'hello') {
        if (who === 'kiosk') tell(f, { t: 'state', state: world.kiosk(code) });
        else tell(f, { t: 'status', status: world.status() });
      }
      if (m.t === 'intent' && who === 'kiosk') post.station.intent(m.intent);
      if (m.t === 'req' && who !== 'kiosk') tell(f, { t: 'res', id: m.id, ...(await world.request(who, m.method, m.path, m.body)) });
      if (m.t === 'blocked') note(t('示範頁不能存檔。實際系統會下載 CSV。', "This demo can't save files. The real one downloads a CSV."));
    };
    addEventListener('message', on);
    return () => removeEventListener('message', on);
  });

  // --- your hands ---

  const shake = (no: number) => rack.current?.querySelectorAll('.slot')[no - 1]?.animate(
    [0, -4, 4, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
  const tap = (uid: string) => {
    setSay(null);
    setDone(false);
    setTapped((n) => n + 1);
    post.bus.tap(uid);
    kiosk.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const touch = (s: SlotView) => {
    if (s.state === 'docked') {
      if (hand) return shake(s.no), note(t('手上已經有一把了，先把它推進空格。', 'Your hands are full. Push that one into a free slot first.'));
      const tag = post.bus.pull(s.no);
      if (tag === null) return shake(s.no), note(t('鎖著，拉不動。先嗶卡，或用手機借。', "It's locked. Tap a card first, or borrow by phone."));
      const u = world.umbrella(tag);
      setSay(null);
      setHand(u && { tag, ...u, from: code });
      setDone(false);
      return;
    }
    if (!hand) return note(t('這格是空的，留給來還傘的人。', 'This slot is free, waiting for someone to return an umbrella.'));
    if (!post.bus.push(s.no, hand.tag)) return shake(s.no);
    setSay(null);
    setHand(null);
    setDone(true);
  };
  const scan = () => {
    const url = state.screen.s === 'link' ? state.screen.url : state.qrUrl;
    if (!url) return note(t('網路斷了，螢幕上沒有 QR code。學生證還是能借。', 'The network is down, so there is no QR code. Student cards still work.'));
    const u = new URL(url, ORIGIN);
    tell(phone, { t: 'go', path: u.pathname + u.search });
    phone.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const s = state.screen.s;
  const step = done ? 5 : hand ? (hand.from === code ? 3 : 4) : s === 'take' ? 2 : s === 'choose' ? 1 : 0;
  const steps: [IconName, string, string][] = [
    ['card', t('嗶學生證', 'Tap the card'), t('點陳柏翰的學生證。', 'Click the white student card.')],
    ['check', t('選一把', 'Choose one'), t('在螢幕上點。不選也行，倒數完就給基本款。', 'Touch the screen, or wait: the countdown gives you a Basic.')],
    ['down', t('拉出亮綠燈的那把', 'Pull the green one'), t('只有它開鎖，其他都拉不動。', 'Only that slot is unlocked.')],
    ['map', t('走到另一站', 'Walk to another station'), t('在上面換站。還原站也可以。', 'Switch station above. The same one works too.')],
    ['next', t('推進任何空格', 'Push it into any free slot'), t('不用卡，也不用看螢幕。', 'No card, no screen.')],
  ];
  const [me, stranger] = [world.cards[0]!, world.cards.at(-1)!];
  const { sky, raining } = skyFor(state.weather);
  const model = hand && state.models.find((m) => m.id === hand.modelId);

  return (
    <>
      <section className="floor" data-ground={sky === 'night' ? 'night' : raining ? 'wet' : 'dry'}>
        <Scene sky={sky} raining={raining} />
        <header>
          <Logo size={44} />
          <Say lines={world.weather === 'wet' ? RAIN[lang] : lang === 'zh' ? ['放晴了。', '往空格一推，還好了。'] : ['The sun is out.', 'Push it in, done.']} />
          <p>{t('建傘的互動示範：真正的伺服器、站點程式、螢幕和網頁，都在這一頁裡跑。學生都是虛構的。', 'A working demo of CKasa: the real server, station software, screen and web app all run inside this page. The students are invented.')}</p>
          <button type="button" className="tongue" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'English' : '中文'}</button>
        </header>

        <div className="scene-grid">
          <div className="post">
            <div className="places" role="tablist" aria-label={t('你在哪一站', 'Which station you are at')}>
              {status.stations.map((x) => (
                <button key={x.code} type="button" role="tab" aria-selected={x.code === code} className={step === 3 && x.code !== code ? 'hot' : undefined} onClick={() => { setCode(x.code); setDone(false); }}>
                  <b>{pick(x)}</b><span>{t(`${x.slots.filter((y) => y.state === 'docked').length} 把`, `${x.slots.filter((y) => y.state === 'docked').length} left`)}</span>
                </button>
              ))}
            </div>
            <ol className="steps" aria-live="polite">
              {steps.map(([icon, name, how], i) => (
                <li key={i} className={i < step ? 'past' : i === step ? 'now' : undefined}>
                  <Icon name={i < step ? 'check' : icon} size={22} /><div><b>{name}</b>{i === step && <p>{how}</p>}</div>
                </li>
              ))}
              {done && <li className="won"><Icon name="check" size={22} /><div><b>{t('還好了', 'Returned')}</b><p>{t('全部不到半分鐘。再試試用手機借，或把網路切斷。', 'Now try it by phone, or cut the network and borrow anyway.')}</p></div></li>}
            </ol>
            <div className="hands">
              <button type="button" className={`idcard${step === 0 && !hand ? ' hot' : ''}`} onClick={() => tap(me.uid)}>
                <small>{t('數位學生證', 'Student card')}</small><b>{me.name}</b><span className="num">11301001</span>
              </button>
              <button type="button" className="idcard new" onClick={() => tap(stranger.uid)}>
                <small>{t('數位學生證', 'Student card')}</small><b>{t('新生的卡', "A new student's")}</b><span>{t('還沒綁定', 'not linked yet')}</span>
              </button>
              {hand && model ? (
                <p className="held"><Umbrella color={model.color} storm={model.id === 'storm'} beacon={model.hasBeacon} /><span>{t('手上', 'In hand')}<b className="num">{hand.label}</b>{pick(model)}</span></p>
              ) : <p className="held none">{t('手上沒有傘', 'No umbrella in hand')}</p>}
            </div>
            <div className="rail" ref={rack}>
              <Rack slots={state.slots} models={state.models} take={state.screen.s === 'take' ? state.screen.slot : null} arrived={state.screen.s === 'returned' ? state.screen.slot : null} onSlot={touch} />
            </div>
          </div>

          <div className="head-unit">
            <Device who="kiosk" frame={kiosk} src={`./kiosk.html#${first}`} w={720} h={1280} title={t('站點的觸控螢幕', "The station's touch screen")} />
            <button type="button" className="reader" key={tapped} data-hit={tapped > 0 || undefined} onClick={() => tap(me.uid)}><i /><span>{t('學生證感應區', 'Card reader')}</span></button>
          </div>

          <div className="handset">
            <Device who="phone" frame={phone} src={`./web.html#${first}&at=/`} w={390} h={800} title={t('陳柏翰的手機', "The student's phone")} />
            <button type="button" className="scan-it" onClick={scan}><Icon name="qr" size={22} />{t('用手機掃描站點螢幕', "Scan the station's screen")}</button>
          </div>
        </div>
        {say && <p className="say" role="status" key={say.n}>{say.text}</p>}
      </section>

      <section className="switches">
        <div>
          <h2>{t('天氣', 'Weather')}</h2>
          <div className="pair" role="group">
            <button type="button" aria-pressed={world.weather === 'wet'} onClick={() => world.setWeather('wet')}><Icon name="rain" />{t('下雨', 'Rain')}</button>
            <button type="button" aria-pressed={world.weather === 'dry'} onClick={() => world.setWeather('dry')}><Icon name="sun" />{t('放晴', 'Sun')}</button>
          </div>
          <p>{t('三個螢幕一起變。實際系統每 10 分鐘看一次建中上空的預報。', 'All the screens follow. The real system checks the forecast over the school every 10 minutes.')}</p>
        </div>
        <div>
          <h2>{t('校園網路', 'School network')}</h2>
          <div className="pair" role="group">
            <button type="button" aria-pressed={world.network} onClick={() => world.setNetwork(true)}><Icon name="signal" />{t('連線', 'On')}</button>
            <button type="button" aria-pressed={!world.network} onClick={() => world.setNetwork(false)}><Icon name="close" />{t('拔掉', 'Unplug')}</button>
          </div>
          <p>{t('拔掉也能還傘，認得的學生證照樣借得到基本款。接回來時，紀錄會自動補上。', 'Returns still work, and known cards still get a Basic. Plug it back in and the records catch up by themselves.')}</p>
        </div>
      </section>

      <section className="desk">
        <h2>{t('學務處同時看到的', 'What the office sees meanwhile')}</h2>
        <p>{t('上面每一次借還，這裡都會跟著動。收費、催還、修傘、名單匯入都在這裡。', 'Every loan and return above shows up here. Fees, reminders, repairs and the student list live here too.')}</p>
        <iframe ref={office} src={`./web.html#${first}&at=/admin`} title={t('學務處後台', 'Office console')} loading="lazy" />
      </section>
    </>
  );
}

function App() {
  const [lang, setLang] = useState<Lang>(() => (navigator.language.startsWith('en') ? 'en' : 'zh'));
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  }, [lang]);
  useEffect(() => {
    opening ??= import('../world/world.ts').then(async ({ World }) => {
      const w = await World.open();
      await w.request('phone', 'POST', '/api/auth/demo', { who: 'student', client: 'web' });
      await w.request('office', 'POST', '/api/auth/demo', { who: 'admin', client: 'web' });
      return w;
    });
    opening.then(setWorld, (e: unknown) => {
      console.error(e);
      setFailed(true);
    });
  }, []);
  return (
    <LangContext value={{ lang, setLang }}>
      {world ? <Demo world={world} /> : (
        <section className="floor opening" data-ground={early.sky === 'night' ? 'night' : 'wet'}>
          <Scene {...early} />
          <header><Logo size={44} /><Say lines={RAIN[lang]} /><p>{failed ? (lang === 'zh' ? '示範開不起來，請重新整理，或換一個較新的瀏覽器。' : "The demo couldn't start. Reload, or try a newer browser.") : lang === 'zh' ? '正在把三個站點打開…' : 'Opening three stations…'}</p></header>
        </section>
      )}
    </LangContext>
  );
}
let opening: Promise<World> | null = null;
const early = skyFor({ tempC: 19, rainNow: true, rainChance: 90, rainAt: null, updatedAt: 0 });

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
