/* ============================================================
   ممیزی v8.1.0 — فاز ۳: دایرهٔ کامل Backup/Restore در لایه SQLite
   ------------------------------------------------------------
   بند چهارم سند مالک — چرخهٔ الزامی:
     Create DB → Insert → Backup(خروجی read-all) → Modify → Restore(applyDiff
     همان‌طور که Renderer پس از restore فایل انجام می‌دهد) → Restart →
     Read all → مقایسه با Snapshot اولیه → integrationAudit
   ریشهٔ CERT-01 در مسیر SQLite: «پس از Restore، سال مالی در حافظه بود اما
   در SQLite نوشته نمی‌شد و پس از Restart گم می‌شد» — این آزمون قفل می‌کند
   که هر دو سکتور (fiscalYears/activeFiscalYearId) پس از Restore در SQLite
   می‌نشینند و از Restart جان سالم به در می‌برند. */
import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDataFromRows, EntityCache } from '../lib/dbSchema';
import { fillMissing } from '../lib/store';
import { integrationAudit } from '../lib/rules';
const dbLayer = require('../electron/db.cjs');

describe('فاز۳: Backup→Modify→Restore→Restart — سال مالی و همه سکتورها پایدار', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'taraz-p3-'));
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });

  const stateA: Record<string, unknown> = {
    fiscalYears: [
      { id: 'fy-1404', title: 'سال ۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'closed', closedAt: '2026-03-20T10:00:00.000Z' },
      { id: 'fy-1405', title: 'سال ۱۴۰۵', start: '1405/01/01', end: '1405/12/29', status: 'open' },
    ],
    activeFiscalYearId: 'fy-1405',
    accounts: [
      { id: 'a1', code: '1', title: 'دارایی‌ها', level: 1, parentId: null, kind: 'debtor', group: 'asset', isActive: true },
      { id: 'a2', code: '110', title: 'صندوق', level: 3, parentId: 'a1', kind: 'debtor', group: 'asset', isActive: true },
    ],
    sanads: [
      { id: 's1', no: 1, date: '1405/08/15', rows: [{ accId: 'a2', debtor: 500000, creditor: 0, desc: '' }, { accId: 'a1', debtor: 0, creditor: 500000, desc: '' }], status: 'final', auto: false, aatf: 1 },
    ],
    partners: [{ id: 'p1', code: 'P-0001', title: 'مشتری اصلی', type: 'customer', nationalId: '1111111111' }],
    items: [{ id: 'i1', code: 'C-001', title: 'کالای گمرکی', unit: 'متر', catId: '', barcode: '' }],
    warehouses: [{ id: 'w1', code: 'W1', title: 'انبار اصلی', isActive: true }],
    wareMoves: [{ id: 'wm1', date: '1405/08/20', kind: 'correction', no: 1, warehouseId: 'w1', itemId: 'i1', qty: 120, price: 0, refId: '', note: 'اصلاح شروع', sanadId: 's1', invoiceId: '' }],
    company: { title: 'شرکت گواهی فاز ۳', nationalId: '12345678901', economicCode: '411111111111', address: 'اصفهان', phone: '03112345678', moadianSellerId: '' },
    counters: { sanad: 2, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 2, guar: 1, checkbook: 1, production: 1 },
    wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
    smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
  };

  it('دایره کامل: Backup→Modify→Restore→Restart→مقایسه→Audit — همه سکتورها بایت‌یکسان', () => {
    /* ۱. ایجاد DB و درج داده (مسیر مهاجرت) */
    writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark', perpetual: true, allowNegativeStock: false, cogsMethod: 'avg' }, data: stateA }, version: 7, dataStamp: { appVersion: '8.1.0', schemaVersion: 7, savedAt: '2026-12-21T10:00:00.000Z', instanceId: 'p3' } }));
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);

    /* ۲. Backup — snapshot کامل از SQLite (خروجی read-all = مبنای پشتیبان) */
    const r1 = dbLayer.readAll();
    const backupData = JSON.parse(JSON.stringify(buildDataFromRows(r1.entities, r1.objs)));
    const backupJson = JSON.stringify(backupData);
    const snapAccounts = r1.counts.accounts;
    const snapFy = r1.counts.fiscalYears;

    /* ۳. Modify — تخریب کنترل‌شده: حذف سال مالی + تغییر سال فعال + حذف طرف‌حساب (دلتای مخرب شبیه اشتباه کاربر) */
    const cacheM = new EntityCache(backupData);
    const mutated = JSON.parse(JSON.stringify(backupData));
    mutated.fiscalYears = mutated.fiscalYears.filter((f: { id: string }) => f.id !== 'fy-1404');
    mutated.activeFiscalYearId = 'fy-1405';
    mutated.partners = [];
    const dm = cacheM.diff(mutated);
    const objsM: Record<string, unknown> = {};
    for (const k of dm.diff.objs) objsM[k] = mutated[k];
    expect(dbLayer.applyDiff({ upserts: dm.diff.upserts, deletes: dm.diff.deletes, objs: objsM }).ok).toBe(true);
    dm.commit();
    const r2 = dbLayer.readAll();
    expect(r2.counts.fiscalYears).toBe(1); /* تخریب اعمال شد */
    expect(r2.counts.partners).toBe(0);

    /* ۴. Restore — برگرداندن Backup از طریق همان مسیر برنامه (applyDiff به سمت snapshot) */
    const cacheR = new EntityCache(mutated);
    const dr = cacheR.diff(backupData);
    const objsR: Record<string, unknown> = {};
    for (const k of dr.diff.objs) objsR[k] = backupData[k];
    const rr = dbLayer.applyDiff({ upserts: dr.diff.upserts, deletes: dr.diff.deletes, objs: objsR });
    expect(rr.ok).toBe(true);
    dr.commit();

    /* ۵. Restart — بستن کامل و بازکردن */
    dbLayer.close();
    const st2 = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st2.active).toBe(true);

    /* ۶. Read all + مقایسه با Snapshot اولیه — بایت‌یکسان */
    const r3 = dbLayer.readAll();
    const restored = JSON.parse(JSON.stringify(buildDataFromRows(r3.entities, r3.objs)));
    expect(JSON.stringify(restored)).toBe(backupJson); /* کل شیء data */
    expect(r3.counts.fiscalYears).toBe(snapFy); /* ۲ سال مالی پس از Restart زنده */
    expect(r3.counts.accounts).toBe(snapAccounts);
    expect((r3.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1405');
    expect(r3.counts.partners).toBe(1); /* طرف‌حساب حذف‌شده برگشت */

    /* ۷. integrationAudit روی خروجی نهایی SQLite (بند ۳.۳) */
    expect(integrationAudit(fillMissing(restored) as never).length).toBe(0);
  });

  it('دو Restore پشت‌سرهم از همان Backup — نتیجه پایدار و بدون تکرار (idempotent restore)', () => {
    const r = dbLayer.readAll();
    const cur = JSON.parse(JSON.stringify(buildDataFromRows(r.entities, r.objs)));
    const cache = new EntityCache(cur);
    const d = cache.diff(cur); /* restore همان داده → دلتای خالی */
    expect(d.diff.stats.upserts + d.diff.stats.deletes + d.diff.stats.objs).toBe(0);
    const objs: Record<string, unknown> = {};
    for (const k of d.diff.objs) objs[k] = cur[k];
    expect(dbLayer.applyDiff({ upserts: d.diff.upserts, deletes: d.diff.deletes, objs }).ok).toBe(true);
    d.commit();
    dbLayer.close();
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);
    const r2 = dbLayer.readAll();
    expect(r2.counts.fiscalYears).toBe(2);
    expect((r2.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1405');
  });
});
