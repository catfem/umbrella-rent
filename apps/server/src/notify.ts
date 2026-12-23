import { friendlyTime, type Lang } from '@ckasa/core';
import type { Engine, NoticeKind } from './engine/engine.ts';

type Text = { title: string; body: string };

export function noticeText(kind: NoticeKind, d: Record<string, string | number>, lang: Lang, now: number): Text {
  const zh = lang === 'zh';
  const due = typeof d.dueAt === 'number' ? friendlyTime(d.dueAt, lang, now) : '';
  switch (kind) {
    case 'picked_up':
      return zh ? { title: `已借出 ${d.umbrella}`, body: `請在${due}前歸還到任一傘站。` } : { title: `You have ${d.umbrella}`, body: `Return it to any station by ${due}.` };
    case 'returned':
      return Number(d.lateFee) > 0
        ? zh ? { title: `已歸還 ${d.umbrella}`, body: `逾期費 NT$${d.lateFee}，請至學務處繳清。` } : { title: `${d.umbrella} returned`, body: `Late fee NT$${d.lateFee}. Please settle it at the student affairs office.` }
        : zh ? { title: `已歸還 ${d.umbrella}`, body: '謝謝你，下一位同學也有傘了。' } : { title: `${d.umbrella} returned`, body: 'Thanks. Someone else stays dry now.' };
    case 'due_soon':
      return zh ? { title: '記得還傘', body: `${d.umbrella} 請在${due}前歸還。` } : { title: 'Umbrella due soon', body: `Return ${d.umbrella} by ${due}.` };
    case 'overdue':
      return zh ? { title: '雨傘逾期了', body: `${d.umbrella} 應於${due}歸還，掛回任一傘站就好。` } : { title: 'Umbrella overdue', body: `${d.umbrella} was due ${due}. Any station will take it.` };
    case 'lost_charged':
      return zh ? { title: `${d.umbrella} 已登記遺失`, body: `賠償 NT$${d.amount}。找到後掛回傘站會自動退還。` } : { title: `${d.umbrella} marked lost`, body: `Replacement NT$${d.amount}. If you find it, hang it on any station and you get this back.` };
    case 'card_linked':
      return zh ? { title: '學生證已綁定', body: '之後感應學生證就能借傘。如果不是你操作的，請立刻通知學務處。' } : { title: 'Student card linked', body: "Tap it to borrow from now on. If this wasn't you, tell the student affairs office right away." };
  }
}

/** Push to the student's phones through Expo, and staff alerts to a chat webhook. Neither may slow a rental down. */
export function startNotifier(engine: Engine, o: { push: boolean; webhook?: string }): () => void {
  const { db, now } = engine.ctx;
  const post = (url: string, body: unknown) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  return engine.ctx.on((e) => {
    if (e.type === 'notify' && o.push) {
      const tokens = db.all<{ token: string }>('SELECT token FROM push_tokens WHERE user_id = ?', e.userId).map((t) => t.token);
      if (tokens.length === 0) return;
      const lang = db.get<{ lang: Lang }>('SELECT lang FROM users WHERE id = ?', e.userId)?.lang ?? 'zh';
      const text = noticeText(e.kind, e.data, lang, now());
      post('https://exp.host/--/api/v2/push/send', tokens.map((to) => ({ to, sound: 'default', channelId: 'loans', ...text })))
        .then(async (res) => {
          const out = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
          out.data?.forEach((r, i) => {
            if (r.details?.error === 'DeviceNotRegistered') db.run('DELETE FROM push_tokens WHERE token = ?', tokens[i]!);
          });
        })
        .catch((err: unknown) => console.warn('push failed:', err instanceof Error ? err.message : err));
    }
    if (e.type === 'alert' && o.webhook) {
      const label = { forced_removal: '雨傘被強行取出', missing: '雨傘不見了', slot_fault: '傘槽故障', station_offline: '傘站離線', unknown_tag: '無法辨識的雨傘', damage: '雨傘報修', beacon_seen: '偵測到遺失的雨傘', station_full: '傘站已滿', station_low: '傘站快借光了' }[e.kind];
      const text = `${label}｜${e.station ?? ''} ${e.detail}`.trim();
      post(o.webhook, { text, content: text }).catch((err: unknown) => console.warn('alert webhook failed:', err instanceof Error ? err.message : err));
    }
  });
}
