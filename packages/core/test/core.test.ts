import { describe, expect, it } from 'vitest';
import {
  atTaipei, dueDate, friendlyTime, gradeOf, maskName, normalizeStudentNo, normalizeUid, parseSchoolEmail, schoolDaysLate, schoolEmailFor,
  studentNoMatchesEmail, uidCandidates,
} from '../src/index.ts';

const none = { holidays: new Set<string>(), makeupDays: new Set<string>() };

describe('CKGSH student numbers', () => {
  it('reads what students and spreadsheets actually type', () => {
    expect(normalizeStudentNo('11201251')).toBe('11201251');
    expect(normalizeStudentNo(' 1120-1251 ')).toBe('11201251');
    expect(normalizeStudentNo('１１２０１２５１')).toBe('11201251');
    for (const bad of ['1120125', '112012510', 'A1201251', '01201251', '']) expect(normalizeStudentNo(bad)).toBeNull();
  });
  it('maps to the school Google account and back', () => {
    expect(schoolEmailFor('11201251')).toBe('ck1121251@gl.ck.tp.edu.tw');
    expect(parseSchoolEmail('CK1121251@gl.ck.tp.edu.tw')).toEqual({ entryYear: '112', last4: '1251' });
    expect(parseSchoolEmail('secret@gl.ck.tp.edu.tw')).toBeNull();
    expect(parseSchoolEmail('ck1121251@gmail.com')).toBeNull();
    expect(studentNoMatchesEmail('11201251', 'ck1121251@gl.ck.tp.edu.tw')).toBe(true);
    expect(studentNoMatchesEmail('11201252', 'ck1121251@gl.ck.tp.edu.tw')).toBe(false);
  });
  it('knows the grade across the August rollover', () => {
    expect(gradeOf('11301001', new Date('2026-12-22T04:00:00Z'))).toBe(3);
    expect(gradeOf('11501001', new Date('2026-12-22T04:00:00Z'))).toBe(1);
    expect(gradeOf('11201001', new Date('2026-12-22T04:00:00Z'))).toBeNull();
    expect(gradeOf('11301001', new Date('2026-07-31T15:59:00Z'))).toBe(2);
    expect(gradeOf('11301001', new Date('2026-07-31T16:01:00Z'))).toBe(3);
  });
  it('masks names for a public screen', () => {
    expect(['王小明', '王明', '歐陽小明', 'Amy Chen', 'Amy', '王'].map(maskName)).toEqual(['王○明', '王○', '歐○○明', 'Amy C.', 'Amy', '王']);
  });
});

describe('student card UIDs', () => {
  it('accepts every way an office list writes one card', () => {
    const uid = '04A1B2C3';
    for (const s of ['04A1B2C3', '04:a1:b2:c3', '04 A1 B2 C3', '0077705923', '3283263748']) expect(uidCandidates(s)).toContain(uid);
    expect(uidCandidates('77705923')).toContain(uid);
  });
  it('rejects things that are not a UID', () => {
    expect(normalizeUid('hello')).toBeNull();
    expect(uidCandidates('1234')).toEqual([]);
    expect(uidCandidates('9999999999')).toEqual([]);
  });
});

describe('due dates', () => {
  const fri = atTaipei('2026-12-18', 16, 30);
  it('skips weekends and holidays, honours makeup days', () => {
    expect(dueDate(atTaipei('2026-12-22', 8), 1, 17, none)).toBe(atTaipei('2026-12-23', 17));
    expect(dueDate(fri, 1, 17, none)).toBe(atTaipei('2026-12-21', 17));
    expect(dueDate(fri, 1, 17, { holidays: new Set(['2026-12-21']), makeupDays: new Set() })).toBe(atTaipei('2026-12-22', 17));
    expect(dueDate(fri, 1, 17, { holidays: new Set(), makeupDays: new Set(['2026-12-19']) })).toBe(atTaipei('2026-12-19', 17));
  });
  it('charges only for school days', () => {
    const due = atTaipei('2026-12-18', 17);
    expect(schoolDaysLate(due, due, none)).toBe(0);
    expect(schoolDaysLate(due, due + 1, none)).toBe(1);
    expect(schoolDaysLate(due, atTaipei('2026-12-21', 8), none)).toBe(1);
    expect(schoolDaysLate(due, atTaipei('2026-12-21', 18), none)).toBe(2);
  });
  it('speaks like a person', () => {
    const now = atTaipei('2026-12-22', 9);
    expect(friendlyTime(atTaipei('2026-12-22', 17), 'zh', now)).toBe('今天 17:00');
    expect(friendlyTime(atTaipei('2026-12-23', 17), 'en', now)).toBe('tomorrow 17:00');
    expect(friendlyTime(atTaipei('2026-12-25', 17), 'zh', now)).toBe('週五 17:00');
    expect(friendlyTime(atTaipei('2027-01-04', 17), 'zh', now)).toBe('1/4 17:00');
  });
});
