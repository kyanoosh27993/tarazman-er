/* ممیزی v7.5.0 — فاز ۳ (GAP-01 سال مالی + GAP-02 لوگوی شرکت)
 * تست‌های الزامی فرمان بخش ۴: ایجاد/هم‌پوشانی/باز یا بسته/سال فعال/گارد ثبت سند خارج
 * از سال مالی (گارد مرکزی addSanadAuto — همهٔ مسیرها) + لوگو (فرمت/حجم) + بازیابی */
import { describe, it, expect } from 'vitest';
import {
  validateFiscalYearsForCreate, openFiscalYearOfDate, fiscalDocCounts,
  validateCompanyLogo, type FiscalYear,
} from '../lib/rules';
import { addSanadBalancedDataFactory } from './helpers-fy';
import { validateRestorePayload } from '../lib/restoreValidate';
import { SCHEMA_VERSION, APP_VERSION } from '../lib/dataStamp';

/* ---------- GAP-01 — سال مالی ---------- */
describe('GAP-01 — فرم/کنترل سال مالی (بند ۴.۱ فرمان)', () => {
  const fy = (id: string, title: string, start: string, end: string, status: 'open' | 'closed' = 'open'): FiscalYear =>
    ({ id, title, start, end, status });

  it('ایجاد سال مالی معتبر مجاز است', () => {
    expect(validateFiscalYearsForCreate([], '1405/01/01', '1405/12/29').ok).toBe(true);
  });

  it('شروع بعد از پایان رد می‌شود', () => {
    const r = validateFiscalYearsForCreate([], '1405/12/01', '1405/01/01');
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.error).toContain('قبل از تاریخ پایان');
  });

  it('هم‌پوشانی با سال موجود رد می‌شود (بند ۴.۱ — جلوگیری از هم‌پوشانی غیرمجاز)', () => {
    const list = [fy('fy1405', 'سال مالی ۱۴۰۵', '1405/01/01', '1405/12/29')];
    expect(validateFiscalYearsForCreate(list, '1405/06/01', '1406/12/29').ok).toBe(false);
    expect(validateFiscalYearsForCreate(list, '1404/12/15', '1405/02/01').ok).toBe(false);
    /* سال مجاور بدون هم‌پوشانی مجاز است */
    expect(validateFiscalYearsForCreate(list, '1406/01/01', '1406/12/29').ok).toBe(true);
    /* ویرایش خود سال (excludeId) با بازهٔ خودش مجاز است */
    expect(validateFiscalYearsForCreate(list, '1405/01/01', '1405/12/29', 'fy1405').ok).toBe(true);
  });

  it('openFiscalYearOfDate: سال بازِ شامل تاریخ؛ سال بسته شمرده نمی‌شود', () => {
    const list = [
      fy('fy1404', '۱۴۰۴', '1404/01/01', '1404/12/30', 'closed'),
      fy('fy1405', '۱۴۰۵', '1405/01/01', '1405/12/29', 'open'),
    ];
    expect(openFiscalYearOfDate(list, '1405/09/20')?.id).toBe('fy1405');
    expect(openFiscalYearOfDate(list, '1404/06/01')).toBe(null); /* سال بسته */
    expect(openFiscalYearOfDate(list, '1406/05/01')).toBe(null); /* خارج همه */
    expect(openFiscalYearOfDate([], '1405/09/20')).toBe(null); /* بدون تعریف — گارد بی‌اثر */
  });

  it('گارد مرکزی ثبت سند: بدون سال مالی → بدون کنترل (سازگاری داده‌های قدیمی)', () => {
    const data = addSanadBalancedDataFactory();
    expect(data.raw().fiscalYears.length).toBe(0);
    /* سند ثبت می‌شود بدون خطا — چون سال مالی تعریف نشده */
    expect(() => data.addSanadAuto('1405/09/20')).not.toThrow();
  });

  it('گارد مرکزی ثبت سند: سند خارج از سال مالی باز → رد با پیام صریح (هیچ فرمی نمی‌تواند دور بزند)', () => {
    const data = addSanadBalancedDataFactory();
    data.setFiscalYears([fy('fy1405', '۱۴۰۵', '1405/01/01', '1405/12/29', 'open')]);
    expect(() => data.addSanadAuto('1405/06/01')).not.toThrow();
    expect(() => data.addSanadAuto('1407/03/01')).toThrow(/خارج از همهٔ سال‌های مالی باز/);
    /* سال بسته هم پذیرفته نمی‌شود */
    data.setFiscalYears([fy('fy1405', '۱۴۰۵', '1405/01/01', '1405/12/29', 'closed')]);
    expect(() => data.addSanadAuto('1405/06/01')).toThrow(/خارج از همهٔ سال‌های مالی باز/);
  });

  it('گزارش شمارش اسناد هر سال مالی (بند ۴.۱ — گزارش اسناد سال مالی)', () => {
    const data = addSanadBalancedDataFactory();
    data.setFiscalYears([fy('fy1405', '۱۴۰۵', '1405/01/01', '1405/12/29')]);
    data.addSanadAuto('1405/05/01');
    data.addSanadAuto('1405/08/15');
    /* سند خارج بازه اصلاً ثبت نمی‌شود (گارد مرکزی — همان بالا) */
    expect(() => data.addSanadAuto('1406/02/01')).toThrow(/سال‌های مالی باز/);
    const c = fiscalDocCounts(data.raw(), fy('fy1405', '۱۴۰۵', '1405/01/01', '1405/12/29'));
    expect(c.sanads).toBe(2);
  });
});

/* ---------- GAP-02 — لوگوی شرکت ---------- */
describe('GAP-02 — لوگوی شرکت (بند ۴.۲ فرمان)', () => {
  const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  it('PNG data-URL معتبر پذیرفته می‌شود', () => {
    expect(validateCompanyLogo(png1x1).ok).toBe(true);
  });

  it('SVG ناشناس/فرمت دیگر رد می‌شود (فرمان: بدون پاک‌سازی SVG قرار داده نمی‌شود)', () => {
    expect(validateCompanyLogo('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=').ok).toBe(false);
    expect(validateCompanyLogo('data:text/html;base64,PGgxPg==').ok).toBe(false);
    expect(validateCompanyLogo('http://evil/x.png').ok).toBe(false);
  });

  it('حجم بیش از ۴۰۰KB رد می‌شود', () => {
    const big = 'data:image/png;base64,' + 'A'.repeat(600 * 1024); /* ≈۴۵۰KB بایت */
    expect(validateCompanyLogo(big).ok).toBe(false);
  });
});

/* ---------- بازیابی: کنترل سال مالی در Restore ---------- */
describe('بازیابی — اعتبارسنجی سال مالی (کنترل Backup/Restore بند ۴.۱)', () => {
  const base = (dataExtra: Record<string, unknown>) => ({
    app: 'tarazman-er', appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION, exportedAt: '2026-12-20T00:00:00Z',
    settings: { theme: 'dark', blur: 12 },
    data: {
      accounts: [{ id: 'a1', code: '1101', title: 'صندوق' }, { id: 'a2', code: '1102', title: 'بانک' }],
      sanads: [{ id: 's1', no: 1, date: '2026-01-01', desc: 'x', status: 'final', rows: [{ id: 'r1', accountId: 'a1', desc: 'د', bed: 100, bes: 0 }, { id: 'r2', accountId: 'a2', desc: 'ب', bed: 0, bes: 100 }] }],
      partners: [{ id: 'p1', title: 'مشتری' }],
      invoices: [{ id: 'i1', no: 1, date: '2026-01-01', kind: 'sell', partnerId: 'p1', rows: [{ id: 'ir1', itemId: 'it1', qty: 1, price: 100 }], desc: '' }],
      items: [{ id: 'it1', code: '01-01-01-001', title: 'کالا' }],
      checks: [{ id: 'c1', no: 1, partnerId: 'p1', status: 'inhand', desc: '' }],
      roles: [{ id: 'ro1', title: 'مدیر', perms: ['*.*'] }],
      users: [{ id: 'u1', username: 'admin', fullName: 'مدیر', roleId: 'ro1', active: true, passwordHash: '' }],
      warehouses: [{ id: 'w1', code: 'W1', title: 'انبار مرکزی', keeper: '' }],
      wareMoves: [{ id: 'm1', no: 1, date: '2026-01-01', kind: 'in', warehouseId: 'w1', itemId: 'it1', qty: 5, unitPrice: 10, desc: '' }],
      counters: { sanad: 2 },
      company: { title: 'شرکت' },
      wooCfg: { url: 'https://x', key: 'ck', secret: 'cs', enabled: false, lastSync: '' },
      smsCfg: { apiKey: 'secret-api' },
      ...dataExtra,
    },
  });

  it('فهرست سال مالی نامعتبر (نه آرایه) رد می‌شود', () => {
    const v = validateRestorePayload(base({ fiscalYears: 'bad' }));
    expect(v.ok).toBe(false);
    if (v.ok === false) expect(v.errors.join(' ')).toContain('آرایه');
  });

  it('شناسه تکراری/هم‌پوشانی سال‌ها رد می‌شود', () => {
    const dup = validateRestorePayload(base({ fiscalYears: [
      { id: 'f1', title: 'الف', start: '1405/01/01', end: '1405/12/29', status: 'open' },
      { id: 'f1', title: 'ب', start: '1406/01/01', end: '1406/12/29', status: 'open' },
    ] }));
    expect(dup.ok).toBe(false);
    if (dup.ok === false) expect(dup.errors.join(' ')).toContain('تکراری');

    const ovl = validateRestorePayload(base({ fiscalYears: [
      { id: 'f1', title: 'الف', start: '1405/01/01', end: '1406/06/01', status: 'open' },
      { id: 'f2', title: 'ب', start: '1406/01/01', end: '1406/12/29', status: 'open' },
    ] }));
    expect(ovl.ok).toBe(false);
    if (ovl.ok === false) expect(ovl.errors.join(' ')).toContain('هم‌پوشانی');
  });

  it('activeFiscalYearId به سال ناموجود → هشدار و خالی‌شدن (نه رد کل بازیابی)', () => {
    const v = validateRestorePayload(base({
      fiscalYears: [{ id: 'f1', title: 'الف', start: '1405/01/01', end: '1405/12/29', status: 'open' }],
      activeFiscalYearId: 'ghost',
    }));
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.warnings.join(' ')).toContain('سال مالی فعال');
    if (v.ok) expect((v.data as Record<string, unknown>).activeFiscalYearId).toBe('');
  });
});
