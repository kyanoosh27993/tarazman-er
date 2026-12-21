/* ============================================================
   ممیزی v8.1.0 — فاز ۱ (P0): قرارداد و رفت‌وبرگشت سکتورهای سال مالی
   ------------------------------------------------------------
   DB-001: «fiscalYears» باید موجودیت ردیفی SQLite باشد (جدول t_fiscalYears)
   DB-002: «activeFiscalYearId» باید کلید kv سطح‌بالا باشد (meta.obj:activeFiscalYearId)
   پذیرش این فایل:
   ۱) قرارداد schema خالص: فهرست‌ها/ترتیب/DDL + قفل ترتیب DATA_KEY_ORDER == emptyData (بایت‌یکسانی پشتیبان)
   ۲) رفت‌وبرگشت کامل با better-sqlite3 واقعی: مهاجرت + diff/apply + دوام پس از close/open
   ۳) ارتقای v8.0.0→v8.1.0: DB قدیمی فاقد سکتورها + vault تغییرنام‌یافته → بازیابی کامل
   ۴) idempotence: اجرای مجدد ارتقا/مهاجرت هیچ داده‌ای را تکرار یا بازنویسی نمی‌کند
   ۵) نصب تازه: بدون vault — no-op بدون خطا */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DATA_ENTITIES, DATA_OBJECTS, DATA_KEY_ORDER, DDL_STATEMENTS, PROJECTIONS,
  EntityCache, buildDataFromRows, tableFor, SCHEMA_DB_VERSION,
} from '../lib/dbSchema';
import { fillMissing } from '../lib/store';
const dbLayer = require('../electron/db.cjs');

/* ---------------- داده سال مالی آزمون — شکل واقعی FiscalYear (lib/rules.ts) ---------------- */
const FY = [
  { id: 'fy-1403', title: 'سال مالی ۱۴۰۳', start: '1403/01/01', end: '1403/12/29', status: 'closed', closedAt: '2025-03-20T10:00:00.000Z' },
  { id: 'fy-1404', title: 'سال مالی ۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'closed', closedAt: '2026-03-20T10:00:00.000Z' },
  { id: 'fy-1405', title: 'سال مالی ۱۴۰۵', start: '1405/01/01', end: '1405/12/29', status: 'open' },
];

describe('قرارداد schema خالص (DB-001/DB-002)', () => {
  it('fiscalYears در DATA_ENTITIES است و جدول + ایندکس‌هایش در DDL هست', () => {
    expect(DATA_ENTITIES).toContain('fiscalYears');
    expect(tableFor('fiscalYears')).toBe('t_fiscalYears');
    expect(DDL_STATEMENTS.some((d) => d.includes('CREATE TABLE IF NOT EXISTS t_fiscalYears'))).toBe(true);
    for (const col of ['date', 'kind', 'no', 'ref1', 'ref2']) {
      expect(DDL_STATEMENTS.some((d) => d.includes(`CREATE INDEX IF NOT EXISTS ix_t_fiscalYears_${col}`))).toBe(true);
    }
  });

  it('activeFiscalYearId در DATA_OBJECTS است (کلید kv — نه Entity ردیفی)', () => {
    expect(DATA_OBJECTS).toContain('activeFiscalYearId');
    expect(DATA_ENTITIES).not.toContain('activeFiscalYearId');
  });

  it('هر دو کلید در DATA_KEY_ORDER (مسیر بازسازی read-all) پوشش داده شده‌اند', () => {
    expect(DATA_KEY_ORDER).toContain('fiscalYears');
    expect(DATA_KEY_ORDER).toContain('activeFiscalYearId');
  });

  it('DATA_KEY_ORDER دقیقاً ترتیب کلیدهای emptyData است — قفل بایت‌یکسانی خروجی پشتیبان (بند ۱۲ موج ۱۰)', () => {
    /* fillMissing({}) بازتاب دقیق emptyData است — ترتیب کلیدهاش باید با DATA_KEY_ORDER یکی باشد */
    expect(DATA_KEY_ORDER).toEqual(Object.keys(fillMissing({})));
    /* پوشش کامل: هر Entity/آبجکت در ترتیب کلید هست و هیچ کلید اضافه‌ای نیست */
    const expected = new Set([...DATA_ENTITIES, ...DATA_OBJECTS]);
    expect(new Set(DATA_KEY_ORDER)).toEqual(expected);
  });

  it('آینهٔ db.cjs: فهرست‌ها، نسخه schema و DDL یکسان‌اند', () => {
    expect(dbLayer.DATA_ENTITIES).toEqual([...DATA_ENTITIES]);
    expect(dbLayer.APPLY_OBJ_KEYS).toEqual(['settings', ...DATA_OBJECTS]);
    expect(dbLayer.SCHEMA_DB_VERSION).toBe(SCHEMA_DB_VERSION);
    expect(SCHEMA_DB_VERSION).toBe(2); /* v2 = ارتقای سال مالی v8.1.0 */
    expect(dbLayer.buildDdl()).toEqual(DDL_STATEMENTS);
  });

  it('پیش‌تصویر ایندکس سال مالی: date=شروع، kind=وضعیت', () => {
    const p = PROJECTIONS.fiscalYears!(FY[0]);
    expect(p).toEqual({ date: '1403/01/01', kind: 'closed', no: null, ref1: null, ref2: null });
  });

  it('EntityCache: تغییر fiscalYears → upsert/delete؛ تغییر activeFiscalYearId → objs', () => {
    const base = { fiscalYears: [FY[0], FY[1]], activeFiscalYearId: 'fy-1404' } as Record<string, unknown>;
    const cache = new EntityCache(base);
    const next = { fiscalYears: [FY[0], FY[1], FY[2]], activeFiscalYearId: 'fy-1405' } as Record<string, unknown>;
    const { diff, commit } = cache.diff(next);
    expect(diff.upserts.fiscalYears!.length).toBe(1); /* فقط fy-1405 */
    expect(diff.deletes.fiscalYears).toBeUndefined();
    expect(diff.objs).toContain('activeFiscalYearId');
    expect(diff.stats.upserts).toBe(1);
    commit();
    expect(cache.diff(next).diff.stats.upserts).toBe(0);
    /* حذف سال مالی */
    const afterDel = { fiscalYears: [FY[0]], activeFiscalYearId: 'fy-1403' } as Record<string, unknown>;
    const d2 = cache.diff(afterDel).diff;
    expect(d2.deletes.fiscalYears!.length).toBe(2); /* fy-1404 + fy-1405 */
    expect(d2.upserts.fiscalYears).toBeUndefined();
  });
});

/* ============================================================
   رفت‌وبرگشت کامل با SQLite واقعی — مهاجرت + apply + دوام
   ============================================================ */
describe('رفت‌وبرگشت سکتورهای سال مالی در SQLite واقعی', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'taraz-fy-'));
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  const data: Record<string, unknown> = {
    fiscalYears: FY,
    activeFiscalYearId: 'fy-1405',
    sanads: [
      { id: 's1403-1', no: 1, date: '1403/05/10', rows: [], status: 'final', auto: false, aatf: 1 },
      { id: 's1404-1', no: 2, date: '1404/02/15', rows: [], status: 'final', auto: false, aatf: 2 },
      { id: 's1405-1', no: 3, date: '1405/09/29', rows: [], status: 'final', auto: false, aatf: 3 },
    ],
    partners: [{ id: 'p1', code: 'P-0001', title: 'طرف آزمون', type: 'customer' }],
    company: { title: 'شرکت آزمون سال مالی', nationalId: '12345678901', economicCode: '411111111111', address: 'تهران', phone: '02112345678', moadianSellerId: '' },
    counters: { sanad: 4, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 1, guar: 1, checkbook: 1, production: 1 },
    wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
    smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
  };

  beforeAll(() => {
    writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark' }, data }, version: 7, dataStamp: { appVersion: '8.0.0', schemaVersion: 7, savedAt: '2026-12-21T04:00:00.000Z', instanceId: 'fy-test' } }));
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    if (!st.active) throw new Error('db init failed: ' + st.reason);
  });
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });

  it('مهاجرت: هر دو سکتور به SQLite منتقل شدند (شمارش + مقدار دقیق)', () => {
    const res = dbLayer.readAll();
    expect(res.ok).toBe(true);
    expect(res.counts.fiscalYears).toBe(3);
    expect((res.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1405');
  });

  it('بازسازی read-all: کل data با سال مالی بایت‌یکسان است (مقایسه قبل/بعد مهاجرت)', () => {
    const res = dbLayer.readAll();
    const rebuilt = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    expect(JSON.stringify(rebuilt.fiscalYears)).toBe(JSON.stringify(FY));
    expect(rebuilt.activeFiscalYearId).toBe('fy-1405');
    expect(JSON.stringify(rebuilt.sanads)).toBe(JSON.stringify(data.sanads));
    expect(JSON.stringify(rebuilt.partners)).toBe(JSON.stringify(data.partners));
  });

  it('apply ردیفی: افزودن سال مالی + تغییر سال فعال در یک تراکنش → پایدار پس از close/open', () => {
    const cache = new EntityCache(data);
    const next = JSON.parse(JSON.stringify(data));
    const fys = next.fiscalYears as unknown[];
    fys.push({ id: 'fy-1406', title: 'سال مالی ۱۴۰۶', start: '1406/01/01', end: '1406/12/29', status: 'open' });
    next.activeFiscalYearId = 'fy-1406';
    const { diff, commit } = cache.diff(next);
    expect(diff.upserts.fiscalYears!.length).toBe(1);
    expect(diff.objs).toContain('activeFiscalYearId');
    const objs: Record<string, unknown> = {};
    for (const k of diff.objs) objs[k] = next[k];
    const res = dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs });
    expect(res.ok).toBe(true);
    commit();
    /* دوام — بستن و بازکردن بدون vault */
    dbLayer.close();
    const st = dbLayer.init({ userData: dbDir, vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st.active).toBe(true);
    const after = dbLayer.readAll();
    expect(after.counts.fiscalYears).toBe(4);
    expect((after.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1406');
    const rebuilt = buildDataFromRows(after.entities, after.objs) as Record<string, unknown>;
    expect(JSON.stringify(rebuilt.fiscalYears)).toBe(JSON.stringify(next.fiscalYears));
  });

  it('حذف سال مالی از طریق diff → deletes اعمال می‌شود', () => {
    const cache = new EntityCache({ fiscalYears: FY, activeFiscalYearId: 'fy-1405' } as Record<string, unknown>);
    const next = { fiscalYears: [FY[0], FY[1]], activeFiscalYearId: 'fy-1404' } as Record<string, unknown>;
    const { diff } = cache.diff(next);
    const objs: Record<string, unknown> = {};
    for (const k of diff.objs) objs[k] = next[k];
    const res = dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs });
    expect(res.ok).toBe(true);
    const after = dbLayer.readAll();
    expect(after.counts.fiscalYears).toBe(3); /* 4 - 1 حذف + 0 افزودن */
    expect((after.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1404');
  });
});

/* ============================================================
   ارتقای نسخه‌دار v8.0.0 → v8.1.0 — بازیابی سکتورهای جاافتاده
   شبیه‌سازی واقعی: DB که با کد v8.0.0 مهاجرت شده (بدون سکتور سال مالی، schemaDbVersion=1)
   و vault تغییرنام‌یافته حاوی سال‌های مالی — همان وضعیت کاربر واقعی v8.0.0.
   ============================================================ */
describe('ارتقای v8.0.0→v8.1.0: بازیابی سکتورهای سال مالی (DB-001/DB-002)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'taraz-upg-'));
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  const Database = require('better-sqlite3');

  /* گام ۱ — شبیه‌سازی DB v8.0.0: مهاجرت با فایلِ بدون سال مالی و سپس دستکاری meta به نسخه ۱ */
  beforeAll(() => {
    const vaultNoFy = JSON.stringify({
      state: { settings: { theme: 'dark' }, data: {
        partners: [{ id: 'p1', code: 'P-0001', title: 'مشتری v8', type: 'customer' }],
        sanads: [{ id: 's1', no: 1, date: '1405/09/01', rows: [], status: 'final', auto: false, aatf: 1 }],
        company: { title: 'شرکت v8', nationalId: '', economicCode: '', address: '', phone: '', moadianSellerId: '' },
      } },
      version: 7,
      dataStamp: { appVersion: '8.0.0', schemaVersion: 7, savedAt: '2026-12-21T04:00:00.000Z', instanceId: 'v8-sim' },
    });
    writeFileSync(vaultFile, vaultNoFy);
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    if (!st.active) throw new Error('sim init failed: ' + st.reason);
    dbLayer.close();
    /* DB اکنون «همان‌طور که v8.0.0 می‌ساخت» است: seed=1، بدون t_fiscalYears data، بدون obj:activeFiscalYearId.
       برای وفاداری کامل، meta را به نسخه ۱ (امضای v8.0.0) برمی‌گردانیم و vault تغییرنام‌یافته را
       به محتوای واقعیِ کاربر (با سال‌های مالی) بازمی‌گردانیم — دقیقاً وضعیتِ پیش از ارتقا. */
    const raw = new Database(join(dbDir, 'tarazman-er.db'));
    raw.prepare("UPDATE meta SET value = '1' WHERE key = 'schemaDbVersion'").run();
    raw.close();
    writeFileSync(vaultFile + '.migrated-v7', JSON.stringify({
      state: { settings: { theme: 'dark' }, data: {
        partners: [{ id: 'p1', code: 'P-0001', title: 'مشتری v8', type: 'customer' }],
        sanads: [{ id: 's1', no: 1, date: '1405/09/01', rows: [], status: 'final', auto: false, aatf: 1 }],
        fiscalYears: FY,
        activeFiscalYearId: 'fy-1405',
      } },
      version: 7,
      dataStamp: { appVersion: '8.0.0', schemaVersion: 7, savedAt: '2026-12-21T04:00:00.000Z', instanceId: 'v8-sim' },
    }));
  });
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });

  it('init ارتقا: سکتورها از vault تغییرنام‌یافته بازیابی و نسخه schema به 2 می‌رود', () => {
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);
    expect(st.fiscalRecovery).toBeTruthy();
    expect(st.fiscalRecovery.recovered).toBe(true);
    expect(st.fiscalRecovery.fiscalYears).toBe(3);
    expect(st.fiscalRecovery.activeFiscalYearId).toBe('fy-1405');
    expect(st.schemaDbVersion).toBe(2);
    const res = dbLayer.readAll();
    expect(res.counts.fiscalYears).toBe(3);
    expect((res.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1405');
    const rebuilt = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    expect(JSON.stringify(rebuilt.fiscalYears)).toBe(JSON.stringify(FY)); /* بایت‌یکسان — بدون گم‌شدن */
  });

  it('idempotence: اجرای مجدد init داده را تکرار/بازنویسی نمی‌کند', () => {
    dbLayer.close();
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);
    expect(st.fiscalRecovery && st.fiscalRecovery.recovered).toBeFalsy(); /* دوباره بازیابی نکرد */
    const res = dbLayer.readAll();
    expect(res.counts.fiscalYears).toBe(3);
    expect((res.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1405');
  });

  it('کلیدهای بازیابیِ عمل در meta ثبت شده‌اند (رد قابل ممیزی)', () => {
    const raw = new Database(join(dbDir, 'tarazman-er.db'), { readonly: true });
    const at = raw.prepare("SELECT value FROM meta WHERE key = 'fiscalRecoveryAt'").get() as { value: string } | undefined;
    const counts = raw.prepare("SELECT value FROM meta WHERE key = 'fiscalRecoveryCounts'").get() as { value: string } | undefined;
    raw.close();
    expect(at && at.value).toBeTruthy();
    expect(counts && JSON.parse(counts.value)).toEqual({ fiscalYears: 3, activeFiscalYearId: 'fy-1405' });
  });
});

describe('نصب تازه بدون vault: ارتقا no-op و بدون خطا', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'taraz-fresh-'));
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('init بدون vault → active، بدون بازیابی، schemaDbVersion=2', () => {
    const st = dbLayer.init({ userData: join(tmp, 'userData'), vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st.active).toBe(true);
    expect(st.migratedFromVault).toBeNull();
    /* ارتقا اجرا شده ولی no-op — هیچ بازیابی‌ای رخ نداده (vault قدیمی وجود ندارد) */
    expect(st.fiscalRecovery && st.fiscalRecovery.recovered).toBe(false);
    expect(st.schemaDbVersion).toBe(2);
    const res = dbLayer.readAll();
    expect(res.counts.fiscalYears).toBe(0);
    expect((res.objs as Record<string, unknown>).activeFiscalYearId).toBeUndefined();
  });
});
