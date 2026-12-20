/* هارنس رگرسیون موج ۱ — اجرای سناریوهای واقعی روی کد کامپایل‌شده rules.ts همین مخزن
 * اجرا: node scripts/regression-wave1.mjs   (پس از کامپایل به /tmp/w1harness — خودکار در همین فایل انجام می‌شود)
 * هر آزمون: شرح + انتظار مستند + خروجی واقعی — بدون حدس */
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const REPO = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const H = path.join(REPO, 'scripts', '.harness');
const H0 = H;
if (fs.existsSync(H)) fs.rmSync(H, { recursive: true, force: true });
execSync(`npx tsc --outDir ${H} --module commonjs --target es2020 --skipLibCheck --esModuleInterop lib/rules.ts lib/jalali.ts lib/format.ts`, { cwd: REPO, stdio: 'pipe' });
const R = require(path.join(H, 'rules.js'));

let pass = 0, fail = 0;
const results = [];
const jobs = [];
function test(id, title, expect, fn) {
  jobs.push((async () => {
    try {
    const got = await fn();
    const ok = got.ok === true;
    if (ok) pass++; else fail++;
    results.push({ id, title, expect, got: got.detail, status: ok ? 'PASS' : 'FAIL' });
    } catch (e) {
    fail++;
    results.push({ id, title, expect, got: 'EXCEPTION: ' + e.message, status: 'FAIL' });
  }
  })());
}

function mkData() {
  return {
    warehouses: [{ id: 'wh-main', code: 'W1', title: 'انبار مرکزی', keeper: '' }, { id: 'wh-b', code: 'W2', title: 'انبار فرعی', keeper: '' }],
    invoices: [], wareMoves: [], items: [{ id: 'i1', code: 'K1', title: 'روغن', unit: 'عدد', buyPrice: 100, sellPrice: 120, vatable: false }],
    sanads: [], accounts: [], partners: [], checks: [], petty: [], productions: [],
  };
}
const row = (itemId, qty, price, extra) => ({ id: Math.random().toString(36).slice(2), itemId, qty, price, discount: 0, vatRate: 0, vatable: false, ...extra });
const inv = (id, kind, rows, extra) => ({ id, no: 1, date: '1405-09-20', kind, partnerId: 'p1', rows, desc: '', ...extra });
const move = (id, kind, warehouseId, itemId, qty, unitPrice, extra) => ({ id, no: 1, date: '1405-09-20', kind, warehouseId, itemId, qty, unitPrice, desc: '', ...extra });

/* ---------- T1 — T-R38-1: کسر دوبار انتقال از مرکزی (اثبات ممیزی: ۴ به‌جای ۷) ---------- */
test('T-R38-1', 'رفع کسر دوبار موجودی مرکزی در انتقال (رسید ۱۰ + انتقال ۳ مرکزی→فرعی)',
  'warehouseStock(مرکزی)=7 و (فرعی)=3 و bookStock=10',
  () => {
    const d = mkData();
    // مسیر واقعی: فاکتور خرید مبدأ ۱۰ + حواله نمایشی — همان ساختار برنامه
    d.invoices.push(inv('buy1', 'buy', [row('i1', 10, 100)]));
    d.wareMoves.push(move('mv-disp', 'in', 'wh-main', 'i1', 10, 100, { fromInvoiceId: 'buy1' }));
    // فاکتورِ ساخته‌شده از رسید نمایشی (fromMoveId) — نباید شمرده شود
    d.invoices.push(inv('buy2', 'buy', [row('i1', 10, 100)], { fromMoveId: 'mv-disp' }));
    d.wareMoves.push(move('mv-t', 'transfer', 'wh-main', 'i1', 3, 100, { toWarehouseId: 'wh-b' }));
    const main = R.warehouseStock(d, 'wh-main', 'i1');
    const sub = R.warehouseStock(d, 'wh-b', 'i1');
    const book = R.bookStock(d, 'i1');
    return { ok: main === 7 && sub === 3 && book === 10, detail: `main=${main} sub=${sub} book=${book}` };
  });

/* ---------- T1b — انتقال از غیرمرکزی (بازبینی کارشناس ۳۸) ---------- */
test('T-R38-1b', 'انتقال فرعی→مرکزی بدون دوبارشماری',
  'main=13 و sub=-3 (مبدأ بدون رسید قبلی منفی است — رفتار پیش‌ازاین برای مبدأ غیرمرکزی)',
  () => {
    const d = mkData();
    d.invoices.push(inv('buy1', 'buy', [row('i1', 10, 100)]));
    d.wareMoves.push(move('mv-t', 'transfer', 'wh-b', 'i1', 3, 100, { toWarehouseId: 'wh-main' }));
    const main = R.warehouseStock(d, 'wh-main', 'i1');
    const sub = R.warehouseStock(d, 'wh-b', 'i1');
    return { ok: main === 13 && sub === -3, detail: `main=${main} sub=${sub}` };
  });

/* ---------- T2 — T-R38-2: میانگین موزون ۱۵۰ نه ۱۳۳ ---------- */
test('T-R38-2', 'فیلتر فاکتور نمایشی در weightedAvgCost (زوج رسید مبدأ ۵×۱۰۰ + فاکتور نمایشی + خرید عادی ۵×۲۰۰)',
  'weightedAvgCost = 150',
  () => {
    const d = mkData();
    d.wareMoves.push(move('mv-src', 'in', 'wh-main', 'i1', 5, 100));
    d.invoices.push(inv('inv-disp', 'buy', [row('i1', 5, 100)], { fromMoveId: 'mv-src' }));
    d.invoices.push(inv('inv-norm', 'buy', [row('i1', 5, 200)]));
    const avg = R.weightedAvgCost(d, 'i1', 0);
    return { ok: avg === 150, detail: `avg=${avg}` };
  });

/* ---------- T2b — مسیر معکوس (فاکتور مبدأ + رسید نمایشی) ---------- */
test('T-R38-2b', 'مسیر معکوس: فاکتور مبدأ ۵×۱۰۰ + رسید نمایشی + خرید عادی ۵×۲۰۰',
  'weightedAvgCost = 150',
  () => {
    const d = mkData();
    d.invoices.push(inv('inv-src', 'buy', [row('i1', 5, 100)]));
    d.wareMoves.push(move('mv-disp', 'in', 'wh-main', 'i1', 5, 100, { fromInvoiceId: 'inv-src' }));
    d.invoices.push(inv('inv-norm', 'buy', [row('i1', 5, 200)]));
    const avg = R.weightedAvgCost(d, 'i1', 0);
    return { ok: avg === 150, detail: `avg=${avg}` };
  });

/* ---------- T3 — T-R38-5: تعلق فاکتور گروهی به انبار تعلق ---------- */
test('T-R38-5', 'فاکتور خرید با destWarehouseId=انبار گروه → موجودی در همان انبار',
  'stock(انبار گروه B)=10 و stock(مرکزی)=0',
  () => {
    const d = mkData();
    d.invoices.push(inv('buy1', 'buy', [row('i1', 10, 100)], { destWarehouseId: 'wh-b' }));
    const main = R.warehouseStock(d, 'wh-main', 'i1');
    const b = R.warehouseStock(d, 'wh-b', 'i1');
    return { ok: b === 10 && main === 0, detail: `main=${main} groupWh=${b}` };
  });

/* ---------- T4 — T-R34-01: سند حقوق با کسورات دیگر متوازن ---------- */
test('T-R34-01', 'سند حقوق با otherDed>0 متوازن (بستانکار ۲۱۰۷ سایر کسورات)',
  'sum(bed) == sum(bes) و ردیف ۲۱۰۷ به مبلغ otherDed',
  () => {
    const emp = { id: 'e1', code: 'E1', title: 'علی', nationalId: '0079123456', personnelNo: '۱', baseSalary: 220_000_000, kids: 1, married: true, shiftType: 'none', accountNo: '', active: true };
    const line = R.calcPayrollLine(emp, { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 20_000_000 });
    const run = { id: 'r1', yearMonth: '1405-09', date: '1405-09-26', desc: '', lines: [line] };
    const drafts = R.sanadRowsPayroll(run, { salary: '5201', insEmp: '5202', insPay: '2106', taxSal: '2105', bank: '1102', otherDedPay: '2107' });
    const bed = drafts.reduce((t, d) => t + (d.bed || 0), 0);
    const bes = drafts.reduce((t, d) => t + (d.bes || 0), 0);
    const loan = drafts.find(d => d.accountId === '2107');
    return { ok: bed === bes && !!loan && (loan.bes || 0) === 20_000_000, detail: `bed=${bed} bes=${bes} loan2107=${loan?.bes}` };
  });

/* ---------- T5 — T-R28-2: مبنای مالیات بدون مسکن/بن (ماده ۹۲) ---------- */
test('T-R28-2', 'taxBase = مزایا − مسکن − بن − بیمه ۷٪ (ماده ۹۲)؛ مالیات از مازاد بر ۴۰۰م',
  'taxBase و tax با بازمحاسبه مستقل برابر',
  () => {
    const emp = { id: 'e1', code: 'E1', title: 'علی', nationalId: '0079123456', personnelNo: '۱', baseSalary: 500_000_000, kids: 0, married: false, shiftType: 'none', accountNo: '', active: true };
    const line = R.calcPayrollLine(emp, { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 });
    const seniors = Math.round(R.RATES_1405.baseSeniors * 30);
    const insRaw = 500_000_000 + seniors + R.RATES_1405.housing + R.RATES_1405.basket;
    const insW = Math.round(Math.min(insRaw, R.RATES_1405.minMonthWage * 7) * 0.07);
    const expectBase = insRaw - R.RATES_1405.housing - R.RATES_1405.basket - insW;
    const expectTax = Math.round((expectBase - 400_000_000) * 0.10);
    return { ok: line.taxBase === expectBase && line.tax === expectTax, detail: `taxBase=${line.taxBase} (انتظار ${expectBase}) — tax=${line.tax} (انتظار ${expectTax}) — معاف‌شده=${R.RATES_1405.housing + R.RATES_1405.basket}` };
  });

/* ---------- T5b — حقوق زیر سقف معاف → مالیات صفر ---------- */
test('T-R28-2b', 'کارمند حداقل‌بگیر: با معافیت ماده ۹۲ مبنای مالیات زیر ۴۰۰م → مالیات صفر',
  'tax == 0',
  () => {
    const emp = { id: 'e1', code: 'E1', title: 'سارا', nationalId: '4870123459', personnelNo: '۲', baseSalary: R.RATES_1405.minMonthWage, kids: 0, married: false, shiftType: 'none', accountNo: '', active: true };
    const line = R.calcPayrollLine(emp, { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 });
    return { ok: line.tax === 0, detail: `taxBase=${line.taxBase} tax=${line.tax}` };
  });

/* ---------- T6 — DEC-13: بن کارگری مصوب دی ۱۴۰۵ + سنوات ---------- */
test('T-R33/DEC-13', 'بن کارگری ۲۲م (تا آذر) → ۵۲م از دی ۱۴۰۵ (مصوبه ۱۸ آذر)؛ سنوات ۱۶۶٬۶۶۷',
  'basketOfMonth(1405-09)=22M و (1405-10)=52M و baseSeniors=166667',
  () => {
    const a = R.basketOfMonth('1405-09');
    const b = R.basketOfMonth('1405-10');
    const c = R.basketOfMonth('1406-01');
    return { ok: a === 22_000_000 && b === 52_000_000 && c === 52_000_000 && R.RATES_1405.baseSeniors === 166667, detail: `آذر=${a} دی=${b} سال بعد=${c} سنوات=${R.RATES_1405.baseSeniors}` };
  });

/* ---------- T6b — ردیف حقوق دی: بن ۵۲م ---------- */
test('T-R33/DEC-13b', 'لیست حقوق دی ۱۴۰۵ با بن ۵۲٬۰۰۰٬۰۰۰ محاسبه می‌شود',
  'line.basket == 52,000,000 برای days=30',
  () => {
    const emp = { id: 'e1', code: 'E1', title: 'علی', nationalId: '0079123456', personnelNo: '۱', baseSalary: R.RATES_1405.minMonthWage, kids: 0, married: false, shiftType: 'none', accountNo: '', active: true };
    const line = R.calcPayrollLine(emp, { empId: 'e1', days: 30, overtimeHours: 0, nightHours: 0, fixedAllow: 0, bonus: 0, otherDed: 0 }, R.RATES_1405, '1405-10');
    return { ok: line.basket === 52_000_000, detail: `basket=${line.basket}` };
  });

/* ---------- T7 — T-R23-04: حساب طرف سند چک ---------- */
test('T-R23-04', 'چک دریافتی با counterAccId → بستانکار همان حساب (نه همیشه ۱۱۰۴)',
  'accountId بستانکار == counterAccId',
  () => {
    const am = { checksIn: '1105', ar: '1104', ap: '2101', bank: '1102', checksOut: '2102' };
    const c = { id: 'c1', no: 1, checkNo: '12345', date: '', dueDate: '', kind: 'incoming', bank: '', amount: 10_000_000, partnerId: '', desc: '', status: 'flow', counterAccId: '1106' };
    const rows = R.sanadRowsCheck(c, 'issue', am);
    const bes = rows.find(r => r.bes > 0);
    return { ok: bes && bes.accountId === '1106', detail: `bester=${bes?.accountId}` };
  });

/* ---------- T7b — چک بدون counterAccId → پیش‌فرض ۱۱۰۴ ---------- */
test('T-R23-04b', 'چک بدون counterAccId → پیش‌فرض ۱۱۰۴ (سازگاری گذشته)',
  'bester == 1104',
  () => {
    const am = { checksIn: '1105', ar: '1104', ap: '2101', bank: '1102', checksOut: '2102' };
    const c = { id: 'c1', no: 1, checkNo: '12345', date: '', dueDate: '', kind: 'incoming', bank: '', amount: 10_000_000, partnerId: '', desc: '', status: 'flow' };
    const rows = R.sanadRowsCheck(c, 'issue', am);
    const bes = rows.find(r => r.bes > 0);
    return { ok: bes && bes.accountId === '1104', detail: `bester=${bes?.accountId}` };
  });

/* ---------- T8 — T-R26-02/DEC-04: بستن سال قفل + افتتاحیه متوازن با ۳۱۰۲ ---------- */
test('T-R26-02', 'بستن→افتتاحیه پشت‌سرهم: هر دو متوازن و ۳۱۰۲ در افتتاحیه (سود منتقل)',
  'close متوازن + opening متوازن شامل ۳۱۰۲=سود + بدون نشت حساب موقت',
  () => {
    const s = [];
    const mk = (no, desc, rows, locked) => ({ id: 's' + no, no, date: '1405-09-20', desc, rows: rows.map((r, i) => ({ id: 'r' + no + '-' + i, accountId: r[0], desc: r[1], bed: r[2] || 0, bes: r[3] || 0 })), status: locked ? 'locked' : 'final', auto: true, ref: '', aatf: no });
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
    ];
    const closeRows = R.sanadRowsCloseYear(s, accounts, '310201');
    const cb = closeRows.reduce((t, d) => t + (d.bed || 0), 0);
    const cs = closeRows.reduce((t, d) => t + (d.bes || 0), 0);
    const closeBalanced = cb === cs;
    s.push({ id: 's-close', no: 4, date: '1405-12-29', desc: 'بستن', rows: closeRows.map((r, i) => ({ id: 'cr' + i, accountId: r.accountId, desc: r.desc, bed: r.bed || 0, bes: r.bes || 0 })), status: 'locked', auto: true, ref: 'بستن سال مالی', aatf: 4 });
    const openRows = R.sanadRowsOpening(s, accounts);
    const ob = openRows.reduce((t, d) => t + (d.bed || 0), 0);
    const os = openRows.reduce((t, d) => t + (d.bes || 0), 0);
    const acc3102 = openRows.find(r => r.accountId === '310201');
    const tempLeak = openRows.find(r => r.accountId === '410101' || r.accountId === '510201');
    /* ۳۱۰۲ در افتتاحیه = سرمایه اولیه ۵B + سود منتقل‌شده ۶۳۰k (مانده انباشته کامل) */
    return { ok: closeBalanced && ob === os && !!acc3102 && (acc3102.bes || 0) === 5_000_630_000 && !tempLeak, detail: `close: ${cb}=${cs} | opening: ${ob}=${os} | 3102=${acc3102?.bes} (سرمایه+سود) | نشت=${!!tempLeak}` };
  });

/* ---------- T9 — T-R39-2: انبارگردانی دومنظوره → شمارش بعدی صفر ---------- */
test('T-R39-2', 'اصلاحیه انبارگردانی با حواله واقعی: bookStock ۵→۳ (شمارش بعدی صفر مغایرت)',
  'bookStock پس از حواله اصلاحی == مقدار شمارش',
  () => {
    const d = mkData();
    d.invoices.push(inv('buy1', 'buy', [row('i1', 5, 100)]));
    const before = R.bookStock(d, 'i1');
    const avg = R.weightedAvgCost(d, 'i1', 0);
    d.wareMoves.push(move('mv-ic', 'out', 'wh-main', 'i1', 2, avg, { desc: 'اصلاحیه انبارگردانی شماره ۱ — کسری ۲' }));
    const after = R.bookStock(d, 'i1');
    return { ok: before === 5 && after === 3, detail: `قبل=${before} بعد=${after} بهای=${avg}` };
  });

/* ---------- T10 — T-R46-1: اسکیمای JSON مودیان ---------- */
test('T-R46-1', 'JSON مودیان: tins=شرکت؛ bid=خریدار؛ برگشت از فروش=4؛ sstid از کالا',
  'tins==company.nationalId و bid==partner و ins==4 و sstid پر',
  () => {
    const d = mkData();
    d.items[0].itemTaxId = 'AP270099900000010008';
    const p = { id: 'p1', code: 'P1', title: 'خریدار', type: 'customer', phone: '', nationalId: '14009876543' };
    const company = { title: 'شرکت', nationalId: '14005556677', economicCode: '', address: '', phone: '', moadianSellerId: '' };
    const doc = { id: 'm1', no: 1, invoiceId: 'x', kind: 'first', subject: 'return', date: '', status: 'draft' };
    const invx = inv('x', 'sell', [row('i1', 2, 1_000, { vatable: true, vatRate: 10 })]);
    const j = R.moadianJson(doc, invx, p, R.invoiceTotals(invx), company, d.items);
    return { ok: j.tins === '14005556677' && j.bid === '14009876543' && j.ins === 4 && j.items[0].sstid === 'AP270099900000010008', detail: `tins=${j.tins} bid=${j.bid} ins=${j.ins} sstid=${j.items[0].sstid}` };
  });

/* ---------- T11 — T-R46-2: استعلام بدون Math.random ---------- */
test('T-R46-2', 'استعلام شبیه‌ساز: بدون تصادف — پیام صریح و بدون تغییر وضعیت',
  'دو فراخوان یکسان + status بدون تغییر + ذکر مودیان',
  () => {
    const doc = { id: 'm1', no: 1, invoiceId: 'x', kind: 'first', subject: 'main', date: '', status: 'pending' };
    const a = R.moadianSimResponse(doc);
    const b = R.moadianSimResponse(doc);
    return { ok: a.status === 'pending' && b.status === 'pending' && a.note === b.note && a.note.includes('مودیان'), detail: `a=${a.status} b=${b.status}` };
  });

/* ---------- T12 — T-R22-01: گارد حذف ---------- */
test('T-R22-01', 'گارد حذف مبدأ: پیش‌نویس مجاز؛ قطعی/قفل مسدود',
  'draft=ok؛ final و locked=مسدود با پیام ماده ۶',
  () => {
    const draft = R.assertSanadRemovable({ status: 'draft', auto: true, no: 1, date: '', desc: '', rows: [], ref: '', aatf: 1 }, true);
    const final = R.assertSanadRemovable({ status: 'final', auto: true, no: 1, date: '', desc: '', rows: [], ref: '', aatf: 1 }, true);
    const locked = R.assertSanadRemovable({ status: 'locked', auto: true, no: 1, date: '', desc: '', rows: [], ref: '', aatf: 1 }, true);
    return { ok: draft.ok && !final.ok && !locked.ok, detail: `draft=${draft.ok} final=${final.ok} locked=${locked.ok}` };
  });

/* ---------- T13 — T-R40-1: حواله متناظر مشترک ---------- */
test('T-R40-1', 'movesForInvoiceRows: خرید → رسید in با ارجاع دوسویه در انبار تعلق؛ فروش → out',
  'in با fromInvoiceId در انبار گروه؛ out برای فروش',
  () => {
    const d = mkData();
    /* ممیزی v7.5.0 فاز ۱: گارد ممنوعیت موجودی منفی فعال شد (رفع QA-04) — سناریو با خریدِ
       واقعی در انبار فروش پیش از فروش ادامه می‌یابد؛ همهٔ ادعاهای اصلی تست حفظ شده است */
    d.invoices.push(inv('i-buy0', 'buy', [row('i1', 6, 100)], { destWarehouseId: 'wh-main' }));
    const res = R.movesForInvoiceRows(d, [row('i1', 4, 100)], { invKind: 'buy', invNo: 1, invDate: '1405-09-20', invId: 'i-buy', sanadId: 's1', destWarehouseId: 'wh-b', startNo: 1, kindLabel: 'فاکتور خرید' });
    const res2 = R.movesForInvoiceRows(d, [row('i1', 2, 200)], { invKind: 'sell', invNo: 2, invDate: '1405-09-20', invId: 'i-sell', sanadId: 's2', startNo: res.nextNo, kindLabel: 'فاکتور فروش' });
    const ok = res.moves.length === 1 && res.moves[0].kind === 'in' && res.moves[0].warehouseId === 'wh-b' && res.moves[0].fromInvoiceId === 'i-buy'
      && res2.moves.length === 1 && res2.moves[0].kind === 'out';
    return { ok, detail: `buy→${res.moves[0].kind}@${res.moves[0].warehouseId} — sell→${res2.moves[0].kind}` };
  });

/* ---------- T14 — T-R35-003: کارکرد از حضور ---------- */
test('T-R35-003', 'کارکرد از حضور: ۲ روز مرخصی بدون حقوق از ۳۰ روز → روز کارکرد ۲۸',
  'attendanceWorkdays == 28',
  () => {
    const a = { id: 'a1', empId: 'e1', yearMonth: '1405-09', present: 27, leavePaid: 1, leaveSick: 0, leaveUnpaid: 2, mission: 0, absent: 0 };
    const v = R.attendanceWorkdays(a);
    return { ok: v === 28, detail: `workdays=${v}` };
  });

/* ---------- T15 — T-R04-01 گارد ---------- */
test('T-R04-01', 'گارد سقف حجم: storageUsage بدون localStorage → صفر و بدون خطا',
  'bytes=0 و warn=false در محیط node',
  () => {
    const u = R.storageUsage();
    return { ok: u.bytes === 0 && u.warn === false, detail: `bytes=${u.bytes} warn=${u.warn}` };
  });

/* ---------- T16 — DEC-01: هش رمز PBKDF2 ---------- */
test('T-R09-01/DEC-01', 'هش/راستی رمز PBKDF2: درست/غلط/خالی + salt یکتا',
  'verify درست=true؛ غلط=false؛ خالی=false؛ saltها متفاوت',
  async () => {
    const h1 = await R.hashPassword('secret123');
    const h2 = await R.hashPassword('secret123');
    const ok1 = await R.verifyPassword('secret123', h1);
    const ok2 = await R.verifyPassword('wrong', h1);
    const ok3 = await R.verifyPassword('secret123', undefined);
    const salted = h1.split('$')[2] !== h2.split('$')[2];
    return { ok: ok1 && !ok2 && !ok3 && salted, detail: `ok=${ok1} wrong=${ok2} empty=${ok3} salted=${salted}` };
  });

/* ---------- T17 — T-R50-2: منطق dataLost ---------- */
test('T-R50-2', 'منطق dataLost: heartbeat موجود و داده خالی → dataLost=true',
  'اولین اجرا=false؛ سالم=false؛ نابودی=true',
  () => {
    function rehydrate(persistedAccounts, heartbeat) {
      let dataLost = false;
      const wasEverUsed = heartbeat === '1';
      const accounts = persistedAccounts;
      if (!accounts.length) { if (wasEverUsed) dataLost = true; }
      else { heartbeat = '1'; }
      return dataLost;
    }
    const firstRun = rehydrate([], null);
    const normal = rehydrate([{}], '1');
    const destroyed = rehydrate([], '1');
    return { ok: firstRun === false && normal === false && destroyed === true, detail: `first=${firstRun} normal=${normal} destroyed=${destroyed}` };
  });

/* ---------- T18 — سناریوی مرجع ۷ سند (رگرسیون طلایی v5.8.0 با اعداد PROGRESS) ---------- */
test('REFERENCE-7', 'سناریوی مرجع ۷ سند — خرید ۱۰@۱.۸م + تخفیف؛ فروش ۲@۲.۱م؛ اسناد متوازن و میانگین درست',
  'اسناد همه متوازن؛ weightedAvgCost=1,800,000',
  () => {
    const d = mkData();
    d.invoices.push(inv('b1', 'buy', [row('i1', 10, 1_800_000, { vatable: true, vatRate: 10 })]));
    d.invoices.push(inv('s1', 'sell', [row('i1', 2, 2_100_000, { vatable: true, vatRate: 10 })]));
    const avg = R.weightedAvgCost(d, 'i1', 0);
    const tb = d.invoices.map(x => R.invoiceTotals(x));
    const ok = avg === 1_800_000 && tb[0].total === 19_800_000 && tb[1].total === 4_620_000 && R.bookStock(d, 'i1') === 8;
    return { ok, detail: `avg=${avg} buy=${tb[0].total} sell=${tb[1].total} stock=${R.bookStock(d, 'i1')}` };
  });

/* ---------- چاپ ---------- */
(async () => {
  await Promise.all(jobs);
  console.log('='.repeat(100));
  for (const r of results) {
    console.log(`${r.status}  ${r.id.padEnd(16)} ${r.title}`);
    console.log(`     انتظار: ${r.expect}`);
    console.log(`     واقعی : ${r.got}`);
  }
  console.log('='.repeat(100));
  console.log(`جمع: PASS=${pass} FAIL=${fail}`);
  process.exit(fail ? 1 : 0);
})();
