import { normalizeStudentNo } from '@ckasa/core';
import type { RosterRow } from './engine/users.ts';

/** School systems still export Big5, so try strict UTF-8 first and fall back. */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('big5').decode(bytes);
  }
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const sep = text.slice(0, 2000).split('\n')[0]!.includes('\t') ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const COLUMNS: Record<keyof RosterRow, RegExp> = {
  studentNo: /^(學號|student ?(no|number|id))$/i,
  name: /^(姓名|學生姓名|中文姓名|name)$/i,
  className: /^(班級|班級名稱|班別|class)$/i,
  seat: /^(座號|seat)$/i,
  email: /^(e-?mail|電子郵件|信箱)$/i,
  card: /^(卡號|悠遊卡(內碼|號|卡號)?|內碼|晶片卡號|學生證(卡號|內碼)?|card ?(no|number|id|uid)?|uid)$/i,
};

export interface RosterParse {
  rows: RosterRow[];
  errors: { line: number; reason: 'student_no' | 'name' | 'duplicate' }[];
  missing: ('studentNo' | 'name')[];
}

export function parseRoster(bytes: Uint8Array): RosterParse {
  const table = parseCsv(decodeCsv(bytes));
  // Exports often start with a title line or two
  const headAt = table.findIndex((r) => r.some((c) => COLUMNS.studentNo.test(c.trim())));
  if (headAt < 0) return { rows: [], errors: [], missing: ['studentNo'] };
  const head = table[headAt]!.map((h) => h.trim());
  const col = Object.fromEntries(Object.entries(COLUMNS).map(([k, re]) => [k, head.findIndex((h) => re.test(h))])) as Record<keyof RosterRow, number>;
  if (col.name < 0) return { rows: [], errors: [], missing: ['name'] };
  const out: RosterParse = { rows: [], errors: [], missing: [] };
  const seen = new Set<string>();
  table.slice(headAt + 1).forEach((r, i) => {
    const line = headAt + i + 2;
    const at = (k: keyof RosterRow) => (col[k] >= 0 ? (r[col[k]] ?? '').trim() : '');
    // Excel exports like ="11201251" to keep digits as text
    const clean = (v: string) => v.replace(/^="?|"$/g, '').replace(/^'/, '');
    const studentNo = normalizeStudentNo(clean(at('studentNo')));
    if (!studentNo) return void out.errors.push({ line, reason: 'student_no' });
    if (!at('name')) return void out.errors.push({ line, reason: 'name' });
    if (seen.has(studentNo)) return void out.errors.push({ line, reason: 'duplicate' });
    seen.add(studentNo);
    const seat = Number(at('seat'));
    out.rows.push({
      studentNo, name: at('name'), className: at('className') || null, seat: Number.isInteger(seat) && seat > 0 ? seat : null,
      email: at('email').includes('@') ? at('email') : null, card: clean(at('card')) || null,
    });
  });
  return out;
}
