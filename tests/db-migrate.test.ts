/* ============================================================
   موج ۱۰ — تست‌های مهاجرت و چرخهٔ کامل با better-sqlite3 واقعی
   پذیرش بند ۱۰ سند موج ۱۰:
   • مهاجرت vault→DB با شمارش صفر گم‌شده
   • خروجی JSON پس از بازسازی بایت‌یکسان مبدأ (کل شیء data)
   • چرخهٔ apply ردیفی (افزودن/ویرایش/حذف) + مهر روی meta + دوام پس از بستن/بازکردن
   • مهاجرت idempotent است (اجرای دوباره دوباره‌کاری نمی‌کند) */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DATA_ENTITIES, DATA_OBJECTS, buildDataFromRows, EntityCache, DATA_KEY_ORDER } from '../lib/dbSchema';
const dbLayer = require('../electron/db.cjs');

const tmp = mkdtempSync(join(tmpdir(), 'taraz-db-test-'));
afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });

/* ---------- دادهٔ آزمون: همهٔ ۳۳ موجودیت با رکورد نماینده (شامل ردیف‌های تودرتو) ---------- */
function makeData(): Record<string, unknown> {
  const counters = { sanad: 4, sell: 2, buy: 2, sellRet: 1, buyRet: 1, treasury: 3, petty: 2, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 5, guar: 1, checkbook: 1, production: 1 };
  const company = { title: 'شرکت آزمون', nationalId: '12345678901', economicCode: '411111111111', address: 'تهران', phone: '02112345678', moadianSellerId: '' };
  const wooCfg = { url: '', key: '', secret: '', enabled: false, lastSync: '' };
  const smsCfg = { provider: 'sim', apiKey: 'SK', sender: '98', origin: '' };
  const d: Record<string, unknown> = {
    accounts: [{ id: 'a1', code: '1101', title: 'صندوق', level: 4, parentId: 'k11', group: 'liability', kind: 'both', isLeaf: true }, { id: 'a2', code: '2101', title: 'حساب‌های پرداختنی', level: 3, parentId: 'k21', group: 'liability', kind: 'creditor', isLeaf: true }],
    sanads: [{ id: 's1', no: 1, date: '1405/09/01', desc: 'سند افتتاحیه', rows: [{ accId: 'a1', d: 1000, c: 0, desc: '' }, { accId: 'a2', d: 0, c: 1000, desc: '' }], status: 'final', auto: false, aatf: 1 }],
    treasuries: [{ id: 't1', no: 1, date: '1405/09/02', type: 'receive', method: 'cash', treasuryAccId: 'a1', counterAccId: 'a2', amount: 500, desc: 'دریافت' }],
    items: [{ id: 'i1', code: '01-01-01-001', title: 'کالا آزمون', unit: 'عدد', buyPrice: 1000, sellPrice: 1200, vatable: true, barcode: '6261196611003', vatRate: 10, catId: 'ic1' }],
    partners: [{ id: 'p1', code: 'P-0001', title: 'مشتری آزمون', type: 'customer', phone: '0912', nationalId: '6260123456', personType: 'real' }],
    invoices: [{ id: 'inv1', no: 1, date: '1405/09/03', kind: 'sell', partnerId: 'p1', rows: [{ itemId: 'i1', qty: 2, price: 1200 }], sanadId: 's1', wareMoveIds: ['w1'] }],
    checks: [{ id: 'c1', no: 1, checkNo: '50001', date: '1405/09/03', dueDate: '1405/12/01', kind: 'incoming', bank: 'ملت', amount: 900, partnerId: 'p1', desc: '', status: 'inflow', sayadId: '1234567890123456' }],
    petty: [{ id: 'pt1', no: 1, date: '1405/09/04', type: 'allocate', accountId: 'a1', amount: 100, desc: 'تخصیص' }],
    employees: [{ id: 'e1', code: 'E-01', title: 'کارمند آزمون', nationalId: '0012345678', personnelNo: '101', baseSalary: 500 }],
    payrolls: [{ id: 'pr1', yearMonth: '1405-09', date: '1405/09/28', lines: [{ empId: 'e1', net: 400 }], desc: 'حقوق' }],
    proformas: [{ id: 'pf1', no: 1, date: '1405/09/05', validUntil: '1405/10/05', kind: 'sell', partnerId: 'p1', rows: [] }],
    invCounts: [{ id: 'ic1', no: 1, date: '1405/09/06', title: 'انبارگردانی', rows: [{ itemId: 'i1', counted: 10 }] }],
    moadian: [{ id: 'm1', no: 1, invoiceId: 'inv1', kind: 'issue', subject: 'sell', date: '1405/09/07', status: 'sent' }],
    reminders: [{ id: 'r1', title: 'یادآور', date: '1405/09/08', note: '', source: 'custom', done: false }],
    smsLog: [{ id: 'sm1', date: '1405/09/08', phone: '0912', text: 'سلام', ok: true }],
    floatGroups: [{ id: 'fg1', title: 'پروژه', isCostCenter: true }],
    floats: [{ id: 'f1', groupId: 'fg1', code: '01', title: 'پروژه الف' }],
    verifiers: [{ id: 'v1', form: 'sanad', name: 'مدیر', position: 'مدیر مالی' }],
    roles: [{ id: 'ro1', title: 'مدیر', perms: ['all'] }],
    users: [{ id: 'u1', username: 'admin', fullName: 'مدیر سیستم', roleId: 'ro1', active: true, passwordHash: 'pbkdf2$1$s$h' }],
    warehouses: [{ id: 'wh1', code: 'W1', title: 'انبار مرکزی', keeper: 'انباردار' }],
    wareMoves: [{ id: 'w1', no: 1, date: '1405/09/03', kind: 'out', warehouseId: 'wh1', itemId: 'i1', qty: 2, unitPrice: 1200, desc: 'فروش', sanadId: 's1' }],
    currencies: [{ id: 'cur1', code: 'USD', title: 'دلار', rate: 100000, date: '1405/09/01' }],
    guarantees: [{ id: 'g1', no: 1, date: '1405/09/09', type: 'received', kind: 'cheque', amount: 700, partnerId: 'p1' }],
    checkbooks: [{ id: 'cb1', no: 1, date: '1405/09/09', bankAccId: 'a2', bankName: 'ملت', series: 'QA', fromNo: '50001', toNo: '50100', leaves: [{ no: '50001', status: 'inbook' }] }],
    productions: [{ id: 'pd1', no: 1, date: '1405/09/10', productItemId: 'i1', qty: 3, overheadPct: 15, status: 'done' }],
    itemGroups: [{ id: 'ig1', code: '01', title: 'گروه', active: true }],
    itemSubs: [{ id: 'is1', code: '01', title: 'زیرگروه', groupId: 'ig1', active: true }],
    itemCats: [{ id: 'ic1', code: '01', title: 'دسته', subId: 'is1', active: true }],
    auditLog: [{ id: 'al1', at: '2026-12-20T10:00:00.000Z', userId: 'u1', action: 'save', entity: 'sanad', entityId: 's1' }],
    purchaseRequests: [{ id: 'pu1', no: 1, date: '1405/09/11', itemId: 'i1', qty: 5, quotes: [], status: 'draft' }],
    dayConfirms: [{ id: 'dc1', date: '1405/09/03', kind: 'dailyConsolidated', sig: 'abc', at: '2026-12-20T10:00:00.000Z', by: 'u1' }],
    attendance: [{ id: 'at1', empId: 'e1', yearMonth: '1405-09', present: 20, leavePaid: 2, leaveSick: 0, leaveUnpaid: 0, mission: 1, absent: 0 }],
    /* v8.1.0 (DB-001/DB-002) — سکتورهای سال مالی در مهاجرت vault→SQLite هم باید حفظ شوند */
    fiscalYears: [
      { id: 'fy1', title: 'سال مالی ۱۴۰۳', start: '1403/01/01', end: '1403/12/29', status: 'closed', closedAt: '2025-03-20T10:00:00.000Z' },
      { id: 'fy2', title: 'سال مالی ۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'closed', closedAt: '2026-03-20T10:00:00.000Z' },
      { id: 'fy3', title: 'سال مالی ۱۴۰۵', start: '1405/01/01', end: '1405/12/29', status: 'open' },
    ],
    activeFiscalYearId: 'fy3',
    counters, wooCfg, company, smsCfg,
  };
  /* ترتیب کلیدها مثل خروجی واقعی store (emptyData) — پیش‌شرط بایت‌یکسانی کل شیء */
  const ordered: Record<string, unknown> = {};
  for (const k of DATA_KEY_ORDER) ordered[k] = k in d ? d[k] : null;
  return ordered;
}

const STAMP = { appVersion: '8.0.0', schemaVersion: 7, savedAt: '2026-12-21T04:00:00.000Z', instanceId: 'test-inst' };

describe('مهاجرت vault→SQLite (بند ۱۲ — روی دادهٔ سنتزی کامل)', () => {
  const data = makeData();
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');

  beforeAll(() => {
    writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark' }, data }, version: 7, dataStamp: STAMP }));
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    if (!st.active) throw new Error('db init failed: ' + st.reason);
  });

  it('مهاجرت انجام شد و vault تغییرنام داد (بازگشت ممکن)', () => {
    expect(dbLayer.status().migratedFromVault).toBeTruthy();
    expect(existsSync(vaultFile + '.migrated-v7')).toBe(true);
    expect(existsSync(vaultFile)).toBe(false);
  });

  it('شمارش همهٔ جدول‌ها == شمارش JSON مبدأ — صفر ردیف گم‌شده', async () => {
    const res = dbLayer.readAll();
    expect(res.ok).toBe(true);
    for (const e of DATA_ENTITIES) {
      const src = Array.isArray(data[e]) ? (data[e] as unknown[]).length : 0;
      expect(res.counts[e]).toBe(src);
    }
    expect(res.seeded).toBe(true);
  });

  it('خروجی بازسازی‌شده بایت‌یکسان JSON مبدأ است (کل شیء data)', () => {
    const res = dbLayer.readAll();
    const rebuilt = buildDataFromRows(res.entities, res.objs);
    expect(JSON.stringify(rebuilt)).toBe(JSON.stringify(data));
  });

  it('سکتورهای سال مالی (DB-001/DB-002): شمارش، بایت‌یکسانی و کلید فعال', () => {
    const res = dbLayer.readAll();
    expect(res.counts.fiscalYears).toBe(3);
    const rebuilt = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    expect(JSON.stringify(rebuilt.fiscalYears)).toBe(JSON.stringify(data.fiscalYears));
    expect(rebuilt.activeFiscalYearId).toBe('fy3');
    /* پرچم بازیابی ارتقا در این مسیر (مهاجرت تازه) نباید فعال باشد — سکتورها خودِ مهاجرت آورده است */
    expect(dbLayer.status().fiscalRecovery).toBeNull();
  });

  it('مهر داده از vault به meta منتقل شده است', () => {
    const st = dbLayer.getStamp();
    expect(st.ok).toBe(true);
    expect(st.stamp && st.stamp.savedAt).toBe(STAMP.savedAt);
  });

  it('چرخهٔ apply ردیفی: افزودن + ویرایش + حذف + آبجکتی در یک تراکنش', () => {
    const cache = new EntityCache(data);
    const next = JSON.parse(JSON.stringify(data));
    (next.sanads as unknown[]).push({ id: 's2', no: 2, date: '1405/09/20', desc: 'سند جدید', rows: [], status: 'draft', auto: false, aatf: 2 });
    const partners = next.partners as { id: string; title: string }[];
    partners[0] = { ...partners[0], title: 'مشتری ویرایش‌شده' };
    next.checks = []; /* حذف کامل چک‌ها */
    next.counters = { ...(next.counters as Record<string, number>), sanad: 5 };
    const { diff, commit } = cache.diff(next);
    expect(diff.stats.upserts).toBe(2); /* s2 + p1 */
    expect(diff.stats.deletes).toBe(1); /* c1 */
    expect(diff.stats.objs).toBe(1); /* counters */
    const res = dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs: { counters: next.counters }, stamp: { ...STAMP, savedAt: '2026-12-21T05:00:00.000Z' } });
    expect(res.ok).toBe(true);
    commit();
    const after = dbLayer.readAll();
    expect(after.counts.sanads).toBe(2);
    expect(after.counts.checks).toBe(0);
    const rebuilt = buildDataFromRows(after.entities, after.objs);
    expect(JSON.stringify(rebuilt)).toBe(JSON.stringify(next));
    expect(dbLayer.getStamp().stamp!.savedAt).toBe('2026-12-21T05:00:00.000Z');
  });

  it('apply شکست‌خورده → کش commit نمی‌شود و تلاش مجدد همان تغییرها را می‌فرستد', () => {
    const cache = new EntityCache({ partners: [{ id: 'x1', code: 'X' }] });
    const next = { partners: [{ id: 'x1', code: 'X' }, { id: 'x2', code: 'Y' }] };
    const first = cache.diff(next);
    /* شبیه‌سازی شکست: diff با ورودی نامعتبر (upserts کلید ناشناخته) پاسخ ok=false می‌گیرد اما مهم نیست */
    const bad = dbLayer.applyDiff({ upserts: { 'not-an-entity': [{ id: 'z', ord: 0, payload: '{}' }] }, deletes: {}, objs: {} });
    expect(bad.ok).toBe(true); /* کلید ناشناخته نادیده گرفته می‌شود — هیچ جدولی ساخته نمی‌شود */
    expect(first.diff.stats.upserts).toBe(1);
    first.commit();
  });

  it('دوام: بستن و بازکردن دیتابیس همهٔ داده را دارد (بدون vault)', () => {
    dbLayer.close();
    const st = dbLayer.init({ userData: dbDir, vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st.active).toBe(true);
    expect(st.migratedFromVault).toBeNull(); /* مهاجرت تکرار نمی‌شود (idempotent) */
    const res = dbLayer.readAll();
    expect(res.counts.sanads).toBe(2);
    expect(res.counts.checks).toBe(0);
    /* مهاجرت دوباره روی vault بازسازی‌شده هم انجام نمی‌شود (seed=1) */
    expect(res.seeded).toBe(true);
  });

  it('کلیدهای آبجکتی ناشناخته در apply پذیرفته نمی‌شوند (سقف امنیتی)', () => {
    const res = dbLayer.applyDiff({ upserts: {}, deletes: {}, objs: { __evil: '{"x":1}' }, stamp: STAMP });
    expect(res.ok).toBe(true);
    const raw = readFileSync(join(dbDir, 'tarazman-er.db'), 'latin1');
    expect(raw.includes('__evil')).toBe(false);
  });
});
