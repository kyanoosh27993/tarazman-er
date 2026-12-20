/* ممیزی v7.5.0 — فاز ۱ (P0/QA-04): جلوگیری از موجودی منفی در لایهٔ دامنه
 * تست‌های الزامی فرمان (بخش ۲.۷) + اتصال به سازندهٔ واقعی حرکت‌ها (movesForInvoiceRows)
 * و گاردهای حذف/ابطال (assertInvoicesRemovalAllowed / assertMovesRemovalAllowed).
 * سیاست پیش‌فرض امن: allowNegativeStock=false — فعال‌سازی فقط با تنظیم مدیر + Audit. */
import { describe, it, expect } from 'vitest';
import {
  validateStockDelta, validateInventoryOperation, formatInsufficientStockMessage,
  type StockPolicy, type StockBalance, type StockDelta,
} from '../lib/stockPolicy';
import {
  movesForInvoiceRows, assertStockDeltasAllowed, assertMovesRemovalAllowed,
  assertInvoicesRemovalAllowed, StockBlockedError, bookStock, warehouseStock,
} from '../lib/rules';

const policy: StockPolicy = { allowNegativeStock: false };
const allowPolicy: StockPolicy = { allowNegativeStock: true };

const balance: StockBalance = { itemId: 'ITEM-1', warehouseId: 'WH-1', quantity: 10, valueMinor: 100000 };
const delta = (itemId: string, warehouseId: string, quantityDelta: number, valueDeltaMinor = 0): StockDelta =>
  ({ itemId, warehouseId, quantityDelta, valueDeltaMinor });

/* ---------- ۱) تست‌های الزامی فرمان (بخش ۲.۷) ---------- */
describe('Inventory negative stock protection — الزامات فرمان', () => {
  it('allows an issue within available stock', () => {
    const r = validateStockDelta(balance, delta('ITEM-1', 'WH-1', -5, -50000), policy);
    expect(r.ok).toBe(true);
  });
  it('rejects an issue greater than available stock', () => {
    const r = validateStockDelta(balance, delta('ITEM-1', 'WH-1', -11, -110000), policy);
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.code).toBe('INSUFFICIENT_STOCK');
  });
  it('allows stock to become exactly zero', () => {
    const r = validateStockDelta(balance, delta('ITEM-1', 'WH-1', -10, -100000), policy);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.nextQuantity).toBe(0);
  });
  it('rejects invalid quantity values (NaN)', () => {
    const r = validateStockDelta(balance, delta('ITEM-1', 'WH-1', Number.NaN, 0), policy);
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.code).toBe('INVALID_QUANTITY');
  });
  it('rejects a negative inventory value', () => {
    const r = validateStockDelta(balance, delta('ITEM-1', 'WH-1', -1, -200000), policy);
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.code).toBe('NEGATIVE_STOCK_VALUE');
  });
  it('dimension mismatch rejected', () => {
    const r = validateStockDelta(balance, delta('ITEM-2', 'WH-1', -1), policy);
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.code).toBe('STOCK_DIMENSION_MISMATCH');
  });
});

/* ---------- ۲) سناریوهای اجباری فرمان روی لایهٔ دامنهٔ واقعی ---------- */
function mkData(): any {
  return {
    warehouses: [
      { id: 'wh-main', code: 'W1', title: 'انبار مرکزی', keeper: '' },
      { id: 'wh-b', code: 'W2', title: 'انبار فرعی', keeper: '' },
    ],
    invoices: [], wareMoves: [],
    items: [
      { id: 'i1', code: 'K1', title: 'روغن', unit: 'عدد', buyPrice: 100, sellPrice: 120, vatable: false },
      { id: 'i2', code: 'K2', title: 'آرد', unit: 'کیلو', buyPrice: 50, sellPrice: 70, vatable: false },
      { id: 'svc1', code: 'S1', title: 'خدمات', unit: 'ساعت', buyPrice: 0, sellPrice: 100, vatable: false, service: true },
    ],
    itemGroups: [], sanads: [], accounts: [], partners: [], checks: [], petty: [], productions: [],
  };
}
const row = (itemId: string, qty: number, price: number) =>
  ({ id: 'r' + Math.random().toString(36).slice(2), itemId, qty, price, discount: 0, vatRate: 0, vatable: false });
const invOf = (id: string, kind: any, rows: any[], extra?: object) =>
  ({ id, no: 1, date: '1405-09-20', kind, partnerId: 'p1', rows, desc: '', ...extra });
const moveOf = (id: string, kind: any, warehouseId: string, itemId: string, qty: number, unitPrice = 0, extra?: object) =>
  ({ id, no: 1, date: '1405-09-20', kind, warehouseId, itemId, qty, unitPrice, desc: '', ...extra });
const opts = (invKind: any, invNo: number, invId: string, startNo = 1, extra?: object) =>
  ({ invKind, invNo, invDate: '1405-09-20', invId, sanadId: 's' + invNo, startNo, kindLabel: 'آزمون', createdBy: undefined, ...extra });

describe('QA-04 — فروش بیش از موجودی از مسیر واقعی فاکتور مسدود می‌شود', () => {
  it('فروش ۵ با موجودی صفر → StockBlockedError (رفع یافتهٔ QA-04: موجودی −۱۶ بدون خطا)', () => {
    const d = mkData();
    expect(() => movesForInvoiceRows(d, [row('i1', 5, 120)], opts('sell', 1, 'iv1')))
      .toThrow(StockBlockedError);
  });
  it('فروش با خرید قبلی کافی مجاز است و حرکت‌ها ساخته می‌شوند', () => {
    const d = mkData();
    const buy = movesForInvoiceRows(d, [row('i1', 10, 100)], opts('buy', 1, 'iv1'));
    d.invoices.push(invOf('iv1', 'buy', buy.moves.map(m => ({ itemId: m.itemId, qty: m.qty, price: m.unitPrice })), { destWarehouseId: buy.moves[0].warehouseId, fromMoveId: undefined }));
    d.wareMoves.push(...buy.moves.map(m => ({ ...m })));
    /* فاکتور مبدأ شمرده می‌شود؛ حوالهٔ متناظر نمایشی است — موجودی = ۱۰ */
    const d2 = { ...d, invoices: [invOf('iv1', 'buy', [row('i1', 10, 100)], { destWarehouseId: 'wh-main' })], wareMoves: [] };
    expect(bookStock(d2, 'i1')).toBe(10);
    const sell = movesForInvoiceRows(d2, [row('i1', 6, 120)], opts('sell', 2, 'iv2', 2));
    expect(sell.moves.length).toBe(1);
    expect(sell.moves[0].kind).toBe('out');
    expect(sell.negativeLegs).toBe(0);
  });
  it('دو ردیف هم‌زمان (ثبت هم‌زمان دو فروش از یک تراز) — جمع با هم کنترل می‌شود', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i1', 10, 100)], { destWarehouseId: 'wh-main' }));
    /* ۶ + ۶ = ۱۲ > ۱۰ → هر ردیف به‌تنهایی مجاز است اما شبیه‌سازی با هم رد می‌کند */
    expect(() => movesForInvoiceRows(d, [row('i1', 6, 120), row('i1', 6, 120)], opts('sell', 1, 'iv1')))
      .toThrow(StockBlockedError);
    /* ۶ + ۴ = ۱۰ = موجودی → دقیقاً صفر مجاز */
    const ok = movesForInvoiceRows(d, [row('i1', 6, 120), row('i1', 4, 120)], opts('sell', 1, 'iv1'));
    expect(ok.moves.length).toBe(2);
  });
  it('مصرف مواد بیش از موجودی (تولید) رد می‌شود — assertStockDeltasAllowed', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i2', 5, 50)], { destWarehouseId: 'wh-main' }));
    expect(() => assertStockDeltasAllowed(d, [{ itemId: 'i2', warehouseId: 'wh-main', qty: 8 }], policy, 'تولید'))
      .toThrow(StockBlockedError);
  });
  it('انتقال بیش از موجودی انبار مبدأ رد می‌شود؛ انتقال مجاز سند می‌گیرد', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i1', 4, 100)], { destWarehouseId: 'wh-main' }));
    expect(() => assertStockDeltasAllowed(d, [{ itemId: 'i1', warehouseId: 'wh-main', qty: 5 }], policy, 'انتقال'))
      .toThrow(StockBlockedError);
    /* انتقال ۴ به انبار فرعی → موجودی مرکزی صفر، فرعی ۴ */
    d.wareMoves.push(moveOf('m1', 'transfer', 'wh-main', 'i1', 4, 100, { toWarehouseId: 'wh-b' }));
    expect(warehouseStock(d, 'wh-main', 'i1')).toBe(0);
    expect(warehouseStock(d, 'wh-b', 'i1')).toBe(4);
  });
  it('یک کالا در چند انبار — فروش از انبارِ با موجودی کافی مجاز، از انبار خالی رد', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i1', 7, 100)], { destWarehouseId: 'wh-b' }));
    const ok = movesForInvoiceRows(d, [row('i1', 3, 120)], opts('sell', 1, 'iv2', 1, { destWarehouseId: 'wh-b' }));
    expect(ok.moves[0].warehouseId).toBe('wh-b');
    expect(() => movesForInvoiceRows(d, [row('i1', 1, 120)], opts('sell', 2, 'iv3', 2, { destWarehouseId: 'wh-main' })))
      .toThrow(StockBlockedError);
  });
  it('واحد اعشاری مجاز است (نکتهٔ الزامی ۱ — حذف اعشار ممنوع)', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i2', 2.5, 50)], { destWarehouseId: 'wh-main' }));
    const r = movesForInvoiceRows(d, [row('i2', 1.25, 70)], opts('sell', 1, 'iv2', 1));
    expect(r.moves[0].qty).toBe(1.25);
    expect(() => movesForInvoiceRows(d, [row('i2', 2.75, 70)], opts('sell', 2, 'iv3', 2)))
      .toThrow(StockBlockedError); /* 2.5 - 2.75 = -0.25 */
  });
  it('کالای بدون خرید (تراز مفقود = صفر) فروشش رد می‌شود', () => {
    const d = mkData();
    expect(() => movesForInvoiceRows(d, [row('svc1', 1, 100)], opts('sell', 1, 'iv1')))
      .toThrow(StockBlockedError);
  });
  it('برگشت خرید بیش از موجودی رد می‌شود (بند ۲.۳ — برگشت به فروشنده)', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i1', 2, 100)], { destWarehouseId: 'wh-main' }));
    expect(() => movesForInvoiceRows(d, [row('i1', 3, 100)], opts('buyReturn', 1, 'iv2', 1)))
      .toThrow(StockBlockedError);
  });
});

/* ---------- ۳) اثر معکوس حذف/ابطال اسناد ورودی ---------- */
describe('حذف/ابطال اسناد ورودی نباید موجودی را منفی کند', () => {
  it('حذف فاکتور خریدِ فروخته‌شده مسدود می‌شود', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i1', 10, 100)], { destWarehouseId: 'wh-main' }));
    d.invoices.push(invOf('iv2', 'sell', [row('i1', 6, 120)], { destWarehouseId: 'wh-main' }));
    expect(() => assertInvoicesRemovalAllowed(d, [d.invoices[0]], policy, 'حذف خرید'))
      .toThrow(StockBlockedError); /* پس از حذف خرید: ۱۰−۶ → ۴−۱۰ = −۶ */
  });
  it('حذف فاکتور خریدِ دست‌نخورده مجاز است (اثر معکوس دقیق)', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i1', 10, 100)], { destWarehouseId: 'wh-main' }));
    expect(assertInvoicesRemovalAllowed(d, [d.invoices[0]], policy, 'حذف خرید').negativeLegs).toBe(0);
  });
  it('حذف رسید ورودیِ مصرف‌شده مسدود می‌شود (assertMovesRemovalAllowed)', () => {
    const d = mkData();
    /* رسید مبدأ ۱۰ واحد + مصرف ۸ واحد → موجودی ۲؛ حذف رسید → ۲−۱۰ = −۸ → مسدود */
    const receipt = moveOf('m1', 'in', 'wh-main', 'i1', 10, 100);
    d.wareMoves.push(receipt);
    d.wareMoves.push(moveOf('m2', 'consume', 'wh-main', 'i1', 8, 100));
    expect(warehouseStock(d, 'wh-main', 'i1')).toBe(2);
    expect(() => assertMovesRemovalAllowed(d, [receipt], policy, 'حذف رسید'))
      .toThrow(StockBlockedError);
    /* رسیدِ مصرف‌نشده حذفش مجاز است (۱۰ → صفر، دقیقاً صفر مجاز) */
    const d2 = mkData();
    const receipt2 = moveOf('m3', 'in', 'wh-main', 'i1', 10, 100);
    d2.wareMoves.push(receipt2);
    expect(assertMovesRemovalAllowed(d2, [receipt2], policy, 'حذف رسید').negativeLegs).toBe(0);
  });
  it('حذف انتقال وقتی انبار مقصد خالی شده مسدود می‌شود', () => {
    const d = mkData();
    d.wareMoves.push(moveOf('m1', 'transfer', 'wh-main', 'i1', 5, 100, { toWarehouseId: 'wh-b' }));
    d.wareMoves.push(moveOf('m2', 'out', 'wh-b', 'i1', 5, 120));
    expect(() => assertMovesRemovalAllowed(d, [d.wareMoves[0]], policy, 'حذف انتقال'))
      .toThrow(StockBlockedError);
  });
});

/* ---------- ۴) مجوز صریح مدیر (بند ۲.۳ — فعال‌سازی با ثبت هشدار/Audit) ---------- */
describe('allowNegativeStock=true فقط با تنظیم صریح مدیر', () => {
  it('با مجوز مدیر، فروش بیش از موجودی عبور می‌کند اما تعداد پای‌های منفی را برمی‌گرداند (برای Audit)', () => {
    const d = mkData();
    const r = movesForInvoiceRows(d, [row('i1', 16, 120)], opts('sell', 1, 'iv1', 1, { policy: allowPolicy }));
    expect(r.moves.length).toBe(1);
    expect(r.negativeLegs).toBe(1);
    expect(bookStock({ invoices: [invOf('iv1', 'sell', [row('i1', 16, 120)], { destWarehouseId: 'wh-main' })], wareMoves: [] }, 'i1')).toBe(-16);
  });
  it('ارزش ریالی منفی حتی با مجوز مدیر ممنوع می‌ماند (بهای منفی بی‌معناست)', () => {
    const r = validateStockDelta(balance, delta('ITEM-1', 'WH-1', -1, -200000), allowPolicy);
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.code).toBe('NEGATIVE_STOCK_VALUE');
  });
  it('پیام خطا شامل کالا/انبار/موجودی/درخواستی است (بند ۲.۶ فرمان)', () => {
    const msg = formatInsufficientStockMessage({ itemName: 'روغن', warehouseName: 'انبار مرکزی', available: 2, requested: 5, opLabel: 'فاکتور فروش شماره ۱' });
    expect(msg).toContain('روغن');
    expect(msg).toContain('انبار مرکزی');
    expect(msg).toContain('2');
    expect(msg).toContain('5');
    expect(msg).toContain('هیچ سند');
  });
});

/* ---------- ۵) تغییر تاریخ سند — بی‌اثر بر موجودی (توضیح بند ۲.۳ فرمان) ---------- */
describe('تغییر تاریخ سند و ناسازگاری تاریخی', () => {
  it('موجودی دفتری در این معماری as-of-now است (بدون فیلتر تاریخ) — تغییر تاریخ اختلال تاریخی در موجودی ایجاد نمی‌کند', () => {
    const d = mkData();
    d.invoices.push(invOf('iv1', 'buy', [row('i1', 5, 100)], { destWarehouseId: 'wh-main', date: '1405-01-01' }));
    const before = bookStock(d, 'i1');
    d.invoices[0].date = '1405-12-29';
    expect(bookStock(d, 'i1')).toBe(before);
  });
});
