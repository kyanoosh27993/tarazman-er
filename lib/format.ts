import { toFaDigits, toEnDigits } from './jalali';

export function faNum(n: number | string): string {
  if (n === null || n === undefined || n === '') return '';
  const num = typeof n === 'string' ? parseFloat(n.replace(/,/g, '')) : n;
  if (isNaN(num)) return '';
  return toFaDigits(num.toLocaleString('en-US', { maximumFractionDigits: 2 }));
}

/** بدون جداکننده — برای کد حساب‌ها */
export function faNumOpt(s: string | number): string {
  return toFaDigits(String(s ?? ''));
}

export function parseFaNum(s: string): number {
  const v = parseFloat(toEnDigits(s).replace(/,/g, ''));
  return isNaN(v) ? 0 : v;
}

export function faMoney(n: number): string {
  return faNum(Math.round(n)) + ' ریال';
}

export function faToman(n: number): string {
  return faNum(Math.round(n / 10)) + ' تومان';
}

export function faPct(n: number): string {
  return toFaDigits(n) + '٪';
}

export function numFa(s: string): string { return toFaDigits(s); }

/** موج ۳ (DEC-17 — رفع T-R48-1): مبلغ نمایشی/چاپی طبق واحد پول تنظیمات کاربر —
 *  تومان = ریال ÷ ۱۰ (گرد به نزدیک‌ترین تومان). خالص و قابل تست واحد */
export function amountForCurrency(rial: number, currency: string | undefined): number {
  return currency === 'تومان' ? Math.round(rial / 10) : rial;
}
