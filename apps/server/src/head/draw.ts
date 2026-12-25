/**
 * The station's screens, drawn as SVG at 320 x 240 for the 2.8 inch panel in the head. `hot` lists where a
 * finger does something. Nothing in here knows about hardware, so every screen can be tested and looked at.
 */
import {
  clock, duration, errorText, friendlyTime, layerOf, money, reportText,
  type KioskIntent, type KioskScreen, type KioskState, type Lang, type ReportKind, type UmbrellaModel,
} from '@ckasa/core';
import type { SetupStep } from '../../../station/src/setup.ts';
import QRCode from 'qrcode';
import metrics from '../../assets/font-metrics.json' with { type: 'json' };

export type Act = KioskIntent | { ui: 'lang' } | { ui: 'key'; k: string };
export interface Hot { x: number; y: number; w: number; h: number; act: Act }
export interface Picture { svg: string; hot: Hot[] }
/** What belongs to the person at the screen, not to the station. */
export interface Ui { lang: Lang; no: string; pin: string }

const W = 320;
const H = 240;
const C = { ink: '#17262b', soft: '#4b5f65', line: '#cbd6d7', sunk: '#eaf0f0', deep: '#17363d', teal: '#1b626b', brick: '#a63d2f', go: '#0f7d54', khaki: '#c2a878', white: '#ffffff', amber: '#8a5a00' };

const ICONS = {
  check: 'M4.5 12.5l5 5 10-11',
  alert: 'M12 4l9 16H3zM12 10v4.5M12 17.5v.2',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
  phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2',
  down: 'M12 4v15M5.5 12.500L12 19l6.500-6.500',
  key: 'M8 15a4 4 0 1 1 3.400-6H20v3h-2v3h-3v-3h-3.600A4 4 0 0 1 8 15zM8 11v.1',
  tool: 'M14.500 6.500a4 4 0 0 1 5-1l-2.700 2.700 1 2 2 .200a4 4 0 0 1-5.800 3L8 19.500a2.100 2.100 0 0 1-3-3l6-6a4 4 0 0 1 3.500-4z',
  signal: 'M12 13.500v6.500M12 12a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM8 14.500a5.500 5.500 0 1 1 8 0M5.300 17a9.300 9.300 0 1 1 13.400 0',
  erase: 'M9 6h11v12H9l-5.500-6zM12 9.500l5 5M17 9.500l-5 5',
} as const;
type IconName = keyof typeof ICONS;

// --- text ---

const known = new Set(metrics.chars);
const clean = (s: string) => Array.from(s, (c) => (c >= ' ' && c <= '~') || known.has(c) ? c : '○').join('');
const esc = (s: string) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function width(s: string, size: number, bold = false): number {
  const table = bold ? metrics['700'] : metrics['500'];
  let w = 0;
  for (const c of s) {
    const i = c.charCodeAt(0) - 32;
    w += i >= 0 && i < 95 ? table[i]! : 1;
  }
  return w * size;
}

/** Breaks lines like a typesetter: Chinese anywhere except before closing punctuation, English at spaces. */
export function wrap(s: string, max: number, size: number, bold = false): string[] {
  const lines = s.split('\n').flatMap((part) => fold(part, max, size, bold));
  // One character alone on the last line looks like a mistake: make the lines shorter instead
  const last = lines.at(-1) ?? '';
  if (lines.length > 1 && !s.includes('\n') && width(last, size, bold) < size * 1.6 && max > size * 6) {
    const again = fold(s, max - size * 1.2, size, bold);
    if (again.length === lines.length) return again;
  }
  return lines;
}

function fold(s: string, max: number, size: number, bold: boolean): string[] {
  const words = s.match(/[!-~]+|[^!-~]/g) ?? [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && width(line + word, size, bold) > max && !/^[、。，！？：；」』）,.!?]/.test(word)) {
      lines.push(line.trimEnd());
      line = word === ' ' ? '' : word;
    } else line += word;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

/** Cuts a name that would run into its neighbour. */
function fit(s: string, max: number, size: number, bold = false): string {
  if (width(s, size, bold) <= max) return s;
  let cut = s;
  while (cut && width(`${cut}…`, size, bold) > max) cut = Array.from(cut).slice(0, -1).join('');
  return `${cut}…`;
}

interface TextStyle { b?: boolean; f?: string; a?: 'start' | 'middle' | 'end' }
const txt = (x: number, y: number, s: string, size: number, { b = false, f = C.ink, a = 'start' }: TextStyle = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${b ? 700 : 500}" fill="${f}" text-anchor="${a}">${esc(s)}</text>`;

/** Shrinks a little rather than overflow. */
function shrink(s: string, size: number, max: number, lines: number, bold = false): { l: string[]; z: number } {
  let z = size;
  let l = wrap(s, max, z, bold);
  while (l.length > lines && z > size * 0.7) l = wrap(s, max, (z -= 0.5), bold);
  return { l, z };
}

/** Wrapped text, `y` is the first baseline. */
function para(x: number, y: number, s: string, size: number, max: number, lines: number, st: TextStyle & { lead?: number } = {}): string {
  const { l, z } = shrink(s, size, max, lines, st.b);
  return l.slice(0, lines).map((t, i) => txt(x, y + i * z * (st.lead ?? 1.28), t, z, st)).join('');
}

// --- shapes ---

const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${extra}/>`;
const icon = (name: IconName, x: number, y: number, size: number, stroke: string, w = 2.2) =>
  `<path transform="translate(${x} ${y}) scale(${size / 24})" d="${ICONS[name]}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

function button(x: number, y: number, w: number, h: number, label: string, o: { fill?: string; f?: string; size?: number; icon?: IconName; line?: string } = {}): string {
  const size = Math.min(o.size ?? 14, (w - (o.icon ? 34 : 12)) / width(label, 1, true));
  const total = width(label, size, true) + (o.icon ? size + 7 : 0);
  const x0 = x + (w - total) / 2;
  const f = o.f ?? C.ink;
  return rect(x + 0.5, y + 0.5, w - 1, h - 1, o.fill ?? C.sunk, 7, ` stroke="${o.line ?? C.line}"`)
    + (o.icon ? icon(o.icon, x0, y + h / 2 - size * 0.6, size * 1.2, f, 2.4) : '')
    + txt(x0 + (o.icon ? size + 7 : 0), y + h / 2 + size * 0.36, label, size, { b: true, f });
}

/** `quiet`: the white edge a code needs, in modules. None where the page around it is white already. */
function qr(text: string, x: number, y: number, size: number, quiet = 2): string {
  const m = QRCode.create(text, { errorCorrectionLevel: 'L' }).modules;
  // Whole pixels per module, or phones struggle with the blur
  const px = Math.max(1, Math.floor(size / (m.size + 2 * quiet)));
  const off = Math.round((size - px * m.size) / 2);
  let d = '';
  for (let j = 0; j < m.size; j++) for (let i = 0; i < m.size; i++) if (m.get(j, i)) d += `M${x + off + i * px} ${y + off + j * px}h${px}v${px}h-${px}z`;
  return `${rect(x, y, size, size, C.white, 6)}<path d="${d}" fill="#000" shape-rendering="crispEdges"/>`;
}

/** A folded umbrella, `h` tall: the crook, a bit of shaft, the canopy. */
function umbrella(x: number, y: number, h: number, color: string, long = false): string {
  const w = long ? 21 : 16;
  return `<g transform="translate(${x - (40 * h) / 300} ${y}) scale(${h / 300})">`
    + '<path d="M40 74V26a13 13 0 0 1 26 0v7" fill="none" stroke="#3b2c24" stroke-width="10" stroke-linecap="round"/><path d="M40 60v45" stroke="#8d9a9d" stroke-width="6"/>'
    + `<path d="M37 103h6C${46 + w * 0.5} 112 ${40 + w} 122 ${40 + w} 142C${40 + w} 176 47 232 43 266h-6C33 232 ${40 - w} 176 ${40 - w} 142C${40 - w} 122 ${34 - w * 0.5} 112 37 103z" fill="${color}" stroke="#0003" stroke-width="3"/></g>`;
}

const modelOf = (models: UmbrellaModel[], id: string | null) => models.find((m) => m.id === id);
const colorOf = (models: UmbrellaModel[], id: string | null) => modelOf(models, id)?.color ?? C.khaki;

/** The slots as they hang on the wall: one row, or two above each other. `lit` are the ones we are talking about. */
function rack(state: Pick<KioskState, 'slots' | 'models' | 'upper'>, x: number, y: number, w: number, h: number, lit: number[] = [], dark = false): string {
  const { slots, models, upper } = state;
  const rows = upper > 0 ? [slots.slice(0, upper), slots.slice(upper)] : [slots];
  const rh = h / rows.length;
  const uh = Math.min(rh * 1.06, 56);
  const across = Math.max(...rows.map((r) => r.length));
  const p = w / across;
  return rows.map((row, j) => row.map((s, i) => {
    const cx = x + p * (i + 0.5);
    const top = y + j * rh + (rh - uh * 0.92) / 2;
    const bw = Math.min(p - 3, 34);
    const on = lit.includes(s.no);
    const held = s.state === 'docked';
    const by = top + uh * 0.2;
    const bh = Math.max(11, uh * 0.24);
    const box = rect(cx - bw / 2, by, bw, bh, on ? '#5dffb4' : held ? '#3b525a' : s.state === 'empty' ? (dark ? '#0000' : C.white) : '#d9a441', 3, s.state === 'empty' ? ` stroke="${on ? C.go : '#7b8e92'}" stroke-width="1.5"` : '');
    const no = txt(cx, by + bh / 2 + 3.4, String(s.no), Math.min(10, bw * 0.62), { b: true, a: 'middle', f: on ? C.ink : held ? C.white : s.state === 'empty' ? (dark ? C.white : C.soft) : C.ink });
    return `<g${lit.length > 0 && !on ? ' opacity=".35"' : ''}>${held ? umbrella(cx, top, uh, colorOf(models, s.modelId), modelOf(models, s.modelId)?.long) : ''}${box}${no}</g>`;
  }).join('')).join('');
}

const bar = (left: number, total: number, y: number, on: string, off: string) => rect(0, y, W, 6, off) + rect(0, y, Math.max(0, Math.min(1, left / total)) * W, 6, on);

// --- screens ---

const FAULTS: ReportKind[] = ['broken_rib', 'torn', 'wont_open', 'wont_close', 'handle', 'dirty'];

export function draw(state: KioskState, ui: Ui): Picture {
  const { lang } = ui;
  const t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const now = state.now;
  const hot: Hot[] = [];
  /** Fingers are blunter than drawings: every target reaches a little further than it looks. */
  const tap = (x: number, y: number, w: number, h: number, act: Act, grow = 4) => { hot.push({ x: x - grow, y: y - grow, w: w + 2 * grow, h: h + 2 * grow, act }); };
  const out: string[] = [];
  const add = (...s: string[]) => { out.push(...s); };
  const press = (x: number, y: number, w: number, h: number, label: string, act: Act, o: Parameters<typeof button>[5] = {}) => {
    add(button(x, y, w, h, label, o));
    tap(x, y, w, h, act);
  };

  const header = () => {
    const w = state.weather;
    add(rect(0, 0, W, 28, C.deep));
    add(txt(272, 19.5, clock(now), 14, { b: true, f: C.white, a: 'end' }));
    if (w) add(txt(226, 19, `${w.tempC}° ${w.rainNow ? t('下雨中', 'rain') : t(`降雨${w.rainChance}%`, `${w.rainChance}%`)}`, 12, { f: '#cfe3e3', a: 'end' }));
    add(txt(9, 20, fit(lang === 'zh' ? state.station.nameZh : state.station.nameEn, w ? 112 : 200, 15, true), 15, { b: true, f: C.white }));
    add(rect(281, 5, 34, 18, '#2b4f57', 9), txt(298, 18.5, t('EN', '中文'), 12, { b: true, f: C.white, a: 'middle' }));
    tap(270, 0, 50, 34, { ui: 'lang' }, 0);
  };
  const cancel = (label = t('取消', 'Cancel'), x = 8, y = 200, w = 92, h = 34) => press(x, y, w, h, label, { i: 'cancel' });
  /** Icon, headline, explanation, one button. */
  const notice = (name: IconName, tint: string, title: string, body: string, ok: string | null) => {
    header();
    add(`<circle cx="42" cy="76" r="27" fill="${tint}"/>`, icon(name, 25, 59, 34, C.white, 2.4));
    const two = shrink(title, 20, 228, 2, true).l.length > 1;
    add(para(82, two ? 64 : 73, title, 20, 228, 2, { b: true }), para(82, two ? 118 : 102, body, 15, 226, 4, { f: C.soft, lead: 1.35 }));
    if (ok) press(82, 198, 156, 36, ok, { i: 'cancel' }, { fill: C.deep, f: C.white, line: C.deep, size: 15 });
  };

  const s = state.screen;
  let bg: string = C.white;
  switch (s.s) {
    case 'idle': idle(s); break;
    case 'checking':
      header();
      add(`<circle cx="160" cy="112" r="28" fill="none" stroke="${C.line}" stroke-width="7"/><path d="M160 84a28 28 0 0 1 28 28" fill="none" stroke="${C.teal}" stroke-width="7" stroke-linecap="round"/>`);
      add(txt(160, 178, t('確認中', 'One moment'), 20, { b: true, a: 'middle' }));
      break;
    case 'choose': choose(s); break;
    case 'take': take(s); break;
    case 'taken':
      bg = C.go;
      add(umbrellaOpen(160, 122, colorOf(state.models, s.modelId)));
      add(txt(160, 154, t('借好了，路上小心', 'All yours. Stay dry!'), 25, { b: true, f: C.white, a: 'middle' }));
      add(para(160, 180, s.dueAt > 0 ? t(`${friendlyTime(s.dueAt, lang, now)} 前還到任何一站`, `Return to any station by ${friendlyTime(s.dueAt, lang, now)}`)
        : t('下個上課日放學前，還到任何一站', 'Return it to any station by the end of the next school day'), 16, 300, 2, { f: C.white, a: 'middle' }));
      add(txt(160, 226, t('還傘：掛進空格，再嗶學生證', 'To return: hang it up, then tap your card'), 13.5, { f: '#d8f5e6', a: 'middle' }));
      break;
    case 'returned': returned(s); break;
    case 'hang': hang(s); break;
    case 'claim': claim(s); break;
    case 'link':
      header();
      add(rect(0, 28, W, H - 28, C.sunk), qr(s.url, 8, 36, 148));
      add(txt(82, 201, s.code.replace(/(.{4})(?=.)/, '$1 '), 16, { b: true, a: 'middle' }));
      add(para(166, 56, t('第一次用\n這張學生證', 'First time with\nthis card'), 18, 148, 2, { b: true }));
      add(para(166, 100, t('用手機掃描，登入學校帳號就綁定好了。只要做一次。', 'Scan with your phone and sign in with your school account. Only once.'), 13.5, 148, 4, { f: C.soft }));
      press(166, 162, 146, 34, t('沒有手機？用學號', 'No phone? Use number'), { i: 'keypad' }, { fill: C.deep, f: C.white, line: C.deep, size: 13.5 });
      cancel(undefined, 166, 201, 146, 33);
      break;
    case 'keypad': keypad(s); break;
    case 'message': message(s); break;
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Noto Sans TC">${rect(0, 0, W, H, bg)}${out.join('')}</svg>`, hot };

  function idle(_: Extract<KioskScreen, { s: 'idle' }>) {
    const available = state.slots.filter((x) => x.state === 'docked').length;
    const free = state.slots.filter((x) => x.state === 'empty').length;
    if (state.slots.length > 0 && available + free === 0) {
      return notice('tool', C.brick, t('這站維修中', 'Out of service'), t('借傘、還傘請到別站，很快就修好。', 'Please borrow and return at another station.'), null);
    }
    header();
    add(para(10, 58, available ? t('嗶學生證\n借一把傘', 'Tap your card\nto borrow') : t('這站的傘\n借完了', 'All umbrellas\nare out'), 24, 182, 2, { b: true, lead: 1.22 }));
    add(para(10, 107, free ? t('還傘：掛進空格，\n再嗶一下學生證', 'Returning? Hang it in a free slot, then tap your card') : t('這站滿了，請還到別站', 'Full. Please return elsewhere'), 12.5, 184, 2, { f: C.soft }));
    add(rack(state, 6, 130, 184, 68));
    if (state.qrUrl) {
      add(qr(state.qrUrl, 196, 34, 117, 0));
      add(txt(254.5, 163, available ? t('或用手機掃碼', 'or by phone') : t('看哪站還有傘', 'find one elsewhere'), 11.5, { a: 'middle', f: C.soft }));
    }
    if (available > 0) press(198, 168, 113, 28, t('用學號借', 'No card?'), { i: 'keypad' }, { icon: 'key', size: 13.5 });
    if (state.hardwareOk) cardBar();
    else {
      add(rect(0, 201, W, 39, '#f3e2b8'), icon('alert', 10, 209, 23, C.amber));
      add(txt(40, 226, t('感應器維修中，請用手機或學號借', 'Card reader is down. Use your phone.'), 14, { b: true, f: C.amber }));
    }
  }

  function cardBar() {
    add(rect(0, 201, W, 39, C.brick), icon('down', 34, 208, 25, C.white, 2.8), icon('down', 261, 208, 25, C.white, 2.8));
    add(txt(160, 227, t('學生證放在下面', 'Card goes here'), 19, { b: true, f: C.white, a: 'middle' }));
  }

  /** Tapped with an umbrella out. */
  function hang(c: Extract<KioskScreen, { s: 'hang' }>) {
    header();
    add(txt(10, 51, fit(c.name ? t(`${c.name}，把傘掛回來`, `${c.name}, hang it up here`) : t('還傘：把傘掛上去', 'Returning? Hang it up'), 302, 20, true), 20, { b: true }));
    const long = modelOf(state.models, c.modelId)?.long && c.layer === 'lower';
    add(para(10, 72, long ? t('這把比較長，請掛下層亮燈的空格，聽到「喀」就好', 'This one is long: use a lit slot in the lower layer, until it clicks') : t('掛進亮燈的空格，聽到「喀」就好', 'Use a slot that is lit, until it clicks'), 14, 302, 1, { f: C.soft }));
    add(rack(state, 10, 80, 300, 92, c.slots));
    if (c.dueAt > 0) add(txt(10, 190, c.overdue ? t(`原本該在${friendlyTime(c.dueAt, lang, now)} 前還`, `It was due ${friendlyTime(c.dueAt, lang, now)}`) : t(`${friendlyTime(c.dueAt, lang, now)} 前還就可以`, `Not due until ${friendlyTime(c.dueAt, lang, now)}`), 13, { b: c.overdue, f: c.overdue ? C.brick : C.soft }));
    cancel(undefined, 8, 199, 92, 33);
    if (c.name) add(para(110, 212, t('早就掛回去、忘了嗶卡？\n用手機在「我的」告訴我們', 'Hung it up before and forgot to tap? Tell us on your phone, under Me'), 12, 204, 2, { f: C.soft }));
    else add(para(110, 212, t('網路中斷，還傘照常。\n這張卡現在不能借傘', 'The network is down. This card can return, not borrow, for now'), 12, 204, 2, { f: C.soft }));
  }

  /** Hung up without a tap. One thing left to do, so it is the only thing here. */
  function claim(c: Extract<KioskScreen, { s: 'claim' }>) {
    header();
    add(rect(10, 40, 84, 100, C.deep, 10), txt(52, 58, t('第', 'Slot'), 13, { b: true, f: '#cfe3e3', a: 'middle' }), txt(52, 110, String(c.slot), 50, { b: true, f: C.white, a: 'middle' }), txt(52, 131, t('格收到傘', 'got it'), 13, { b: true, f: '#cfe3e3', a: 'middle' }));
    add(para(106, 64, t('再嗶一下\n學生證就還好了', 'Now tap your card to finish'), 23, 206, 2, { b: true, lead: 1.25 }));
    add(para(106, 116, t('不嗶卡，我們不知道是誰還的', "Without it we can't tell whose it was"), 13.5, 206, 2, { f: C.soft }));
    press(106, 150, 206, 38, t('沒帶卡？用學號', 'No card? Student number'), { i: 'keypad' }, { icon: 'key', size: 15 });
    if (state.hardwareOk) cardBar();
  }

  function choose(c: Extract<KioskScreen, { s: 'choose' }>) {
    header();
    const auto = state.models.find((m) => m.isDefault && c.options.some((o) => o.modelId === m.id && o.available > 0 && !o.blocked));
    const left = Math.max(0, Math.ceil((c.until - now) / 1000));
    add(txt(10, 47, fit(t(`${c.name}，要哪一把？`, `Hi ${c.name}. Which one?`), 300, 16, true), 16, { b: true }));
    const can = (o: (typeof c.options)[number]) => o.available > 0 && !o.blocked;
    const list = c.options.filter((o) => state.models.some((m) => m.id === o.modelId)).sort((a, b) => Number(can(b)) - Number(can(a))).slice(0, 4);
    const h = list.length > 3 ? 36 : 46;
    list.forEach((o, i) => {
      const m = state.models.find((x) => x.id === o.modelId)!;
      const y = 54 + i * (h + 3);
      const on = can(o);
      const g = [
        rect(8.5, y + 0.5, 303, h - 1, m.id === auto?.id ? '#e4f2ea' : C.sunk, 8, ` stroke="${m.id === auto?.id ? C.go : C.line}" stroke-width="${m.id === auto?.id ? 2 : 1}"`),
        umbrella(28, y + 3, h - 6, m.color, m.long),
        txt(50, y + h / 2 - 1, fit(lang === 'zh' ? m.nameZh : m.nameEn, 130, 17, true), 17, { b: true }),
        txt(50, y + h / 2 + 14, fit(o.available === 0 ? t('這站沒有了', 'None left here') : o.blocked ? errorText(o.blocked, lang) : t(`還有 ${o.available} 把`, `${o.available} left`), 180, 11.5), 11.5, { f: C.soft }),
        txt(302, y + h / 2 + 7, money(o.price, lang), 19, { b: true, a: 'end', f: o.price === 0 ? C.go : C.ink }),
      ].join('');
      add(on ? g : `<g opacity=".4">${g}</g>`);
      if (on) tap(8, y, 304, h, { i: 'choose', modelId: o.modelId }, 1);
    });
    cancel(undefined, 8, 204, 84, 31);
    const hint = c.owes > 0 ? t(`未繳 ${money(c.owes, lang)}，請到學務處繳清`, `You owe ${money(c.owes, lang)}. Pay at the office.`)
      : auto ? t(`${left} 秒後借${auto.nameZh}`, `${auto.nameEn} in ${left} s`) : '';
    add(txt(306, 224, fit(hint, 204, 13), 13, { a: 'end', f: C.soft }));
  }

  function take(c: Extract<KioskScreen, { s: 'take' }>) {
    bg = C.go;
    // Whole seconds, so the picture only changes once a second
    const left = Math.max(0, Math.ceil((c.until - now) / 1000));
    const layer = layerOf(c.slot, state.upper);
    add(txt(12, 31, layer === 'upper' ? t('拉出上層這一把', 'Upper layer, pull it out') : layer === 'lower' ? t('拉出下層這一把', 'Lower layer, pull it out') : t('拉出這一把', 'Pull this one out'), 22, { b: true, f: C.white }));
    add(txt(72, 128, String(c.slot), 100, { b: true, f: C.white, a: 'middle' }));
    add(para(142, 62, t('握住把手，\n往自己的方向拉', 'Hold the handle and\npull it towards you'), 18, 170, 2, { b: true, f: C.white }));
    if (c.lower) press(142, 92, 168, 30, t('太高？換下層的', 'Too high? Lower one'), { i: 'lower' }, { fill: '#0a5c3d', f: C.white, line: '#7fe0b4', size: 14, icon: 'down' });
    const due = [c.dueAt > 0 ? t(`${friendlyTime(c.dueAt, lang, now)} 前還`, `Due ${friendlyTime(c.dueAt, lang, now)}`) : '', c.price > 0 ? money(c.price, lang) : ''].filter(Boolean).join(' · ');
    if (due) add(para(142, c.lower ? 140 : 116, due, 13.5, 172, 1, { f: '#d8f5e6' }));
    add(rack(state, 10, 146, 300, 84, [c.slot], true), bar(left, 15, 234, C.white, '#0a5c3d'));
  }

  function returned(c: Extract<KioskScreen, { s: 'returned' }>) {
    const r = c.receipt;
    header();
    add(`<circle cx="36" cy="66" r="24" fill="${C.go}"/>`, icon('check', 20, 50, 32, C.white, 3));
    add(para(72, 60, r ? t(`還好了，謝謝${r.name}`, `Returned. Thanks, ${r.name}`) : t('還好了，謝謝你', 'Returned. Thank you'), 21, 240, 1, { b: true }));
    if (r) {
      const cost = r.price + r.lateFee;
      add(txt(72, 80, t(`借了 ${duration(r.minutes * 60_000, lang)}`, `Out for ${duration(r.minutes * 60_000, lang)}`), 13.5, { f: C.soft }));
      if (cost > 0) add(txt(72, 97, fit(`${money(cost, lang)}${r.lateFee > 0 ? t(`，含逾期 ${money(r.lateFee, lang)}`, `, ${money(r.lateFee, lang)} of it for being late`) : ''}`, 240, 13.5), 13.5, { b: r.lateFee > 0, f: r.lateFee > 0 ? C.brick : C.soft }));
    }
    if (c.reported) return add(rect(8, 112, 304, 70, '#e4f2ea', 10), para(160, 144, t('收到了，我們會把它修好。', "Thanks for telling us. We'll fix it."), 17, 280, 2, { b: true, a: 'middle', f: C.go }));
    add(txt(10, 116, t('傘有問題嗎？點一下告訴我們', 'Anything wrong with it? Tap it'), 14, { b: true }));
    FAULTS.forEach((k, i) => press(8 + (i % 3) * 102.5, 124 + Math.floor(i / 3) * 56, 99, 51, reportText(k, lang), { i: 'report', kind: k }, { size: 15 }));
  }

  function keypad(c: Extract<KioskScreen, { s: 'keypad' }>) {
    header();
    const onPin = ui.no.length === 8;
    add(para(8, 48, c.linking ? t('輸入學號，綁定這張卡', 'Link this card') : t('用學號借傘', 'Borrow by number'), 15.5, 140, 2, { b: true }));
    const field = (y: number, label: string, value: string, on: boolean) => add(txt(8, y, label, 11.5, { f: C.soft }), rect(8.5, y + 5.5, 137, 28, on ? C.white : C.sunk, 6, ` stroke="${on ? C.teal : C.line}" stroke-width="${on ? 2 : 1}"`), txt(16, y + 26, value + (on ? '_' : ''), 18, { b: true }));
    field(82, t('學號 8 碼', 'Student number'), ui.no, !onPin);
    field(130, t('6 位數密碼', '6-digit PIN'), '●'.repeat(ui.pin.length), onPin);
    add(para(8, 178, c.busy ? t('確認中…', 'Checking…') : c.error ? errorText(c.error, lang) : t('密碼在網頁的「我的」設定', 'Set a PIN on the web, under Me'), 11.5, 140, 2, { f: c.error ? C.brick : C.soft, b: !!c.error }));
    cancel(undefined, 8, 204, 138, 31);
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].forEach((k, i) => {
      if (!k) return;
      const x = 154 + (i % 3) * 55, y = 33 + Math.floor(i / 3) * 51.5;
      add(rect(x + 0.5, y + 0.5, 51, 47, C.sunk, 8, ` stroke="${C.line}"`), k === '<' ? icon('erase', x + 13, y + 11, 26, C.ink) : txt(x + 26, y + 33, k, 26, { b: true, a: 'middle' }));
      if (!c.busy) tap(x, y, 52, 48, { ui: 'key', k }, 1.5);
    });
  }

  function message(c: Extract<KioskScreen, { s: 'message' }>) {
    const own: Partial<Record<typeof c.code, [string, string, string, string]>> = {
      not_taken: ['時間到，先鎖回去了', '還要借的話，再嗶一次學生證。', 'Time is up, so we locked it again', 'Still want it? Tap your card once more.'],
      offline: ['網路斷了，現在不能借傘', '還傘請先掛上去，網路恢復後再來嗶一次學生證。', 'The network is down', 'No borrowing for now. To return, hang it up, and tap your card once we are back.'],
      lower_full: ['下層剛好滿了', '這把傘比較長，上層掛不下，請還到別站。', 'The lower layer is full', 'This one is too long for the upper layer. Please use another station.'],
      jammed: ['這格卡住了，沒有借出', '我們已經通知學務處。請再嗶一次，換一把。', 'That slot is stuck', "Nothing was borrowed. We've told the office. Tap again for another."],
      starting: ['準備中', '再等幾秒鐘。', 'Starting up', 'Just a few seconds.'],
      phone_tapped: ['手機請掃 QR code', '感應區只認實體學生證。', 'Phones use the QR code', 'The reader only knows real student cards.'],
    };
    const o = own[c.code];
    notice(c.code === 'phone_tapped' ? 'phone' : c.tone === 'info' ? 'clock' : 'alert', c.tone === 'info' ? C.teal : c.tone === 'warn' ? C.amber : C.brick,
      o ? t(o[0], o[2]) : c.name ? t(`${c.name}，現在不能借`, `Sorry ${c.name}`) : t('現在不能借', 'Not right now'), o ? t(o[1], o[3]) : errorText(c.code, lang), c.code === 'starting' ? null : t('知道了', 'Got it'));
  }
}

function umbrellaOpen(x: number, y: number, color: string): string {
  return `<g transform="translate(${x} ${y})"><path d="M0 -92v70a9 9 0 0 1 -18 0" fill="none" stroke="#f4ead2" stroke-width="5" stroke-linecap="round"/><path d="M-92 -38C-84 -78 -44 -98 0 -98S84 -78 92 -38C80 -48 64 -48 52 -38C40 -50 14 -50 0 -38C-14 -50 -40 -50 -52 -38C-64 -48 -80 -48 -92 -38z" fill="${color}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M-52 -38C-46 -70 -26 -90 0 -98C26 -90 46 -70 52 -38M0 -98V-38" fill="none" stroke="#fff8" stroke-width="2"/></g>`;
}

/** The pictures the head keeps for when the server can't be reached. Both languages at once: nobody is there to switch. */
export function offlinePicture(kind: 'offline' | 'no' | 'phone' | 'connecting' | 'taken' | 'hang' | 'claim' | 'returned' | number, station: string): string {
  const page = (bg: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Noto Sans TC">${rect(0, 0, W, H, bg)}${body}</svg>`;
  const two = (y: number, zh: string, en: string, f: string, f2: string, size = 24) => txt(160, y, zh, size, { b: true, a: 'middle', f }) + para(160, y + size * 0.95, en, 14.5, 296, 2, { a: 'middle', f: f2 });
  const head = rect(0, 0, W, 28, C.deep) + txt(9, 20, fit(station, 300, 15, true), 15, { b: true, f: C.white });
  const cardBar = rect(0, 201, W, 39, C.brick) + icon('down', 34, 208, 25, C.white, 2.8) + icon('down', 261, 208, 25, C.white, 2.8) + txt(160, 227, '學生證放在下面', 19, { b: true, f: C.white, a: 'middle' });
  if (typeof kind === 'number') {
    return page(C.go, txt(160, 36, '拉出這一把', 24, { b: true, f: C.white, a: 'middle' }) + txt(160, 158, String(kind), 128, { b: true, f: C.white, a: 'middle' })
      + txt(160, 194, '握住把手，往自己的方向拉', 18, { b: true, f: C.white, a: 'middle' }) + txt(160, 218, 'Hold the handle and pull it towards you', 14, { f: '#d8f5e6', a: 'middle' }));
  }
  switch (kind) {
    case 'offline':
      return page(C.white, head + icon('signal', 12, 38, 34, C.amber) + txt(56, 58, '網路中斷，借還照常', 22, { b: true }) + txt(56, 76, 'The network is down, this still works', 13, { f: C.soft })
        + txt(12, 112, '借：嗶學生證，拿基本款', 20, { b: true, f: C.go }) + txt(12, 131, 'Borrow: tap your card for a basic one', 13.5, { f: C.soft })
        + txt(12, 164, '還：掛進空格，再嗶學生證', 20, { b: true, f: C.go }) + txt(12, 183, 'Return: hang it in a free slot, then tap', 13.5, { f: C.soft }) + cardBar);
    case 'hang':
      return page(C.white, head + icon('down', 142, 36, 36, C.go, 2.8) + two(104, '把傘掛進空格', 'Hang it in a free slot, until it clicks.', C.ink, C.soft, 27) + two(168, '網路中斷，還傘照常', 'The network is down. This card can return, not borrow, for now.', C.go, C.soft, 19));
    case 'claim':
      return page(C.white, head + icon('check', 142, 34, 36, C.go, 3) + two(104, '收到傘了', 'Got it.', C.ink, C.soft, 27) + two(162, '再嗶一下學生證就還好了', 'Now tap your card, so we know it was you.', C.brick, C.soft, 21) + cardBar);
    case 'returned':
      return page(C.go, icon('check', 124, 32, 72, C.white, 3) + two(142, '還好了，謝謝你', 'Returned. Thank you!', C.white, '#d8f5e6', 27) + para(160, 204, '網路恢復後，借還紀錄會更新', 15, 296, 1, { a: 'middle', f: '#d8f5e6' }));
    case 'no':
      return page(C.white, head + icon('alert', 136, 38, 48, C.amber) + two(124, '現在只能還傘', 'Returns only right now', C.ink, C.soft, 26) + two(182, '借傘請到別站，或過幾分鐘再試', 'Try another station, or come back in a few minutes.', C.soft, C.soft, 17));
    case 'phone':
      return page(C.white, head + icon('phone', 136, 40, 48, C.teal) + two(128, '感應區只認實體學生證', 'The reader only knows real student cards.', C.ink, C.soft, 23));
    case 'taken':
      return page(C.go, umbrellaOpen(160, 122, C.khaki) + two(158, '借好了，路上小心', 'All yours. Return it to any station by the end of the next school day.', C.white, '#d8f5e6', 25));
    case 'connecting':
      return page(C.deep, txt(160, 96, 'CKasa 建傘', 36, { b: true, f: C.white, a: 'middle' }) + two(144, '連線中，請稍等', 'Connecting, just a moment', '#cfe3e3', '#9fbfc2', 17));
  }
}

/** Shown while the slots get their numbers. Only the person building the station sees it. */
export function setupPicture(step: SetupStep, capacity: number, upper = 0): string {
  const { s, slot } = step;
  const [zh, en] = s === 'press' ? ['按一下這一格裡面的開關', 'Press the switch inside this slot'] : s === 'again' ? ['沒記住，再按一次', 'That did not work. Press it again'] : ['好了，下一格', 'Got it. Next one'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Noto Sans TC">${rect(0, 0, W, H, s === 'done' ? C.go : s === 'again' ? C.brick : C.deep)}`
    + txt(160, 30, `設定插槽編號 Slot numbers, ${slot}/${capacity}`, 14, { a: 'middle', f: '#cfe3e3' }) + txt(160, 142, String(slot), 116, { b: true, a: 'middle', f: C.white })
    + txt(160, 182, zh, 22, { b: true, a: 'middle', f: C.white }) + txt(160, 206, en, 15, { a: 'middle', f: '#d8f5e6' })
    + txt(160, 230, upper > 0 ? '先上層，都從左到右 Upper layer first, left to right' : '從最左邊開始 Start from the left', 11.5, { a: 'middle', f: '#9fbfc2' }) + '</svg>';
}

/** Built into the head: how to join its own Wi-Fi. The head itself adds the code, the name and the password. */
export function firstPicture(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Noto Sans TC">${rect(0, 0, W, H, C.white)}${rect(0, 0, W, 28, C.deep)}`
    + txt(9, 20, '設定這個雨傘站 Set up this station', 15, { b: true, f: C.white }) + txt(14, 50, '1. 手機掃描，連上這個 Wi-Fi', 15, { b: true })
    + txt(164, 76, 'Scan with your phone', 12.5, { f: C.soft }) + txt(164, 92, 'to join this Wi-Fi', 12.5, { f: C.soft }) + txt(164, 116, '名稱 Name', 12, { f: C.soft }) + txt(164, 166, '密碼 Password', 12, { f: C.soft })
    + txt(14, 212, '2. 在跳出的頁面填學校 Wi-Fi 和連線碼', 15, { b: true }) + txt(14, 230, 'Fill in the page that opens', 12.5, { f: C.soft }) + '</svg>';
}
