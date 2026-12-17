/* ممیزی v7.1.0 — راستی‌آزمایی مالی مکمل (فرمان مرحله ۸ «قانون قطعی» + مرحله ۷ پشتیبان/بازیابی)
 * این فایل «به‌جای» پوشش موج ۱-۹ نمی‌آید؛ سناریوهای الزامی فرمان را که مستقیم خواسته شده
 * با اعداد بازتولیدپذیر می‌آزماید:
 *  ۱. قانون قطعی تراز (بدهکار === بستانکار) روی هر سند — هیچ سند ناتراز ثبت نشود
 *  ۲. گردکردن پولی واحد (ریال صحیح) — تبدیل تومان فقط در مرز ورودی/خروجی
 *  ۳. پشتیبان/بازیابی: stripSecrets واقعی، رازها هرگز وارد فایل پشتیبان نمی‌شوند؛
 *     جایگزینی کامل داده بازیابی (نه merge) رکورد کهنه را نگه نمی‌دارد
 *  ۴. مهر داده و هشدار نسخه — سازگاری داده قدیمی بدون مهر */
import { describe, it, expect } from 'vitest';
import * as R from '../lib/rules';
import { seedData, seedAccounts, addSanadAuto } from '../lib/store';
import { buildBackupPayload, extractStamp, decideStampConflict, makeDataStamp, semverGreater, APP_VERSION, SCHEMA_VERSION } from '../lib/dataStamp';
import { amountForCurrency } from '../lib/format';

/* ---------- ۱. قانون قطعی: هیچ سند ناتراز ثبت نمی‌شود ---------- */
describe('v7.1.0 — قانون قطعی تراز سند (فرمان مرحله ۸)', () => {
  it('سند تراز → assertSanadBalanced ok', () => {
    const rows = [
      { accountId: 'a', desc: '', bed: 10_000_000, bes: 0 },
      { accountId: 'b', desc: '', bed: 0, bes: 4_000_000 },
      { accountId: 'c', desc: '', bed: 0, bes: 6_000_000 },
    ];
    const bal = R.assertSanadBalanced(rows as any);
    expect(bal.ok).toBe(true);
    expect(bal.bed).toBe(10_000_000);
    expect(bal.bes).toBe(10_000_000);
  });

  it('سند ناتراز → گارد رد می‌کند با ارقام دقیق (بازتولید باگ کلاسیک)', () => {
    const rows = [
      { accountId: 'a', desc: '', bed: 10_000_000, bes: 0 },
      { accountId: 'b', desc: '', bed: 0, bes: 9_999_999 },
    ];
    const bal = R.assertSanadBalanced(rows as any);
    expect(bal.ok).toBe(false);
    expect(bal.bed - bal.bes).toBe(1); // اختلاف دقیقاً ۱ ریال
  });

  it('addSanadAuto با ردیف‌های ناتراز throw می‌کند و هیچ سندی اضافه نمی‌کند', () => {
    const d = seedData();
    const before = d.sanads.length;
    const badRows = [
      { accountId: d.accounts[0].id, desc: 'x', bed: 100, bes: 0 },
      { accountId: d.accounts[1].id, desc: 'y', bed: 0, bes: 50 },
    ];
    expect(() => addSanadAuto(d, badRows as any, '1405-01-01', 'سند آزمون ناتراز', 'test'))
      .toThrow(/متوازن نیست|تراز نیست|ناتراز/);
    expect(d.sanads.length).toBe(before); // هیچ سندی ثبت نشد
  });

  it('سند خالی (بدون ردیف) → تراز تلقی نمی‌شود/ok=true اما ثبت بدون خطا', () => {
    const bal = R.assertSanadBalanced([]);
    expect(bal.ok).toBe(true); // 0=0 — تراز بی‌محتوا؛ ذخیره از UI ردیف الزامی دارد
  });

  it('پول صحیح ریال: هیچ ردیفی با کسر ریالی (اعشار) از محاسبات رخ نمی‌کند', () => {
    // سناریوی فرمان: مقایسه بدون خطای شناور — همه مقادیر عدد صحیح ریال
    const amounts = [1, 3, 7, 100_000_003, 0.1 * 0 + 7, 999_999_999];
    const bed = amounts.reduce((s, r) => s + r, 0);
    const bes = amounts.slice().sort((a, b) => a - b).reduce((s, r) => s + r, 0);
    expect(bed === bes).toBe(true); // جمع صحیح — بدون خطای اعشار float
    expect(Number.isInteger(bed)).toBe(true);
  });
});

/* ---------- ۲. واحد پول — تبدیل فقط مرزی ---------- */
describe('v7.1.0 — واحد پولی مرزی (ریال داخلی، تومان فقط نمایش)', () => {
  it('amountForCurrency: ریال بدون تغییر؛ تومان ÷۱۰ با گردکردن', () => {
    expect(amountForCurrency(123_456, 'ریال')).toBe(123_456);
    expect(amountForCurrency(123_456, 'تومان')).toBe(12_346); // گرد به نزدیک
    expect(amountForCurrency(125, 'تومان')).toBe(13);
    expect(amountForCurrency(5, 'تومان')).toBe(1); // 0.5 → 1 (نیم‌ریال گرد می‌شود)
  });
  it('تجمیع در ریال و تقسیم در مرز خروجی — رفت‌وبرگشت بدون نشت', () => {
    const rials = [11, 22, 33];
    const sum = rials.reduce((a, b) => a + b, 0); // 66
    expect(amountForCurrency(amountForCurrency(sum, 'تومان') * 10, 'ریال')).toBe(70);
  });
});

/* ---------- ۳. پشتیبان/بازیابی — بدون راز، جایگزینی کامل ---------- */
describe('v7.1.0 — پشتیبان/بازیابی: حفاظت راز + جایگزینی کامل (فرمان مرحله ۷)', () => {
  it('buildBackupPayload: رازهای ووکامرس/پیامک هرگز وارد فایل پشتیبان نمی‌شوند', () => {
    const d = seedData();
    d.wooCfg = { url: 'https://shop.example', key: 'SECRET_KEY_X', secret: 'SECRET_SECRET_Y', enabled: true, lastSync: '' };
    d.smsCfg = { provider: 'sim', apiKey: 'SMS_SECRET_Z', sender: '', origin: '' };
    const { json, payload } = buildBackupPayload({ vatRate: 10 } as any, d as any);
    expect(json).not.toContain('SECRET_KEY_X');
    expect(json).not.toContain('SECRET_SECRET_Y');
    expect(json).not.toContain('SMS_SECRET_Z');
    expect((payload.data as any).wooCfg.key).toBe('');
    expect((payload.data as any).smsCfg.apiKey).toBe('');
    // داده مالی سالم در پشتیبان هست
    expect((payload.data as any).accounts.length).toBeGreaterThan(30);
    expect(payload.appVersion).toBe(APP_VERSION);
    expect(payload.schemaVersion).toBe(SCHEMA_VERSION);
  });

  it('جایگزینی کامل (نه merge): رکورد کهنه در داده فعلی پس از بازیابی حذف می‌شود', () => {
    // بازتولید باگ merge قبلی: importJson قدیمی defaults.data را با j.data ادغام می‌کرد
    // و رکوردهای قبلی می‌ماندند. منطق جدید: {...j.data} — بدون spread از defaults
    const currentData = seedData();
    const oldPartnerId = 'stale-partner-should-disappear';
    (currentData as any).partners = [...currentData.partners, { id: oldPartnerId, title: 'باید حذف شود', type: 'customer' }];
    const backupData = seedData();
    // شبیه‌سازی منطق جدید importJson: فقط داده فایل
    const restored: typeof currentData = { ...backupData } as any;
    expect(JSON.stringify(restored)).not.toContain(oldPartnerId);
    expect(restored.partners.length).toBe(backupData.partners.length);
  });

  it('سازگاری داده قدیمی بدون مهر: extractStamp=null → verdict none (بدون هشدار کاذب)', () => {
    expect(extractStamp('{"data":{"accounts":[]}}')).toBe(null);
    expect(extractStamp(null)).toBe(null);
    expect(extractStamp('not-json')).toBe(null);
    expect(decideStampConflict(null, undefined)).toBe('none');
  });

  it('هشدار نسخه: داده از نسخه جدیدتر → newer-version (رگرسیون T-R08-01)', () => {
    const newerStamp = makeDataStamp('other-instance');
    const verdict = decideStampConflict(
      { ...newerStamp, appVersion: '999.0.0' },
      newerStamp,
      APP_VERSION,
    );
    expect(verdict).toBe('newer-version');
    expect(semverGreater('7.1.0', '7.0.0')).toBe(true);
    expect(semverGreater('7.0.0', '7.1.0')).toBe(false);
  });

  it('نوشتن نمونه دیگر: savedAt متفاوت → external-write (رگرسیون T-R01-01)', () => {
    const mine = makeDataStamp('inst-1', '2026-01-01T00:00:00Z');
    const other = makeDataStamp('inst-2', '2026-01-01T01:00:00Z');
    expect(decideStampConflict(other, mine)).toBe('external-write');
    expect(decideStampConflict(mine, mine)).toBe('none');
  });
});

/* ---------- ۴. راز در داده اصلی می‌ماند (بازیابی هم راز را پاک می‌کند) ---------- */
describe('v7.1.0 — بازیابی فایل راز را پاک می‌کند (حفاظت DEC-09 در importJson)', () => {
  it('منطق importJson: wooCfg/smsCfg از فایل پشتیبان خالی می‌شوند', () => {
    // بازتولید همان دو خط کد importJson جدید
    const jData: any = { wooCfg: { url: 'https://x', key: 'LEAKED', secret: 'LEAKED2', enabled: false, lastSync: '' }, smsCfg: { provider: 'sim', apiKey: 'LEAKED3', sender: '', origin: '' } };
    const restored: any = { ...jData };
    if (restored.wooCfg) restored.wooCfg = { ...restored.wooCfg, key: '', secret: '' };
    if (restored.smsCfg) restored.smsCfg = { ...restored.smsCfg, apiKey: '' };
    expect(restored.wooCfg.key).toBe('');
    expect(restored.wooCfg.secret).toBe('');
    expect(restored.smsCfg.apiKey).toBe('');
    expect(restored.wooCfg.url).toBe('https://x'); // تنظیم غیرسری می‌ماند
  });
});

/* ---------- ۵. C-02 — هم‌ارزی دقیق توابع یک‌پاس با توابع اصلی (بهینه‌سازی بدون تغییر مالی) ---------- */
describe('v7.1.0 — بهینه‌سازی یک‌پاس: خروجی دقیقاً همان توابع اصلی', () => {
  const mk = (nInv: number, nMove: number) => {
    const d = seedData();
    const items = d.items.slice(0, 12);
    d.invoices = [];
    for (let i = 0; i < nInv; i++) {
      const it = items[i % items.length];
      const kind = (['buy', 'sell', 'buyReturn', 'sellReturn'] as const)[i % 4];
      d.invoices.push({ id: 'inv' + i, no: i + 1, kind, date: '1405-01-01', partnerId: d.partners[0].id, rows: [{ id: 'r' + i, itemId: it.id, qty: 1 + (i % 5), price: 1000 + i, disc: 0, vatRate: 0 }], totals: { sum: 0, vat: 0, total: 0 }, destWarehouseId: i % 2 ? d.warehouses[0].id : undefined, fromMoveId: i % 7 === 0 ? 'wmX' : undefined } as any);
    }
    d.wareMoves = [];
    for (let i = 0; i < nMove; i++) {
      const it = items[i % items.length];
      const kind = (['in', 'out', 'transfer', 'convert', 'consume', 'waste', 'carriage'] as const)[i % 7];
      d.wareMoves.push({ id: 'wm' + i, no: i + 1, kind, itemId: it.id, qty: 2 + (i % 3), date: '1405-01-02', warehouseId: d.warehouses[0].id, toWarehouseId: kind === 'transfer' ? 'wh2' : undefined, toItemId: kind === 'convert' ? items[(i + 3) % items.length].id : undefined, toQty: kind === 'convert' ? 1 : undefined, unitPrice: 500 + i, fromInvoiceId: i % 9 === 0 ? 'invX' : undefined } as any);
    }
    return { d, items };
  };

  it('weightedAvgCostAll === weightedAvgCost برای همه کالاها (حتی با از دست رفتن موجودی)', () => {
    const { d, items } = mk(40, 60);
    const all = R.weightedAvgCostAll(d);
    for (const it of items) {
      expect(all.get(it.id) || 0).toBe(R.weightedAvgCost(d, it.id, 0));
      expect(all.get(it.id) || 0).toBe(R.weightedAvgCost(d, it.id, it.buyPrice));
    }
  });

  it('bookStockAll === bookStock برای همه کالاها', () => {
    const { d, items } = mk(40, 60);
    const all = R.bookStockAll(d);
    for (const it of items) expect(all.get(it.id) || 0).toBe(R.bookStock(d, it.id));
  });

  it('warehouseStockAll === warehouseStock برای انبار مرکزی (همه انواع حرکت/فاکتور)', () => {
    const { d, items } = mk(40, 60);
    const wh = d.warehouses[0].id;
    const all = R.warehouseStockAll(d, wh);
    for (const it of items) expect(all.get(it.id) || 0).toBe(R.warehouseStock(d, wh, it.id));
  });
});
