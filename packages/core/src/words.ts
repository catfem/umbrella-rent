import type { Lang } from './format.ts';
import type { ErrorCode, ReportKind } from './types.ts';

type Pair = readonly [zh: string, en: string];
const at = (p: Pair, lang: Lang) => p[lang === 'zh' ? 0 : 1];

/** Every reason the system can say no: what happened, then what to do about it. */
const ERRORS: Record<ErrorCode | 'network', Pair> = {
  network: ['連不上網路，請檢查連線後再試一次。', "Can't reach the network. Check your connection and try again."],
  unauthorized: ['請先登入。', 'Please sign in first.'],
  forbidden: ['這個帳號沒有權限。', "This account isn't allowed to do that."],
  not_found: ['找不到這筆資料。', "We couldn't find that."],
  bad_request: ['資料格式不對，請檢查後再試。', "Something in there isn't right. Check it and try again."],
  rate_limited: ['試太多次了，請等一分鐘。', 'Too many tries. Wait a minute.'],
  conflict: ['這個動作剛剛已經完成，請重新整理。', 'That was just done already. Refresh to see it.'],
  internal: ['系統出了點問題，請再試一次。', 'Something went wrong on our side. Try again.'],
  already_renting: ['你手上還有一把傘，先還了才能再借。', 'You already have an umbrella. Return it first.'],
  none_available: ['這一站的傘借完了，到別站看看。', 'This station is out of umbrellas. Try another one.'],
  model_unavailable: ['這款剛好被借走了，換一款吧。', 'That one was just taken. Pick another.'],
  suspended: ['帳號暫停使用，請到學務處詢問。', 'Your account is paused. Ask at the Student Affairs Office.'],
  overdue: ['你有逾期的傘還沒還。', 'You have an overdue umbrella.'],
  owes_too_much: ['未繳費用太多，暫時只能借免費的基本款。', 'You owe too much for this one. The free basic umbrella is still yours to borrow.'],
  station_offline: ['這一站暫時離線，請用學生證借，或到別站。', 'This station is offline. Use your student card, or try another station.'],
  station_unknown: ['找不到這個站點。', "We don't know that station."],
  presence_required: ['請到站點掃描螢幕上的 QR code。', 'Scan the QR code on the station screen.'],
  presence_expired: ['QR code 已經換新，請再掃一次。', 'The code has changed. Scan it again.'],
  bad_credentials: ['學號或密碼不對。', 'Wrong student number or PIN.'],
  pin_not_set: ['還沒設定密碼，請先登入 App 設定。', 'No PIN yet. Sign in to the app and set one.'],
  locked_out: ['錯太多次，請 15 分鐘後再試。', 'Too many wrong tries. Wait 15 minutes.'],
  weak_pin: ['這組密碼太好猜，換一組 6 位數字。', 'That PIN is too easy to guess. Pick another 6 digits.'],
  account_in_use: ['先還傘、繳清費用，才能刪除帳號。', 'Return your umbrella and pay what you owe first.'],
  domain_not_allowed: ['請用學校的 Google 帳號登入。', 'Use your school Google account.'],
  student_no_mismatch: ['學號和你的學校帳號對不起來，請再確認。', "That number doesn't match your school account. Check it again."],
  student_no_taken: ['這個學號已經有人使用，請到學務處處理。', 'That number is already in use. Ask at the Student Affairs Office.'],
  not_on_roster: ['名單上找不到你，請到學務處登記。', "You're not on the list. Register at the Student Affairs Office."],
  card_taken: ['這張卡已經綁定別的帳號。', 'This card belongs to another account.'],
  link_expired: ['這個連結過期了，請重新操作一次。', 'This link has expired. Start again.'],
  station_full: ['這一站滿了，請還到別站。', 'This station is full. Return it to another one.'],
  nothing_hung: ['這一站沒有等人認領的傘，請確認掛在哪一站，或到學務處詢問。', 'No umbrella is waiting to be claimed at that station. Check which one it was, or ask at the office.'],
  provider_unavailable: ['這個登入方式暫時不能用，換一種試試。', "That sign-in isn't available. Try another one."],
};

export const errorText = (code: string, lang: Lang): string => at(ERRORS[code as ErrorCode] ?? ERRORS.internal, lang);

const REPORTS: Record<ReportKind, Pair> = {
  broken_rib: ['傘骨斷了', 'Broken rib'],
  torn: ['傘布破了', 'Torn'],
  wont_open: ['打不開', "Won't open"],
  wont_close: ['收不起來', "Won't close"],
  handle: ['握把鬆了', 'Loose handle'],
  dirty: ['很髒', 'Dirty'],
  other: ['其他', 'Something else'],
};
export const reportText = (kind: ReportKind, lang: Lang): string => at(REPORTS[kind], lang);
