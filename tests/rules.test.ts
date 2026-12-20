/* ============================================================
   موج ۲ (DEC-14 — رفع T-R06-01/T-R07-01) — تست‌های واحد مالی ترازمان_ERP
   چارچوب: vitest — محیط: node (منطق خالص rules/jalali/format/dataStamp)
   بخش اول = مهاجرت دقیق ۲۳ آزمون هارنس رگرسیون موج ۱ (scripts/regression-wave1.mjs)
   بخش دوم = تست‌های جدید زیرساخت و حسابداری تا بیش از ۵۰ آزمون الزامی شورا
   اجرا: npx vitest run
   ============================================================ */
import { describe, it, expect } from 'vitest';
import * as R from '../lib/rules';
import * as J from '../lib/jalali';
import * as F from '../lib/format';
import { seedAccounts } from '../lib/store';
import {
  APP_VERSION, makeDataStamp, decideStampConflict, extractStamp, semverGreater,
  persistPartialize, buildBackupPayload, PERSIST_UI_KEYS,
} from '../lib/dataStamp';
import { packageVersionMatchesApp } from './helpers';
import { amountForCurrency } from '../lib/format';

/* ---------- کمکی‌های سناریو (همان ساختار هارنس موج ۱) ---------- */
function mkData(): any {
  return {
    warehouses: [
      { id: 'wh-main', code: 'W1', title: 'انبار مرکزی', keeper: '' },
      { id: 'wh-b', code: 'W2', title: 'انبار فرعی', keeper: '' },
    ],
    invoices: [], wareMoves: [],
    items: [{ id: 'i1', code: 'K1', title: 'روغن', unit: 'عدد', buyPrice: 100, sellPrice: 120, vatable: false }],
    sanads: [], accounts: [], partners: [], checks: [], petty: [], productions: [],
  };
}
const row = (itemId: string, qty: number, price: number, extra?: object) =>
  ({ id: 'r' + Math.random().toString(36).slice(2), itemId, qty, price, discount: 0, vatRate: 0, vatable: false, ...extra });
const inv = (id: string, kind: any, rows: any[], extra?: object) =>
  ({ id, no: 1, date: '1405-09-20', kind, partnerId: 'p1', rows, desc: '', ...extra });
const move = (id: string, kind: any, warehouseId: string, itemId: string, qty: number, unitPrice: number, extra?: object) =>
  ({ id, no: 1, date: '1405-09-20', kind, warehouseId, itemId, qty, unitPrice, desc: '', ...extra });
const emp = (over?: Partial<R.Employee>): R.Employee => ({
  id: 'e1', code: 'E1', title: 'علی', nationalId: '0079123456', personnelNo: '۱',
  baseSalary: 220_000_000, kids: 1, married: true, shiftType: 'none', accountNo: '', active: true, ...over,
});

const sum = (rows: { bed?: number; bes?: number }[]) => ({
  bed: rows.reduce((t, d) => t + (d.bed || 0), 0),
  bes: rows.reduce((t, d) => t + (d.bes || 0), 0),
});

/* ============================================================
   بخش اول — مهاجرت ۲۳ آزمون هارنس موج ۱
   ============================================================ */
describe('موج ۱ — رگرسیون بحرانی‌ها (مهاجرت به vitest)', () => {
  it('T-R38-1: کسر دوبار انتقال رفع شده — مرکزی ۷ / فرعی ۳ / دفتری ۱۰', () => {
    const d = mkData();
    d.invoices.push(inv('buy1', 'buy', [row('i1', 10, 100)]));
    d.wareMoves.push(move('mv-disp', 'in', 'wh-main', 'i1', 10, 100, { fromInvoiceId: 'buy1' }));
    d.invoices.push(inv('buy2', 'buy', [row('i1', 10, 100)], { fromMoveId: 'mv-disp' }));
    d.wareMoves.push(move('mv-t', 'transfer', 'wh-main', 'i1', 3, 100, { toWarehouseId: 'wh-b' }));
    expect(R.warehouseStock(d, 'wh-main', 'i1')).toBe(7);
    expect(R.warehouseStock(d, 'wh-b', 'i1')).toBe(3);
    expect(R.bookStock(d, 'i1')).toBe(10);
  });

  it('T-R38-1b: انتقال فرعی→مرکزی بدون دوبارشماری', () => {
    const d = mkData();
    d.invoices.push(inv('buy1', 'buy', [row('i1', 10, 100)]));
    d.wareMoves.push(move('mv-t', 'transfer', 'wh-b', 'i1', 3, 100, { toWarehouseId: 'wh-main' }));
    expect(R.warehouseStock(d, 'wh-main', 'i1')).toBe(13);
    expect(R.warehouseStock(d, 'wh-b', 'i1')).toBe(-3);
  });

  it('T-R38-2: فاکتور نمایشی از میانگین حذف شده — ۱۵۰ نه ۱۳۳', () => {
    const d = mkData();
    d.wareMoves.push(move('mv-src', 'in', 'wh-main', 'i1', 5, 100));
    d.invoices.push(inv('inv-disp', 'buy', [row('i1', 5, 100)], { fromMoveId: 'mv-src' }));
    d.invoices.push(inv('inv-norm', 'buy', [row('i1', 5, 200)]));
    expect(R.weightedAvgCost(d, 'i1', 0)).toBe(150);
  });

  it('T-R38-2b: مسیر معکوس هم ۱۵۰', () => {
    const d = mkData();
    d.invoices.push(inv('inv-src', 'buy', [row('i1', 5, 100)]));
    d.wareMoves.push(move('mv-disp', 'in', 'wh-main', 'i1', 5, 100, { fromInvoiceId: 'inv-src' }));
    d.invoices.push(inv('inv-norm', 'buy', [row('i1', 5, 200)]));
    expect(R.weightedAvgCost(d, 'i1', 0)).toBe(150);
  });

  it('T-R38-5: فاکتور با destWarehouseId در انبار تعلق شمرده می‌شود', () => {
    const d = mkData();
    d.invoices.push(inv('buy1', 'buy', [row('i1', 10, 100)], { destWarehouseId: 'wh-b' }));
    expect(R.warehouseStock(d, 'wh-b', 'i1')).toBe(10);
    expect(R.warehouseStock(d, 'wh-main', 'i1')).toBe(0);
  });

  it('T-R34-01: سند حقوق با کسورات دیگر متوازن (بستانکار ۲۱۰۷)', () => {
    const line = R.calcPayrollLine(emp(), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 20_000_000 } as any);
    const run = { id: 'r1', yearMonth: '1405-09', date: '1405-09-26', desc: '', lines: [line] };
    const drafts = R.sanadRowsPayroll(run as any, { salary: '5201', insEmp: '5202', insPay: '2106', taxSal: '2105', bank: '1102', otherDedPay: '2107' });
    const t = sum(drafts);
    expect(t.bed).toBe(t.bes);
    const loan = drafts.find(d => d.accountId === '2107');
    expect(loan?.bes || 0).toBe(20_000_000);
  });

  it('T-R28-2: مبنای مالیات حقوق طبق ماده ۹۲ (مسکن/بن معاف) با بازمحاسبه مستقل', () => {
    const line = R.calcPayrollLine(emp({ baseSalary: 500_000_000, kids: 0, married: false }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    const seniors = Math.round(R.RATES_1405.baseSeniors * 30);
    const insRaw = 500_000_000 + seniors + R.RATES_1405.housing + R.RATES_1405.basket;
    const insW = Math.round(Math.min(insRaw, R.RATES_1405.minMonthWage * 7) * 0.07);
    const expectBase = insRaw - R.RATES_1405.housing - R.RATES_1405.basket - insW;
    const expectTax = Math.round((expectBase - 400_000_000) * 0.10);
    expect(line.taxBase).toBe(expectBase);
    expect(line.tax).toBe(expectTax);
  });

  it('T-R28-2b: حداقل‌بگیر — مالیات صفر', () => {
    const line = R.calcPayrollLine(emp({ baseSalary: R.RATES_1405.minMonthWage, kids: 0, married: false }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    expect(line.tax).toBe(0);
  });

  it('DEC-13: بن کارگری آذر ۲۲م / دی ۵۲م؛ سنوات ۱۶۶٬۶۶۷', () => {
    expect(R.basketOfMonth('1405-09')).toBe(22_000_000);
    expect(R.basketOfMonth('1405-10')).toBe(52_000_000);
    expect(R.basketOfMonth('1406-01')).toBe(52_000_000);
    expect(R.RATES_1405.baseSeniors).toBe(166_667);
  });

  it('DEC-13b: لیست دی — بن ۵۲٬۰۰۰٬۰۰۰', () => {
    const line = R.calcPayrollLine(emp({ baseSalary: R.RATES_1405.minMonthWage, kids: 0, married: false }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any, R.RATES_1405, '1405-10');
    expect(line.basket).toBe(52_000_000);
  });

  it('T-R23-04: حساب طرف سند چک = counterAccId', () => {
    const am = { checksIn: '1105', ar: '1104', ap: '2101', bank: '1102', checksOut: '2102' } as any;
    const c = { id: 'c1', no: 1, checkNo: '12345', date: '', dueDate: '', kind: 'incoming', bank: '', amount: 10_000_000, partnerId: '', desc: '', status: 'flow', counterAccId: '1106' };
    const bes = R.sanadRowsCheck(c as any, 'issue', am).find(r => r.bes && r.bes > 0);
    expect(bes?.accountId).toBe('1106');
  });

  it('T-R23-04b: بدون counterAccId → پیش‌فرض ۱۱۰۴', () => {
    const am = { checksIn: '1105', ar: '1104', ap: '2101', bank: '1102', checksOut: '2102' } as any;
    const c = { id: 'c1', no: 1, checkNo: '12345', date: '', dueDate: '', kind: 'incoming', bank: '', amount: 10_000_000, partnerId: '', desc: '', status: 'flow' };
    const bes = R.sanadRowsCheck(c as any, 'issue', am).find(r => r.bes && r.bes > 0);
    expect(bes?.accountId).toBe('1104');
  });

  it('T-R26-02: بستن سال قفل + افتتاحیه متوازن با ۳۱۰۲ (سرمایه+سود) بدون نشت موقت', () => {
    const s: any[] = [];
    const mk = (no: number, desc: string, rows: any[][], locked: boolean) => ({
      id: 's' + no, no, date: '1405-09-20', desc,
      rows: rows.map((r, i) => ({ id: 'r' + no + '-' + i, accountId: r[0], desc: r[1], bed: r[2] || 0, bes: r[3] || 0 })),
      status: locked ? 'locked' : 'final', auto: true, ref: '', aatf: no,
    });
    s.push(mk(1, 'افتتاحیه', [['110201', 'ورود سرمایه', 5_000_000_000, 0], ['310201', 'سرمایه', 0, 5_000_000_000]], false));
    s.push(mk(2, 'فروش', [['110401', 'دریافتنی', 4_620_000, 0], ['410101', 'فروش', 0, 4_200_000], ['210401', 'مالیات فروش', 0, 420_000]], false));
    s.push(mk(3, 'COGS', [['510201', 'بهای فروش‌رفته', 3_570_000, 0], ['120101', 'موجودی', 0, 3_570_000]], false));
    const accounts = [
      { id: '110201', code: '110201', title: 'بانک', group: 'asset', kind: 'debtor', isLeaf: true },
      { id: '310201', code: '310201', title: 'سرمایه', group: 'equity', kind: 'creditor', isLeaf: true },
      { id: '110401', code: '110401', title: 'دریافتنی', group: 'asset', kind: 'debtor', isLeaf: true },
      { id: '410101', code: '410101', title: 'فروش', group: 'income', kind: 'creditor', isLeaf: true },
      { id: '210401', code: '210401', title: 'مالیات فروش', group: 'liability', kind: 'creditor', isLeaf: true },
      { id: '510201', code: '510201', title: 'بهای فروش‌رفته', group: 'expense', kind: 'debtor', isLeaf: true },
      { id: '120101', code: '120101', title: 'موجودی', group: 'asset', kind: 'debtor', isLeaf: true },
    ] as any[];
    const closeRows = R.sanadRowsCloseYear(s, accounts, '310201');
    const ct = sum(closeRows);
    expect(ct.bed).toBe(ct.bes);
    s.push({ id: 's-close', no: 4, date: '1405-12-29', desc: 'بستن', rows: closeRows.map((r, i) => ({ id: 'cr' + i, accountId: r.accountId, desc: r.desc, bed: r.bed || 0, bes: r.bes || 0 })), status: 'locked', auto: true, ref: 'بستن سال مالی', aatf: 4 });
    const openRows = R.sanadRowsOpening(s, accounts);
    const ot = sum(openRows);
    expect(ot.bed).toBe(ot.bes);
    const acc3102 = openRows.find(r => r.accountId === '310201');
    expect(acc3102?.bes || 0).toBe(5_000_630_000);
    expect(openRows.some(r => r.accountId === '410101' || r.accountId === '510201')).toBe(false);
  });

  it('T-R39-2: اصلاحیه انبارگردانی با حواله واقعی — شمارش بعدی صفر مغایرت', () => {
    const d = mkData();
    d.invoices.push(inv('buy1', 'buy', [row('i1', 5, 100)]));
    expect(R.bookStock(d, 'i1')).toBe(5);
    const avg = R.weightedAvgCost(d, 'i1', 0);
    d.wareMoves.push(move('mv-ic', 'out', 'wh-main', 'i1', 2, avg, { desc: 'اصلاحیه انبارگردانی شماره ۱ — کسری ۲' }));
    expect(R.bookStock(d, 'i1')).toBe(3);
  });

  it('T-R46-1: JSON مودیان — tins=شرکت، bid=خریدار، برگشت=۴، sstid از کالا', () => {
    const d = mkData();
    d.items[0].itemTaxId = 'AP270099900000010008';
    const p = { id: 'p1', code: 'P1', title: 'خریدار', type: 'customer', phone: '', nationalId: '14009876543' } as any;
    const company = { title: 'شرکت', nationalId: '14005556677', economicCode: '', address: '', phone: '', moadianSellerId: '' };
    const doc = { id: 'm1', no: 1, invoiceId: 'x', kind: 'first', subject: 'return', date: '', status: 'draft' } as any;
    const invx = inv('x', 'sell', [row('i1', 2, 1_000, { vatable: true, vatRate: 10 })]);
    const j = R.moadianJson(doc, invx, p, R.invoiceTotals(invx), company, d.items);
    expect(j.tins).toBe('14005556677');
    expect(j.bid).toBe('14009876543');
    expect(j.ins).toBe(4);
    expect(j.items[0].sstid).toBe('AP270099900000010008');
  });

  it('T-R46-2: استعلام شبیه‌ساز بدون تصادف و بدون تغییر وضعیت', () => {
    const doc = { id: 'm1', no: 1, invoiceId: 'x', kind: 'first', subject: 'main', date: '', status: 'pending' };
    const a = R.moadianSimResponse(doc as any);
    const b = R.moadianSimResponse(doc as any);
    expect(a.status).toBe('pending');
    expect(b.status).toBe('pending');
    expect(a.note).toBe(b.note);
    expect(a.note.includes('مودیان')).toBe(true);
  });

  it('T-R22-01: گارد حذف — پیش‌نویس مجاز، قطعی/قفل مسدود', () => {
    const mk = (status: any) => R.assertSanadRemovable({ status, auto: true, no: 1, date: '', desc: '', rows: [], ref: '', aatf: 1 } as any, true);
    expect(mk('draft').ok).toBe(true);
    expect(mk('final').ok).toBe(false);
    expect(mk('locked').ok).toBe(false);
  });

  it('T-R40-1: حواله متناظر مشترک — خرید→رسید در انبار تعلق؛ فروش→حواله خروج', () => {
    const d = mkData();
    /* ممیزی v7.5.0 فاز ۱: گارد ممنوعیت موجودی منفی فعال شد — سناریو باید خریدِ واقعی
       در انبارِ فروش داشته باشد (رفع QA-04؛ ادعاهای اصلی تست بدون تغییر حفظ شده‌اند) */
    d.invoices.push({ id: 'i-buy0', no: 1, date: '1405-09-20', kind: 'buy', partnerId: 'p1', rows: [row('i1', 6, 100)], desc: '', destWarehouseId: 'wh-main' });
    const res = R.movesForInvoiceRows(d, [row('i1', 4, 100)], { invKind: 'buy', invNo: 1, invDate: '1405-09-20', invId: 'i-buy', sanadId: 's1', destWarehouseId: 'wh-b', startNo: 1, kindLabel: 'فاکتور خرید' });
    const res2 = R.movesForInvoiceRows(d, [row('i1', 2, 200)], { invKind: 'sell', invNo: 2, invDate: '1405-09-20', invId: 'i-sell', sanadId: 's2', startNo: res.nextNo, kindLabel: 'فاکتور فروش' });
    expect(res.moves.length).toBe(1);
    expect(res.moves[0].kind).toBe('in');
    expect(res.moves[0].warehouseId).toBe('wh-b');
    expect(res.moves[0].fromInvoiceId).toBe('i-buy');
    expect(res2.moves[0].kind).toBe('out');
  });

  it('T-R35-003: کارکرد از حضور — ۲ روز مرخصی بدون حقوق از ۳۰ روز = ۲۸', () => {
    const a = { id: 'a1', empId: 'e1', yearMonth: '1405-09', present: 27, leavePaid: 1, leaveSick: 0, leaveUnpaid: 2, mission: 0, absent: 0 };
    expect(R.attendanceWorkdays(a as any)).toBe(28);
  });

  it('T-R04-01: storageUsage بدون localStorage — صفر و بدون خطا', () => {
    const u = R.storageUsage();
    expect(u.bytes).toBe(0);
    expect(u.warn).toBe(false);
  });

  it('DEC-01: هش/راستی رمز PBKDF2 — درست/غلط/خالی + salt یکتا', async () => {
    const h1 = await R.hashPassword('secret123');
    const h2 = await R.hashPassword('secret123');
    expect(await R.verifyPassword('secret123', h1)).toBe(true);
    expect(await R.verifyPassword('wrong', h1)).toBe(false);
    expect(await R.verifyPassword('secret123', undefined)).toBe(false);
    expect(h1.split('$')[2]).not.toBe(h2.split('$')[2]);
  });

  it('T-R50-2: منطق dataLost — اولین اجرا/سالم/نابودی', () => {
    function rehydrate(accounts: any[], heartbeat: string | null) {
      let dataLost = false;
      const wasEverUsed = heartbeat === '1';
      if (!accounts.length) { if (wasEverUsed) dataLost = true; }
      return dataLost;
    }
    expect(rehydrate([], null)).toBe(false);
    expect(rehydrate([{}], '1')).toBe(false);
    expect(rehydrate([], '1')).toBe(true);
  });

  it('REFERENCE-7: سناریوی مرجع ۷ سند — اعداد طلایی PROGRESS', () => {
    const d = mkData();
    d.invoices.push(inv('b1', 'buy', [row('i1', 10, 1_800_000, { vatable: true, vatRate: 10 })]));
    d.invoices.push(inv('s1', 'sell', [row('i1', 2, 2_100_000, { vatable: true, vatRate: 10 })]));
    const avg = R.weightedAvgCost(d, 'i1', 0);
    const tb = d.invoices.map(x => R.invoiceTotals(x));
    expect(avg).toBe(1_800_000);
    expect(tb[0].total).toBe(19_800_000);
    expect(tb[1].total).toBe(4_620_000);
    expect(R.bookStock(d, 'i1')).toBe(8);
  });
});

/* ============================================================
   بخش دوم — موج ۲: حسابداری، قوانین ۱۴۰۵، زیرساخت dataStamp/persist/پشتیبان
   ============================================================ */
describe('اسناد خودکار — تراز و سرفصل درست (قانون یکپارچگی)', () => {
  const am = (over?: object) => ({
    cash: '1101', bank: '1102', petty: '1103', ar: '1104', ap: '2101',
    sales: '4101', purchases: '5101', vatIn: '2103', vatOut: '2104',
    checksIn: '1105', checksOut: '2102', inventory: '1201',
    salaryExp: '5201', insEmpExp: '5202', adminExp: '5203',
    salaryTaxPay: '2105', insPayable: '2106', cogs: '5102',
    guarRecv: '8101', guarIssued: '8102', guarCounter: '8103',
    wasteExp: '5204', carriageExp: '5205', ovhAbsorbed: '5103',
    transIn: '8105', transOut: '8104', convertDiff: '5206', otherDedPay: '2107', ...over,
  }) as any;

  it('سند فاکتور فروش متوازن است (AR=فروش+مالیات)', () => {
    const invx = inv('s1', 'sell', [row('i1', 2, 1_000_000, { vatable: true, vatRate: 10 })]) as any;
    const rows = R.sanadRowsInvoiceSell(invx, am());
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
    expect(rows[0].accountId).toBe('1104');
    expect(rows[0].bed).toBe(2_200_000);
  });

  it('سند برگشت از فروش معکوس فروش است (بدهکار فروش/مالیات — بستانکار دریافتنی)', () => {
    const invx = inv('sr1', 'sellReturn', [row('i1', 1, 1_000_000, { vatable: true, vatRate: 10 })]) as any;
    const rows = R.sanadRowsInvoiceSell(invx, am());
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
    expect(rows.some(r => r.accountId === '4101' && r.bed)).toBe(true);
    expect(rows.some(r => r.accountId === '1104' && r.bes)).toBe(true);
  });

  it('سند فاکتور فروش با ctx دسته کالا در سرفصل دسته ثبت می‌شود (ماده ۲)', () => {
    const invx = inv('s1', 'sell', [row('i1', 1, 500_000, { vatable: false })]) as any;
    const ctx = { accOf: () => ({ salesAccId: '410199' }) };
    const rows = R.sanadRowsInvoiceSell(invx, am(), ctx);
    expect(rows.some(r => r.accountId === '410199' && r.bes)).toBe(true);
  });

  it('سند رسید انبار متوازن (موجودی بدهکار / طرف حساب بستانکار)', () => {
    const rows = R.sanadRowsWareMove(move('m1', 'in', 'wh-main', 'i1', 5, 200) as any, am(), '2101');
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
    expect(t.bed).toBe(1_000);
  });

  it('سند حواله مصرفی در حساب مصرف می‌رود (۵۲۰۳)', () => {
    const rows = R.sanadRowsWareMove(move('m1', 'consume', 'wh-main', 'i1', 2, 150) as any, am(), '');
    expect(rows[0].accountId).toBe('5203');
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
  });

  it('سند انتقال بین انبارها انتظامی ۸۱۰۴/۸۱۰۵ متوازن', () => {
    const rows = R.sanadRowsWareMove(move('m1', 'transfer', 'wh-main', 'i1', 3, 1_800_000, { toWarehouseId: 'wh-b' }) as any, am(), '');
    expect(rows.map(r => r.accountId).sort()).toEqual(['8104', '8105']);
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
    expect(t.bed).toBe(5_400_000);
  });

  it('سند حواله ضایعات در ۵۲۰۴ و حمل در ۵۲۰۵', () => {
    const w = R.sanadRowsWareMove(move('m1', 'waste', 'wh-main', 'i1', 1, 90) as any, am(), '');
    const c = R.sanadRowsWareMove(move('m2', 'carriage', 'wh-main', 'i1', 1, 40) as any, am(), '');
    expect(w[0].accountId).toBe('5204');
    expect(c[0].accountId).toBe('5205');
  });

  it('سند تبدیل کالا با اختلاف بهاء متوازن است (هر دو جهت)', () => {
    const plus = R.sanadRowsWareMove(move('m1', 'convert', 'wh-main', 'i1', 1, 100, { toQty: 1, toUnitPrice: 120 }) as any, am(), '');
    expect(sum(plus).bed).toBe(sum(plus).bes);
    expect(plus.some(r => r.accountId === '5206' && r.bes)).toBe(true);
    const minus = R.sanadRowsWareMove(move('m2', 'convert', 'wh-main', 'i1', 1, 150, { toQty: 1, toUnitPrice: 120 }) as any, am(), '');
    expect(sum(minus).bed).toBe(sum(minus).bes);
    expect(minus.some(r => r.accountId === '5206' && r.bed)).toBe(true);
  });

  it('سند دریافت/پرداخت خزانه متوازن و در حساب درست', () => {
    const rec = R.sanadRowsTreasury({ id: 't1', no: 1, date: '1405-09-20', type: 'receive', method: 'bank', treasuryAccId: '110201', counterAccId: '110401', amount: 5_000_000, desc: '' } as any);
    const pay = R.sanadRowsTreasury({ id: 't2', no: 2, date: '1405-09-20', type: 'pay', method: 'cash', treasuryAccId: '110101', counterAccId: '210101', amount: 2_000_000, desc: '' } as any);
    expect(sum(rec).bed).toBe(sum(rec).bes);
    expect(sum(pay).bed).toBe(sum(pay).bes);
    expect(rec[0].accountId).toBe('110201');
    expect(pay.find(r => r.bes)!.accountId).toBe('110101');
  });

  it('سند تخصیص تنخواه متوازن (تنخواه بدهکار / صندوق بستانکار)', () => {
    const rows = R.sanadRowsPetty({ id: 'p1', no: 1, date: '1405-09-20', type: 'allocate', amount: 10_000_000, desc: '', accountId: '' } as any, am());
    expect(sum(rows).bed).toBe(sum(rows).bes);
    expect(rows[0].accountId).toBe('1103');
    expect(rows[1].accountId).toBe('1101');
  });

  it('سند تضمین دریافتی انتظامی متوازن (گروه ۸)', () => {
    const g = { id: 'g1', no: 1, date: '1405-09-20', kind: 'check', direction: 'received', amount: 50_000_000, desc: '', partnerId: 'p1', status: 'held', counterAccId: '110401' } as any;
    const rows = R.sanadRowsGuarantee(g, am());
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
  });

  it('سند COGS فروش در انبار دائمی (۵۱۰۲ بدهکار / ۱۲۰۱ بستانکار)', () => {
    const invx = inv('s1', 'sell', [row('i1', 2, 1_000_000)]) as any;
    const rows = R.sanadRowsCogs(invx, [{ id: 'i1' } as any], { cogs: '5102', inventory: '1201' }, () => 600_000);
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
    expect(t.bed).toBe(1_200_000);
  });

  it('addSanadAuto منطق تراز: assert سند ناتراز را رد می‌کند', () => {
    const bad = [{ accountId: '110201', desc: 'a', bed: 100 }, { accountId: '310201', desc: 'b', bes: 90 }];
    const res = R.assertSanadBalanced(bad);
    expect(res.ok).toBe(false);
    expect(res.bed - res.bes).toBe(10);
    const good = [{ accountId: '110201', desc: 'a', bed: 100 }, { accountId: '310201', desc: 'b', bes: 100 }];
    expect(R.assertSanadBalanced(good).ok).toBe(true);
  });

  it('بازرسی یکپارچگی: فاکتور بدون سند = خرابی block (ماده ۸)', () => {
    const d = mkData();
    d.invoices.push(inv('s1', 'sell', [row('i1', 1, 100)]));
    d.wareMoves.push(move('m1', 'out', 'wh-main', 'i1', 1, 100, { fromInvoiceId: 's1' }));
    const issues = R.integrationAudit({ invoices: d.invoices, wareMoves: d.wareMoves, sanads: [], productions: [] });
    expect(issues.some(i => i.severity === 'block' && i.scope === 'فاکتور')).toBe(true);
  });
});

describe('قوانین مالی ۱۴۰۵ — استنادهای رسمی', () => {
  it('ثابت‌های مصوب ۱۴۰۵', () => {
    expect(R.RATES_1405.minMonthWage).toBe(166_255_500);
    expect(R.RATES_1405.minDayWage).toBe(5_541_850);
    expect(R.RATES_1405.housing).toBe(30_000_000);
    expect(R.RATES_1405.baseSeniors).toBe(166_667);
    expect(R.RATES_1405.vat).toBe(10);
  });

  it('معافیت مالیات حقوق از پله اول مشتق می‌شود (منبع یگانه)', () => {
    expect(R.SALARY_EXEMPT_MONTHLY).toBe(400_000_000);
    expect(R.SALARY_EXEMPT_MONTHLY).toBe(R.SALARY_TAX_BRACKETS_1405[0].to);
  });

  it('مالیات حقوق: پله ۱۰٪ مازاد ۴۰۰م و سقف ۳۰٪ مازاد ۱٫۴ میلیارد', () => {
    expect(R.calcSalaryTax(400_000_000)).toBe(0);
    expect(R.calcSalaryTax(800_000_000)).toBe(40_000_000);
    // 400..800=10% → 40M؛ 800..1000=15% → 30M؛ 1000..1200=20% → 40M؛ 1200..1400=25% → 50M؛ مازاد 200M×30%=60M
    expect(R.calcSalaryTax(1_600_000_000)).toBe(220_000_000);
  });

  it('اضافه‌کاری ×۱٫۴ مبنای ۲۲۰ ساعت', () => {
    const line = R.calcPayrollLine(emp(), { empId: 'e1', days: 30, overtimeHours: 10, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    expect(line.overtime).toBe(Math.round((220_000_000 / 220) * 1.4 * 10));
  });

  it('شب‌کاری ۳۵٪', () => {
    const line = R.calcPayrollLine(emp(), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 8, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    expect(line.nightAdd).toBe(Math.round((220_000_000 / 220) * 0.35 * 8));
  });

  it('نوبت‌کاری صبح‌عصر ۱۰٪ / سه‌نوبت ۱۵٪', () => {
    const me = R.calcPayrollLine(emp({ shiftType: 'me' }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    const three = R.calcPayrollLine(emp({ shiftType: 'three' }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    expect(me.shiftAdd).toBe(Math.round(220_000_000 * 0.10));
    expect(three.shiftAdd).toBe(Math.round(220_000_000 * 0.15));
  });

  it('سقف بیمه ماده ۳۶ = ۷× حداقل مزد با پرچم capped', () => {
    const line = R.calcPayrollLine(emp({ baseSalary: 2_000_000_000, kids: 0, married: false }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    expect(line.capped).toBe(true);
    expect(line.insBase).toBe(R.RATES_1405.minMonthWage * 7);
  });

  it('حق اولاد سقف ۲ فرزند', () => {
    const two = R.calcPayrollLine(emp({ kids: 2 }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    const four = R.calcPayrollLine(emp({ kids: 4 }), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    expect(four.child).toBe(two.child);
    expect(two.child).toBe(R.RATES_1405.child * 2);
  });
});

describe('فاکتور و کالا', () => {
  it('rowCalc: خالص = مقدار×قیمت − تخفیف؛ مالیات فقط کالای مشمول', () => {
    const c = R.rowCalc({ id: 'r', itemId: 'i1', qty: 4, price: 1_000, discount: 500, vatable: true, vatRate: 10 } as any);
    expect(c.net).toBe(3_500);
    expect(c.vat).toBe(350);
    expect(c.total).toBe(3_850);
    const c0 = R.rowCalc({ id: 'r', itemId: 'i1', qty: 4, price: 1_000, discount: 0, vatable: false, vatRate: 0 } as any);
    expect(c0.vat).toBe(0);
  });

  it('invoiceTotals با چند ردیف و تخفیف', () => {
    const invx = { rows: [row('i1', 2, 1_000, { discount: 200, vatable: true, vatRate: 10 }), row('i1', 1, 500, { vatable: false })] };
    const t = R.invoiceTotals(invx as any);
    expect(t.gross).toBe(2_500);
    expect(t.discount).toBe(200);
    expect(t.net).toBe(2_300);
    expect(t.vat).toBe(180);
    expect(t.total).toBe(2_480);
  });

  it('کد ساختاری کالا GGSSCC-NNN و شمارش تفضیلی', () => {
    const data = {
      items: [],
      itemGroups: [{ id: 'g1', code: '02', title: 'کالا', active: true }],
      itemSubs: [{ id: 's1', code: '01', title: 'عمومی', groupId: 'g1', active: true }],
      itemCats: [{ id: 'c1', code: '01', title: 'دسته', subId: 's1', active: true }],
    };
    const c1 = R.nextItemCode(data as any, 'c1');
    expect(c1).toBe('020101-001');
    data.items.push({ id: 'x', code: c1, catId: 'c1' } as any);
    expect(R.nextItemCode(data as any, 'c1')).toBe('020101-002');
  });

  it('itemChain: گروه/زیرگروه/دسته کالا', () => {
    const g = { id: 'g1', code: '01', title: 'G', active: true };
    const s = { id: 's1', code: '01', title: 'S', groupId: 'g1', active: true };
    const c = { id: 'c1', code: '01', title: 'C', subId: 's1', active: true };
    const it = { id: 'i1', catId: 'c1' } as any;
    const ch = R.itemChain({ itemGroups: [g], itemSubs: [s], itemCats: [c] }, it);
    expect(ch.group?.id).toBe('g1');
    expect(ch.sub?.id).toBe('s1');
    expect(ch.cat?.id).toBe('c1');
  });

  it('واحد شمارش دوم: کارتن×۱۲', () => {
    expect(R.unit2ToBase(3, 12)).toBe(36);
    expect(R.unit2ToBase(3, undefined)).toBe(3);
  });
});

describe('کتاب اسناد — عطف، ترتیب، شماره‌ها', () => {
  const s = (no: number, date: string, status: any, aatf?: number) => ({
    id: 's' + no, no, date, desc: '', rows: [], status, auto: false, ref: '', aatf: aatf ?? no,
  }) as any;

  it('newSanadNo/newAatf بعدی', () => {
    expect(R.newSanadNo([s(1, '1405-09-20', 'final'), s(3, '1405-09-21', 'final')])).toBe(4);
    expect(R.newAatf([s(1, '1405-09-20', 'final', 5)])).toBe(6);
  });

  it('freeSanadNos شماره‌های جاافتاده را می‌یابد (گزارش ممیزی)', () => {
    expect(R.freeSanadNos([s(1, '1405-09-20', 'final'), s(3, '1405-09-21', 'final'), s(6, '1405-09-22', 'final')])).toEqual([2, 4, 5]);
    expect(R.freeSanadNos([s(2, '1405-09-20', 'final')])).toEqual([1]);
  });

  it('canCreateSanadOnDate: ثبت قبل از آخرین سند قطعی ممنوع (بند ۵)', () => {
    const sanads = [s(1, '1405-09-20', 'final'), s(2, '1405-09-25', 'draft')];
    // بازه مرتب‌شده تا آخرین سند «قطعی» است (پیش‌نویس‌ها شمرده نمی‌شوند)
    expect(R.canCreateSanadOnDate(sanads, '1405-09-19')).toBe(false);
    expect(R.canCreateSanadOnDate(sanads, '1405-09-22')).toBe(true);
    expect(R.canCreateSanadOnDate([], '1405-01-01')).toBe(true);
  });

  it('sortSanads: پیش‌نویس‌ها در شماره‌های آزاد قطعی می‌شوند؛ قطعی‌ها ثابت', () => {
    const sanads = [s(1, '1405-09-20', 'final'), s(3, '1405-09-19', 'draft'), s(2, '1405-09-21', 'final')];
    const res = R.sortSanads(sanads, { untilDate: '1405-09-20' });
    expect(res.count).toBe(1);
    const draft = res.sanads.find(x => x.id === 's3')!;
    expect(draft.status).toBe('final');
    // شماره‌های اشغال کتاب {۱،۲} — اولین شمارهٔ آزاد = ۳
    expect(draft.no).toBe(3);
    expect(res.sanads.find(x => x.id === 's1')!.no).toBe(1);
    expect(res.sanads.find(x => x.id === 's2')!.no).toBe(2);
  });

  it('ensureAatf: اسناد بی‌عطف بر اساس (تاریخ، شماره) عطف می‌گیرند', () => {
    const a = { id: 'a', no: 2, date: '1405-09-21', desc: '', rows: [], status: 'final', auto: false, ref: '' } as any;
    const b = { id: 'b', no: 1, date: '1405-09-20', desc: '', rows: [], status: 'final', auto: false, ref: '' } as any;
    const out = R.ensureAatf([a, b]);
    const byId = new Map(out.map(x => [x.id, x.aatf]));
    expect(byId.get('b')).toBe(1);
    expect(byId.get('a')).toBe(2);
  });

  it('sanadFromDraft: پیش‌نویس، ردیف‌های صفر حذف، عطف اختیاری', () => {
    const s = R.sanadFromDraft(5, '1405-09-20', 'تست', [
      { accountId: '110201', desc: 'bed', bed: 100, bes: 0 },
      { accountId: '310201', desc: 'bes', bed: 0, bes: 100 },
      { accountId: 'x', desc: 'zero', bed: 0, bes: 0 },
    ], true, 'مرجع', { aatf: 7 });
    expect(s.status).toBe('draft');
    expect(s.rows.length).toBe(2);
    expect(s.aatf).toBe(7);
    expect(s.auto).toBe(true);
  });

  it('netProfit = درآمد − هزینه فقط از اسناد قطعی/قفل', () => {
    const accounts = [
      { id: '410101', code: '410101', title: 'فروش', group: 'income', kind: 'creditor', isLeaf: true },
      { id: '510201', code: '510201', title: 'COGS', group: 'expense', kind: 'debtor', isLeaf: true },
    ] as any[];
    const final = { id: 'f', no: 1, date: '1405-09-20', desc: '', rows: [
      { id: 'r1', accountId: '410101', desc: '', bed: 0, bes: 1_000_000 },
      { id: 'r2', accountId: '510201', desc: '', bed: 400_000, bes: 0 },
    ], status: 'final', auto: false, ref: '', aatf: 1 } as any;
    const draft = { ...final, id: 'd', no: 2, status: 'draft', rows: [{ id: 'r3', accountId: '510201', desc: '', bed: 999_999, bes: 0 }] };
    expect(R.netProfit([final, draft], accounts)).toBe(600_000);
  });
});

describe('چک، صیاد و دسته‌چک', () => {
  it('اعتبارسنجی شناسه صیادی ۱۶ رقمی (فارسی و لاتین)', () => {
    expect(R.validSayadId('AP270099900000010008')).toBe(false); // ۱۹ نویسه
    expect(R.validSayadId('2700999000000100')).toBe(true);
    expect(R.validSayadId('۲۷۰۰۹۹۹۰۰۰۰۰۰۱۰۰')).toBe(true);
    expect(R.validSayadId('27009990000001')).toBe(false);
  });

  it('اثر مالی وضعیت صیادی برای چک دریافتی/پرداختی', () => {
    expect(R.sayadFinancialEffect('incoming', 'collected')?.action).toBe('collect');
    expect(R.sayadFinancialEffect('incoming', 'transferred')?.action).toBe('transfer');
    expect(R.sayadFinancialEffect('incoming', 'registered')).toBe(null);
    expect(R.sayadFinancialEffect('outgoing', 'collected')?.action).toBe('collect');
    expect(R.sayadFinancialEffect('outgoing', 'bounced')?.action).toBe('bounce');
    expect(R.sayadFinancialEffect('outgoing', 'returned')?.action).toBe('cancel');
  });

  it('دسته‌چک: تعداد برگ، ساخت برگ‌ها، مصرف و خلاصه وضعیت', () => {
    expect(R.checkbookLeafCount('0000001', '0000025')).toBe(25);
    const leaves = R.makeCheckbookLeaves('0001', '0003');
    expect(leaves.length).toBe(3);
    const cbs = R.markLeafUsed([{ id: 'cb', no: 1, fromNo: '0001', toNo: '0003', bank: '', accountId: '', status: 'open', desc: '', leaves } as any], '0002');
    const sm = R.leafSummary(cbs[0]);
    expect(sm.used).toBe(1);
    expect(sm.unused).toBe(2);
    expect(sm.void).toBe(0);
  });

  it('چرخه چک دریافتی: وصول و برگشت متوازن', () => {
    const am = { cash: '1101', bank: '1102', petty: '1103', ar: '1104', ap: '2101', sales: '4101', purchases: '5101', vatIn: '2103', vatOut: '2104', checksIn: '1105', checksOut: '2102', inventory: '1201', salaryExp: '5201', insEmpExp: '5202', adminExp: '5203', salaryTaxPay: '2105', insPayable: '2106', cogs: '5102', guarRecv: '8101', guarIssued: '8102', guarCounter: '8103', wasteExp: '5204', carriageExp: '5205', ovhAbsorbed: '5103', transIn: '8105', transOut: '8104', convertDiff: '5206', otherDedPay: '2107' } as any;
    const c = { id: 'c1', no: 1, checkNo: '555', date: '', dueDate: '', kind: 'incoming', bank: '', amount: 7_000_000, partnerId: '', desc: '', status: 'flow' } as any;
    expect(sum(R.sanadRowsCheck(c, 'collect', am)).bed).toBe(sum(R.sanadRowsCheck(c, 'collect', am)).bes);
    expect(sum(R.sanadRowsCheck(c, 'bounce', am)).bed).toBe(sum(R.sanadRowsCheck(c, 'bounce', am)).bes);
    // outgoing issue → بستانکار ۲۱۰۲
    const out = R.sanadRowsCheck({ ...c, kind: 'outgoing' } as any, 'issue', am);
    expect(out.find(r => r.bes)!.accountId).toBe('2102');
  });
});

describe('تقویم و قالب فارسی', () => {
  it('تبدیل شمسی↔میلادی رفت‌وبرگشتی', () => {
    const g = J.jToG(1405, 9, 26);
    const back = J.gToJ(g);
    expect(back).toEqual({ jy: 1405, jm: 9, jd: 26 });
  });

  it('طول ماه: اسفند ۱۴۰۵ (غیر کبیسه) = ۲۹ روز', () => {
    expect(J.monthLength(1405, 12)).toBe(29);
    expect(J.monthLength(1405, 7)).toBe(30); // مهر همیشه ۳۰
    expect(J.monthLength(1403, 12)).toBe(30); // ۱۴۰۳ کبیسه
  });

  it('parseJ تاریخ نامعتبر را رد می‌کند', () => {
    expect(J.parseJ('1405-13-01')).toBe(null);
    expect(J.parseJ('1405-09-31')).toBe(null); // آذر ۳۰ روزه
    expect(J.parseJ('1405-09-30')).toEqual({ jy: 1405, jm: 9, jd: 30 });
  });

  it('cmpDate و fmtJ', () => {
    expect(J.cmpDate('1405-09-20', '1405-09-21')).toBeLessThan(0);
    expect(J.fmtJ(1405, 9, 26)).toBe('1405/09/26');
  });

  it('longDate شامل نام ماه است', () => {
    expect(J.longDate({ jy: 1405, jm: 9, jd: 26 })).toContain('آذر');
  });

  it('faNum/parseFaNum/faMoney/faPct رفت‌وبرگشتی', () => {
    expect(F.faNum(1234567)).toBe('۱,۲۳۴,۵۶۷');
    expect(F.parseFaNum(F.faNum(830))).toBe(830);
    expect(F.faPct(10)).toContain('۱۰');
  });
});

describe('موج ۲ — زیرساخت dataStamp / partialize / پشتیبان (DEC-15 و DEC-10)', () => {
  it('نسخه برنامه و هم‌نسخگی package.json', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+(-[\w.]+)?$/); // سیمانتک بودن نسخه — RC/پیش‌انتشار مجاز (مأموریت v7.5.0 فاز ۸)
    expect(packageVersionMatchesApp()).toBe(true); // هم‌نسخگی با package.json پویا است
  });

  it('makeDataStamp مهر کامل می‌سازد', () => {
    const st = makeDataStamp('inst-1', '2026-01-01T00:00:00.000Z');
    expect(st.appVersion).toBe(APP_VERSION);
    expect(st.schemaVersion).toBe(7);
    expect(st.instanceId).toBe('inst-1');
    expect(st.savedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('semverGreater', () => {
    expect(semverGreater('6.3.0', '6.2.0')).toBe(true);
    expect(semverGreater('6.2.1', '6.2.0')).toBe(true);
    expect(semverGreater('6.2.0', '6.2.0')).toBe(false);
    expect(semverGreater('6.1.0', '6.2.0')).toBe(false);
    expect(semverGreater('7.0.0', '6.99.99')).toBe(true);
  });

  it('decideStampConflict: داده بی‌مهر → none (سازگاری)', () => {
    expect(decideStampConflict(null, makeDataStamp('i1'))).toBe('none');
    expect(decideStampConflict(undefined, makeDataStamp('i1'))).toBe('none');
    expect(decideStampConflict({} as any, makeDataStamp('i1'))).toBe('none');
  });

  it('decideStampConflict: نوشتن نمونهٔ دیگر (savedAt متفاوت) → external-write', () => {
    const lastKnown = makeDataStamp('inst-A', '2026-01-01T10:00:00.000Z');
    const stored = makeDataStamp('inst-B', '2026-01-01T11:00:00.000Z');
    expect(decideStampConflict(stored, lastKnown)).toBe('external-write');
  });

  it('decideStampConflict: همان نوشتهٔ خود ما → none', () => {
    const own = makeDataStamp('inst-A', '2026-01-01T10:00:00.000Z');
    expect(decideStampConflict(own, own)).toBe('none');
  });

  it('decideStampConflict: داده از نسخهٔ جدیدتر → newer-version', () => {
    const lastKnown = makeDataStamp('inst-A', '2026-01-01T10:00:00.000Z');
    const stored = { ...makeDataStamp('inst-B', '2026-01-01T10:00:00.000Z'), appVersion: '8.0.0' };
    expect(decideStampConflict(stored, lastKnown)).toBe('newer-version');
    // نسخهٔ قدیمی‌تر نمونهٔ دیگر → فقط external-write (نه newer)
    const older = { ...makeDataStamp('inst-B', '2026-01-01T11:00:00.000Z'), appVersion: '6.1.0' };
    expect(decideStampConflict(older, lastKnown)).toBe('external-write');
  });

  it('extractStamp از JSON خام و مقاوم به داده خراب', () => {
    const st = makeDataStamp('i1');
    expect(extractStamp(JSON.stringify({ data: {}, dataStamp: st }))?.instanceId).toBe('i1');
    expect(extractStamp('not-json')).toBe(null);
    expect(extractStamp(null)).toBe(null);
    expect(extractStamp(JSON.stringify({ data: {} }))).toBe(null);
  });

  it('persistPartialize: فقط settings/data می‌ماند؛ وضعیت UI حذف می‌شود (DEC-15)', () => {
    const state = {
      ready: true, locked: false, dataLost: false, storageError: false, stampVerdict: 'none',
      settings: { theme: 'dark' }, data: { accounts: [1] }, windows: [{ id: 'w1' }], zTop: 42,
      activeWinId: 'w1', single: { module: 'x' }, toast: { msg: 'hi' },
    };
    const out = persistPartialize(state as any);
    expect(Object.keys(out).sort()).toEqual(['data', 'settings']);
    expect((out as any).settings.theme).toBe('dark');
    expect((out as any).data.accounts).toEqual([1]);
    // و کلیدهای UI در فهرست حذفِ migrate هستند
    for (const k of ['windows', 'zTop', 'activeWinId', 'single', 'toast', 'locked', 'dataLost', 'ready']) {
      expect(PERSIST_UI_KEYS).toContain(k as any);
    }
  });

  it('buildBackupPayload: بدون راز + مهر نسخه + پرچم خودکار', () => {
    const data = {
      sanads: [1, 2], wooCfg: { url: 'u', key: 'SECRET-KEY', secret: 'SECRET-SEC', enabled: true, lastSync: '' },
      smsCfg: { provider: 'sim', apiKey: 'SECRET-API', sender: '', origin: '' },
    };
    const { json, payload } = buildBackupPayload({ theme: 'dark' }, data as any, '2026-01-01T00:00:00.000Z');
    expect(json).not.toContain('SECRET-KEY');
    expect(json).not.toContain('SECRET-SEC');
    expect(json).not.toContain('SECRET-API');
    expect((payload as any).appVersion).toBe(APP_VERSION);
    expect((payload as any).schemaVersion).toBe(7);
    expect((payload as any).exportedAt).toBe('2026-01-01T00:00:00.000Z');
    expect((payload as any).autoBackup).toBe(true);
    expect(JSON.parse(json).data.sanads).toEqual([1, 2]);
  });
});

describe('موج ۲ — گارد سقف حجم ۸۰٪ (DEC-10 — T-R50-3)', () => {
  it('capWarn: زیر ۸۰٪ خاموش، بالای ۸۰٪ هشدار صریح', () => {
    const QUOTA = 5 * 1024 * 1024;
    expect(R.capWarn(QUOTA * 0.5).warn).toBe(false);
    expect(R.capWarn(QUOTA * 0.79).warn).toBe(false);
    expect(R.capWarn(QUOTA * 0.81).warn).toBe(true);
    expect(R.capWarn(QUOTA).warn).toBe(true);
    expect(R.capWarn(0).warn).toBe(false);
    expect(R.STORAGE_WARN_SHARE).toBe(0.8);
  });
});

describe('ابزار و سرفصل‌ها', () => {
  it('findAccByCode: نگاشت کل به اولین تفصیلی', () => {
    const accounts = seedAccounts();
    expect(R.findAccByCode(accounts, '1102')).not.toBe('');
    expect(R.findAccByCode(accounts, '9999')).toBe('');
  });

  it('seedAccounts: کدینگ استاندارد با گروه ۸ انتظامی و ۲۱۰۷', () => {
    const accs = seedAccounts();
    const codes = accs.map(a => a.code);
    for (const c of ['1', '2', '3', '4', '5', '8', '81', '2107', '1106', '8104', '8105', '5206']) {
      expect(codes).toContain(c);
    }
    expect(accs.every(a => a.isLeaf === (a.level >= 4))).toBe(true);
  });

  it('uid یکتا در حجم', () => {
    const set = new Set(Array.from({ length: 500 }, () => R.uid()));
    expect(set.size).toBe(500);
  });

  it('toRial تبدیل ارز با گردکردن', () => {
    expect(R.toRial(100, 61_354.7)).toBe(6_135_470);
  });

  it('پرداختنی سند چک پرداختی: وصول از بانک متوازن', () => {
    const am = { cash: '1101', bank: '1102', petty: '1103', ar: '1104', ap: '2101', sales: '4101', purchases: '5101', vatIn: '2103', vatOut: '2104', checksIn: '1105', checksOut: '2102', inventory: '1201', salaryExp: '5201', insEmpExp: '5202', adminExp: '5203', salaryTaxPay: '2105', insPayable: '2106', cogs: '5102', guarRecv: '8101', guarIssued: '8102', guarCounter: '8103', wasteExp: '5204', carriageExp: '5205', ovhAbsorbed: '5103', transIn: '8105', transOut: '8104', convertDiff: '5206', otherDedPay: '2107' } as any;
    const c = { id: 'c2', no: 1, checkNo: '777', date: '', dueDate: '', kind: 'outgoing', bank: '', amount: 3_000_000, partnerId: '', desc: '', status: 'flow' } as any;
    const rows = R.sanadRowsCheck(c, 'collect', am);
    const t = sum(rows);
    expect(t.bed).toBe(t.bes);
    expect(rows[0].accountId).toBe('2102');
  });
});

describe('موج ۳ — چاپ، واحد پول و بازه گزارش (DEC-16/DEC-17)', () => {
  it('amountForCurrency: تومان = ریال ÷۱۰ با گردکردن؛ ریال بدون تغییر (رفع T-R48-1)', () => {
    expect(amountForCurrency(4_620_000, 'ریال')).toBe(4_620_000);
    expect(amountForCurrency(4_620_000, undefined)).toBe(4_620_000);
    expect(amountForCurrency(4_620_000, 'تومان')).toBe(462_000);
    expect(amountForCurrency(12_345, 'تومان')).toBe(1_235);
    expect(amountForCurrency(0, 'تومان')).toBe(0);
  });

  it('بازه گزارش (پایه DateRangeInput/RangeBar): مرزهای از/تا شمول (T-R16-3)', () => {
    // منطق passRange: fromDate <= date <= toDate با cmpDate
    const inRange = (date: string, from: string, to: string) =>
      (!from || J.cmpDate(date, from) >= 0) && (!to || J.cmpDate(date, to) <= 0);
    expect(inRange('1405-09-20', '1405-09-20', '1405-12-29')).toBe(true);
    expect(inRange('1405-09-20', '1405-09-21', '1405-12-29')).toBe(false);
    expect(inRange('1405-12-29', '1405-01-01', '1405-12-29')).toBe(true);
    expect(inRange('1405-12-30', '1405-01-01', '1405-12-29')).toBe(false);
    expect(inRange('1405-06-01', '', '')).toBe(true); // بازه خالی = همه
    // اسفند ۱۴۰۵ = ۲۹ روز — ۱۲/۳۰ نامعتبر است و از فیلتر رد نمی‌شود بلکه parse رد می‌کند
    expect(J.monthLength(1405, 12)).toBe(29);
  });

  it('میان‌بر تقویم بازه: ساخت بازه «این ماه/ماه قبل» منطقاً از monthLength درست است (T-R16-3)', () => {
    // الگوی DateRangeInput: از = روز ۱ ماه، تا = monthLength(سال، ماه)
    const from = J.fmtJ(1405, 9, 1);
    const to = J.fmtJ(1405, 9, J.monthLength(1405, 9));
    expect(from).toBe('1405/09/01');
    expect(to).toBe('1405/09/30');
    expect(inRangeCheck('1405/09/15', from, to)).toBe(true);
    expect(inRangeCheck('1405/10/01', from, to)).toBe(false);
  });
});

function inRangeCheck(date: string, from: string, to: string): boolean {
  const norm = (s: string) => s.replaceAll('-', '/');
  return J.cmpDate(norm(date), norm(from)) >= 0 && J.cmpDate(norm(date), norm(to)) <= 0;
}

describe('موج ۴ — audit trail، COGS برگشتی، POS، صورت‌های مالی (DEC-18..21)', () => {
  it('logAudit: الحاق با id/زمان + سقف ۲۰۰۰ (DEC-18 — T-R21-01)', () => {
    let log = R.logAudit(undefined, { action: 'create', entity: 'سند', entityId: 's1', userId: 'u1' }, '2026-01-01T00:00:00.000Z');
    expect(log.length).toBe(1);
    expect(log[0].action).toBe('create');
    expect(log[0].at).toBe('2026-01-01T00:00:00.000Z');
    expect(log[0].id).toBeTruthy();
    for (let i = 0; i < 2100; i++) log = R.logAudit(log, { action: 'edit', entity: 'x', entityId: String(i), userId: 'u1' });
    expect(log.length).toBe(2000);
    expect(log[log.length - 1].entityId).toBe('2099'); // آخرین باقی مانده
  });

  it('sanadRowsCogsReturn: برگشت از فروش = کسر بهاء جفت متوازن (DEC-19 — T-R24-02)', () => {
    const invx = inv('sr1', 'sellReturn', [row('i1', 2, 1_000_000)]) as any;
    const rows = R.sanadRowsCogsReturn(invx, mkData().items, { cogs: '5102', inventory: '1201' }, () => 600_000);
    const tt = sum(rows);
    expect(tt.bed).toBe(tt.bes);
    expect(tt.bed).toBe(1_200_000); // ۲ واحد × ۶۰۰٬۰۰۰ میانگین
    expect(rows[0].accountId).toBe('1201');
    expect(rows[1].accountId).toBe('5102');
  });

  it('sanadRowsPosSettle: واریز خالص + کارمزد = تسویه واسط (DEC-19 — T-R36-3)', () => {
    const rows = R.sanadRowsPosSettle({ amount: 1_000_000, fee: 20_000, posAcc: '8106', bankAcc: '1102', feeAcc: '5207' });
    const tt = sum(rows);
    expect(tt.bed).toBe(tt.bes);
    expect(tt.bed).toBe(1_000_000);
    expect(rows[0].bed).toBe(980_000); // خالص بانک
    expect(rows[1].bed).toBe(20_000);  // کارمزد
    expect(rows[2].bes).toBe(1_000_000);
  });

  it('balanceSheet: متوازن و مستقل از کدینگ؛ سود دوره در سرمایه (DEC-21 — T-R26-01/04)', () => {
    const accounts = [
      { id: 'bank', code: '110201', title: 'بانک', level: 3, group: 'asset', kind: 'debtor' },
      { id: 'inv', code: '120101', title: 'موجودی', level: 3, group: 'asset', kind: 'debtor' },
      { id: 'cap', code: '310201', title: 'سرمایه', level: 3, group: 'equity', kind: 'creditor' },
      { id: 'sales', code: '410101', title: 'فروش', level: 3, group: 'income', kind: 'creditor' },
      { id: 'cogs', code: '510201', title: 'بهای فروش', level: 3, group: 'expense', kind: 'debtor' },
      { id: 'vat', code: '210401', title: 'مالیات فروش', level: 3, group: 'liability', kind: 'creditor' },
      { id: 'memo', code: '810501', title: 'انتظامی', level: 3, group: 'memo', kind: 'both' },
    ] as any[];
    const mkS = (no: number, date: string, rows: any[][]) => ({
      id: 's' + no, no, date, desc: '', status: 'locked', auto: false, ref: '', aatf: no,
      rows: rows.map((r, i) => ({ id: 'r' + no + i, accountId: r[0], desc: '', bed: r[1] || 0, bes: r[2] || 0 })),
    }) as any;
    const sanads = [
      mkS(1, '1405-07-01', [['bank', 5_000_000_000], ['cap', 0, 5_000_000_000]]),
      mkS(2, '1405-08-01', [['bank', 4_620_000], ['sales', 0, 4_200_000], ['vat', 0, 420_000]]),
      mkS(3, '1405-09-01', [['cogs', 1_800_000], ['inv', 0, 1_800_000]]),
      mkS(4, '1405-10-01', [['sales', 100_000], ['bank', 0, 100_000]]), // بعد از untilDate
    ];
    const bs = R.balanceSheet(sanads, accounts, '1405-09-30');
    expect(bs.balanced).toBe(true);
    expect(bs.totalAssets).toBe(5_000_000_000 + 4_620_000 - 1_800_000);
    expect(bs.liabilities.reduce((t, r) => t + r.amount, 0)).toBe(420_000);
    expect(bs.netIncome).toBe(4_200_000 - 1_800_000); // 2,400,000
    /* توجه: سطر «سود دوره» داخل equity هست — جمع بدهی+سرمایه (با سود) باید برابر دارایی‌ها باشد */
    const sumEq = bs.liabilities.reduce((t, r) => t + r.amount, 0) + bs.equity.reduce((t, r) => t + r.amount, 0);
    expect(sumEq).toBe(bs.totalAssets);
    // حساب انتظامی در صورت مالی نیست
    expect([...bs.assets, ...bs.liabilities].some(r => r.title === 'انتظامی')).toBe(false);
  });

  it('incomeStatement: دوره‌ای با مرز از/تا و سود خالص (DEC-21 — T-R26-04)', () => {
    const accounts = [
      { id: 'sales', code: '410101', title: 'فروش', level: 3, group: 'income', kind: 'creditor' },
      { id: 'cogs', code: '510201', title: 'بهای فروش', level: 3, group: 'expense', kind: 'debtor' },
    ] as any[];
    const mkS = (no: number, date: string, rows: any[][]) => ({
      id: 's' + no, no, date, desc: '', status: 'final', auto: false, ref: '', aatf: no,
      rows: rows.map((r, i) => ({ id: 'r' + no + i, accountId: r[0], desc: '', bed: r[1] || 0, bes: r[2] || 0 })),
    }) as any;
    const sanads = [
      mkS(1, '1405-07-01', [['sales', 0, 4_200_000], ['1104', 4_200_000]]),
      mkS(2, '1405-08-01', [['cogs', 1_800_000], ['1201', 0, 1_800_000]]),
      mkS(3, '1405-11-01', [['sales', 0, 999_000], ['1104', 999_000]]),
    ];
    const pl = R.incomeStatement(sanads, accounts, '1405-06-01', '1405-10-29');
    expect(pl.totalRevenues).toBe(4_200_000);
    expect(pl.totalExpenses).toBe(1_800_000);
    expect(pl.net).toBe(2_400_000);
    expect(R.incomeStatement(sanads, accounts).net).toBe(2_400_000 + 999_000);
  });

  it('overheadVariance: جذب‌شده ۵۱۰۳ در برابر واقعی ۵۲xx (DEC-20 — T-R24-05)', () => {
    const accounts = [
      { id: 'ovh', code: '510301', title: 'سربار جذب‌شده', level: 4, group: 'expense', kind: 'creditor' },
      { id: 'sal', code: '520101', title: 'حقوق', level: 4, group: 'expense', kind: 'debtor' },
      { id: 'conv', code: '520601', title: 'اختلاف تبدیل', level: 4, group: 'expense', kind: 'debtor' },
    ] as any[];
    const mkS = (rows: any[][]) => ({
      id: 'x', no: 1, date: '1405-09-01', desc: '', status: 'locked', auto: false, ref: '', aatf: 1,
      rows: rows.map((r, i) => ({ id: 'r' + i, accountId: r[0], desc: '', bed: r[1] || 0, bes: r[2] || 0 })),
    }) as any;
    const v = R.overheadVariance([mkS([['ovh', 0, 500], ['1201', 500]]), mkS([['sal', 800], ['1102', 0, 800]]), mkS([['conv', 100], ['1102', 0, 100]])], accounts);
    expect(v.absorbed).toBe(500);
    expect(v.actual).toBe(800); // اختلاف تبدیل ۵۲۰۶ سربار واقعی نیست
    expect(v.variance).toBe(-300);
  });

  it('sanadRowsCloseYear با مرز دوره: فقط تا untilDate بسته می‌شود (رفع T-R26-03)', () => {
    const accounts = [
      { id: 'sales', code: '410101', title: 'فروش', level: 3, group: 'income', kind: 'creditor' },
      { id: 'cap', code: '310201', title: 'سود انباشته', level: 3, group: 'equity', kind: 'creditor' },
    ] as any[];
    const mkS = (no: number, date: string, rows: any[][]) => ({
      id: 's' + no, no, date, desc: '', status: 'locked', auto: false, ref: '', aatf: no,
      rows: rows.map((r, i) => ({ id: 'r' + no + i, accountId: r[0], desc: '', bed: r[1] || 0, bes: r[2] || 0 })),
    }) as any;
    const sanads = [mkS(1, '1405-06-01', [['sales', 0, 1_000_000], ['1104', 1_000_000]]), mkS(2, '1405-11-01', [['sales', 0, 500_000], ['1104', 500_000]])];
    const rows = R.sanadRowsCloseYear(sanads, accounts, 'cap', '1405-06-29');
    expect(sum(rows).bes).toBe(1_000_000); // فقط سند قبل از مرز
    const all = R.sanadRowsCloseYear(sanads, accounts, 'cap');
    expect(sum(all).bes).toBe(1_500_000);
  });

  it('sanadRowsProduction با مرکز هزینه: float1Id روی همه سطرها (DEC-20 — T-R25-01)', () => {
    const am = { cash: '1101', bank: '1102', petty: '1103', ar: '1104', ap: '2101', sales: '4101', purchases: '5101', vatIn: '2103', vatOut: '2104', checksIn: '1105', checksOut: '2102', inventory: '1201', salaryExp: '5201', insEmpExp: '5202', adminExp: '5203', salaryTaxPay: '2105', insPayable: '2106', cogs: '5102', guarRecv: '8101', guarIssued: '8102', guarCounter: '8103', wasteExp: '5204', carriageExp: '5205', ovhAbsorbed: '5103', transIn: '8105', transOut: '8104', convertDiff: '5206', otherDedPay: '2107', posTransit: '8106', posFee: '5207' } as any;
    const prod = { id: 'p1', no: 1, date: '1405-09-20', productItemId: 'i1', qty: 2, overheadPct: 10, unitCost: 1_100_000, desc: '', costCenterId: 'cc-1' } as any;
    const rows = R.sanadRowsProduction(prod, am, [{ itemId: 'm1', qty: 2, unitCost: 1_000_000, desc: 'مصرف' }]);
    expect(rows.every(r => r.float1Id === 'cc-1')).toBe(true);
    const tt = sum(rows);
    expect(tt.bed).toBe(tt.bes);
  });

  it('seedAccounts: حساب واسط POS ۸۱۰۶ و کارمزد ۵۲۰۷ موجود است (DEC-19)', () => {
    const accs = seedAccounts();
    const codes = accs.map(a => a.code);
    expect(codes).toContain('8106');
    expect(codes).toContain('810601');
    expect(codes).toContain('5207');
    expect(codes).toContain('520701');
    expect(R.findAccByCode(accs, '8106')).not.toBe('');
    expect(R.findAccByCode(accs, '5207')).not.toBe('');
  });
})

describe('موج ۵ — گزارش‌های مالیاتی و لایه HR (DEC-22/DEC-33)', () => {
  it('taxPenalty با استناد قانونی: ماده ۱۹۲ (۴۰٪/۳۰٪)، ماده ۱۵۷ (۲.۵٪ در ماه)، ارزش افزوده (۱۰٪+۱٪/ماه تا ۱۵) (رفع T-R31-3)', () => {
    expect(R.taxPenalty('file-legal', 1_000_000, 0)).toBe(400_000);
    expect(R.taxPenalty('file-real', 1_000_000, 0)).toBe(300_000);
    expect(R.taxPenalty('vat-file', 1_000_000, 3)).toBe(130_000);   // 10% + 3%
    expect(R.taxPenalty('vat-file', 1_000_000, 20)).toBe(250_000);  // سقف ۱۵ ماه
    expect(R.taxPenalty('late-pay', 1_000_000, 6)).toBe(150_000);   // 6×2.5%
    expect(R.taxPenalty('late-pay', 1_000_000, 24)).toBe(300_000);  // سقف ۱۲ ماه
    expect(R.taxPenalty('late-pay', 0, 5)).toBe(0);
  });

  it('art104Tax: ۳٪ حقوقی / ۱۰٪ حقیقی (رفع بحرانی T-R30-1)', () => {
    expect(R.art104Tax(1_000_000, 'legal')).toBe(30_000);
    expect(R.art104Tax(1_000_000, 'real')).toBe(100_000);
  });

  it('taxChecklist: همیشه کامل — عملکرد/ارزش افزوده/حقوق/بیمه/ماده ۱۰۴ بدون شرط تیر (رفع T-R27-1/T-R31-1)', () => {
    const cl1 = R.taxChecklist(1405, 1, 15); // فروردین — خارج از تیر
    const kinds1 = new Set(cl1.map(i => i.kind));
    expect(kinds1.has('operational')).toBe(true);
    expect(cl1.find(i => i.id === 'op')!.label).toContain('1404');
    const cl2 = R.taxChecklist(1405, 7, 1); // مهر — پس از تیر
    const op2 = cl2.find(i => i.id === 'op')!;
    expect(op2.label).toContain('1404');
    expect(op2.note).toContain('۱۹۲'); // برچسب جریمه
    // همه اقلام دارای مهلت معتبر
    for (const it of [...cl1, ...cl2]) expect(it.due).toMatch(/^140[56]\//);
  });

  it('autoReminders: یادآور عملکرد در همه ماه‌ها + کارپوشه مودیان (رفع T-R31-1/T-R31-2)', () => {
    const base = { checks: [], proformas: [], payrolls: [], moadian: [{ id: 'm1', no: 5, invoiceId: 'x', kind: 'first', subject: 'main', date: '', status: 'sent' }] as any };
    const t1 = { jy: 1405, jm: 2, jd: 10 } as any; // اردیبهشت — قبلاً یادآور عملکرد غایب بود
    const rem1 = R.autoReminders(base, t1);
    expect(rem1.some(r => r.id.startsWith('dz-'))).toBe(true);
    expect(rem1.some(r => r.refModule === 'moadian')).toBe(true);
    const t2 = { jy: 1405, jm: 4, jd: 1 } as any;
    expect(R.autoReminders(base, t2).some(r => r.id.startsWith('dz-'))).toBe(true);
    const noMoadian = R.autoReminders({ checks: [], proformas: [], payrolls: [] }, t1);
    expect(noMoadian.some(r => r.refModule === 'moadian')).toBe(false);
  });

  it('endOfServiceSettlement: سنوات ماده ۲۴ + عیدی مصوبه ۱۴۰۵ + مرخصی ماده ۶۶ (رفع T-R35-002)', () => {
    const r = R.endOfServiceSettlement({ monthlyWage: 166_255_500, daysOfService: 365, unusedLeaveDays: 10 });
    expect(r.seniat).toBe(166_255_500);       // یک سال خدمت = یک ماه حقوق
    expect(r.eydi).toBe(Math.round(166_667 * 2)); // یک سال × ۲×پایه روزانه
    expect(r.leavePay).toBe(Math.round(166_255_500 / 30 * 10));
    expect(r.total).toBe(r.seniat + r.eydi + r.leavePay);
    const half = R.endOfServiceSettlement({ monthlyWage: 100_000_000, daysOfService: 183, unusedLeaveDays: 0 });
    expect(half.seniat).toBe(Math.round(100_000_000 * 183 / 365));
  });

  it('insuranceListCsv: ستون‌های استاندارد شناسایی (رفع T-R35-005)', () => {
    const line = R.calcPayrollLine(emp(), { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 } as any);
    const run = { id: 'r1', yearMonth: '1405-09', date: '1405-09-26', desc: '', lines: [line] } as any;
    const { headers, rows } = R.insuranceListCsv(run, [emp({ nationalId: '0079123456', insuranceNo: '1234567' }) as any]);
    expect(headers).toContain('کد ملی');
    expect(headers).toContain('شماره بیمه');
    expect(headers).toContain('مزد مشمول بیمه (ریال)');
    expect(rows[0][0]).toBe('علی');
    expect(rows[0][1]).toBe('0079123456');
    expect(rows[0][2]).toBe('1234567');
    expect(rows[0][4]).toBe('1405-09-30'); // تا تاریخ = پایان ماه
    expect(rows[0][5]).toBe(String(line.insBase));
  });
})

describe('موج ۶ — مغایرت‌گیری بانکی، تخصیص فاکتور، خرید (DEC-23/24/25)', () => {
  const reconAccounts = [
    { id: 'bank1', code: '110201', title: 'بانک ملی', level: 4, group: 'asset', kind: 'debtor', isLeaf: true },
    { id: 'ar', code: '110401', title: 'دریافتنی', level: 4, group: 'asset', kind: 'debtor', isLeaf: true },
    { id: 'sales', code: '410101', title: 'فروش', level: 4, group: 'income', kind: 'creditor', isLeaf: true },
  ] as any[];
  const mkLedger = (no: number, date: string, rows: any[][]) => ({
    id: 's' + no, no, date, desc: '', status: 'locked', auto: false, ref: '', aatf: no,
    rows: rows.map((r, i) => ({ id: 'r' + no + '-' + i, accountId: r[0], desc: r[1] || '', bed: r[2] || 0, bes: r[3] || 0 })),
  }) as any;

  it('bankReconcile: تطبیق مبلغ دقیق + طبقه‌بندی سه‌گانه (رفع بحرانی T-R37-1)', () => {
    const sanads = [
      mkLedger(1, '1405-09-01', [['bank1', 'واریز مشتری الف', 10_000_000], ['ar', 0, 10_000_000]]),
      mkLedger(2, '1405-09-05', [['bank1', 'کارمزد', 250_000], ['ar', 0, 250_000]]),
      mkLedger(3, '1405-09-10', [['bank1', 'چک در جریان', 5_000_000], ['ar', 0, 5_000_000]]),
    ];
    const stmt = [
      { id: 'st1', date: '1405-09-01', desc: 'واریز مشتری الف', amount: 10_000_000 },
      { id: 'st2', date: '1405-09-05', desc: 'کارمزد بانک', amount: 250_000 },
      { id: 'st3', date: '1405-09-12', desc: 'برداشت غیرمنتظره', amount: 700_000 },
    ];
    const r = R.bankReconcile(sanads, reconAccounts, 'bank1', stmt, '1405-09-30');
    expect(r.matched).toBe(2);
    expect(r.ledgerOnly).toBe(1);   // چک در جریان — در بانک نیست
    expect(r.stmtOnly).toBe(1);     // برداشت — در دفاتر نیست
    expect(r.bookBalance).toBe(15_250_000); // ۱۰M + ۲۵۰k + ۵M
    expect(r.statementBalance).toBe(10_950_000);
    expect(r.rows.filter(x => x.status === 'ledger-only')[0].desc).toContain('چک در جریان');
    // بازه: تراکنش بعد از uptoDate نادیده
    const r2 = R.bankReconcile(sanads, reconAccounts, 'bank1', [], '1405-09-06');
    expect(r2.bookBalance).toBe(10_250_000);
  });

  it('invoiceAllocationSummary: باز = کل − برگشت − تخصیص (رفع T-R36-3 بخش تخصیص)', () => {
    const d = {
      invoices: [
        inv('s1', 'sell', [row('i1', 2, 1_000_000, { vatable: true, vatRate: 10 })]) as any,
        { ...inv('sr1', 'sellReturn', [row('i1', 1, 1_000_000)]) , refInvoiceId: 's1' } as any,
        inv('s2', 'sell', [row('i1', 1, 500_000)]) as any,
      ],
      partners: [{ id: 'p1', code: 'P1', title: 'خریدار', type: 'customer', phone: '', nationalId: '' } as any],
      treasuries: [
        { id: 't1', type: 'receive', allocations: [{ invoiceId: 's1', amount: 500_000 }] } as any,
        { id: 't2', type: 'receive', allocations: [{ invoiceId: 's1', amount: 300_000 }] } as any,
      ],
    };
    const rows = R.invoiceAllocationSummary(d as any, 'sell');
    const s1 = rows.find(r => r.invoiceId === 's1')!;
    expect(s1.total).toBe(2_200_000 - 1_000_000); // کل − برگشت
    expect(s1.allocated).toBe(800_000);
    expect(s1.open).toBe(1_200_000 - 800_000);
    const s2 = rows.find(r => r.invoiceId === 's2')!;
    expect(s2.open).toBe(500_000);
  });

  it('bestQuote/quoteCompare: کمترین قیمت؛ تساوی = کوتاه‌ترین تحویل (رفع T-R40-2)', () => {
    const q: R.PurchaseRequest = {
      id: 'p', no: 1, date: '', itemId: 'i1', qty: 10,
      quotes: [
        { partnerId: 'a', price: 1_000, leadDays: 5 },
        { partnerId: 'b', price: 900, leadDays: 9 },
        { partnerId: 'c', price: 900, leadDays: 3 },
      ],
      status: 'draft',
    };
    expect(R.bestQuote(q)!.partnerId).toBe('c'); // تساوی ۹۰۰ → تحویل کوتاه‌تر
    const cmp = R.quoteCompare(q);
    expect(cmp[0].best).toBe(true);
    expect(cmp.find(x => x.partnerId === 'b')!.diffFromBest).toBe(0);
    expect(cmp.find(x => x.partnerId === 'a')!.diffFromBest).toBe(100);
    expect(R.bestQuote({ ...q, quotes: [] })).toBe(null);
  });
})

describe('موج ۷ — داشبورد مدیریتی: KPI/هشدار/سرمایه راکد/ABC (DEC-26)', () => {
  const dashAccounts = [
    { id: 'bank1', code: '110201', title: 'بانک', level: 3, group: 'asset', kind: 'debtor', isLeaf: true },
    { id: 'sales', code: '410101', title: 'فروش', level: 3, group: 'income', kind: 'creditor', isLeaf: true },
    { id: 'cogs', code: '510201', title: 'بهای فروش', level: 3, group: 'expense', kind: 'debtor', isLeaf: true },
    { id: 'admin', code: '520301', title: 'اداری', level: 3, group: 'expense', kind: 'debtor', isLeaf: true },
  ] as any[];
  const mkS = (no: number, date: string, rows: any[][], status = 'locked') => ({
    id: 's' + no, no, date, desc: '', status, auto: false, ref: '', aatf: no,
    rows: rows.map((r, i) => ({ id: 'r' + no + '-' + i, accountId: r[0], desc: '', bed: r[1] || 0, bes: r[2] || 0 })),
  }) as any;

  it('profitKpi: مبنای یگانه با incomeStatement — سود کارت = گزارش (رفع T-R41-2)', () => {
    const sanads = [
      mkS(1, '1405-08-01', [['bank1', 4_620_000], ['sales', 0, 4_200_000]]),
      mkS(2, '1405-09-01', [['cogs', 1_800_000], ['bank1', 0, 1_800_000]]),
      mkS(3, '1405-09-15', [['admin', 100_000], ['bank1', 0, 100_000]]),
    ];
    const month = R.profitKpi(sanads, dashAccounts, '1405-09-01', undefined);
    expect(month.net).toBe(-1_900_000); // ماه ۹: COGS ۱.۸M + اداری ۱۰۰k (سند فروش ماه ۸ خارج از بازه)
    const all = R.profitKpi(sanads, dashAccounts);
    expect(all.net).toBe(4_200_000 - 1_800_000 - 100_000);
  });

  it('inventoryValue/dormantItems: bookStock × میانگین؛ راکد = موجودی بدون فروش بازه (رفع T-R41-4/T-R42-2)', () => {
    const d = mkData();
    d.invoices.push(inv('b1', 'buy', [row('i1', 10, 100)]) as any);
    d.invoices.push(inv('s1', 'sell', [row('i1', 2, 120)]) as any); // ۱۴۰۵-۰۹-۲۰
    const v = R.inventoryValue(d);
    expect(v.value).toBe(8 * 100);
    const d1 = R.dormantItems(d, '1405-01-01', '1405-09-19'); // فروش بعد از بازه
    expect(d1.length).toBe(1);
    const d2 = R.dormantItems(d, '1405-01-01', '1405-09-30'); // شامل فروش
    expect(d2.length).toBe(0);
  });

  it('managementAlerts: چک برگشتی/سررسید نزدیک/پیش‌نویس/افت فروش/مودیان — همه از داده واقعی (رفع T-R41-3)', () => {
    const t = { jy: 1405, jm: 9, jd: 15 } as any;
    const data = {
      checks: [
        { id: 'c1', checkNo: '111', amount: 5_000_000, dueDate: '1405/09/25', status: 'flow', kind: 'incoming', bank: 'melli' } as any,
        { id: 'c2', checkNo: '222', amount: 2_000_000, dueDate: '1405/08/01', status: 'bounced', kind: 'outgoing', bank: 'saman' } as any,
      ],
      sanads: [mkS(9, '1405-09-01', [['bank1', 1_000], ['ar', 0, 1_000]], 'draft')],
      invoices: [], // بدون فروش → میانگین صفر → هشدار افت فروش نمی‌دهد (بدون حدس)
      moadian: [{ id: 'm1', no: 3, status: 'sent' } as any],
    };
    const a = R.managementAlerts(data as any, t);
    const kinds = a.map(x => x.kind);
    expect(kinds).toContain('check-bounced');
    expect(kinds).toContain('check-due');
    expect(kinds).toContain('draft-sanads');
    expect(kinds).toContain('moadian');
    expect(kinds).not.toContain('sales-drop'); // میانگین صفر → هشدار بی‌مبنا نمی‌دهیم
    const bounced = a.find(x => x.kind === 'check-bounced')!;
    expect(bounced.detail).toContain('۲,۰۰۰,۰۰۰');
  });

  it('managementAlerts: افت فروش = ماه جاری < ۷۰٪ میانگین ۳ ماه قبل و نیمه‌ماه گذشته (بدون هشدار زودهنگام)', () => {
    const mkSell = (date: string, unitPrice: number) => inv('inv-' + date, 'sell', [row('i1', 1, unitPrice)], { date, status: 'final' }) as any;
    const t = { jy: 1405, jm: 9, jd: 25 } as any; // ۲۵ آذر — نیمه‌ماه گذشته
    const data = {
      checks: [], sanads: [],
      invoices: [
        mkSell('1405-06-05', 3_000_000), mkSell('1405-07-05', 3_000_000), mkSell('1405-08-05', 3_000_000),
        mkSell('1405-09-20', 1_000_000), // کمتر از ۷۰٪ میانگین ۳M
      ],
      moadian: [],
    };
    const a = R.managementAlerts(data as any, t);
    expect(a.some(x => x.kind === 'sales-drop')).toBe(true);
    // زودهنگام: روز ۵ ماه — هنوز هشدار نمی‌دهد حتی با فروش صفر
    const tEarly = { jy: 1405, jm: 9, jd: 5 } as any;
    const aEarly = R.managementAlerts({ ...data, invoices: [mkSell('1405-06-05', 3_000_000), mkSell('1405-07-05', 3_000_000), mkSell('1405-08-05', 3_000_000)] } as any, tEarly);
    expect(aEarly.some(x => x.kind === 'sales-drop')).toBe(false);
  });

  it('abcAnalysis: قطع ۸۰/۹۵٪ (ردیف قطع‌کننده در همان رده) + فاکتور نمایشی شمرده نمی‌شود + پرچم راکد (رفع T-R42-1/2)', () => {
    const d = mkData();
    d.items.push({ id: 'i2', code: 'K2', title: 'شکر', unit: 'کیلو', buyPrice: 50, sellPrice: 60, vatable: false } as any);
    d.items.push({ id: 'i3', code: 'K3', title: 'نمک', unit: 'کیلو', buyPrice: 10, sellPrice: 12, vatable: false } as any);
    d.items.push({ id: 'i4', code: 'K4', title: 'روغن ۲', unit: 'عدد', buyPrice: 30, sellPrice: 40, vatable: false } as any);
    d.invoices.push(inv('b1', 'buy', [row('i1', 100, 100), row('i2', 100, 50), row('i3', 50, 10), row('i4', 100, 30)]) as any);
    d.invoices.push(inv('s1', 'sell', [row('i1', 10, 800), row('i2', 20, 50)]) as any); // 8000 + 1000
    d.invoices.push(inv('s2', 'sell', [row('i4', 25, 40)]) as any); // 1000
    const rows = R.abcAnalysis(d, '1405-01-01', '1405-12-29');
    const byItem = new Map(rows.map(r => [r.itemId, r]));
    expect(byItem.get('i1')!.revenue).toBe(8_000);
    expect(byItem.get('i1')!.cls).toBe('A');   // سهم ۸۰٪ — رده A
    expect(byItem.get('i2')!.cls).toBe('B');   // قطع‌کننده مرز ۸۰ در B می‌ماند
    expect(byItem.get('i4')!.cls).toBe('B');
    expect(byItem.get('i3')!.cls).toBe('C');
    expect(byItem.get('i3')!.dormant).toBe(true); // موجودی ۵۰ و فروش صفر
    expect(byItem.get('i2')!.dormant).toBe(false);
  });
})

describe('موج ۸ — هوشمندسازی: MAD، پیشنهاد خرید، یکتاسازی فازی (DEC-28)', () => {
  it('median: فرد/زوج/خالی', () => {
    expect(R.median([3, 1, 2])).toBe(2);
    expect(R.median([4, 1, 3, 2])).toBe(3); // (2+3)/2... 4,3,2,1 → mid 2 → (s[1]+s[2])/2=(2+3)/2=2.5 → گرد 3؟ 2.5 → Math.round=3
    expect(R.median([])).toBe(0);
  });

  it('buyPriceAnomalies: قیمت گران پرت با robust-z کشف می‌شود (رفع بحرانی T-R44-1)', () => {
    const d = mkData();
    // تاریخچه خرید: ۵ خرید 100 + یک خرید 1,000 (پرت)
    for (let k = 0; k < 5; k++) d.invoices.push(inv('b' + k, 'buy', [row('i1', 10, 100)]) as any);
    d.invoices.push(inv('bX', 'buy', [row('i1', 1, 1_000)]) as any);
    const a = R.buyPriceAnomalies(d, '1405-01-01', '1405-12-29');
    expect(a.length).toBe(1);
    expect(a[0].price).toBe(1_000);
    expect(a[0].medianPrice).toBe(100);
    expect(Math.abs(a[0].robustZ)).toBeGreaterThan(3.5);
    // با داده کم (کمتر از ۴) قضاوت نمی‌کند
    const d2 = mkData();
    d2.invoices.push(inv('b1', 'buy', [row('i1', 1, 1_000)]) as any);
    d2.invoices.push(inv('b2', 'buy', [row('i1', 1, 2_000)]) as any);
    expect(R.buyPriceAnomalies(d2, '1405-01-01', '1405-12-29').length).toBe(0);
  });

  it('purchaseSuggestion: پوشش ۶۰ روز − موجودی، سقف ۹۰ روز، هشدار نقدینگی (رفع T-R42-3)', () => {
    const d = mkData();
    /* تاریخ‌ها نسبت به «امروزِ ماشین» — پنجره مصرف ۳ ماه از todayJ */
    const jBack = (n: number) => {
      const t = J.todayJ();
      const g = J.jToG(t.jy, t.jm, t.jd); g.setDate(g.getDate() - n);
      const j = J.gToJ(g);
      return J.fmtJ(j.jy, j.jm, j.jd);
    };
    d.invoices.push(inv('b1', 'buy', [row('i1', 100, 100)], { date: jBack(85) }) as any);
    d.invoices.push(inv('s1', 'sell', [row('i1', 180, 120)], { date: jBack(5) }) as any); // avgDaily = 180/90 = 2
    d.accounts.push({ id: 'bank1', code: '110201', title: 'بانک', level: 4, group: 'asset', kind: 'debtor', isLeaf: true } as any);
    d.sanads.push({ id: 's9', no: 1, date: jBack(80), desc: '', status: 'locked', auto: false, ref: '', aatf: 1,
      rows: [{ id: 'r1', accountId: 'bank1', desc: '', bed: 1_000_000, bes: 0 }] } as any);
    const s = R.purchaseSuggestion(d, 'i1')!;
    expect(s.avgDaily).toBe(2);
    expect(s.stock).toBe(-80); // ۱۰۰ خرید − ۱۸۰ فروش
    expect(s.cappedForHolding).toBe(true); // هدف ۲۰۰ > سقف ۱۸۰
    expect(s.suggestedQty).toBe(180); // min(200, 180)
    expect(s.estimatedCost).toBe(18_000);
    expect(s.liquidityOk).toBe(true);
    // کالای دوم: موجودی بالا → پیشنهاد صفر
    d.items.push({ id: 'i2', code: 'K2', title: 'شکر', unit: 'کیلو', buyPrice: 10, sellPrice: 12, vatable: false } as any);
    d.invoices.push(inv('b2', 'buy', [row('i2', 1000, 10)], { date: jBack(85) }) as any);
    expect(R.purchaseSuggestion(d, 'i2')!.suggestedQty).toBe(0);
  });

  it('fuzzyPartnerDuplicates: عنوان نرمال‌شده و کد ملی یکسان (رفع T-R44-3)', () => {
    const partners = [
      { id: 'p1', code: 'P1', title: 'شرکت  الف', nationalId: '14005556677' } as any,
      { id: 'p2', code: 'P2', title: 'شرکت‌الف', nationalId: '14005556677' } as any, // نیم‌فاصله — عنوان نرمال یکسان
      { id: 'p3', code: 'P3', title: 'فروشگاه آمار', nationalId: '14009990001' } as any,
      { id: 'p4', code: 'P4', title: 'فروشگاه آمار (شعبه ۲)', nationalId: '' } as any,
      { id: 'p5', code: 'P5', title: 'دیگر', nationalId: '' } as any,
    ];
    const cl = R.fuzzyPartnerDuplicates(partners);
    // p1/p2 هم عنوان نرمال‌شده یکسان دارند و هم کد ملی — یک خوشه با پرچم کد ملی
    expect(cl.length).toBe(1);
    expect(cl[0].partnerIds.sort()).toEqual(['p1', 'p2']);
    expect(cl[0].sameNationalId).toBe(true);
    expect(cl.some(c => c.partnerIds.includes('p5'))).toBe(false);
  });
})

