/* ============================================================
   ممیزی v7.5.0 (فاز ۱ — رفع P0/QA-04) — لایهٔ دامنهٔ سیاست موجودی
   خالص و بدون وابستگی به Zustand/DOM تا در vitest قابل تست واحد باشد؛
   lib/rules.ts و ماژول‌های ثبت از این توابع استفاده می‌کنند تا هیچ
   فرم یا مسیر دیگری نتواند کنترل موجودی را دور بزند (بند ۲.۲ فرمان).
   الگوی الزامی فرمان (بخش ۲.۴) با دو سازگاری مستند:
   ۱) واحدهای اعشاری مجازند (unit2/ضریب کالا) → به‌جای isSafeInteger
      از Number.isFinite + گردکردن به ۶ رقم اعشار استفاده می‌شود
      (نکتهٔ الزامی ۱ فرمان: تعداد اعشاری بدون دلیل حذف نمی‌شود).
   ۲) تراز مفقود = صفر (کالای تازه در انبار تازه) — نه STOCK_BALANCE_NOT_FOUND.
   ارزش ریالی: در معماری فعلی value ذخیره نمی‌شود و از qty×میانگین موزون
   استخراج می‌شود؛ چون qty و بهای واحد هرگز منفی نمی‌شوند (کنترل در همین
   ماژول و فرم‌ها)، ارزش منفی غیرممکن است — API ارزش برای فاز SQLite نگه داشته شده. */

export type StockPolicy = { allowNegativeStock: boolean };

export type StockBalance = {
  itemId: string;
  warehouseId: string;
  quantity: number;
  valueMinor: number;
};

export type StockDelta = {
  itemId: string;
  warehouseId: string;
  quantityDelta: number;
  valueDeltaMinor: number;
};

export type StockValidationResult =
  | { ok: true; nextQuantity: number; nextValueMinor: number }
  | {
      ok: false;
      code: string;
      message: string;
      availableQuantity: number;
      requestedQuantity: number;
    };

/** گردکردن به ۶ رقم اعشار برای خنثی‌کردن خطای شناور (واحدهای اعشاری) */
function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/** اعتبارسنجی یک دلتای موجودی در برابر تراز فعلی — خالص */
export function validateStockDelta(
  balance: StockBalance,
  delta: StockDelta,
  policy: StockPolicy
): StockValidationResult {
  if (balance.itemId !== delta.itemId || balance.warehouseId !== delta.warehouseId) {
    return {
      ok: false,
      code: 'STOCK_DIMENSION_MISMATCH',
      message: 'ابعاد کالا یا انبار با موجودی تطبیق ندارد.',
      availableQuantity: balance.quantity,
      requestedQuantity: Math.abs(delta.quantityDelta),
    };
  }

  if (!Number.isFinite(delta.quantityDelta)) {
    return {
      ok: false,
      code: 'INVALID_QUANTITY',
      message: 'مقدار گردش انبار معتبر نیست.',
      availableQuantity: balance.quantity,
      requestedQuantity: Math.abs(delta.quantityDelta),
    };
  }

  if (!Number.isFinite(delta.valueDeltaMinor)) {
    return {
      ok: false,
      code: 'INVALID_STOCK_VALUE',
      message: 'ارزش ریالی گردش انبار معتبر نیست.',
      availableQuantity: balance.quantity,
      requestedQuantity: Math.abs(delta.quantityDelta),
    };
  }

  const nextQuantity = round6(balance.quantity + delta.quantityDelta);
  const nextValueMinor = round6(balance.valueMinor + delta.valueDeltaMinor);

  if (!Number.isFinite(nextQuantity) || Math.abs(nextQuantity) > Number.MAX_SAFE_INTEGER ||
      !Number.isFinite(nextValueMinor) || Math.abs(nextValueMinor) > Number.MAX_SAFE_INTEGER) {
    return {
      ok: false,
      code: 'STOCK_OVERFLOW',
      message: 'مقدار یا ارزش موجودی از محدوده مجاز خارج شده است.',
      availableQuantity: balance.quantity,
      requestedQuantity: Math.abs(delta.quantityDelta),
    };
  }

  if (!policy.allowNegativeStock && nextQuantity < 0) {
    return {
      ok: false,
      code: 'INSUFFICIENT_STOCK',
      message: 'موجودی کافی برای ثبت این عملیات وجود ندارد.',
      availableQuantity: balance.quantity,
      requestedQuantity: Math.abs(delta.quantityDelta),
    };
  }

  /* ارزش منفی ممنوع است حتی وقتی موجودی منفی مجاز شده (تنظیم مدیر) —
     ارزش منفی یعنی بهای واحد منفی که بی‌معناست؛ خطای ورودی است */
  if (nextValueMinor < -1e-6) {
    return {
      ok: false,
      code: 'NEGATIVE_STOCK_VALUE',
      message: 'ارزش ریالی موجودی نمی‌تواند منفی شود.',
      availableQuantity: balance.quantity,
      requestedQuantity: Math.abs(delta.quantityDelta),
    };
  }

  return { ok: true, nextQuantity, nextValueMinor };
}

export type InventoryOperation = {
  id: string;
  changes: StockDelta[];
};

export type InventoryOperationResult =
  | { ok: true; negativeLegs: number }
  | {
      ok: false;
      code: string;
      message: string;
      itemId?: string;
      warehouseId?: string;
      availableQuantity: number;
      requestedQuantity: number;
    };

/** اعتبارسنجی یک عملیات چنددلتایی با شبیه‌سازی ترتیبی — خالص
 *  (دو ردیف هم‌زمان از یک تراز واحد باید با هم کنترل شوند، نه هرکدام جدا) */
export function validateInventoryOperation(
  balances: StockBalance[],
  operation: InventoryOperation,
  policy: StockPolicy
): InventoryOperationResult {
  const simulated = new Map<string, StockBalance>();
  let negativeLegs = 0;

  for (const balance of balances) {
    simulated.set(`${balance.itemId}:${balance.warehouseId}`, { ...balance });
  }

  for (const change of operation.changes) {
    const key = `${change.itemId}:${change.warehouseId}`;
    /* سازگاری مستند ۲: تراز مفقود = صفر (کالای تازه/انبار تازه) — فروش از تراز صفر رد می‌شود */
    const current = simulated.get(key) || {
      itemId: change.itemId, warehouseId: change.warehouseId, quantity: 0, valueMinor: 0,
    };

    const result = validateStockDelta(current, change, policy);

    if (!result.ok) {
      const bad = result as { code: string; message: string; availableQuantity: number; requestedQuantity: number };
      return {
        ok: false,
        code: bad.code,
        message: bad.message,
        itemId: change.itemId,
        warehouseId: change.warehouseId,
        availableQuantity: bad.availableQuantity,
        requestedQuantity: bad.requestedQuantity,
      };
    }

    if (result.nextQuantity < 0) negativeLegs++;

    simulated.set(key, {
      ...current,
      quantity: result.nextQuantity,
      valueMinor: result.nextValueMinor,
    });
  }

  return { ok: true, negativeLegs };
}

/** پیام خطای موجودی ناکافی — قابل‌فهم برای کاربر (بند ۲.۶ فرمان) */
export function formatInsufficientStockMessage(params: {
  itemName: string;
  warehouseName: string;
  available: number;
  requested: number;
  opLabel?: string;
}): string {
  return (
    `${params.opLabel ? params.opLabel + ' — ' : ''}موجودی کالا کافی نیست و ثبت انجام نشد (هیچ سند یا گردشی ذخیره نشد).\n` +
    `کالا: ${params.itemName}\n` +
    `انبار: ${params.warehouseName}\n` +
    `موجودی قابل استفاده: ${params.available}\n` +
    `مقدار درخواستی: ${params.requested}`
  );
}
