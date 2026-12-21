/* ============================================================
   v8.1.1 — ممیزی بیرونی مستقل (External Audit) گردش کار سال مالی و گزارش‌های سنواتی
   ------------------------------------------------------------
   روش: یک «موتور حسابداری دوطرفهٔ مستقل» داخل همین فایل از صفر نوشته شده است
   (بدون استفاده از توابع lib/rules و lib/fiscalClose برای تولید انتظارها) و
   چرخهٔ کامل دو سال مالی با APIهای برنامه ساخته می‌شود؛ سپس خروجی لایهٔ دامنه
   سطر‌به‌سطر با محاسبهٔ مستقل مقایسه می‌شود. هر نابرابری = باگ یا نمایش اطلاعات غلط.
   پوشش:
   ۱) توازن سراسری دفتر در هر مرحله (Σ بدهکار == Σ بستانکار)
   ۲) بستن موقت‌ها: انتظار سطرها از مانده‌های مستقل + سود مستقل
   ۳) اختتامیه: انتظار سطرها از مانده‌های مستقل + توازن + صفرشدن همه حساب‌های غیرانتظامی
   ۴) افتتاحیه: انتظار معکوس مستقل + پیوستگی حساب‌به‌حساب سال ۲ نسبت به پایان سال ۱
   ۵) سنجه‌های دوره‌ای: ماه‌به‌ماه برای هر دو سال با تجمیع مستقل فاکتورها/اسناد
   ۶) خاصیت پارتیشن روی موتور مستقل + گارد وضعیت‌ها (none→temporary→final)
   ۷) درستی مقایسه چندساله با نرخ رشد مستقل
   ============================================================ */
import { describe, it, expect } from 'vitest';
import {
  Sanad, FiscalYear, Account, Invoice, trialBalance, sanadRowsCloseYear,
} from '../lib/rules';
import {
  sanadRowsClosing, sanadRowsOpeningFromClose,
  openingGate, periodMetrics, multiYearCompare, deltaPct, sumMetrics, fyPeriods,
} from '../lib/fiscalClose';
import { seedAccounts, fillMissing, addSanadAuto } from '../lib/store';

/* ---------------- موتور مستقل ممیزی (از صفر — بدون تکیه بر lib) ---------------- */

type Rows = { accountId: string; bed?: number; bes?: number }[];

/** مانده بدهکارانهٔ هر حساب فقط با اسناد قطعی/قفل داخل بازه — پیاده‌سازی مستقل */
function ownBalances(sanads: Sanad[], from: string, to: string): Map<string, number> {
  const bal = new Map<string, number>();
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    if (s.date < from || s.date > to) continue; /* مقایسه رشته‌ای قالب y/mm/dd معادل ترتیب زمانی است */
    for (const r of s.rows) {
      const cur = bal.get(r.accountId) || 0;
      bal.set(r.accountId, cur + (r.bed || 0) - (r.bes || 0));
    }
  }
  return bal;
}

/** توازن سراسری دفتر — Σ(bed−bes) روی همه اسناد باید صفر باشد */
function ownGlobalBalance(sanads: Sanad[], onlyFinal: boolean): number {
  let sum = 0;
  for (const s of sanads) {
    if (onlyFinal && s.status === 'draft') continue;
    for (const r of s.rows) sum += (r.bed || 0) - (r.bes || 0);
  }
  return sum;
}

/** سنجه‌های مستقل عملکرد — تجمیع مستقل فاکتورها (قاعده مبدأ + کسر برگشت) و اسناد */
function ownMetrics(sanads: Sanad[], invoices: Invoice[], accounts: Account[], from: string, to: string) {
  let salesNet = 0, purchasesNet = 0, sellCount = 0, buyCount = 0;
  for (const i of invoices) {
    if (i.fromMoveId) continue;
    if (i.date < from || i.date > to) continue;
    let net = 0;
    for (const r of i.rows) {
      const g = r.qty * r.price;
      /* خالص فروش بدون مالیات ارزش افزوده (مالیات بدهی جداگانه است — هم‌سو با invoiceTotals().net) */
      net += g - (r.discount || 0);
    }
    if (i.kind === 'sell') { salesNet += net; sellCount += 1; }
    if (i.kind === 'buy') { purchasesNet += net; buyCount += 1; }
    if (i.kind === 'sellReturn') salesNet -= net;
    if (i.kind === 'buyReturn') purchasesNet -= net;
  }
  let revenue = 0, expense = 0;
  const bal = ownBalances(sanads, from, to);
  const byId = new Map(accounts.map(a => [a.id, a]));
  for (const [accId, b] of bal) {
    const a = byId.get(accId);
    if (!a) continue;
    if (a.group === 'income') revenue += -b;
    if (a.group === 'expense') expense += b;
  }
  return { salesNet, purchasesNet, revenue, expense, net: revenue - expense, sellCount, buyCount };
}

/** انتظار مستقل سند بستن موقت: از مانده‌های مستقل درآمد/هزینه */
function ownCloseYearRows(sanads: Sanad[], accounts: Account[], closeAccId: string, from: string, to: string): Rows {
  const bal = ownBalances(sanads, from, to);
  const byId = new Map(accounts.map(a => [a.id, a]));
  const rows: Rows = [];
  let net = 0;
  for (const [accId, b] of bal) {
    const a = byId.get(accId);
    if (!a) continue;
    if (a.group === 'income' && b < 0) rows.push({ accountId: accId, bed: -b });
    if (a.group === 'expense' && b > 0) rows.push({ accountId: accId, bes: b });
    if (a.group === 'income' || a.group === 'expense') net += -b;
  }
  if (rows.length) {
    if (net >= 0) rows.push({ accountId: closeAccId, bes: net });
    else rows.push({ accountId: closeAccId, bed: -net });
  }
  return rows;
}

/** انتظار مستقل سند اختتامیه: بستن همه حساب‌های غیرانتظامی */
function ownClosingRows(sanads: Sanad[], accounts: Account[], closingAccId: string, from: string, to: string): Rows {
  const bal = ownBalances(sanads, from, to);
  const byId = new Map(accounts.map(a => [a.id, a]));
  const rows: Rows = [];
  let bedTotal = 0, besTotal = 0;
  for (const [accId, b] of bal) {
    const a = byId.get(accId);
    if (!a || a.group === 'memo' || accId === closingAccId) continue;
    if (b > 0) { rows.push({ accountId: accId, bes: b }); bedTotal += b; }
    else if (b < 0) { rows.push({ accountId: accId, bed: -b }); besTotal += -b; }
  }
  if (rows.length) {
    if (bedTotal) rows.push({ accountId: closingAccId, bed: bedTotal });
    if (besTotal) rows.push({ accountId: closingAccId, bes: besTotal });
  }
  return rows;
}

/** مقایسه دو مجموعه سطر بدون توجه به ترتیب/شرح — بر اساس (حساب، بدهکار، بستانکار) */
function rowsEqual(actual: Rows, expected: Rows): boolean {
  const key = (r: { accountId: string; bed?: number; bes?: number }) => `${r.accountId}|${r.bed || 0}|${r.bes || 0}`;
  const a = actual.map(key).sort();
  const e = expected.map(key).sort();
  if (a.length !== e.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== e[i]) return false;
  return true;
}

/* ---------------- ساختن چرخهٔ کامل دو سال با APIهای برنامه ---------------- */

const FY1403: FiscalYear = { id: 'fy1403', title: 'سال مالی ۱۴۰۳', start: '1403/01/01', end: '1403/12/29', status: 'open', closeStage: 'none' };
const FY1404: FiscalYear = { id: 'fy1404', title: 'سال مالی ۱۴۰۴', start: '1404/01/01', end: '1404/12/29', status: 'open', closeStage: 'none' };

function post(data: ReturnType<typeof fillMissing> & { accounts: Account[] }, date: string, rows: Rows, status: 'final' | 'draft' = 'final') {
  const auto = addSanadAuto(data, rows.map(r => ({ accountId: r.accountId, desc: 'ردیف', bed: r.bed || 0, bes: r.bes || 0 })), date, 'ممیزی', 'ممیزی');
  data.sanads = auto.sanads.map(s => (s.id === auto.sanad.id ? { ...s, status } : s));
  data.counters = auto.counters;
  return auto.sanad.id;
}

function buildLifecycle() {
  const data = fillMissing(undefined);
  data.accounts = seedAccounts();
  data.fiscalYears = [FY1403, FY1404];
  data.activeFiscalYearId = 'fy1403';
  const acc = (code: string) => data.accounts.find(a => a.code === code && a.isLeaf)!.id;
  const A = { bank: acc('110201'), ar: acc('110401'), inv: acc('120101'), ap: acc('210101'),
    capital: acc('310101'), accum: acc('310201'), closing: acc('310301'),
    sales: acc('410101'), purch: acc('510101'), salary: acc('520101') };

  /* سال ۱۴۰۳ */
  post(data, '1403/01/01', [{ accountId: A.bank, bed: 2_000_000 }, { accountId: A.capital, bes: 2_000_000 }]);
  post(data, '1403/02/10', [{ accountId: A.ar, bed: 1_200 }, { accountId: A.sales, bes: 1_200 }]);
  post(data, '1403/04/05', [{ accountId: A.inv, bed: 700 }, { accountId: A.ap, bes: 700 }]);
  post(data, '1403/07/20', [{ accountId: A.salary, bed: 500 }, { accountId: A.bank, bes: 500 }]);
  post(data, '1403/10/02', [{ accountId: A.bank, bed: 800 }, { accountId: A.sales, bes: 800 }]);
  /* یک سند انتظامی (گروه ۸) — نباید در اختتامیه بیاید */
  const guar = acc('810101'), guarC = acc('810301');
  post(data, '1403/11/01', [{ accountId: guar, bed: 300 }, { accountId: guarC, bes: 300 }]);
  /* یک پیش‌نویس — در هیچ محاسبه‌ای نیست */
  post(data, '1403/09/15', [{ accountId: A.salary, bed: 99 }, { accountId: A.bank, bes: 99 }], 'draft');

  /* سال ۱۴۰۴ (قبل از بستن ۱۴۰۳ ثبت می‌شود) */
  post(data, '1404/01/15', [{ accountId: A.ar, bed: 2_000 }, { accountId: A.sales, bes: 2_000 }]);
  post(data, '1404/03/10', [{ accountId: A.salary, bed: 900 }, { accountId: A.bank, bes: 900 }]);

  const invoices: Invoice[] = [
    { id: 'x1', no: 1, date: '1403/03/01', kind: 'sell', partnerId: 'p', desc: '', rows: [{ id: 'r1', itemId: 'i', qty: 6, price: 500, discount: 100, vatRate: 0, vatable: false }] }, /* خالص 2900 */
    { id: 'x2', no: 2, date: '1403/08/01', kind: 'buy', partnerId: 'p', desc: '', rows: [{ id: 'r2', itemId: 'i', qty: 4, price: 300, discount: 0, vatRate: 0, vatable: false }] }, /* خالص 1200 */
    { id: 'x3', no: 3, date: '1403/09/10', kind: 'sellReturn', partnerId: 'p', desc: '', rows: [{ id: 'r3', itemId: 'i', qty: 1, price: 500, discount: 0, vatRate: 0, vatable: false }] }, /* کسر 500 */
    { id: 'x4', no: 4, date: '1404/02/20', kind: 'sell', partnerId: 'p', desc: '', rows: [{ id: 'r4', itemId: 'i', qty: 10, price: 400, discount: 0, vatRate: 10, vatable: true }] }, /* خالص 4000+400=4400 */
    { id: 'xD', no: 5, date: '1404/04/04', kind: 'sell', partnerId: 'p', desc: '', rows: [{ id: 'r5', itemId: 'i', qty: 1, price: 777, discount: 0, vatRate: 0, vatable: false }], fromMoveId: 'mv' }, /* نمایشی */
    { id: 'x5', no: 6, date: '1404/11/15', kind: 'buy', partnerId: 'p', desc: '', rows: [{ id: 'r6', itemId: 'i', qty: 5, price: 200, discount: 50, vatRate: 0, vatable: false }] }, /* خالص 950 */
  ];
  data.invoices = invoices;
  return { data, A };
}

/* ---------------- ممیزی ---------------- */

describe('ممیزی بیرونی — چرخهٔ کامل دو سال مالی', () => {
  const { data, A } = buildLifecycle();
  const accounts = data.accounts as Account[];
  let plSanadId = '', closeSanadId = '', openSanadId = '';

  it('توازن سراسری دفتر پیش از هر عملیات بستن (موتور مستقل)', () => {
    expect(ownGlobalBalance(data.sanads, true)).toBe(0);
  });

  it('بستن موقت‌ها: سطرها دقیقاً با انتظار مستقل برابر است — بدون نشت سال ۱۴۰۴', () => {
    const actual = sanadRowsCloseYear(data.sanads, accounts, A.accum, FY1403.end, FY1403.start);
    const expected = ownCloseYearRows(data.sanads, accounts, A.accum, FY1403.start, FY1403.end);
    expect(rowsEqual(actual, expected)).toBe(true);
    /* سود مستقل ۱۴۰۳ = درآمد 2000 − هزینه 500 = 1500 — سطر ۳۱۰۲ بستانکار 1500 */
    const accumRow = actual.find(r => r.accountId === A.accum);
    expect(accumRow?.bes).toBe(1500);
    /* سود مستقل از مانده مستقل: */
    const bal = ownBalances(data.sanads, FY1403.start, FY1403.end);
    const ownInc = [...bal.entries()].filter(([id]) => accounts.find(a => a.id === id)?.group === 'income').reduce((s, [, b]) => s + (-b), 0);
    const ownExp = [...bal.entries()].filter(([id]) => accounts.find(a => a.id === id)?.group === 'expense').reduce((s, [, b]) => s + b, 0);
    expect(ownInc - ownExp).toBe(1500);
    /* فروش سال ۱۴۰۴ (۲۰۰۰ بستانکار) در سند بستن ۱۴۰۳ نیست */
    expect(actual.find(r => r.accountId === A.sales)?.bed).toBe(2000);
  });

  it('سند سود و زیان قفل می‌شود و پس از آن مانده موقت‌های ۱۴۰۳ صفر و ۳۱۰۲ = −۱۵۰۰', () => {
    const rows = sanadRowsCloseYear(data.sanads, accounts, A.accum, FY1403.end, FY1403.start);
    const auto = addSanadAuto(data, rows, FY1403.end, 'سود و زیان ۱۴۰۳', 'بستن موقت', { locked: true });
    data.sanads = auto.sanads;
    plSanadId = auto.sanad.id;
    expect(auto.sanad.status).toBe('locked');
    const bal = ownBalances(data.sanads, FY1403.start, FY1403.end);
    expect(bal.get(A.sales) || 0).toBe(0);
    expect(bal.get(A.salary) || 0).toBe(0);
    expect(bal.get(A.accum) || 0).toBe(-1500);
    expect(ownGlobalBalance(data.sanads, true)).toBe(0);
  });

  it('گارد: بدون اختتامیه → افتتاحیه ممنوع (مرحله temporary)', () => {
    data.fiscalYears = data.fiscalYears.map(f => (f.id === 'fy1403' ? { ...f, closeStage: 'temporary' as const, plSanadId } : f));
    const g = openingGate(data, '1404/01/01', A.closing);
    expect(g.ok).toBe(false);
    expect((g.error || '')).toContain('اختتامیه');
  });

  it('اختتامیه: سطرها دقیقاً با انتظار مستقل برابر — بدون انتظامی و بدون حساب اختتامیه', () => {
    const actual = sanadRowsClosing(data.sanads, accounts, A.closing, { from: FY1403.start, to: FY1403.end });
    const expected = ownClosingRows(data.sanads, accounts, A.closing, FY1403.start, FY1403.end);
    expect(rowsEqual(actual, expected)).toBe(true);
    /* بانک ۲٬۰۰۰٬۰۰۰ − ۵۰۰ (هزینه) + ۸۰۰ (دریافت) = ۲٬۰۰۰٬۳۰۰ بدهکار → بستانکار بسته می‌شود */
    expect(actual.find(r => r.accountId === A.bank)?.bes).toBe(2_000_300);
    /* انتظامی تضمین (300 بدهکار) بسته نشده */
    const guarId = accounts.find(a => a.code === '810101')!.id;
    expect(actual.find(r => r.accountId === guarId)).toBeUndefined();
    expect(actual.find(r => r.accountId === A.closing)).toBeDefined();
    /* توازن مستقل */
    const bed = actual.reduce((t, r) => t + (r.bed || 0), 0);
    const bes = actual.reduce((t, r) => t + (r.bes || 0), 0);
    expect(bed).toBe(bes);
    const auto = addSanadAuto(data, actual, FY1403.end, 'اختتامیه ۱۴۰۳', 'اختتامیه', { locked: true });
    data.sanads = auto.sanads;
    closeSanadId = auto.sanad.id;
    expect(ownGlobalBalance(data.sanads, true)).toBe(0);
    /* همه حساب‌های غیرانتظامی ۱۴۰۳ صفر شدند */
    const balAfter = ownBalances(data.sanads, FY1403.start, FY1403.end);
    for (const [accId, b] of balAfter) {
      const a = accounts.find(x => x.id === accId)!;
      if (a.group === 'memo') continue;
      expect({ acc: a.code, b }).toEqual({ acc: a.code, b: 0 });
    }
  });

  it('گارد: با اختتامیه قطعی → افتتاحیه مجاز و سطرها == معکوس مستقل', () => {
    data.fiscalYears = data.fiscalYears.map(f => (f.id === 'fy1403'
      ? { ...f, closeStage: 'final' as const, closeSanadId } : f));
    const g = openingGate(data, '1404/01/01', A.closing);
    expect(g.ok).toBe(true);
    const expected: Rows = [];
    for (const r of data.sanads.find(s => s.id === closeSanadId)!.rows) {
      if (r.accountId === A.closing) continue;
      expected.push({ accountId: r.accountId, bed: r.bes, bes: r.bed });
    }
    expect(rowsEqual(g.openingRows!, expected)).toBe(true);
    const auto = addSanadAuto(data, g.openingRows!, '1404/01/01', 'افتتاحیه ۱۴۰۴', 'افتتاحیه از اختتامیه');
    data.sanads = auto.sanads;
    openSanadId = auto.sanad.id;
    data.sanads = data.sanads.map(s => (s.id === openSanadId ? { ...s, status: 'final' as const } : s));
    data.fiscalYears = data.fiscalYears.map(f => (f.id === 'fy1404' ? { ...f, openingSanadId: openSanadId } : f));
    expect(ownGlobalBalance(data.sanads, true)).toBe(0);
  });

  it('پیوستگی حساب‌به‌حساب: مانده ابتدای ۱۴۰۴ (فقط افتتاحیه) == مانده پایان ۱۴۰۳ پیش از اختتامیه', () => {
    const preClose = ownBalances(data.sanads.filter(s => s.id !== closeSanadId && s.id !== openSanadId), FY1403.start, FY1403.end);
    const opening = ownBalances(data.sanads.filter(s => s.id === openSanadId), FY1404.start, FY1404.end);
    for (const [accId, b] of preClose) {
      const a = accounts.find(x => x.id === accId)!;
      if (a.group === 'income' || a.group === 'expense') continue; /* موقت‌ها بسته شده‌اند */
      if (a.group === 'memo') continue; /* انتظامی‌ها در این گردش کار بسته/باز نمی‌شوند */
      expect({ acc: a.code, newBal: opening.get(accId) || 0 }).toEqual({ acc: a.code, newBal: b });
    }
    /* تراز آزمایشی ۱۴۰۴ (موتور مستقل) — مجموع بدهکار == بستانکار */
    const tb = trialBalance(data.sanads, accounts, 4, true);
    const bed = tb.reduce((t, r) => t + r.bed, 0);
    const bes = tb.reduce((t, r) => t + r.bes, 0);
    expect(bed).toBe(bes);
  });

  it('سنجه‌های دوره‌ای ماه‌به‌ماه: لایه دامنه == موتور مستقل برای هر ماه هر دو سال', () => {
    const input = { sanads: data.sanads as Sanad[], invoices: data.invoices as Invoice[], accounts };
    for (const fy of [FY1403, FY1404]) {
      for (const p of fyPeriods(fy, 'month')) {
        const lib = periodMetrics(input, p.from, p.to);
        const own = ownMetrics(data.sanads, data.invoices as Invoice[], accounts, p.from, p.to);
        expect({ p: p.label, salesNet: lib.salesNet }).toEqual({ p: p.label, salesNet: own.salesNet });
        expect({ p: p.label, purchasesNet: lib.purchasesNet }).toEqual({ p: p.label, purchasesNet: own.purchasesNet });
        expect({ p: p.label, revenue: lib.revenue }).toEqual({ p: p.label, revenue: own.revenue });
        expect({ p: p.label, expense: lib.expense }).toEqual({ p: p.label, expense: own.expense });
        expect({ p: p.label, net: lib.net }).toEqual({ p: p.label, net: own.net });
        expect({ p: p.label, sell: lib.sellCount }).toEqual({ p: p.label, sell: own.sellCount });
        expect({ p: p.label, buy: lib.buyCount }).toEqual({ p: p.label, buy: own.buyCount });
      }
    }
  });

  it('اعداد مرجع مستقل: فروش خالص ۱۴۰۳ = ۲٬۴۰۰ (۲٬۹۰۰−۵۰۰) و ۱۴۰۴ = ۴٬۰۰۰ (بدون VAT) — فاکتور نمایشی حذف', () => {
    const own1403 = ownMetrics(data.sanads, data.invoices as Invoice[], accounts, FY1403.start, FY1403.end);
    expect(own1403.salesNet).toBe(2_400);
    expect(own1403.purchasesNet).toBe(1_200);
    const own1404 = ownMetrics(data.sanads, data.invoices as Invoice[], accounts, FY1404.start, FY1404.end);
    expect(own1404.salesNet).toBe(4_000);
    expect(own1404.purchasesNet).toBe(950);
    /* لایه دامنه همین را می‌گوید */
    const input = { sanads: data.sanads as Sanad[], invoices: data.invoices as Invoice[], accounts };
    expect(periodMetrics(input, FY1403.start, FY1403.end).salesNet).toBe(2_400);
    expect(periodMetrics(input, FY1404.start, FY1404.end).salesNet).toBe(4_000);
  });

  it('مقایسه چندساله: سلول‌ها با موتور مستقل برابر + نرخ رشد مستقل', () => {
    const input = { sanads: data.sanads as Sanad[], invoices: data.invoices as Invoice[], accounts };
    const cmp = multiYearCompare(input, [FY1403, FY1404], 'month');
    for (let i = 0; i < cmp.periods.length; i++) {
      for (const y of cmp.years) {
        const cell = y.cells[i];
        if (!cell) continue;
        const own = ownMetrics(data.sanads, data.invoices as Invoice[], accounts, fyPeriods(y.fy, 'month')[i].from, fyPeriods(y.fy, 'month')[i].to);
        expect(cell.salesNet).toBe(own.salesNet);
        expect(cell.net).toBe(own.net);
      }
    }
    /* خاصیت پارتیشن با موتور مستقل */
    for (const y of cmp.years) {
      const sum = sumMetrics(y.cells.filter((c): c is NonNullable<typeof c> => !!c));
      const whole = ownMetrics(data.sanads, data.invoices as Invoice[], accounts, y.fy.start, y.fy.end);
      expect(sum.salesNet).toBe(whole.salesNet);
      expect(sum.net).toBe(whole.net);
    }
    /* نرخ رشد فروش: (4000-2400)/2400 = 66.7٪ */
    expect(deltaPct(4000, 2400)).toBe(66.7);
    const t1403 = cmp.years[0].total.salesNet, t1404 = cmp.years[1].total.salesNet;
    expect(deltaPct(t1404, t1403)).toBe(66.7);
  });

  it('پیش‌نویس هرگز در هیچ سنجه‌ای نیست (هزینه ۹۹ در ماه ۶ سال ۱۴۰۳)', () => {
    const input = { sanads: data.sanads as Sanad[], invoices: data.invoices as Invoice[], accounts };
    const m = periodMetrics(input, '1403/09/01', '1403/09/30');
    expect(m.expense).toBe(0);
    const own = ownMetrics(data.sanads, data.invoices as Invoice[], accounts, '1403/09/01', '1403/09/30');
    expect(own.expense).toBe(0);
  });
});
