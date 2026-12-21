#!/usr/bin/env node
/* ============================================================
   ممیزی v8.1.0 — فاز ۲ (DB-004): سازندهٔ Fixture واقعی v7.5.1
   ------------------------------------------------------------
   فیکسچر قدیمی (qa-state/Tarazman-ER-TestDB-vault-store.txt از v7.4.0) سال مالی ندارد؛
   برای اثبات مهاجرت v7.5.1→SQLite این سازنده یک vault با Schema واقعی v7.5.1 می‌سازد:
     • ۳ سال مالی (۱۴۰۳ بسته، ۱۴۰۴ بسته، ۱۴۰۵ باز) + شناسهٔ سال فعال
     • اسناد حسابداری در تاریخ هر سال + اسناد خودکار (فاکتور/خزانه/چک/تنخواه/تولید) و دستی
     • حساب‌ها/طرف‌حساب‌ها/کالاها/گردش انبار (همهٔ انواع: فروش/خرید/برگشت/انتقال/ضایعات/
       اصلاح/تولید-مصرف/رسید محصول)/فاکتورها/چک‌ها/خزانه/تنخواه/دسته‌چک/تولید/کاربران و
       نقش‌ها/شرکت و تمام موجودیت‌های دیگر — همه با ارجاعات متقارنِ سازگار با integrationAudit
   خروجی: tests/fixtures/migrations/v7.5.1/vault-store.txt (بدون داده حساس — تماماً ساختگی)
   اجرا: node scripts/qa/build-v751-fixture.mjs   (idempotent — بازتولید بایت‌یکسان) */
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', '..', 'tests', 'fixtures', 'migrations', 'v7.5.1', 'vault-store.txt');
mkdirSync(dirname(outPath), { recursive: true });

const uid = (p, i) => `${p}-${String(i).padStart(3, '0')}`;
const d = (n) => n; // مبالغ ریال

/* ---------- سال‌های مالی (شکل واقعی FiscalYear — lib/rules.ts) ---------- */
const fiscalYears = [
  { id: 'fy-1403', title: 'سال مالی ۱۴۰۳', start: '1403/01/01', end: '1403/12/29', status: 'closed', closedAt: '2025-03-20T10:00:00.000Z' },
  { id: 'fy-1404', title: 'سال مالی ۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'closed', closedAt: '2026-03-20T10:00:00.000Z' },
  { id: 'fy-1405', title: 'سال مالی ۱۴۰۵', start: '1405/01/01', end: '1405/12/29', status: 'open' },
];
const activeFiscalYearId = 'fy-1405';

/* ---------- حساب‌ها (کدینگ واقعی گروه‌ها) ---------- */
const accounts = [
  { id: 'k1', code: '1', title: 'دارایی‌ها', level: 1, parentId: null, kind: 'debtor', group: 'asset', isLeaf: false },
  { id: 'k11', code: '11', title: 'دارایی جاری', level: 2, parentId: 'k1', kind: 'debtor', group: 'asset', isLeaf: false },
  { id: 'a110101', code: '110101', title: 'صندوق', level: 4, parentId: 'k11', kind: 'debtor', group: 'asset', isLeaf: true },
  { id: 'a110201', code: '110201', title: 'بانک ملت — جاری', level: 4, parentId: 'k11', kind: 'debtor', group: 'asset', isLeaf: true },
  { id: 'a130101', code: '130101', title: 'طرف حساب‌های جاری — دریافتنی', level: 4, parentId: 'k11', kind: 'debtor', group: 'asset', isLeaf: true },
  { id: 'k2', code: '2', title: 'بدهی‌ها', level: 1, parentId: null, kind: 'creditor', group: 'liability', isLeaf: false },
  { id: 'a210201', code: '210201', title: 'طرف حساب‌های جاری — پرداختنی', level: 4, parentId: 'k2', kind: 'creditor', group: 'liability', isLeaf: true },
  { id: 'k3', code: '3', title: 'حقوق صاحبان سهام', level: 1, parentId: null, kind: 'creditor', group: 'equity', isLeaf: false },
  { id: 'a410101', code: '410101', title: 'سرمایه ثبت‌شده', level: 4, parentId: 'k3', kind: 'creditor', group: 'equity', isLeaf: true },
  { id: 'k5', code: '5', title: 'بهای تمام‌شده و هزینه‌ها', level: 1, parentId: null, kind: 'debtor', group: 'expense', isLeaf: false },
  { id: 'a510201', code: '510201', title: 'بهای تمام‌شده کالای فروش‌رفته', level: 4, parentId: 'k5', kind: 'debtor', group: 'expense', isLeaf: true },
  { id: 'k6', code: '6', title: 'درآمدها', level: 1, parentId: null, kind: 'creditor', group: 'income', isLeaf: false },
  { id: 'a600101', code: '600101', title: 'فروش کالا', level: 4, parentId: 'k6', kind: 'creditor', group: 'income', isLeaf: true },
  { id: 'a8104', code: '810401', title: 'انتقال بین انبارها — مبدأ', level: 4, parentId: 'k8', kind: 'both', group: 'memo', isLeaf: true },
  { id: 'a8105', code: '810501', title: 'انتقال بین انبارها — مقصد', level: 4, parentId: 'k8', kind: 'both', group: 'memo', isLeaf: true },
  { id: 'a5204', code: '520401', title: 'حواله ضایعات غیرعادی', level: 4, parentId: 'k5', kind: 'debtor', group: 'expense', isLeaf: true },
];

/* ---------- طرف‌حساب‌ها ---------- */
const partners = [
  { id: 'p-sup-1', code: 'P-0001', title: 'شرکت پخش البرز', type: 'supplier', phone: '02133445566', nationalId: '10101234567', personType: 'legal' },
  { id: 'p-sup-2', code: 'P-0002', title: 'بازرگانی جنوب', type: 'supplier', phone: '07133445566', nationalId: '10109876543', personType: 'legal' },
  { id: 'p-cus-1', code: 'P-0003', title: 'تعمیرگاه مرکزی رضایی', type: 'customer', phone: '09121112233', nationalId: '14009876543', personType: 'real' },
  { id: 'p-cus-2', code: 'P-0004', title: 'فروشگاه بین‌المللی خودرو', type: 'customer', phone: '03133557799', nationalId: '10502233445', personType: 'legal' },
  { id: 'p-both-1', code: 'P-0005', title: 'شرکت بازرگانی خاورمیانه', type: 'both', phone: '02188776655', nationalId: '10800112233', personType: 'legal' },
];

/* ---------- کالا/کدینگ ---------- */
const itemGroups = [{ id: 'ig-1', code: '01', title: 'لوازم یدکی خودرو', active: true }];
const itemSubs = [{ id: 'is-1', code: '01', title: 'فیلتر و روغن', groupId: 'ig-1', active: true }];
const itemCats = [{ id: 'ic-1', code: '01', title: 'فیلتر', subId: 'is-1', active: true }];
const items = [
  { id: 'it-1', code: '01-01-01-001', title: 'فیلتر روغن پژو ۲۰۶', unit: 'عدد', buyPrice: 180_000, sellPrice: 260_000, vatable: true, vatRate: 10, barcode: '6261196611003', catId: 'ic-1' },
  { id: 'it-2', code: '01-01-01-002', title: 'فیلتر هوا پژو ۲۰۶', unit: 'عدد', buyPrice: 210_000, sellPrice: 290_000, vatable: true, vatRate: 10, barcode: '6261196611004', catId: 'ic-1' },
  { id: 'it-3', code: '01-01-01-003', title: 'روغن موتور ۴ لیتری', unit: 'قوطی', buyPrice: 320_000, sellPrice: 420_000, vatable: true, vatRate: 10, barcode: '6261196611005', catId: 'ic-1' },
  { id: 'it-4', code: '01-01-01-004', title: 'بسته سرویس کامل', unit: 'بسته', buyPrice: 0, sellPrice: 3_200_000, vatable: true, vatRate: 10, barcode: '6261196611006', catId: 'ic-1',
    recipe: [{ itemId: 'it-1', qty: 1, wastePct: 10 }, { itemId: 'it-2', qty: 2, wastePct: 0 }], overheadPct: 15 },
];

/* ---------- انبارها ---------- */
const warehouses = [
  { id: 'wh-1', code: 'W1', title: 'انبار مرکزی', keeper: 'انباردار مرکزی' },
  { id: 'wh-2', code: 'W2', title: 'انبار شعبه دوم', keeper: 'انباردار شعبه' },
];

/* ---------- اسناد — دستی + خودکار، در تاریخ هر سال مالی ---------- */
const sanads = [
  /* ۱۴۰۳ */
  { id: 'sd-1403-1', no: 101, date: '1403/02/15', desc: 'سند دستی خرید نقدی — سال ۱۴۰۳', rows: [
    { accId: 'a510201', d: d(12_000_000), c: 0, desc: 'خرید فیلتر' }, { accId: 'a110101', d: 0, c: d(12_000_000), desc: 'پرداخت نقدی' },
  ], status: 'final', auto: false, aatf: 1 },
  /* ۱۴۰۴ */
  { id: 'sd-1404-1', no: 102, date: '1404/05/20', desc: 'سند دستی هزینه اداری — سال ۱۴۰۴', rows: [
    { accId: 'a510201', d: d(8_500_000), c: 0, desc: 'هزینه سرویس' }, { accId: 'a110201', d: 0, c: d(8_500_000), desc: 'بانک' },
  ], status: 'final', auto: false, aatf: 2 },
  { id: 'sd-1404-2', no: 103, date: '1404/11/05', desc: 'سند دستی واریز سرمایه — سال ۱۴۰۴', rows: [
    { accId: 'a110201', d: d(50_000_000), c: 0, desc: 'بانک' }, { accId: 'a410101', d: 0, c: d(50_000_000), desc: 'سرمایه' },
  ], status: 'final', auto: false, aatf: 3 },
  /* ۱۴۰۵ — افتتاحیه + اسناد خودکار عملیات */
  { id: 'sd-1405-open', no: 1, date: '1405/01/01', desc: 'سند افتتاحیه — سرمایه اولیه', rows: [
    { accId: 'a110201', d: d(5_000_000_000), c: 0, desc: 'ورود سرمایه به بانک' }, { accId: 'a410101', d: 0, c: d(5_000_000_000), desc: 'سرمایه ثبت‌شده' },
  ], status: 'final', auto: false, aatf: 4 },
  { id: 'sd-inv-sell', no: 2, date: '1405/02/10', desc: 'سند خودکار فاکتور فروش ۱۰۰۱', rows: [
    { accId: 'a130101', d: d(3_180_000), c: 0, desc: 'مشتری' }, { accId: 'a600101', d: 0, c: d(3_180_000), desc: 'فروش' },
  ], status: 'final', auto: true, aatf: 5 },
  { id: 'sd-inv-buy', no: 3, date: '1405/02/12', desc: 'سند خودکار فاکتور خرید ۱۰۰۲', rows: [
    { accId: 'a510201', d: d(980_000), c: 0, desc: 'خرید' }, { accId: 'a210201', d: 0, c: d(980_000), desc: 'تأمین‌کننده' },
  ], status: 'final', auto: true, aatf: 6 },
  { id: 'sd-treasury', no: 4, date: '1405/03/05', desc: 'سند خودکار دریافت خزانه ۵۰۰۱', rows: [
    { accId: 'a110101', d: d(500_000), c: 0, desc: 'صندوق' }, { accId: 'a130101', d: 0, c: d(500_000), desc: 'مشتری' },
  ], status: 'final', auto: true, aatf: 7 },
  { id: 'sd-check', no: 5, date: '1405/04/01', desc: 'سند خودکار چک دریافتی ۷۰۰۱', rows: [
    { accId: 'a130101', d: d(900_000), c: 0, desc: 'چک دریافتی' }, { accId: 'a600101', d: 0, c: d(900_000), desc: 'فروش' },
  ], status: 'final', auto: true, aatf: 8 },
  { id: 'sd-petty', no: 6, date: '1405/04/20', desc: 'سند خودکار تنخواه ۲۰۱', rows: [
    { accId: 'a510201', d: d(100_000), c: 0, desc: 'هزینه تنخواه' }, { accId: 'a110101', d: 0, c: d(100_000), desc: 'صندوق' },
  ], status: 'final', auto: true, aatf: 9 },
  { id: 'sd-production', no: 7, date: '1405/06/15', desc: 'سند خودکار دستور تولید ۳۰۱', rows: [
    { accId: 'a510201', d: d(660_000), c: 0, desc: 'مصرف مواد' }, { accId: 'a110101', d: 0, c: d(660_000), desc: 'صندوق' },
  ], status: 'final', auto: true, aatf: 10, sourceRef: { module: 'production', docId: 'pd-1', label: 'دستور تولید ۳۰۱' } },
  { id: 'sd-transfer', no: 8, date: '1405/07/08', desc: 'سند انتظامی انتقال بین انبارها ۴۰۰۱', rows: [
    { accId: 'a8104', d: d(180_000), c: 0, desc: 'انتقال مبدأ' }, { accId: 'a8105', d: 0, c: d(180_000), desc: 'انتقال مقصد' },
  ], status: 'final', auto: false, aatf: 11 },
  { id: 'sd-adjust', no: 9, date: '1405/08/02', desc: 'سند اصلاح موجودی ۵۰۰۱', rows: [
    { accId: 'a510201', d: d(40_000), c: 0, desc: 'کاهش موجودی' }, { accId: 'a110101', d: 0, c: d(40_000), desc: 'صندوق' },
  ], status: 'final', auto: false, aatf: 12 },
  { id: 'sd-waste', no: 10, date: '1405/09/25', desc: 'سند ضایعات ۶۰۰۱', rows: [
    { accId: 'a5204', d: d(35_000), c: 0, desc: 'ضایعات' }, { accId: 'a110101', d: 0, c: d(35_000), desc: 'صندوق' },
  ], status: 'final', auto: false, aatf: 13 },
];

/* ---------- حواله‌های انبار — همهٔ انواع با ارجاع متقارن ---------- */
const wareMoves = [
  { id: 'wm-sell-out', no: 4001, date: '1405/02/10', kind: 'out', warehouseId: 'wh-1', itemId: 'it-1', qty: 12, unitPrice: 260_000, desc: 'فروش فاکتور ۱۰۰۱', sanadId: 'sd-inv-sell', fromInvoiceId: 'inv-sell-1' },
  { id: 'wm-buy-in', no: 4002, date: '1405/02/12', kind: 'in', warehouseId: 'wh-1', itemId: 'it-1', qty: 7, unitPrice: 180_000, desc: 'خرید فاکتور ۱۰۰۲', sanadId: 'sd-inv-buy', fromInvoiceId: 'inv-buy-1' },
  { id: 'wm-sellret-in', no: 4003, date: '1405/03/12', kind: 'in', warehouseId: 'wh-1', itemId: 'it-2', qty: 1, unitPrice: 290_000, desc: 'برگشت از فروش ۱۰۰۳', sanadId: 'sd-sellret', fromInvoiceId: 'inv-sellret-1' },
  { id: 'wm-buyret-out', no: 4004, date: '1405/03/18', kind: 'out', warehouseId: 'wh-1', itemId: 'it-3', qty: 2, unitPrice: 320_000, desc: 'برگشت از خرید ۱۰۰۴', sanadId: 'sd-buyret', fromInvoiceId: 'inv-buyret-1' },
  { id: 'wm-transfer', no: 4005, date: '1405/07/08', kind: 'transfer', warehouseId: 'wh-1', toWarehouseId: 'wh-2', itemId: 'it-1', qty: 1, unitPrice: 180_000, desc: 'انتقال مرکزی→شعبه', sanadId: 'sd-transfer' },
  { id: 'wm-adjust', no: 4006, date: '1405/08/02', kind: 'adjust', warehouseId: 'wh-1', itemId: 'it-2', qty: -1, unitPrice: 210_000, desc: 'اصلاح موجودی شمارش', sanadId: 'sd-adjust' },
  { id: 'wm-waste', no: 4007, date: '1405/09/25', kind: 'waste', warehouseId: 'wh-1', itemId: 'it-1', qty: 0.2, unitPrice: 175_000, desc: 'ضایعات انبار', sanadId: 'sd-waste' },
  { id: 'wm-prod-mat-1', no: 4008, date: '1405/06/15', kind: 'consume', warehouseId: 'wh-1', itemId: 'it-1', qty: 1, unitPrice: 180_000, desc: 'مصرف مواد تولید ۳۰۱', sanadId: 'sd-production', productionId: 'pd-1' },
  { id: 'wm-prod-mat-2', no: 4009, date: '1405/06/15', kind: 'consume', warehouseId: 'wh-1', itemId: 'it-2', qty: 2, unitPrice: 210_000, desc: 'مصرف مواد تولید ۳۰۱', sanadId: 'sd-production', productionId: 'pd-1' },
  { id: 'wm-prod-out', no: 4010, date: '1405/06/15', kind: 'production', warehouseId: 'wh-1', itemId: 'it-4', qty: 1, unitPrice: 660_000, desc: 'رسید محصول تولید ۳۰۱', sanadId: 'sd-production', productionId: 'pd-1' },
];

/* ---------- فاکتورها ---------- */
const invoices = [
  { id: 'inv-sell-1', no: 1001, date: '1405/02/10', kind: 'sell', partnerId: 'p-cus-1', rows: [{ itemId: 'it-1', qty: 12, price: 260_000, vat: 10 }], sanadId: 'sd-inv-sell', wareMoveIds: ['wm-sell-out'] },
  { id: 'inv-buy-1', no: 1002, date: '1405/02/12', kind: 'buy', partnerId: 'p-sup-1', rows: [{ itemId: 'it-1', qty: 7, price: 140_000, vat: 10 }], sanadId: 'sd-inv-buy', wareMoveIds: ['wm-buy-in'] },
  { id: 'inv-sellret-1', no: 1003, date: '1405/03/12', kind: 'sellReturn', partnerId: 'p-cus-1', rows: [{ itemId: 'it-2', qty: 1, price: 290_000, vat: 10 }], sanadId: 'sd-sellret', wareMoveIds: ['wm-sellret-in'] },
  { id: 'inv-buyret-1', no: 1004, date: '1405/03/18', kind: 'buyReturn', partnerId: 'p-sup-1', rows: [{ itemId: 'it-3', qty: 2, price: 320_000, vat: 10 }], sanadId: 'sd-buyret', wareMoveIds: ['wm-buyret-out'] },
];

/* اسناد برگشتی فاکتورها */
sanads.push(
  { id: 'sd-sellret', no: 11, date: '1405/03/12', desc: 'سند خودکار برگشت از فروش ۱۰۰۳', rows: [
    { accId: 'a600101', d: d(319_000), c: 0, desc: 'برگشت فروش' }, { accId: 'a130101', d: 0, c: d(319_000), desc: 'مشتری' },
  ], status: 'final', auto: true, aatf: 14 },
  { id: 'sd-buyret', no: 12, date: '1405/03/18', desc: 'سند خودکار برگشت از خرید ۱۰۰۴', rows: [
    { accId: 'a210201', d: d(704_000), c: 0, desc: 'تأمین‌کننده' }, { accId: 'a510201', d: 0, c: d(704_000), desc: 'برگشت خرید' },
  ], status: 'final', auto: true, aatf: 15 },
);

/* ---------- چک‌ها و دسته‌چک ---------- */
const checkbooks = [{ id: 'cb-1', no: 5001, date: '1405/01/15', bankAccId: 'a110201', bankName: 'ملت', series: 'FX', fromNo: '50001', toNo: '50200', leaves: [{ no: '50001', status: 'inbook' }, { no: '50002', status: 'inbook' }] }];
const checks = [
  { id: 'ck-1', no: 7001, checkNo: '91001', date: '1405/04/01', dueDate: '1405/07/01', kind: 'incoming', bank: 'ملت', amount: 900_000, partnerId: 'p-cus-2', desc: 'چک دریافتی فروش', status: 'inflow', sayadId: '1234567890123456' },
  { id: 'ck-2', no: 7002, checkNo: '91002', date: '1405/04/10', dueDate: '1405/06/10', kind: 'incoming', bank: 'ملت', amount: 450_000, partnerId: 'p-both-1', desc: 'چک دریافتی — گذسته', status: 'passed', sayadId: '1234567890123457' },
  { id: 'ck-3', no: 7003, checkNo: '50001', date: '1405/05/02', dueDate: '1405/08/02', kind: 'outgoing', bank: 'ملت', amount: 300_000, partnerId: 'p-sup-2', desc: 'چک پرداختی', status: 'outflow', sayadId: '1234567890123458', checkbookId: 'cb-1' },
  { id: 'ck-4', no: 7004, checkNo: '91003', date: '1405/05/20', dueDate: '1405/06/20', kind: 'incoming', bank: 'ملت', amount: 120_000, partnerId: 'p-cus-1', desc: 'چک برگشت‌خورده', status: 'rejected', sayadId: '1234567890123459' },
];

/* ---------- خزانه و تنخواه ---------- */
const treasuries = [
  { id: 'tr-1', no: 5001, date: '1405/03/05', type: 'receive', method: 'cash', treasuryAccId: 'a110101', counterAccId: 'a130101', amount: 500_000, desc: 'دریافت از مشتری', sanadId: 'sd-treasury' },
  { id: 'tr-2', no: 5002, date: '1405/05/15', type: 'pay', method: 'bank', treasuryAccId: 'a110201', counterAccId: 'a210201', amount: 220_000, desc: 'پرداخت تأمین‌کننده' },
  { id: 'tr-3', no: 5003, date: '1405/06/01', type: 'transfer', method: 'bank', treasuryAccId: 'a110201', counterAccId: 'a110101', amount: 1_000_000, desc: 'انتقال بانک به صندوق' },
];
const petty = [
  { id: 'pt-1', no: 201, date: '1405/04/20', type: 'allocate', accountId: 'a110101', amount: 100_000, desc: 'تخصیص تنخواه', sanadId: 'sd-petty' },
  { id: 'pt-2', no: 202, date: '1405/04/25', type: 'settle', accountId: 'a110101', amount: 60_000, desc: 'تسویه تنخواه' },
];

/* ---------- تولید ---------- */
const productions = [{ id: 'pd-1', no: 301, date: '1405/06/15', productItemId: 'it-4', qty: 1, overheadPct: 15, status: 'done', sanadId: 'sd-production', materialMoveIds: ['wm-prod-mat-1', 'wm-prod-mat-2'], productMoveId: 'wm-prod-out' }];

/* ---------- منابع انسانی ---------- */
const employees = [
  { id: 'em-1', code: 'E-01', title: 'علی محمدی', nationalId: '0079123456', personnelNo: '۱۰۱', baseSalary: 220_000_000, kids: 1, married: true, shiftType: 'none', active: true },
  { id: 'em-2', code: 'E-02', title: 'سارا کریمی', nationalId: '4870123459', personnelNo: '۱۰۲', baseSalary: 180_000_000, kids: 0, married: false, shiftType: 'me', active: true },
  { id: 'em-3', code: 'E-03', title: 'رضا احمدی', nationalId: '0091123457', personnelNo: '۱۰۳', baseSalary: 150_000_000, kids: 2, married: true, shiftType: 'none', active: false },
];
const payrolls = [
  { id: 'pr-1', yearMonth: '1405-06', date: '1405/06/29', lines: [{ empId: 'em-1', net: 180_000_000 }, { empId: 'em-2', net: 140_000_000 }], desc: 'حقوق خرداد ۱۴۰۵' },
  { id: 'pr-2', yearMonth: '1405-07', date: '1405/07/30', lines: [{ empId: 'em-1', net: 181_000_000 }, { empId: 'em-2', net: 141_500_000 }], desc: 'حقوق تیر ۱۴۰۵' },
];
const attendance = [{ id: 'atd-1', empId: 'em-1', yearMonth: '1405-06', present: 22, leavePaid: 1, leaveSick: 0, leaveUnpaid: 0, mission: 1, absent: 0 }];

/* ---------- سایر موجودیت‌ها ---------- */
const proformas = [{ id: 'pf-1', no: 9001, date: '1405/02/01', validUntil: '1405/03/01', kind: 'sell', partnerId: 'p-cus-2', rows: [{ itemId: 'it-1', qty: 20, price: 250_000 }] }];
const invCounts = [{ id: 'icn-1', no: 6001, date: '1405/08/02', title: 'انبارگردانی مرکزی', rows: [{ itemId: 'it-1', counted: 6 }, { itemId: 'it-2', counted: 4 }] }];
const moadian = [{ id: 'md-1', no: 1, invoiceId: 'inv-sell-1', kind: 'issue', subject: 'sell', date: '1405/02/10', status: 'sent' }];
const reminders = [{ id: 'rm-1', title: 'سررسید چک ۹۱۰۰۲', date: '1405/06/10', note: 'وصول چک', source: 'check', done: false }];
const smsLog = [{ id: 'sms-1', date: '1405/06/09', phone: '09121112233', text: 'یادآوری چک', ok: true }];
const floatGroups = [{ id: 'fg-1', title: 'مرکز هزینه', isCostCenter: true }];
const floats = [
  { id: 'fl-1', groupId: 'fg-1', code: '1', title: 'فروش و بازاریابی' },
  { id: 'fl-2', groupId: 'fg-1', code: '2', title: 'اداری و ستادی' },
];
const verifiers = [
  { id: 'vf-1', form: 'sanad', name: 'واحد حسابداری', position: 'حسابدار' },
  { id: 'vf-2', form: 'invoiceSell', name: 'واحد فروش', position: 'کارشناس فروش' },
];
const roles = [
  { id: 'ro-1', title: 'مدیر سیستم', perms: ['*.*'] },
  { id: 'ro-2', title: 'حسابدار', perms: ['get.*', 'create.sanad', 'update.sanad', 'create.invoice', 'update.invoice'] },
];
const users = [
  { id: 'us-1', username: 'admin', fullName: 'مدیر سیستم', roleId: 'ro-1', active: true, passwordHash: 'pbkdf2$10000$salt$hash' },
  { id: 'us-2', username: 'hesabdar', fullName: 'حسابدار شرکت', roleId: 'ro-2', active: true, passwordHash: 'pbkdf2$10000$salt$hash' },
];
const company = {
  title: 'شرکت آزمون ترازمان (فیکسچر v7.5.1)', nationalId: '14005556677', economicCode: '411223344',
  address: 'تهران، خیابان ولیعصر، پلاک ۱۰۰', phone: '02188776655', moadianSellerId: '',
};
const currencies = [
  { id: 'cur-1', code: 'USD', title: 'دلار آمریکا', rate: 92_500, date: '1405/09/01' },
  { id: 'cur-2', code: 'EUR', title: 'یورو', rate: 99_800, date: '1405/09/01' },
];
const guarantees = [{ id: 'gr-1', no: 5501, date: '1405/05/05', type: 'received', kind: 'cheque', amount: 700_000, partnerId: 'p-both-1' }];
const auditLog = [
  { id: 'al-1', at: '2026-12-21T04:00:00.000Z', userId: 'us-1', action: 'save', entity: 'sanad', entityId: 'sd-1405-open' },
  { id: 'al-2', at: '2026-12-21T04:30:00.000Z', userId: 'us-2', action: 'save', entity: 'invoice', entityId: 'inv-sell-1' },
];
const purchaseRequests = [{ id: 'prq-1', no: 7101, date: '1405/09/02', itemId: 'it-1', qty: 50, quotes: [{ partnerId: 'p-sup-1', price: 175_000 }], status: 'approved' }];
const dayConfirms = [{ id: 'dc-1', date: '1405/09/20', kind: 'dailyConsolidated', sig: 'a1b2c3', at: '2026-12-21T04:00:00.000Z', by: 'us-1' }];

/* ---------- دادهٔ نهایی — ترتیب کلید‌ها مطابق emptyData (پیش‌شرط بایت‌یکسانی) ---------- */
const data = {
  accounts, sanads, treasuries, items, partners, invoices, checks, petty,
  employees, payrolls, proformas, invCounts, moadian, reminders, smsLog,
  wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
  floatGroups, floats, verifiers, roles, users, company,
  warehouses, wareMoves, currencies,
  smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
  fiscalYears, activeFiscalYearId,
  guarantees, checkbooks, productions, dayConfirms,
  itemGroups, itemSubs, auditLog, purchaseRequests, itemCats,
  attendance,
  counters: { sanad: 16, sell: 1002, buy: 1003, sellRet: 1004, buyRet: 1005, treasury: 5004, petty: 203, proforma: 9002, invCount: 6002, moadian: 2, sms: 2, ware: 4011, guar: 5502, checkbook: 5002, production: 302 },
};

const payload = {
  state: { settings: { theme: 'dark', perpetual: true, allowNegativeStock: false, cogsMethod: 'avg' }, data },
  version: 7,
  dataStamp: { appVersion: '7.5.1', schemaVersion: 7, savedAt: '2026-12-21T03:00:00.000Z', instanceId: 'fixture-v751' },
};

const out = JSON.stringify(payload, null, 2);
writeFileSync(outPath, out);
if (existsSync(outPath)) {
  const back = readFileSync(outPath, 'utf8');
  if (back === out) console.log('[fixture-v7.5.1] written OK —', outPath, `(${out.length} bytes)`);
  else throw new Error('round-trip write failed');
}
/* گزارش شمارش برای بازبینی */
const counts = {};
for (const k of Object.keys(data)) counts[k] = Array.isArray(data[k]) ? data[k].length : 1;
console.log('[fixture-v7.5.1] entity counts:', JSON.stringify(counts));
console.log('[fixture-v7.5.1] fiscalYears:', fiscalYears.length, '| active:', activeFiscalYearId, '| open/closed:',
  fiscalYears.filter(f => f.status === 'open').length + '/' + fiscalYears.filter(f => f.status === 'closed').length);
