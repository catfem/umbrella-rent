/** Taiwan has had no daylight saving since 1979, so a fixed offset is exact and dependency-free. */
const TPE = 8 * 3600_000;
export const MINUTE = 60_000;
export const HOUR = 3600_000;
export const DAY = 86_400_000;

/** Calendar date in Taipei, YYYY-MM-DD. */
export function taipeiDate(t: number): string {
  return new Date(t + TPE).toISOString().slice(0, 10);
}

export function atTaipei(date: string, hour: number, minute = 0): number {
  return Date.parse(`${date}T00:00:00Z`) - TPE + hour * HOUR + minute * MINUTE;
}

export function isSchoolDay(date: string, holidays: ReadonlySet<string>, makeupDays: ReadonlySet<string>): boolean {
  if (makeupDays.has(date)) return true;
  if (holidays.has(date)) return false;
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return dow !== 0 && dow !== 6;
}

export interface SchoolCalendar {
  holidays: ReadonlySet<string>;
  /** 補課日: weekend days that count as school days */
  makeupDays: ReadonlySet<string>;
}

/** Due at `dueHour` on the n-th school day after the loan starts. */
export function dueDate(start: number, schoolDays: number, dueHour: number, cal: SchoolCalendar): number {
  let day = start;
  let left = Math.max(1, schoolDays);
  // A year of consecutive holidays means a bad calendar: stop rather than hang.
  for (let i = 0; i < 366; i++) {
    day += DAY;
    if (isSchoolDay(taipeiDate(day), cal.holidays, cal.makeupDays) && --left === 0) break;
  }
  return atTaipei(taipeiDate(day), dueHour);
}

/** School days begun since `due`. Holidays never add a late fee. */
export function schoolDaysLate(due: number, now: number, cal: SchoolCalendar): number {
  if (now <= due) return 0;
  let days = 0;
  for (let t = due; t < now; t += DAY) {
    if (isSchoolDay(taipeiDate(t), cal.holidays, cal.makeupDays)) days++;
  }
  return days;
}
