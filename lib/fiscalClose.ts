/* ============================================================
   v8.1.1 — گردش کار کامل بستن سال مالی + گزارش‌های سنواتی (فرمان کارفرما)
   ------------------------------------------------------------
   مأخذ فرمان:
   ۱) هر سال مالی به‌صورت مجزا ذخیره می‌شود و گزارش‌های جاری مختص همان سال‌اند
      (محدودسازی با بازه سال مالی — سال‌های مالی هم‌پوشان نیستند؛ validateFiscalYearsForCreate)
   ۲) بستن حساب‌های موقت + صدور سند سود و زیان برای سال قبل
   ۳) بستن حساب‌های دائم + صدور سند اختتامیه
   ۴) سند افتتاحیه سال مالی جدید «از روی سند اختتامیه سال مالی قبل» صادر می‌شود —
      گارد گردش کار: بدون اختتامیه قطعیِ سال قبل، افتتاحیه ممنوع است
   ۵) گزارش‌های سنواتی همه سال‌ها با مقایسه ماهانه/فصلی/نیم‌سالانه/سالانه/بازه دلخواه
   همه توابع خالص (بدون DOM/Electron) — لایه دامنه و قابل تست عمیق.
   ============================================================ */

import {
  Account, Sanad, FiscalYear, RowDraft, Invoice,
  incomeStatement, invoiceTotals,
} from './rules';
import { cmpDate, parseJ, fmtJ, monthLength, MONTHS, type JDate } from './jalali';
import { faNum, faNumOpt } from './format';

/** تحلیل ملایم تاریخ شمسی — برای مرزهای سال مالی که ممکن است در داده‌های واقعی
 *  نامعتبر تقویمی باشند (مثل 1404/12/30 در سال غیرکبیسه — کدینگ قدیمی اجازه می‌داد):
 *  parseJ برمی‌گرداند null → به‌جای خالی‌شدن بی‌صدای گزارش، اجزا عددی خوانده می‌شود
 *  و پوشش بازه با گسترش قطعهٔ آخر به مرز «to» کامل می‌ماند (بدون فاصله/هم‌پوشانی) */
function lenientParseJ(s: string): JDate | null {
  const p = parseJ(s);
  if (p) return p;
  const m = /^((?:1[0-4])?\d{2})\/(\d{1,2})\/(\d{1,2})$/.exec((s || '').trim().replace(/-/g, '/'));
  if (!m) return null;
  return { jy: +m[1], jm: Math.min(12, Math.max(1, +m[2])), jd: +m[3] };
}

/* ---------------- سال مالیِ تاریخ و سال قبلی ---------------- */

/** سال مالیِ شامل تاریخ (هر وضعیتی — باز یا بسته)؛ null اگر هیچ سالی تعریف نشده */
export function fiscalYearOfDate(fys: FiscalYear[] | undefined, date: string): FiscalYear | null {
  if (!fys || !fys.length) return null;
  for (const fy of fys) {
    if (cmpDate(date, fy.start) >= 0 && cmpDate(date, fy.end) <= 0) return fy;
  }
  return null;
}

/** سال مالی قبلیِ یک سال (آخرین سالی که پایانش قبل از شروع این سال است) */
export function prevFiscalYearOf(fys: FiscalYear[], fy: FiscalYear): FiscalYear | null {
  let best: FiscalYear | null = null;
  for (const f of fys) {
    if (f.id === fy.id) continue;
    if (cmpDate(f.end, fy.start) < 0 && (!best || cmpDate(f.end, best.end) > 0)) best = f;
  }
  return best;
}

/* ---------------- حساب اختتامیه ---------------- */

/** کد استاندارد حساب اختتامیه — زیرمجموعه گروه سرمایه (۳) */
export const CLOSING_ACC_CODE = '3103';

/** یافتن حساب اختتامیه (تفصیلی 3103) — اگر کدینگ فاقد آن باشد '' برمی‌گردد */
export function findClosingAccId(accounts: Account[]): string {
  const exact = accounts.find(a => a.isLeaf && a.code === CLOSING_ACC_CODE);
  if (exact) return exact.id;
  const leaf = accounts.find(a => a.isLeaf && a.code.startsWith(CLOSING_ACC_CODE));
  return leaf ? leaf.id : '';
}

/* ---------------- گام ۲ گردش کار — سند اختتامیه (بستن حساب‌های دائم) ---------------- */

/** سند اختتامیه: مانده بدهکار هر حساب → بستانکارِ همان حساب + بدهکارِ حساب اختتامیه؛
 *  مانده بستانکار → بدهکارِ همان حساب + بستانکارِ حساب اختتامیه.
 *  همه حساب‌های غیرانتظامی (گروه ۱..۵) در بازه [from..to] بسته می‌شوند؛
 *  حساب اختتامیه خودش بسته نمی‌شود (فقط طرف حساب است).
 *  سند متوازن است: جمع مانده‌های بدهکار = جمع مانده‌های بستانکار (اسناد مبدأ متوازن‌اند). */
export function sanadRowsClosing(
  sanads: Sanad[], accounts: Account[], closingAccId: string,
  range?: { from?: string; to?: string },
): RowDraft[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const bal = new Map<string, number>();
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    if (range?.from && cmpDate(s.date, range.from) < 0) continue;
    if (range?.to && cmpDate(s.date, range.to) > 0) continue;
    for (const r of s.rows) {
      if (r.accountId === closingAccId) continue;
      const a = byId.get(r.accountId);
      if (!a || a.group === 'memo') continue; // انتظامی (گروه ۸) بسته نمی‌شود
      bal.set(r.accountId, (bal.get(r.accountId) || 0) + r.bed - r.bes);
    }
  }
  const rows: RowDraft[] = [];
  let bedTotal = 0, besTotal = 0;
  for (const [accId, b] of bal) {
    const a = byId.get(accId)!;
    if (b > 0) { rows.push({ accountId: accId, desc: `بستن حساب دائم (مانده بدهکار) — ${a.title}`, bes: b }); bedTotal += b; }
    else if (b < 0) { rows.push({ accountId: accId, desc: `بستن حساب دائم (مانده بستانکار) — ${a.title}`, bed: -b }); besTotal += -b; }
  }
  if (!rows.length) return [];
  if (bedTotal) rows.push({ accountId: closingAccId, desc: 'حساب اختتامیه — جمع مانده‌های بدهکار بسته‌شده', bed: bedTotal });
  if (besTotal) rows.push({ accountId: closingAccId, desc: 'حساب اختتامیه — جمع مانده‌های بستانکار بسته‌شده', bes: besTotal });
  return rows;
}

/* ---------------- گام ۳ گردش کار — افتتاحیه از روی اختتامیه ---------------- */

/** سند افتتاحیه سال جدید = معکوس دقیق سطرهای سند اختتامیه سال قبل به‌جز حساب اختتامیه.
 *  چون اسناد مبدأ متوازن‌اند، جمع مانده‌های بدهکار = جمع مانده‌های بستانکار →
 *  سند معکوس نیز متوازن است و مانده‌های ترازنامه عیناً به سال جدید منتقل می‌شود. */
export function sanadRowsOpeningFromClose(closeSanad: Sanad, accounts: Account[], closingAccId: string): RowDraft[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const rows: RowDraft[] = [];
  for (const r of closeSanad.rows) {
    if (r.accountId === closingAccId) continue;
    const a = byId.get(r.accountId);
    if (a && a.group === 'memo') continue; // دفاعی — اختتامیه انتظامی ندارد
    const title = a ? `${a.code} — ${a.title}` : '';
    rows.push({
      accountId: r.accountId,
      desc: `افتتاحیه از اختتامیه سند ${closeSanad.no}${title ? ` — ${title}` : ''}`,
      bed: r.bes,
      bes: r.bed,
    });
  }
  return rows;
}

/* ---------------- گارد گردش کار صدور افتتاحیه ---------------- */

export type OpeningGate = {
  ok: boolean;
  error?: string;
  prevFy?: FiscalYear;
  closeSanad?: Sanad;
  openingRows?: RowDraft[];
};

/** گارد مرکزی صدور سند افتتاحیه (فرمان کارفرما):
 *  «فقط هنگام ثبت سال مالی جدید، اگر کاربر سال مالی قبلی را در سیستم ثبت نموده و
 *  بعد از بستن حساب‌های موقت و صدور سند سود و زیان برای سال مالی قبل، اقدام به
 *  بستن حساب‌های دائم و صدور سند اختتامیه کند، بتواند سند افتتاحیه سال مالی جدید
 *  را از روی سند اختتامیه سال مالی قبل صادر کند.»
 *  شرایط:
 *  ۱) سال مالی قبلی ثبت شده باشد (اولین سال سیستم → مسیر سازگاری «از مانده‌ها» باز است)
 *  ۲) حساب‌های موقت سال قبل بسته و سند سود و زیان صادر شده باشد (closeStage=temporary/final)
 *  ۳) حساب‌های دائم بسته و سند اختتامیه قطعی/قفل صادر شده باشد (closeStage=final)
 *  ۴) اگر هیچ سال مالی تعریف نشده باشد (نصب تازه/داده قدیمی) گارد بی‌اثر است. */
export function openingGate(
  data: { fiscalYears?: FiscalYear[]; sanads: Sanad[]; accounts: Account[] },
  newYearDate: string,
  closingAccId: string,
): OpeningGate {
  const fys = data.fiscalYears || [];
  if (!fys.length) return { ok: true }; /* سازگاری: بدون سال مالی، مسیر قدیم باز است */
  const fy = fiscalYearOfDate(fys, newYearDate);
  if (!fy) return { ok: false, error: 'تاریخ سند افتتاحیه داخل هیچ سال مالی تعریف‌شده نیست — ابتدا سال مالی جدید را ایجاد کنید' };
  const prev = prevFiscalYearOf(fys, fy);
  if (!prev) return { ok: true }; /* اولین سال مالی سیستم — افتتاحیه از مانده‌ها مجاز است */
  if (!prev.closeStage || prev.closeStage === 'none') {
    return { ok: false, error: `برای صدور افتتاحیه «${fy.title}»، ابتدا حساب‌های موقت سال قبل «${prev.title}» بسته و سند سود و زیان صادر شود` };
  }
  if (prev.closeStage === 'temporary') {
    return { ok: false, error: `ابتدا حساب‌های دائم «${prev.title}» بسته و سند اختتامیه صادر شود — افتتاحیه فقط از روی سند اختتامیه سال مالی قبل صادر می‌شود` };
  }
  const closeSanad = data.sanads.find(s => s.id === prev.closeSanadId);
  if (!closeSanad || (closeSanad.status !== 'final' && closeSanad.status !== 'locked')) {
    return { ok: false, error: 'سند اختتامیه سال قبل قطعی/قفل نیست — افتتاحیه فقط از روی سند اختتامیه قطعی صادر می‌شود' };
  }
  const rows = sanadRowsOpeningFromClose(closeSanad, data.accounts, closingAccId);
  if (!rows.length) return { ok: false, error: 'سند اختتامیه سال قبل مانده قابل انتقال به سال جدید ندارد' };
  return { ok: true, prevFy: prev, closeSanad, openingRows: rows };
}

/* ============================================================
   گزارش‌های سنواتی — موتور مقایسه دوره‌ای (تک‌منبع همه گزارش‌ها)
   ============================================================ */

export type Granularity = 'month' | 'quarter' | 'half' | 'year';

export type FyPeriod = { index: number; label: string; from: string; to: string };

/** قطعه‌بندی ماه‌شمار یک بازه شمسی — قطعه اول از «from» شروع می‌شود و
 *  قطعه‌های بعدی ماه کامل تقویمی‌اند؛ قطعه آخر به «to» بریده می‌شود.
 *  پوشش کامل: هر قطعه پیش از قطعه بعد و جمع قطعه‌ها = بازه کامل. */
export function monthSegments(from: string, to: string): { label: string; from: string; to: string }[] {
  const p0 = lenientParseJ(from), p1 = lenientParseJ(to);
  if (!p0 || !p1 || cmpDate(from, to) > 0) return [];
  const out: { label: string; from: string; to: string }[] = [];
  let y = p0.jy, m = p0.jm;
  while (cmpDate(fmtJ(y, m, 1), to) <= 0) {
    const segFrom = out.length === 0 ? from : fmtJ(y, m, 1);
    const segTo = fmtJ(y, m, monthLength(y, m));
    out.push({ label: `${MONTHS[m - 1]} ${faNumOpt(y)}`, from: segFrom, to: segTo });
    m++; if (m > 12) { m = 1; y++; }
    if (cmpDate(segTo, to) >= 0) break;
  }
  if (out.length) {
    /* قطعهٔ آخر همیشه دقیقاً تا مرز «to» است: هم برش روزهای اضافی ماه،
       هم گسترش برای مرزهای نامعتبرِ فراتر از طول ماه (بدون هیچ روز گمشده) */
    out[out.length - 1].to = to;
  }
  return out;
}

/** دوره‌های یک سال مالی بر اساس تفکیک ماه/فصل/نیم‌سال/سال — شاخص دوره، مبنای هم‌ترازی
 *  مقایسه بین سال‌هاست (ماه ۱ سال ۱۴۰۳ در برابر ماه ۱ سال ۱۴۰۴). */
export function fyPeriods(fy: FiscalYear, g: Granularity): FyPeriod[] {
  if (g === 'year') return [{ index: 1, label: fy.title, from: fy.start, to: fy.end }];
  const months = monthSegments(fy.start, fy.end);
  const per = g === 'month' ? 1 : g === 'quarter' ? 3 : 6;
  const out: FyPeriod[] = [];
  for (let i = 0; i < months.length; i += per) {
    const chunk = months.slice(i, i + per);
    out.push({
      index: out.length + 1,
      label: g === 'month'
        ? `ماه ${faNum(out.length + 1)} (${chunk[0].label})`
        : g === 'quarter' ? `فصل ${faNum(out.length + 1)}` : `نیم‌سال ${faNum(out.length + 1)}`,
      from: chunk[0].from,
      to: chunk[chunk.length - 1].to,
    });
  }
  return out;
}

/* ---------------- سنجه‌های عملکرد یک بازه ---------------- */

export type FyMetrics = {
  salesNet: number;     // فروش خالص (منهای برگشت از فروش)
  purchasesNet: number; // خرید خالص (منهای برگشت از خرید)
  revenue: number;      // جمع درآمدها از اسناد قطعی/قفل
  expense: number;      // جمع هزینه‌ها از اسناد قطعی/قفل
  net: number;          // سود (زیان) خالص
  sellCount: number;    // تعداد فاکتور فروش
  buyCount: number;     // تعداد فاکتور خرید
  sanadCount: number;   // تعداد اسناد قطعی/قفل
};

export type FyMetricsInput = { sanads: Sanad[]; invoices: Invoice[]; accounts: Account[] };

export const EMPTY_METRICS: FyMetrics = { salesNet: 0, purchasesNet: 0, revenue: 0, expense: 0, net: 0, sellCount: 0, buyCount: 0, sanadCount: 0 };

export const FY_METRIC_LABELS: Record<keyof FyMetrics, string> = {
  salesNet: 'فروش خالص',
  purchasesNet: 'خرید خالص',
  revenue: 'درآمدها',
  expense: 'هزینه‌ها',
  net: 'سود (زیان) خالص',
  sellCount: 'تعداد فاکتور فروش',
  buyCount: 'تعداد فاکتور خرید',
  sanadCount: 'تعداد اسناد قطعی',
};

export const FY_METRIC_KEYS = Object.keys(FY_METRIC_LABELS) as (keyof FyMetrics)[];

/** جمع سنجه‌ها — برای ردیف «جمع» جدول‌ها */
export function sumMetrics(ms: FyMetrics[]): FyMetrics {
  const out: FyMetrics = { ...EMPTY_METRICS };
  for (const m of ms) {
    out.salesNet += m.salesNet; out.purchasesNet += m.purchasesNet;
    out.revenue += m.revenue; out.expense += m.expense; out.net += m.net;
    out.sellCount += m.sellCount; out.buyCount += m.buyCount; out.sanadCount += m.sanadCount;
  }
  return out;
}

/** سنجه‌های عملکرد بازه [from..to] — مبنای یگانه گزارش‌های جاری و سنواتی:
 *  - عملکرد خرید/فروش از فاکتورها (قاعده مبدأ ماده ۴: فاکتور نمایشیِ حواله شمرده نمی‌شود؛
 *    برگشت‌ها از خالص کسر می‌شوند)
 *  - درآمد/هزینه/سود از اسناد قطعی/قفل (پیش‌نویس هرگز در گزارش دیده نمی‌شود) */
export function periodMetrics(input: FyMetricsInput, from: string, to: string): FyMetrics {
  const inRange = (d: string) => cmpDate(d, from) >= 0 && cmpDate(d, to) <= 0;
  let salesNet = 0, purchasesNet = 0, sellCount = 0, buyCount = 0;
  for (const inv of input.invoices) {
    if (inv.fromMoveId) continue; // قاعده مبدأ — ماده ۴
    if (!inRange(inv.date)) continue;
    const t = invoiceTotals(inv).net;
    if (inv.kind === 'sell') { salesNet += t; sellCount++; }
    else if (inv.kind === 'buy') { purchasesNet += t; buyCount++; }
    else if (inv.kind === 'sellReturn') salesNet -= t;
    else if (inv.kind === 'buyReturn') purchasesNet -= t;
  }
  const pl = incomeStatement(input.sanads, input.accounts, from, to);
  const sanadCount = input.sanads.filter(s => (s.status === 'final' || s.status === 'locked') && inRange(s.date)).length;
  return { salesNet, purchasesNet, revenue: pl.totalRevenues, expense: pl.totalExpenses, net: pl.net, sellCount, buyCount, sanadCount };
}

/* ---------------- مقایسه چندسالِ هم‌تراز ---------------- */

export type MultiYearResult = {
  periods: { index: number; label: string }[];
  years: { fy: FiscalYear; cells: (FyMetrics | null)[]; total: FyMetrics }[];
};

/** مقایسه هم‌تراز همه سال‌های مالی: هر ردیف = شاخص دوره (ماه/فصل/نیم‌سال/کل سال)،
 *  هر ستون = یک سال مالی. سلول خالی = دوره خارج از آن سال. */
export function multiYearCompare(input: FyMetricsInput, fys: FiscalYear[], g: Granularity): MultiYearResult {
  const sorted = [...fys].sort((a, b) => cmpDate(a.start, b.start));
  if (!sorted.length) return { periods: [], years: [] };
  const firstPeriods = fyPeriods(sorted[0], g);
  const periodCount = Math.max(...sorted.map(fy => fyPeriods(fy, g).length));
  const periods = firstPeriods.map(p => ({ index: p.index, label: p.label }));
  for (let i = periods.length; i < periodCount; i++) {
    periods.push({ index: i + 1, label: g === 'month' ? `ماه ${faNum(i + 1)}` : g === 'quarter' ? `فصل ${faNum(i + 1)}` : `نیم‌سال ${faNum(i + 1)}` });
  }
  const years = sorted.map(fy => {
    const ps = fyPeriods(fy, g);
    const cells: (FyMetrics | null)[] = [];
    for (let i = 0; i < periodCount; i++) {
      cells.push(ps[i] ? periodMetrics(input, ps[i].from, ps[i].to) : null);
    }
    return { fy, cells, total: sumMetrics(cells.filter((c): c is FyMetrics => !!c)) };
  });
  return { periods, years };
}

/** درصد تغییر نسبت به دوره مشابه سال قبل — null وقتی مبدأ صفر است (نمایش «—») */
export function deltaPct(cur: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}

/** سری ماهانه «هر بازه تاریخی دلخواه» — حتی عبور از مرز چند سال مالی */
export function rangeSeries(input: FyMetricsInput, from: string, to: string): { label: string; from: string; to: string; metrics: FyMetrics }[] {
  return monthSegments(from, to).map(seg => ({ ...seg, metrics: periodMetrics(input, seg.from, seg.to) }));
}

/* ---------------- خلاصه سود و زیان یک سال مالی (گزارش جاری مختص همان سال) ---------------- */

/** سود و زیان مختص یک سال مالی — فقط اسناد داخل بازه همان سال (گزارش جاری بدون نشت بین‌سال) */
export function profitAndLossOfFy(input: { sanads: Sanad[]; accounts: Account[] }, fy: FiscalYear) {
  return incomeStatement(input.sanads, input.accounts, fy.start, fy.end);
}
