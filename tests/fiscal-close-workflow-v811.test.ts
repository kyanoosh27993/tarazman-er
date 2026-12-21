/* ============================================================
   v8.1.1 — تست عمیق گردش کار بستن سال مالی (فرمان کارفرما)
   ------------------------------------------------------------
   پوشش:
   ۱) بستن موقت‌ها مختص بازه همان سال مالی است — درآمد/هزینه سال دیگر نشت نمی‌کند
      (رفع باگ تاریخی: sanadRowsCloseYear فقط مرز بالا داشت)
   ۲) سند سود و زیان درست (سود → بستانکار 3102 / زیان → بدهکار 3102) و متوازن و قفل
   ۳) سند اختتامیه (بستن حساب‌های دائم) متوازن، بدون انتظامی، بدون حساب اختتامیه در لیست بستن
   ۴) گارد گردش کار: افتتاحیه بدون اختتامیهٔ قطعی سال قبل ممنوع (پیام‌های دقیق هر مرحله)
   ۵) سند افتتاحیه = معکوس دقیق سند اختتامیه (به‌جز حساب اختتامیه) و متوازن
   ۶) پیوستگی ترازنامه: مانده پایان سال ۱ == مانده ابتدای سال ۲ (حساب‌به‌حساب)
   ۷) دوام فیلدهای جدید FiscalYear در SQLite واقعی (payload ردیفی — بایت‌یکسان)
   ۸) حالت‌های مرزی: بدون سال مالی (سازگاری)، تاریخ خارج از سال‌ها، سند اختتامیه پیش‌نویس
   ============================================================ */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  Sanad, FiscalYear, sanadRowsCloseYear, sanadRowsOpening, assertSanadBalanced,
  accountBalance, trialBalanceMulti, balanceSheet,
} from '../lib/rules';
import {
  sanadRowsClosing, sanadRowsOpeningFromClose, openingGate, fiscalYearOfDate,
  prevFiscalYearOf, findClosingAccId, profitAndLossOfFy, CLOSING_ACC_CODE,
} from '../lib/fiscalClose';
import { seedAccounts, fillMissing, addSanadAuto } from '../lib/store';
import { buildDataFromRows, EntityCache } from '../lib/dbSchema';

/* ---------------- کارخانه داده آزمون ---------------- */

const A = {
  bank: 'l1102', ar: 'l1104', inv: 'l1201',
  ap: 'l2101', capital: 'l3101', accum: 'l3102', closing: 'l3103',
  sales: 'l4101', purchases: 'l5101', salary: 'l5201',
  guar: 'l8101', guarCounter: 'l8103',
};

function makeData(fys: FiscalYear[]) {
  const data = fillMissing(undefined);
  data.accounts = seedAccounts();
  data.fiscalYears = fys;
  data.activeFiscalYearId = fys[0]?.id || '';
  return data;
}

function finalOf(data: ReturnType<typeof makeData>, ids: string[]) {
  data.sanads = data.sanads.map(s => (ids.includes(s.id) ? { ...s, status: 'final' as const } : s));
}

/** سند قطعی سادهٔ متوازن */
function post(data: ReturnType<typeof makeData>, date: string, desc: string, rows: { accountId: string; bed?: number; bes?: number }[]) {
  const auto = addSanadAuto(data, rows.map(r => ({ accountId: r.accountId, desc: 'ردیف آزمون', bed: r.bed || 0, bes: r.bes || 0 })), date, desc, 'آزمون');
  data.sanads = auto.sanads;
  data.counters = auto.counters;
  finalOf(data, [auto.sanad.id]);
  return auto.sanad;
}

/** مانده هر حساب فقط با اسناد داخل بازه (پیاده‌سازی مستقل درون تست) */
function scopedBalance(sanads: Sanad[], accId: string, from: string, to: string): number {
  let net = 0;
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    if (s.date < from || s.date > to) continue;
    for (const r of s.rows) if (r.accountId === accId) net += r.bed - r.bes;
  }
  return net;
}

const FY1403: FiscalYear = { id: 'fy1403', title: 'سال مالی ۱۴۰۳', start: '1403/01/01', end: '1403/12/29', status: 'open', closeStage: 'none' };
const FY1404: FiscalYear = { id: 'fy1404', title: 'سال مالی ۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'open', closeStage: 'none' };

/* داده کامل دو ساله: ۱۴۰۳ عملیات دارد، ۱۴۰۴ هم (قبل از بستن ۱۴۰۳ ثبت می‌شود تا نشت بین‌سال اثبات شود) */
function buildTwoYearScenario() {
  const data = makeData([FY1403, FY1404]);
  /* افتتاحیه‌مانند: سرمایه ۵ میلیارد به بانک — داخل ۱۴۰۳ */
  post(data, '1403/01/01', 'سرمایه اولیه', [
    { accountId: A.bank, bed: 5_000_000_000 },
    { accountId: A.capital, bes: 5_000_000_000 },
  ]);
  /* عملیات ۱۴۰۳: فروش ۱٬۰۰۰ (دریافتنی)، هزینه ۴۰۰ (از بانک)، خرید موجودی ۲۰۰ (نسیه) */
  const s1 = post(data, '1403/02/15', 'فروش ۱۴۰۳', [
    { accountId: A.ar, bed: 1_000 },
    { accountId: A.sales, bes: 1_000 },
  ]);
  const s2 = post(data, '1403/03/20', 'هزینه ۱۴۰۳', [
    { accountId: A.salary, bed: 400 },
    { accountId: A.bank, bes: 400 },
  ]);
  const s3 = post(data, '1403/05/10', 'خرید موجودی ۱۴۰۳', [
    { accountId: A.inv, bed: 200 },
    { accountId: A.ap, bes: 200 },
  ]);
  /* عملیات ۱۴۰۴ — قبل از بستن ۱۴۰۳: فروش ۵۰۰ و هزینه ۲۵۰ */
  const s4 = post(data, '1404/02/10', 'فروش ۱۴۰۴', [
    { accountId: A.ar, bed: 500 },
    { accountId: A.sales, bes: 500 },
  ]);
  const s5 = post(data, '1404/03/01', 'هزینه ۱۴۰۴', [
    { accountId: A.salary, bed: 250 },
    { accountId: A.bank, bes: 250 },
  ]);
  return { data, ids: { s1: s1.id, s2: s2.id, s3: s3.id, s4: s4.id, s5: s5.id } };
}

describe('گام ۱ — بستن حساب‌های موقت مختص همان سال مالی (بدون نشت بین‌سال)', () => {
  it('بستن ۱۴۰۳ فقط گردش درآمد/هزینه داخل بازه ۱۴۰۳ را می‌بندد — ۱۴۰۴ دست‌نخورده می‌ماند', () => {
    const { data } = buildTwoYearScenario();
    const accum = data.accounts.find(a => a.id === A.accum)!;
    const rows = sanadRowsCloseYear(data.sanads, data.accounts, accum.id, FY1403.end, FY1403.start);
    /* سند بستن: فروش ۱٬۰۰۰ بدهکار + هزینه ۴۰۰ بستانکار + سود ۶۰۰ بستانکار ۳۱۰۲ */
    const salesRow = rows.find(r => r.accountId === A.sales);
    const salaryRow = rows.find(r => r.accountId === A.salary);
    const accumRow = rows.find(r => r.accountId === A.accum);
    expect(salesRow).toEqual({ accountId: A.sales, desc: expect.any(String), bed: 1_000 });
    expect(salaryRow).toEqual({ accountId: A.salary, desc: expect.any(String), bes: 400 });
    expect(accumRow).toEqual({ accountId: A.accum, desc: expect.any(String), bes: 600 });
    /* رگرسیون تاریخ: بدون مرز پایین، فروش ۱٬۵۰۰ و هزینه ۶۵۰ بسته می‌شد (نشت ۱۴۰۴) */
    expect(rows.filter(r => r.accountId === A.sales).length).toBe(1);
    expect(rows.filter(r => r.accountId === A.salary).length).toBe(1);
    expect(assertSanadBalanced(rows).ok).toBe(true);
  });

  it('سند سود و زیان ۱۴۰۳ (قفل‌شده) ثبت می‌شود؛ قبل از بستن سود ۶۰۰ و بعد از بستن صفر با ۳۱۰۲ بستانکار ۶۰۰ — و ۱۴۰۴ تغییری نمی‌کند', () => {
    const { data } = buildTwoYearScenario();
    const accum = data.accounts.find(a => a.id === A.accum)!;
    /* قبل از بستن: سود و زیان مختص ۱۴۰۳ = ۶۰۰ و مختص ۱۴۰۴ = ۲۵۰ (بدون نشت) */
    const plBefore = profitAndLossOfFy({ sanads: data.sanads, accounts: data.accounts }, FY1403);
    const pl1404 = profitAndLossOfFy({ sanads: data.sanads, accounts: data.accounts }, FY1404);
    expect(plBefore.net).toBe(600);
    expect(pl1404.net).toBe(250);
    const rows = sanadRowsCloseYear(data.sanads, data.accounts, accum.id, FY1403.end, FY1403.start);
    const auto = addSanadAuto(data, rows, FY1403.end, 'سند سود و زیان ۱۴۰۳', 'بستن حساب‌های موقت', { locked: true });
    expect(auto.sanad.status).toBe('locked');
    expect(auto.sanad.date).toBe('1403/12/29');
    data.sanads = auto.sanads;
    /* بعد از بستن: حساب‌های موقت صفرند و سود داخل ۳۱۰۲ است */
    const plAfter = profitAndLossOfFy({ sanads: data.sanads, accounts: data.accounts }, FY1403);
    expect(plAfter.net).toBe(0);
    expect(scopedBalance(data.sanads, A.accum, FY1403.start, FY1403.end)).toBe(-600);
    /* گردش ۱۴۰۴: فروش هنوز بستانکار ۵۰۰ و هزینه بدهکار ۲۵۰ — سند بستن ۱۴۰۳ اثری نداشته */
    expect(scopedBalance(data.sanads, A.sales, FY1404.start, FY1404.end)).toBe(-500);
    expect(scopedBalance(data.sanads, A.salary, FY1404.start, FY1404.end)).toBe(250);
  });

  it('سال زیان‌ده: ۳۱۰۲ بدهکار می‌شود', () => {
    const data = makeData([FY1403]);
    post(data, '1403/02/01', 'هزینه بدون درآمد', [
      { accountId: A.salary, bed: 800 },
      { accountId: A.bank, bes: 800 },
    ]);
    const accum = data.accounts.find(a => a.id === A.accum)!;
    const rows = sanadRowsCloseYear(data.sanads, data.accounts, accum.id, FY1403.end, FY1403.start);
    expect(rows.find(r => r.accountId === A.accum)).toEqual({ accountId: A.accum, desc: expect.any(String), bed: 800 });
    expect(assertSanadBalanced(rows).ok).toBe(true);
  });
});

describe('گام ۲ — سند اختتامیه (بستن حساب‌های دائم)', () => {
  it('همه حساب‌های غیرانتظامی ۱۴۰۳ بسته و حساب اختتامیه متوازن می‌شود', () => {
    const { data } = buildTwoYearScenario();
    const accum = data.accounts.find(a => a.id === A.accum)!;
    const closeRows = sanadRowsCloseYear(data.sanads, data.accounts, accum.id, FY1403.end, FY1403.start);
    const plSanad = addSanadAuto(data, closeRows, FY1403.end, 'سود و زیان ۱۴۰۳', 'بستن موقت', { locked: true });
    data.sanads = plSanad.sanads;
    const closingAccId = findClosingAccId(data.accounts);
    expect(closingAccId).toBe(A.closing);
    expect(CLOSING_ACC_CODE).toBe('3103');

    const rows = sanadRowsClosing(data.sanads, data.accounts, closingAccId, { from: FY1403.start, to: FY1403.end });
    expect(assertSanadBalanced(rows).ok).toBe(true);
    /* مانده‌های مورد انتظار پایان ۱۴۰۳: بانک 5e9-400 | دریافتنی 1000 | موجودی 200 | پرداختنی -200 | سرمایه -5e9 | ۳۱۰۲ -600 */
    const byAcc = new Map(rows.map(r => [r.accountId, r]));
    expect(byAcc.get(A.bank)?.bes).toBe(5_000_000_000 - 400);
    expect(byAcc.get(A.ar)?.bes).toBe(1_000);
    expect(byAcc.get(A.inv)?.bes).toBe(200);
    expect(byAcc.get(A.ap)?.bed).toBe(200);
    expect(byAcc.get(A.capital)?.bed).toBe(5_000_000_000);
    expect(byAcc.get(A.accum)?.bed).toBe(600);
    /* حساب اختتامیه فقط طرف حساب است — دو ردیف جبرانی، نه بستن خودش */
    const closeRows2 = rows.filter(r => r.accountId === closingAccId);
    expect(closeRows2.length).toBe(2);
    expect(closeRows2.reduce((t, r) => t + (r.bed || 0), 0)).toBe(5_000_000_800);
    expect(closeRows2.reduce((t, r) => t + (r.bes || 0), 0)).toBe(5_000_000_800);
    /* هیچ حساب انتظامی (گروه ۸) بسته نشده */
    const memoIds = new Set(data.accounts.filter(a => a.group === 'memo').map(a => a.id));
    for (const r of rows) expect(memoIds.has(r.accountId)).toBe(false);
    /* اسناد ۱۴۰۴ در اختتامیه ۱۴۰۳ نبوده‌اند (فروش ۵۰۰/هزینه ۲۵۰ سال بعد) */
    expect(byAcc.get(A.sales)).toBeUndefined();
    expect(rows.every(r => r.accountId !== A.sales || r.bes !== 500)).toBe(true);
  });

  it('سال بدون مانده (فقط انتظامی) → سند اختتامیه خالی', () => {
    const data = makeData([FY1403]);
    post(data, '1403/03/01', 'تضمین انتظامی', [
      { accountId: A.guar, bed: 500 },
      { accountId: A.guarCounter, bes: 500 },
    ]);
    const closingAccId = findClosingAccId(data.accounts);
    const rows = sanadRowsClosing(data.sanads, data.accounts, closingAccId, { from: FY1403.start, to: FY1403.end });
    expect(rows).toEqual([]);
  });
});

describe('گام ۳ — گارد گردش کار و افتتاحیه از روی اختتامیه', () => {
  it('بدون بستن موقت‌ها → ممنوع با پیام «سود و زیان»؛ با موقت‌های بسته بدون اختتامیه → ممنوع با پیام «اختتامیه»', () => {
    const { data } = buildTwoYearScenario();
    const closingAccId = findClosingAccId(data.accounts);
    /* مرحله none */
    let g = openingGate(data, '1404/01/05', closingAccId);
    expect(g.ok).toBe(false);
    expect(g.error).toContain('حساب‌های موقت');
    expect(g.error).toContain(FY1403.title);
    /* مرحله temporary — بدون سند اختتامیه */
    data.fiscalYears = data.fiscalYears.map(f => (f.id === FY1403.id ? { ...f, closeStage: 'temporary' as const } : f));
    g = openingGate(data, '1404/01/05', closingAccId);
    expect(g.ok).toBe(false);
    expect(g.error).toContain('اختتامیه');
  });

  it('اختتامیه پیش‌نویس (غیرقطعی) → ممنوع؛ اختتامیه قفل → مجاز', () => {
    const { data } = buildTwoYearScenario();
    const closingAccId = findClosingAccId(data.accounts);
    const accum = data.accounts.find(a => a.id === A.accum)!;
    const plRows = sanadRowsCloseYear(data.sanads, data.accounts, accum.id, FY1403.end, FY1403.start);
    const pl = addSanadAuto(data, plRows, FY1403.end, 'سود و زیان', 'بستن موقت', { locked: true });
    data.sanads = pl.sanads;
    const clRows = sanadRowsClosing(data.sanads, data.accounts, closingAccId, { from: FY1403.start, to: FY1403.end });
    const cl = addSanadAuto(data, clRows, FY1403.end, 'اختتامیه', 'اختتامیه', { locked: true });
    data.sanads = cl.sanads;
    data.fiscalYears = data.fiscalYears.map(f => (f.id === FY1403.id
      ? { ...f, closeStage: 'final' as const, plSanadId: pl.sanad.id, closeSanadId: cl.sanad.id }
      : f));
    /* سند اختتامیه را موقتاً پیش‌نویس کن */
    data.sanads = data.sanads.map(s => (s.id === cl.sanad.id ? { ...s, status: 'draft' as const } : s));
    let g = openingGate(data, '1404/01/05', closingAccId);
    expect(g.ok).toBe(false);
    expect(g.error).toContain('قطعی/قفل');
    /* بازگشت به قفل */
    data.sanads = data.sanads.map(s => (s.id === cl.sanad.id ? { ...s, status: 'locked' as const } : s));
    g = openingGate(data, '1404/01/05', closingAccId);
    expect(g.ok).toBe(true);
    expect(g.prevFy?.id).toBe(FY1403.id);
    expect(g.closeSanad?.id).toBe(cl.sanad.id);
  });

  it('افتتاحیه = معکوس دقیق اختتامیه (بدون حساب اختتامیه) و متوازن', () => {
    const { data } = buildTwoYearScenario();
    const closingAccId = findClosingAccId(data.accounts);
    const accum = data.accounts.find(a => a.id === A.accum)!;
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, data.accounts, accum.id, FY1403.end, FY1403.start), FY1403.end, 'سود و زیان', 'بستن موقت', { locked: true });
    data.sanads = pl.sanads;
    const cl = addSanadAuto(data, sanadRowsClosing(data.sanads, data.accounts, closingAccId, { from: FY1403.start, to: FY1403.end }), FY1403.end, 'اختتامیه', 'اختتامیه', { locked: true });
    data.sanads = cl.sanads;
    /* ثبت وضعیت گردش کار روی سال — همان کاری که UI انجام می‌دهد */
    data.fiscalYears = data.fiscalYears.map(f => (f.id === FY1403.id
      ? { ...f, closeStage: 'final' as const, plSanadId: pl.sanad.id, closeSanadId: cl.sanad.id }
      : f));
    const g = openingGate(data, '1404/01/01', closingAccId);
    expect(g.ok).toBe(true);
    const rows = g.openingRows!;
    expect(assertSanadBalanced(rows).ok).toBe(true);
    expect(rows.every(r => r.accountId !== closingAccId)).toBe(true);
    const byAcc = new Map(rows.map(r => [r.accountId, r]));
    /* مانده‌ها عیناً برمی‌گردند — سطرهای معکوس‌شده از سند اختتامیه هر دو سمت صریح دارند */
    expect(byAcc.get(A.bank)).toEqual({ accountId: A.bank, desc: expect.any(String), bed: 5_000_000_000 - 400, bes: 0 });
    expect(byAcc.get(A.ar)).toEqual({ accountId: A.ar, desc: expect.any(String), bed: 1_000, bes: 0 });
    expect(byAcc.get(A.inv)).toEqual({ accountId: A.inv, desc: expect.any(String), bed: 200, bes: 0 });
    expect(byAcc.get(A.ap)).toEqual({ accountId: A.ap, desc: expect.any(String), bed: 0, bes: 200 });
    expect(byAcc.get(A.capital)).toEqual({ accountId: A.capital, desc: expect.any(String), bed: 0, bes: 5_000_000_000 });
    expect(byAcc.get(A.accum)).toEqual({ accountId: A.accum, desc: expect.any(String), bed: 0, bes: 600 });
    /* حساب موقت (فروش/هزینه) در افتتاحیه نیست — صفر شده‌اند */
    expect(byAcc.get(A.sales)).toBeUndefined();
    expect(byAcc.get(A.salary)).toBeUndefined();
  });

  it('پیوستگی کامل: پس از افتتاحیه، تراز ابتدای ۱۴۰۴ == تراز پایان ۱۴۰۳ (حساب‌به‌حساب) و ترازنامه متوازن', () => {
    const { data } = buildTwoYearScenario();
    const closingAccId = findClosingAccId(data.accounts);
    const accum = data.accounts.find(a => a.id === A.accum)!;
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, data.accounts, accum.id, FY1403.end, FY1403.start), FY1403.end, 'سود و زیان', 'بستن موقت', { locked: true });
    data.sanads = pl.sanads;
    const cl = addSanadAuto(data, sanadRowsClosing(data.sanads, data.accounts, closingAccId, { from: FY1403.start, to: FY1403.end }), FY1403.end, 'اختتامیه', 'اختتامیه', { locked: true });
    data.sanads = cl.sanads;
    data.fiscalYears = data.fiscalYears.map(f => (f.id === FY1403.id
      ? { ...f, closeStage: 'final' as const, plSanadId: pl.sanad.id, closeSanadId: cl.sanad.id }
      : f));
    const g = openingGate(data, '1404/01/01', closingAccId);
    const op = addSanadAuto(data, g.openingRows!, '1404/01/01', 'افتتاحیه ۱۴۰۴', 'افتتاحیه از اختتامیه', { locked: false });
    data.sanads = op.sanads;
    finalOf(data, [op.sanad.id]);
    data.fiscalYears = data.fiscalYears.map(f => (f.id === FY1404.id ? { ...f, openingSanadId: op.sanad.id } : f));

    /* تراز ابتدای ۱۴۰۴ (فقط سند افتتاحیه) در برابر تراز پایان ۱۴۰۳ پیش از اختتامیه — حساب‌به‌حساب */
    const opSanadOnly = data.sanads.filter(s => s.id === op.sanad.id);
    const tb1404 = trialBalanceMulti(opSanadOnly, data.accounts, 4, '1404/01/01', '1404/12/30');
    for (const accId of [A.bank, A.ar, A.inv, A.ap, A.capital, A.accum]) {
      const acc = data.accounts.find(a => a.id === accId)!;
      const row = tb1404.find(r => r.accountId === accId);
      const endBal = scopedBalance(data.sanads.filter(s => s.id !== cl.sanad.id && s.id !== op.sanad.id), accId, FY1403.start, FY1403.end);
      const newBal = row ? row.balBed - row.balBes : 0;
      expect({ acc: acc.code, bal: newBal }).toEqual({ acc: acc.code, bal: endBal });
    }
    const bs1404 = balanceSheet(data.sanads.filter(s => s.date >= FY1404.start && s.date <= FY1404.end), data.accounts);
    expect(bs1404.balanced).toBe(true);
    /* دارایی = مانده افتتاحیه (۵٬۰۰۰٬۰۰۰٬۸۰۰) + سود ۱۴۰۴ (۲۵۰) */
    expect(bs1404.totalAssets).toBe(5_000_001_050);
    /* حساب اختتامیه ۳۱۰۳ در سال جدید مانده ندارد */
    expect(scopedBalance(data.sanads, A.closing, FY1404.start, FY1404.end)).toBe(0);
    /* پس از اختتامیه، همه حساب‌های ۱۴۰۳ صفرند (فقط با اسناد سال ۱۴۰۳ شامل اختتامیه) */
    for (const accId of [A.bank, A.ar, A.inv, A.ap, A.capital, A.accum, A.sales, A.salary]) {
      expect(scopedBalance(data.sanads, accId, FY1403.start, FY1403.end)).toBe(0);
    }
  });

  it('حالت‌های مرزی گارد: بدون سال مالی (سازگاری)، تاریخ خارج از سال‌ها، اولین سال سیستم', () => {
    const { data } = buildTwoYearScenario();
    const closingAccId = findClosingAccId(data.accounts);
    /* بدون هیچ سال مالی → مسیر سازگاری باز */
    expect(openingGate({ ...data, fiscalYears: [] }, '1404/01/01', closingAccId).ok).toBe(true);
    /* تاریخ خارج از همه سال‌های مالی */
    const g = openingGate(data, '1410/01/01', closingAccId);
    expect(g.ok).toBe(false);
    expect(g.error).toContain('هیچ سال مالی');
    /* اولین سال سیستم (بدون سال قبلی) → مجاز از مانده‌ها */
    const single = makeData([{ ...FY1403 }]);
    post(single, '1403/02/01', 'فروش', [{ accountId: A.ar, bed: 300 }, { accountId: A.sales, bes: 300 }]);
    const g2 = openingGate(single, '1403/01/01', closingAccId);
    expect(g2.ok).toBe(true);
    expect(g2.prevFy).toBeUndefined();
  });

  it('کمکی‌ها: fiscalYearOfDate و prevFiscalYearOf درست یافت می‌شوند', () => {
    const { data } = buildTwoYearScenario();
    expect(fiscalYearOfDate(data.fiscalYears, '1403/06/15')?.id).toBe('fy1403');
    expect(fiscalYearOfDate(data.fiscalYears, '1404/05/05')?.id).toBe('fy1404');
    expect(fiscalYearOfDate(data.fiscalYears, '1405/01/01')).toBeNull();
    expect(prevFiscalYearOf(data.fiscalYears, FY1404)?.id).toBe('fy1403');
    expect(prevFiscalYearOf(data.fiscalYears, FY1403)).toBeNull();
  });
});

/* ============================================================
   دوام فیلدهای گردش کار در SQLite واقعی (payload ردیفی — بایت‌یکسان)
   ============================================================ */
describe('دوام فیلدهای گردش کار سال مالی در SQLite واقعی', () => {
  const dbLayer = require('../electron/db.cjs');
  const tmp = mkdtempSync(join(tmpdir(), 'taraz-fyw-'));
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  const FYS: FiscalYear[] = [
    { ...FY1403, status: 'closed' as const, closedAt: '2025-03-20T10:00:00.000Z', closeStage: 'final', plSanadId: 'sn-pl', closeSanadId: 'sn-cl' },
    { ...FY1404, openingSanadId: 'sn-op' },
  ];

  beforeAll(() => {
    const vaultData = { fiscalYears: FYS, activeFiscalYearId: '', sanads: [], partners: [], company: { title: 'شرکت گردش کار', nationalId: '12345678901', economicCode: '411', address: '', phone: '', moadianSellerId: '' }, counters: { sanad: 1, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 1, guar: 1, checkbook: 1, production: 1 }, wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' }, smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' } };
    require('node:fs').writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark' }, data: vaultData }, version: 7, dataStamp: { appVersion: '8.1.0', schemaVersion: 7, savedAt: '2026-12-21T00:00:00.000Z', instanceId: 'fyw-test' } }));
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    if (!st.active) throw new Error('db init failed: ' + st.reason);
  });
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });

  it('مهاجرت و read-all: همه فیلدهای closeStage/plSanadId/closeSanadId/openingSanadId بایت‌یکسان برمی‌گردند', () => {
    const res = dbLayer.readAll();
    expect(res.ok).toBe(true);
    const rebuilt = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    expect(JSON.stringify(rebuilt.fiscalYears)).toBe(JSON.stringify(FYS));
  });

  it('apply ردیفی: تغییر closeStage سال دوم در یک تراکنش → دوام پس از close/open', () => {
    /* مبنا = همان وضعیتی که دیتابیس دارد (هر دو سال) — فقط fy1404 تغییر می‌کند */
    const base = { fiscalYears: JSON.parse(JSON.stringify(FYS)), activeFiscalYearId: '' } as Record<string, unknown>;
    const cache = new EntityCache(base);
    const next = JSON.parse(JSON.stringify(base));
    (next.fiscalYears as unknown[])[1] = { ...FY1404, closeStage: 'temporary', plSanadId: 'p2' };
    next.activeFiscalYearId = 'fy1404';
    const { diff, commit } = cache.diff(next);
    expect(diff.upserts.fiscalYears!.length).toBe(1); /* فقط fy1404 */
    expect(diff.objs).toContain('activeFiscalYearId');
    const objs: Record<string, unknown> = {};
    for (const k of diff.objs) objs[k] = next[k];
    const res = dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs });
    expect(res.ok).toBe(true);
    commit();
    dbLayer.close();
    const st = dbLayer.init({ userData: dbDir, vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st.active).toBe(true);
    const after = dbLayer.readAll();
    const rebuilt = buildDataFromRows(after.entities, after.objs) as Record<string, unknown>;
    expect(JSON.stringify(rebuilt.fiscalYears)).toBe(JSON.stringify(next.fiscalYears));
    expect((rebuilt.fiscalYears as FiscalYear[])[1].closeStage).toBe('temporary');
    expect((rebuilt.fiscalYears as FiscalYear[])[1].plSanadId).toBe('p2');
    expect((rebuilt.fiscalYears as FiscalYear[])[0].closeSanadId).toBe('sn-cl');
  });
});

/* ============================================================
   سازگاری عقب: مسیر قدیمی «افتتاحیه از مانده‌ها» برای داده بدون سال مالی
   ============================================================ */
describe('سازگاری — مسیر قدیمی افتتاحیه از مانده‌ها (بدون سال مالی)', () => {
  it('بدون بستن موقت‌ها، افتتاحیه از مانده‌ها ناتراز است — همان نقصی که گردش کار جدید ریشه‌کن می‌کند', () => {
    const data = makeData([]);
    post(data, '1403/02/01', 'سرمایه', [{ accountId: A.bank, bed: 1_000 }, { accountId: A.capital, bes: 1_000 }]);
    post(data, '1403/02/01', 'فروش', [{ accountId: A.ar, bed: 700 }, { accountId: A.sales, bes: 700 }]);
    post(data, '1403/03/01', 'خرید', [{ accountId: A.inv, bed: 300 }, { accountId: A.ap, bes: 300 }]);
    const rows = sanadRowsOpening(data.sanads, data.accounts);
    expect(assertSanadBalanced(rows).ok).toBe(false); /* درآمد ۷۰۰ هنوز بسته نشده */
  });

  it('پس از بستن موقت‌ها، sanadRowsOpening متوازن است و حساب موقتی ندارد', () => {
    const data = makeData([]);
    post(data, '1403/02/01', 'سرمایه', [{ accountId: A.bank, bed: 1_000 }, { accountId: A.capital, bes: 1_000 }]);
    post(data, '1403/02/01', 'فروش', [{ accountId: A.ar, bed: 700 }, { accountId: A.sales, bes: 700 }]);
    post(data, '1403/03/01', 'خرید', [{ accountId: A.inv, bed: 300 }, { accountId: A.ap, bes: 300 }]);
    const accum = data.accounts.find(a => a.id === A.accum)!;
    const closeRows = sanadRowsCloseYear(data.sanads, data.accounts, accum.id);
    const pl = addSanadAuto(data, closeRows, '1403/03/15', 'بستن موقت', 'بستن موقت', { locked: true });
    data.sanads = pl.sanads;
    const rows = sanadRowsOpening(data.sanads, data.accounts);
    expect(assertSanadBalanced(rows).ok).toBe(true);
    const byAcc = new Map(rows.map(r => [r.accountId, r]));
    expect(byAcc.get(A.bank)?.bed).toBe(1_000);
    expect(byAcc.get(A.ar)?.bed).toBe(700);
    expect(byAcc.get(A.inv)?.bed).toBe(300);
    expect(byAcc.get(A.ap)?.bes).toBe(300);
    expect(byAcc.get(A.capital)?.bes).toBe(1_000);
    expect(byAcc.get(A.accum)?.bes).toBe(700);
    expect(byAcc.get(A.sales)).toBeUndefined(); /* حساب موقت در افتتاحیه نیست */
  });
});
