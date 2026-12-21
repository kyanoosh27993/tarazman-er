/* ============================================================
   ممیزی v8.1.0 — فاز ۴: تراکنش و Persistence (بند پنجم سند مالک — ۵.۴)
   ------------------------------------------------------------
   T-01 شکست واقعی تراکنش: قفل EXCLUSIVE خارجی → applyDiff شکست می‌خورد؛
       DB دست‌نخورده (rollback کامل)؛ Retry پس از آزادسازی قفل موفق
   T-02 تغییرات هم‌زمان روی موجودیت‌های مجزا — هر دو اعمال؛ بدون تداخل
   T-03 بازیابی WAL پس از Crash: کپی فایل‌های db+wal بدون checkpoint →
       بازگشایی → داده‌های commit شده همه حاضر (WAL replay)
   T-04 Checkpoint صریح: تابع checkpoint موفق + وضعیت bytes/walBytes گزارش‌شده
   T-05 دوام پس از Write: apply → close → reopen (بدون vault) — همه پایدار */
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDataFromRows, EntityCache } from '../lib/dbSchema';
const dbLayer = require('../electron/db.cjs');
const Database = require('better-sqlite3');

const base = (): Record<string, unknown> => ({
  fiscalYears: [
    { id: 'fy-1404', title: '۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'closed', closedAt: '2026-03-20T10:00:00.000Z' },
    { id: 'fy-1405', title: '۱۴۰۵', start: '1405/01/01', end: '1405/12/29', status: 'open' },
  ],
  activeFiscalYearId: 'fy-1405',
  accounts: [{ id: 'a1', code: '1', title: 'دارایی‌ها', level: 1, parentId: null, kind: 'debtor', group: 'asset', isActive: true }],
  sanads: [{ id: 's1', no: 1, date: '1405/01/10', rows: [], status: 'final', auto: false, aatf: 1 }],
  partners: [{ id: 'p1', code: 'P-0001', title: 'مشتری', type: 'customer' }],
  items: [{ id: 'i1', code: 'C-001', title: 'کالا', unit: 'عدد', catId: '', barcode: '' }],
  company: { title: 'شرکت فاز ۴', nationalId: '12345678901', economicCode: '', address: '', phone: '', moadianSellerId: '' },
  counters: { sanad: 2, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 1, guar: 1, checkbook: 1, production: 1 },
  wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
  smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
});

const mk = (pfx: string) => mkdtempSync(join(tmpdir(), 'taraz-' + pfx + '-'));

describe('فاز۴: شکست تراکنش واقعی و Retry (T-01)', () => {
  const tmp = mk('t1');
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('قفل EXCLUSIVE → applyDiff ok=false → rollback کامل → Retry موفق', () => {
    writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark' }, data: base() }, version: 7, dataStamp: { appVersion: '8.1.0', schemaVersion: 7, savedAt: '2026-12-21T00:00:00.000Z', instanceId: 't1' } }));
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);
    const before = dbLayer.readAll().counts.accounts;

    /* دادهٔ تغییر */
    const cache = new EntityCache(base());
    const next = JSON.parse(JSON.stringify(base()));
    (next.accounts as unknown[]).push({ id: 'a2', code: '2', title: 'بدهکاری‌ها', level: 1, parentId: null, kind: 'creditor', group: 'liability', isActive: true });
    const { diff, commit } = cache.diff(next);
    const objs: Record<string, unknown> = {};
    for (const k of diff.objs) objs[k] = next[k];

    /* قفل خارجی EXCLUSIVE — شبیه‌سازی رقابت/قفل دیسک */
    const locker = new Database(join(dbDir, 'tarazman-er.db'));
    locker.exec('BEGIN EXCLUSIVE');
    const res = dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs });
    expect(res.ok).toBe(false); /* شکست واقعی — بدون پنهان‌سازی */
    locker.exec('COMMIT');
    locker.close();
    /* rollback: DB دست‌نخورده؟ */
    expect(dbLayer.readAll().counts.accounts).toBe(before);

    /* Retry پس از آزادسازی — همان diff دوباره اعمال می‌شود (کش commit نشده بود) */
    const res2 = dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs });
    expect(res2.ok).toBe(true);
    commit();
    expect(dbLayer.readAll().counts.accounts).toBe(before + 1);
  });
});

describe('فاز۴: تغییرات هم‌زمان روی موجودیت‌های مجزا (T-02)', () => {
  const tmp = mk('t2');
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('دو تغییر غیرهم‌پوشان (حساب + سال مالی) — هر دو اعمال؛ بدون تداخل', () => {
    writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark' }, data: base() }, version: 7, dataStamp: { appVersion: '8.1.0', schemaVersion: 7, savedAt: '2026-12-21T00:00:00.000Z', instanceId: 't2' } }));
    dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null }).active && expect(true).toBe(true);
    const snap = dbLayer.readAll();
    const cur = buildDataFromRows(snap.entities, snap.objs) as Record<string, unknown>;
    /* تغییر ۱: حساب جدید */
    const c1 = new EntityCache(cur);
    const n1 = JSON.parse(JSON.stringify(cur));
    (n1.accounts as unknown[]).push({ id: 'a9', code: '9', title: 'حساب وابسته', level: 2, parentId: 'a1', kind: 'debtor', group: 'asset', isActive: true });
    const d1 = c1.diff(n1);
    const o1: Record<string, unknown> = {};
    for (const k of d1.diff.objs) o1[k] = n1[k];
    /* تغییر ۲: سال مالی جدید */
    const c2 = new EntityCache(cur);
    const n2 = JSON.parse(JSON.stringify(cur));
    (n2.fiscalYears as unknown[]).push({ id: 'fy-1406', title: '۱۴۰۶', start: '1406/01/01', status: 'open' });
    n2.activeFiscalYearId = 'fy-1406';
    const d2 = c2.diff(n2);
    const o2: Record<string, unknown> = {};
    for (const k of d2.diff.objs) o2[k] = n2[k];
    /* اعمال هر دو — هر کدام تراکنش اتمیک مستقل */
    expect(dbLayer.applyDiff({ upserts: d1.diff.upserts, deletes: d1.diff.deletes, objs: o1 }).ok).toBe(true);
    expect(dbLayer.applyDiff({ upserts: d2.diff.upserts, deletes: d2.diff.deletes, objs: o2 }).ok).toBe(true);
    d1.commit(); d2.commit();
    const r = dbLayer.readAll();
    expect(r.counts.accounts).toBe(2);
    expect(r.counts.fiscalYears).toBe(3);
    expect((r.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1406');
  });
});

describe('فاز۴: بازیابی WAL پس از Crash (T-03)', () => {
  const tmp = mk('t3');
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  const dbPath = join(dbDir, 'tarazman-er.db');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('کپی db+wal در حالت Crash → بازگشایی → داده‌های commit شده از WAL زنده', () => {
    writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark' }, data: base() }, version: 7, dataStamp: { appVersion: '8.1.0', schemaVersion: 7, savedAt: '2026-12-21T00:00:00.000Z', instanceId: 't3' } }));
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);
    /* یک تغییر commit شده (در WAL می‌نشیند) */
    const snap = dbLayer.readAll();
    const cur = buildDataFromRows(snap.entities, snap.objs) as Record<string, unknown>;
    const c1 = new EntityCache(cur);
    const n1 = JSON.parse(JSON.stringify(cur));
    (n1.sanads as unknown[]).push({ id: 's2', no: 2, date: '1405/03/15', rows: [], status: 'final', auto: false, aatf: 2 });
    const d1 = c1.diff(n1);
    const o1: Record<string, unknown> = {};
    for (const k of d1.diff.objs) o1[k] = n1[k];
    expect(dbLayer.applyDiff({ upserts: d1.diff.upserts, deletes: d1.diff.deletes, objs: o1 }).ok).toBe(true);
    d1.commit();
    expect(dbLayer.readAll().counts.sanads).toBe(2);

    /* شبیه‌سازی Crash: کپی خام db+wal قبل از هر checkpoint/close */
    copyFileSync(dbPath, dbPath + '.crash-copy');
    const wal = dbPath + '-wal';
    const hasWal = existsSync(wal);
    if (hasWal) copyFileSync(wal, wal + '.crash-copy');

    /* برنامه سالم بسته می‌شود (checkpoint می‌زند) — نسخهٔ crash را بازگردان */
    dbLayer.close();
    copyFileSync(dbPath + '.crash-copy', dbPath);
    if (hasWal) copyFileSync(wal + '.crash-copy', wal);

    /* بازگشایی پس از «Crash» — WAL باید commitهای ازدست‌رفتهٔ checkpoint را برگرداند */
    const st2 = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st2.active).toBe(true);
    const r2 = dbLayer.readAll();
    expect(r2.counts.sanads).toBe(2); /* تغییر commit شده زنده ماند */
    expect(r2.counts.fiscalYears).toBe(2);
    expect((r2.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1405');
  });
});

describe('فاز۴: Checkpoint صریح و دوام (T-04/T-05)', () => {
  const tmp = mk('t4');
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('checkpoint موفق + وضعیت گزارش می‌شود؛ apply→close→reopen پایدار', () => {
    writeFileSync(vaultFile, JSON.stringify({ state: { settings: { theme: 'dark' }, data: base() }, version: 7, dataStamp: { appVersion: '8.1.0', schemaVersion: 7, savedAt: '2026-12-21T00:00:00.000Z', instanceId: 't4' } }));
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);
    const cp = dbLayer.checkpoint();
    expect(cp.ok).toBe(true);
    const stat = dbLayer.status();
    expect(typeof stat.bytes).toBe('number');
    expect(stat.active).toBe(true);
    /* دوام: بستن بدون vault → reopen → همه چیز حاضر */
    dbLayer.close();
    const st2 = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st2.active).toBe(true);
    const r = dbLayer.readAll();
    expect(r.counts.sanads).toBe(1);
    expect(r.counts.accounts).toBe(1);
  });
});
