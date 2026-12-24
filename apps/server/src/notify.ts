import { friendlyTime, type Lang } from '@ckasa/core';
import type { Engine, NoticeKind } from './engine/engine.ts';

type Text = { title: string; body: string };

export function noticeText(kind: NoticeKind, d: Record<string, string | number>, lang: Lang, now: number): Text {
  const zh = lang === 'zh';
  const due = typeof d.dueAt === 'number' ? friendlyTime(d.dueAt, lang, now) : '';
  // The model's name, as in "the storm umbrella": the umbrella itself has no number
  const it = String(zh ? d.zh : d.en);
  switch (kind) {
    case 'picked_up':
      return zh ? { title: `借好了：${it}`, body: `請在${due}前還到任一傘站：掛進空格，再嗶一下學生證。` } : { title: `You have a ${it} umbrella`, body: `Return it to any station by ${due}: hang it up, then tap your card.` };
    case 'returned':
      return Number(d.lateFee) > 0
        ? zh ? { title: `還好了：${it}`, body: `逾期費 NT$${d.lateFee}，請到學務處繳清。` } : { title: `${it} umbrella returned`, body: `Late fee NT$${d.lateFee}. Please settle it at the student affairs office.` }
        : zh ? { title: `還好了：${it}`, body: '謝謝你，下一位同學也有傘了。' } : { title: `${it} umbrella returned`, body: 'Thanks. Someone else stays dry now.' };
    case 'due_soon':
      return zh ? { title: '記得還傘', body: `請在${due}前掛回傘站，再嗶一下學生證。` } : { title: 'Umbrella due soon', body: `Hang it up by ${due}, then tap your card.` };
    case 'overdue':
      return zh ? { title: '雨傘逾期了', body: `應於${due}歸還。已經掛回去但忘了嗶卡？在「我的」告訴我們。` } : { title: 'Umbrella overdue', body: `It was due ${due}. Hung it up but forgot to tap? Tell us under Me.` };
    case 'lost_charged':
      return zh ? { title: `已登記遺失：${it}`, body: `賠償 NT$${d.amount}。找到了就拿到學務處，會全額退還。` } : { title: `${it} umbrella marked lost`, body: `Replacement NT$${d.amount}. If you find it, bring it to the office and you get this back.` };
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
      const label = { forced_removal: '雨傘被強行取出', slot_fault: '傘槽故障', station_offline: '傘站離線', unclaimed: '有傘掛回但沒有嗶卡', damage: '雨傘報修', station_full: '傘站已滿', station_low: '傘站快借光了' }[e.kind];
      const text = `${label}｜${e.station ?? ''} ${e.detail}`.trim();
      post(o.webhook, { text, content: text }).catch((err: unknown) => console.warn('alert webhook failed:', err instanceof Error ? err.message : err));
    }
  });
}
