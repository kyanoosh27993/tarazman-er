/* تبدیل عدد به حروف فارسی — برای «مبلغ به حروف» در خروجی رسمی فاکتور
   الگوی استاندارد چاپ صورتحساب (اسم + کلمه + اسم) */

const ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
const TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const HUNDREDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
const SCALES = ['', ' هزار', ' میلیون', ' میلیارد', ' هزار میلیارد'];

function threeDigit(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest >= 10 && rest < 20) parts.push(TEENS[rest - 10]);
  else {
    const t = Math.floor(rest / 10);
    const o = rest % 10;
    if (t) parts.push(TENS[t]);
    if (o) parts.push(ONES[o]);
  }
  return parts.join(' و ');
}

/** عدد صحیح غیرمنفی به حروف فارسی (تا هزار میلیارد) */
export function numToWords(num: number): string {
  if (!num || num <= 0) return 'صفر';
  let n = Math.floor(num);
  const chunks: string[] = [];
  let scale = 0;
  while (n > 0 && scale < SCALES.length) {
    const c = n % 1000;
    if (c) {
      const prefix = c === 1 && scale === 1 ? 'یک‌هزار' : threeDigit(c);
      chunks.unshift(prefix + (c === 1 && scale === 1 ? '' : SCALES[scale]));
    }
    n = Math.floor(n / 1000);
    scale++;
  }
  return chunks.join(' و ');
}

/** مبلغ به حروف با واحد پول (ریال یا تومان) */
export function amountToWords(amount: number, unit: 'ریال' | 'تومان' = 'ریال'): string {
  const w = numToWords(amount);
  return `${w} ${unit}`;
}
