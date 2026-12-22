import { DAY, HOUR, MINUTE, taipeiDate } from './time.ts';

export type Lang = 'zh' | 'en';

const WEEKDAY_ZH = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function clock(t: number): string {
  return new Date(t + 8 * HOUR).toISOString().slice(11, 16);
}

/** "今天 17:00", "明天 17:00", "週一 17:00", "3/12 17:00" */
export function friendlyTime(t: number, lang: Lang, now = Date.now()): string {
  const days = Math.round((Date.parse(taipeiDate(t)) - Date.parse(taipeiDate(now))) / DAY);
  const d = new Date(t + 8 * HOUR);
  let day: string;
  if (days === 0) day = lang === 'zh' ? '今天' : 'today';
  else if (days === 1) day = lang === 'zh' ? '明天' : 'tomorrow';
  else if (days === -1) day = lang === 'zh' ? '昨天' : 'yesterday';
  else if (days > 1 && days < 7) day = (lang === 'zh' ? WEEKDAY_ZH : WEEKDAY_EN)[d.getUTCDay()]!;
  else day = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  return `${day} ${clock(t)}`;
}

export function duration(ms: number, lang: Lang): string {
  const m = Math.max(0, Math.round(ms / MINUTE));
  if (m < 1) return lang === 'zh' ? '不到 1 分鐘' : 'under a minute';
  if (m < 60) return lang === 'zh' ? `${m} 分鐘` : `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) {
    const rest = m % 60;
    if (lang === 'zh') return rest ? `${h} 小時 ${rest} 分` : `${h} 小時`;
    return rest ? `${h} h ${rest} min` : `${h} h`;
  }
  const d = Math.floor(h / 24);
  const hr = h % 24;
  if (lang === 'zh') return hr ? `${d} 天 ${hr} 小時` : `${d} 天`;
  return hr ? `${d} d ${hr} h` : `${d} d`;
}

export function money(ntd: number, lang: Lang): string {
  if (ntd === 0) return lang === 'zh' ? '免費' : 'Free';
  return `NT$${ntd.toLocaleString('en-US')}`;
}
