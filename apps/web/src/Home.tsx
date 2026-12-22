import { useState } from 'react';
import { clock, duration, friendlyTime, money, type PublicStatus, type SlotView, type StationView } from '@ckasa/core';
import { Icon, Rack, Scene, skyFor, Umbrella, useLang } from '@ckasa/ui';
import { A, useNow, useSession, useStatus } from './lib.tsx';

/** The one sentence someone looking out of a classroom window needs. */
function Headline({ s }: { s: PublicStatus }) {
  const { t } = useLang();
  const n = s.stations.reduce((a, x) => a + (x.online ? x.available : 0), 0);
  const w = s.weather;
  const have = n === 0 ? t('現在傘都借出去了。', 'Every umbrella is out right now.') : t(`現在有 ${n} 把傘等你。`, `${n} umbrellas are waiting.`);
  if (!w) return <h1>{have}</h1>;
  const sky = w.rainNow ? t('下雨了。', "It's raining.") : w.rainAt ? t(`${clock(w.rainAt)} 可能下雨。`, `Rain likely at ${clock(w.rainAt)}.`) : w.rainChance >= 40 ? t('帶把傘比較安心。', 'It might rain.') : t('今天不太會下雨。', 'No rain in sight.');
  return <h1>{sky}<br />{have}</h1>;
}

function Station({ s, status }: { s: StationView; status: PublicStatus }) {
  const { t, lang, pick } = useLang();
  const now = useNow();
  const [slot, setSlot] = useState<SlotView | null>(null);
  const m = status.models.find((x) => x.id === slot?.modelId);
  return (
    <li className={`station${s.online ? '' : ' off'}`}>
      <div className="name">
        <h2>{pick(s)}</h2>
        <p>{lang === 'zh' ? s.locationZh : s.locationEn}</p>
      </div>
      <dl>
        <div><dt>{t('可借', 'To borrow')}</dt><dd className="num">{s.online ? s.available : '–'}</dd></div>
        <div><dt>{t('可還', 'Free slots')}</dt><dd className="num">{s.online ? s.free : '–'}</dd></div>
      </dl>
      <Rack slots={s.slots} models={status.models} onSlot={(x) => setSlot(slot?.no === x.no ? null : x)} />
      <p className="note" role="status">
        {!s.online ? <><Icon name="signal" size={18} />{s.lastSeenAt ? t(`離線 ${duration(now - s.lastSeenAt, lang)}，還傘照常`, `Offline for ${duration(now - s.lastSeenAt, lang)}. Returns still work.`) : t('尚未啟用', 'Not running yet')}</>
          : slot ? <b>{t(`${slot.no} 號`, `Slot ${slot.no}`)}{': '}{slot.state === 'docked' && m ? `${pick(m)}，${money(m.price, lang)}`.replace('，', lang === 'zh' ? '，' : ', ') : slot.state === 'empty' ? t('空的，把傘推進來就能還', 'free, push an umbrella in to return it') : t('維修中', 'out of use')}</b>
          : status.models.filter((x) => s.models.some((a) => a.modelId === x.id)).map((x) => <span key={x.id}><i style={{ background: x.color }} />{pick(x)} <b className="num">{s.models.find((a) => a.modelId === x.id)!.available}</b></span>)}
      </p>
    </li>
  );
}

export function Home() {
  const { t, lang, pick } = useLang();
  const { status, live } = useStatus();
  const { me } = useSession();
  const now = useNow();
  const { sky, raining } = skyFor(status?.weather ?? null, now);
  const w = status?.weather;
  return (
    <main className="home">
      <section className="hero">
        <Scene sky={sky} raining={raining} />
        <div className="say">
          {status ? <Headline s={status} /> : <h1>{t('看看哪裡有傘', 'Finding umbrellas')}</h1>}
          {w && <p><Icon name={w.rainNow || w.rainChance >= 40 ? 'rain' : 'sun'} size={22} /><span className="num">{w.tempC}°</span>{t(`幾小時內降雨機率 ${w.rainChance}%`, `${w.rainChance}% chance of rain in the next hours`)}</p>}
        </div>
      </section>
      {me?.active && (
        <A href="/me" className={`mine-bar${me.active.overdue ? ' late' : ''}`}>
          <Icon name="clock" /><span>{me.active.overdue ? t(`傘 ${me.active.umbrella} 逾期了，還到任何一站都可以`, `Umbrella ${me.active.umbrella} is overdue. Any station will take it.`) : t(`你借了 ${me.active.umbrella}，${friendlyTime(me.active.dueAt, lang, now)} 前還`, `You have ${me.active.umbrella}, due ${friendlyTime(me.active.dueAt, lang, now)}`)}</span><Icon name="next" />
        </A>
      )}
      <section className="stations">
        {!live && <p className="stale"><Icon name="signal" size={18} />{t('重新連線中，數字可能不是最新的', 'Reconnecting. These numbers may be out of date.')}</p>}
        {status && status.stations.length === 0 && <p className="wait">{t('還沒有站點，很快就來。', 'No stations yet. Soon!')}</p>}
        <ul>{status ? status.stations.map((s) => <Station key={s.code} s={s} status={status} />) : [0, 1, 2].map((i) => <li key={i} className="station ghost" />)}</ul>
      </section>
      {status && (
        <section className="models">
          <h2>{t(`${status.models.length} 款傘，基本款永遠免費`, `${status.models.length} umbrellas. The basic one is always free.`)}</h2>
          <ul>
            {status.models.map((m) => (
              <li key={m.id}>
                <span className="art" style={{ background: `color-mix(in oklab, ${m.color} 30%, var(--card))` }}><Umbrella color={m.color} storm={m.id === 'storm'} beacon={m.hasBeacon} /></span>
                <div>
                  <h3 className="head">{pick(m)}</h3>
                  <p className="num price">{money(m.price, lang)}{m.price > 0 && <small>{t(' / 次', ' a loan')}</small>}</p>
                  <p>{lang === 'zh' ? m.descZh : m.descEn}</p>
                  <p className="fine">{t(`逾期每上課日 ${money(m.lateFeePerDay, lang)}，遺失賠 ${money(m.replacementCost, lang)}`, `Late: ${money(m.lateFeePerDay, lang)} per school day. Lost: ${money(m.replacementCost, lang)}.`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="how">
        <div>
          <h2>{t('借：嗶一下，拉出來', 'Borrow: tap, then pull')}</h2>
          <p>{t('在站點嗶學生證，亮綠燈的那把就是你的。手機掃螢幕上的 QR code 也可以。', 'Tap your student card at a station and take the one that lights up green. Scanning the QR code on the screen works too.')}</p>
        </div>
        <div>
          <h2>{t('還：推進去，聽到「喀」', 'Return: push until it clicks')}</h2>
          <p>{t('還到任何一站的任何空格。不用刷卡，也不用等螢幕，停電時一樣能還。', 'Any free slot at any station. No card, no waiting for the screen, and it works in a power cut.')}</p>
        </div>
        <div>
          <h2>{t('下個上課日放學前還', 'Back by the next school day')}</h2>
          <p>{t('週末和假日不算。快到時間時，App 會提醒你。傘壞了 3 分鐘內換一把，不收錢。', "Weekends and holidays don't count, and the app reminds you. If it's broken, swap it within 3 minutes for free.")}</p>
        </div>
      </section>
      <footer>
        <p>{t('借傘紀錄只用來找傘和計費。學生證只讀卡號，而且加密保存，讀不到悠遊卡餘額。定位款只有在逾期或遺失時才會記錄位置。', 'Loan records are only used to find umbrellas and work out fees. We read just the number of your card, keep it scrambled, and never see your EasyCard balance. The Finder model only records where it is once it is late or lost.')}</p>
        <p>{t('有問題請找學務處。', 'Questions? Ask at the Student Affairs Office.')}</p>
      </footer>
    </main>
  );
}
