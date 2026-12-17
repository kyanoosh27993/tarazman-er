import { toJalaali, toGregorian, jalaaliMonthLength, isValidJalaaliDate } from 'jalaali-js';

export const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
export const WEEK = ['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'];

export type JDate = { jy: number; jm: number; jd: number };

export function todayJ(): JDate {
  const d = toJalaali(new Date());
  return { jy: d.jy, jm: d.jm, jd: d.jd };
}

export function jToG(jy: number, jm: number, jd: number): Date {
  const g = toGregorian(jy, jm, jd);
  return new Date(g.gy, g.gm - 1, g.gd);
}

export function gToJ(date: Date): JDate {
  const d = toJalaali(date);
  return { jy: d.jy, jm: d.jm, jd: d.jd };
}

const fa = '۰۱۲۳۴۵۶۷۸۹';
const en = '0123456789';

export function toEnDigits(s: string): string {
  return (s || '').replace(/[۰-۹]/g, (d) => String(en[fa.indexOf(d)])).replace(/[٠-٩]/g, (d) => String('0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]));
}

export function toFaDigits(s: string | number): string {
  return String(s ?? '').replace(/[0-9]/g, (d) => fa[en.indexOf(d)]);
}

/** format jy/jm/jd -> "1405/09/24" */
export function fmtJ(jy: number, jm: number, jd: number): string {
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export function fmtJDate(j: JDate): string { return fmtJ(j.jy, j.jm, j.jd); }

/** parse "1405/09/24" or "1405-9-24" (persian or latin digits) -> JDate or null */
export function parseJ(str: string): JDate | null {
  const s = toEnDigits((str || '').trim()).replace(/-/g, '/');
  const m = s.match(/^(\d{3,4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const jy = +m[1], jm = +m[2], jd = +m[3];
  if (jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
  if (!isValidJalaaliDate(jy, jm, jd)) return null;
  return { jy, jm, jd };
}

export function monthLength(jy: number, jm: number): number {
  return jalaaliMonthLength(jy, jm);
}

/** weekday index of first day of month (0 = شنبه) */
export function firstWeekday(jy: number, jm: number): number {
  const g = jToG(jy, jm, 1);
  return (g.getDay() + 1) % 7;
}

export function todayStr(): string {
  return fmtJDate(todayJ());
}

/** long human format: شنبه ۲۴ آذر ۱۴۰۵ */
export function longDate(j: JDate): string {
  const g = jToG(j.jy, j.jm, j.jd);
  const dow = WEEK[(g.getDay() + 1) % 7];
  return `${dow} ${toFaDigits(j.jd)} ${MONTHS[j.jm - 1]} ${toFaDigits(j.jy)}`;
}

/** مقایسه تاریخ شمسی — موج ۷: نرمال‌سازی جداکننده (- و /) چون کاربر ممکن است در DateInput
 *  خط‌تیره تایپ کند؛ قبلاً localeCompare بود و مقایسه دو قالب با هم ناسازگار می‌شد (کشف با تست) */
export function cmpDate(a: string, b: string): number {
  const pa = (a || '').replace(/[-]/g, '/').split('/').map(x => parseInt(x, 10) || 0);
  const pb = (b || '').replace(/[-]/g, '/').split('/').map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

/** last N months list as {jy, jm, label} */
export function lastMonths(n: number): { jy: number; jm: number; label: string }[] {
  const out: { jy: number; jm: number; label: string }[] = [];
  let { jy, jm } = todayJ();
  for (let i = 0; i < n; i++) {
    out.unshift({ jy, jm, label: MONTHS[jm - 1] });
    jm--;
    if (jm === 0) { jm = 12; jy--; }
  }
  return out;
}
