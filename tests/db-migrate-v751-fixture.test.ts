/* ============================================================
   ممیزی v8.1.0 — فاز ۲ (DB-004/DB-005): مهاجرت واقعی v7.5.1 → SQLite
   ------------------------------------------------------------
   فیکسچر: tests/fixtures/migrations/v7.5.1/vault-store.txt (تولید با scripts/qa/build-v751-fixture.mjs)
   پذیرش (بخش سوم مأموریت):
   ۱) شمارش همهٔ موجودیت‌ها == JSON مبدأ (شامل fiscalYears=۳)
   ۲) مقایسهٔ قبل/بعد مهاجرت — مقدار دقیق + Hash کانونی نرمال‌شده
   ۳) integrationAudit روی دادهٔ «بازیابی‌شده از SQLite» (نه ورودی اولیه) — بند ۳.۳ مأموریت
   ۴) ارتقای شبیه‌سازی‌شدهٔ v8.0.0→v8.1.0: بازیابی سکتورها از vault تغییرنام‌یافته */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DATA_ENTITIES, DATA_KEY_ORDER, buildDataFromRows, EntityCache } from '../lib/dbSchema';
import { fillMissing } from '../lib/store';
import { integrationAudit } from '../lib/rules';
const dbLayer = require('../electron/db.cjs');

const FIXTURE = join(process.cwd(), 'tests', 'fixtures', 'migrations', 'v7.5.1', 'vault-store.txt');

/* Hash کانونی نرمال‌شده — کلیدهای آبجکت مرتب و اعداد/رشته‌ها پایدار (بند ۳.۲ مأموریت) */
const canonical = (v: unknown): string => {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + canonical((v as Record<string, unknown>)[k])).join(',') + '}';
  }
  return JSON.stringify(v ?? null);
};
const hashCanonical = (v: unknown) => createHash('sha256').update(canonical(v), 'utf8').digest('hex');

describe('مهاجرت واقعی v7.5.1 → SQLite (فیکسچر فایلی)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'taraz-v751-'));
  const vaultFile = join(tmp, 'vault-store.txt');
  const dbDir = join(tmp, 'userData');
  let vaultData: Record<string, unknown>;
  let timingMs = 0;

  beforeAll(() => {
    copyFileSync(FIXTURE, vaultFile);
    vaultData = JSON.parse(readFileSync(vaultFile, 'utf8')).state.data;
    const t0 = Date.now();
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    timingMs = Date.now() - t0;
    if (!st.active) throw new Error('db init failed: ' + st.reason);
    console.log('[v7.5.1-fixture] migration+init ms =', timingMs, '| fiscalRecovery =', JSON.stringify(st.fiscalRecovery));
  });
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });

  it('شمارش همهٔ جدول‌ها == شمارش JSON مبدأ — صفر ردیف گم‌شده (شامل fiscalYears=۳)', () => {
    const res = dbLayer.readAll();
    expect(res.ok).toBe(true);
    for (const e of DATA_ENTITIES) {
      const src = Array.isArray(vaultData[e]) ? (vaultData[e] as unknown[]).length : 0;
      expect(res.counts[e]).toBe(src);
    }
    expect(res.counts.fiscalYears).toBe(3);
    expect(res.counts.sanads).toBe(15);
    expect(res.counts.wareMoves).toBe(10);
  });

  it('بازسازی read-all بایت‌یکسان JSON مبدأ است (کل شیء data + هر موجودیت جداگانه)', () => {
    const res = dbLayer.readAll();
    const rebuilt = buildDataFromRows(res.entities, res.objs);
    expect(JSON.stringify(rebuilt)).toBe(JSON.stringify(vaultData));
    for (const e of DATA_ENTITIES) {
      const src = JSON.stringify(vaultData[e]);
      expect(JSON.stringify((rebuilt as Record<string, unknown>)[e])).toBe(src);
    }
  });

  it('سال‌های مالی: مقدار دقیق قبل == بعد + Hash کانونی یکسان + وضعیت باز/بسته پایدار', () => {
    const res = dbLayer.readAll();
    const rebuilt = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    const after = rebuilt.fiscalYears as unknown[];
    /* مقدار دقیق */
    expect(JSON.stringify(after)).toBe(JSON.stringify(vaultData.fiscalYears));
    /* Hash نرمال‌شده (ترتیب‌مستقل) */
    expect(hashCanonical(after)).toBe(hashCanonical(vaultData.fiscalYears));
    /* ساختار معنایی */
    const open = after.filter((f) => (f as Record<string, unknown>).status === 'open');
    const closed = after.filter((f) => (f as Record<string, unknown>).status === 'closed');
    expect(open.length).toBe(1);
    expect(closed.length).toBe(2);
    expect((closed[0] as Record<string, unknown>).closedAt).toBeTruthy();
    /* شناسهٔ سال فعال */
    expect(rebuilt.activeFiscalYearId).toBe(vaultData.activeFiscalYearId);
    expect(rebuilt.activeFiscalYearId).toBe('fy-1405');
    expect(open.some((f) => (f as Record<string, unknown>).id === rebuilt.activeFiscalYearId)).toBe(true);
  });

  it('بازرس یکپارچگی روی دادهٔ بازیابی‌شده از SQLite: صفر خرابی block (بند ۳.۳ — نه ورودی اولیه)', () => {
    const res = dbLayer.readAll();
    /* دادهٔ واقعی که برنامه پس از Restart می‌بیند: بازسازی از SQLite + fillMissing */
    const hydrated = fillMissing(buildDataFromRows(res.entities, res.objs) as never) as unknown as { invoices: unknown[]; wareMoves: unknown[]; sanads: unknown[]; productions: unknown[] };
    const issues = integrationAudit(hydrated as never);
    const blocks = issues.filter((i) => i.severity === 'block');
    console.log('[v7.5.1-fixture] integration issues:', issues.length, '| blocks:', blocks.length);
    expect(blocks.length).toBe(0);
    /* سال مالی پس از fillMissing هم سالم است */
    expect((hydrated as unknown as Record<string, unknown>).fiscalYears).toEqual(vaultData.fiscalYears);
    expect((hydrated as unknown as Record<string, unknown>).activeFiscalYearId).toBe('fy-1405');
  });

  it('مسیر نوشتن: افزودن سال مالی ۱۴۰۶ از طریق diff/apply → پایدار پس از Restart', () => {
    const res = dbLayer.readAll();
    const current = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    const cache = new EntityCache(current);
    const next = JSON.parse(JSON.stringify(current));
    (next.fiscalYears as unknown[]).push({ id: 'fy-1406', title: 'سال مالی ۱۴۰۶', start: '1406/01/01', end: '1406/12/29', status: 'open' });
    next.activeFiscalYearId = 'fy-1406';
    const { diff, commit } = cache.diff(next);
    expect(diff.upserts.fiscalYears!.length).toBe(1);
    expect(diff.objs).toContain('activeFiscalYearId');
    const objs: Record<string, unknown> = {};
    for (const k of diff.objs) objs[k] = next[k];
    expect(dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs }).ok).toBe(true);
    commit();
    /* Restart */
    dbLayer.close();
    const st = dbLayer.init({ userData: dbDir, vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st.active).toBe(true);
    const after = dbLayer.readAll();
    expect(after.counts.fiscalYears).toBe(4);
    expect((after.objs as Record<string, unknown>).activeFiscalYearId).toBe('fy-1406');
  });

  it('بازیابی ارتقای v8.0.0→v8.1.0 روی این فیکسچر: سکتورها حذف‌شده از DB دوباره کامل می‌شوند', () => {
    const Database = require('better-sqlite3');
    /* شبیه‌سازی DB v8.0.0: سکتورهای سال مالی را از DB «مهاجرت‌شدهٔ امروز» حذف کن + نسخه به ۱ */
    dbLayer.close();
    const raw = new Database(join(dbDir, 'tarazman-er.db'));
    raw.exec('DELETE FROM t_fiscalYears');
    raw.prepare("DELETE FROM meta WHERE key = 'obj:activeFiscalYearId'").run();
    raw.prepare("UPDATE meta SET value = '1' WHERE key = 'schemaDbVersion'").run();
    raw.close();
    /* .migrated-v7 همین حالا کل فیکسچر (با سال مالی) را دارد — همان وضعیت کاربر واقعی v8.0.0 */
    expect(existsSync(vaultFile + '.migrated-v7')).toBe(true);
    const st = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st.active).toBe(true);
    expect(st.fiscalRecovery && st.fiscalRecovery.recovered).toBe(true);
    expect(st.fiscalRecovery.fiscalYears).toBe(3);
    expect(st.fiscalRecovery.activeFiscalYearId).toBe('fy-1405');
    const res = dbLayer.readAll();
    const rebuilt = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    /* بایت‌یکسان با فیکسچر مبدأ — هیچ سال مالی‌ای در چرخهٔ v8.0.0→v8.1.0 گم نشد */
    expect(JSON.stringify(rebuilt.fiscalYears)).toBe(JSON.stringify(vaultData.fiscalYears));
    expect(rebuilt.activeFiscalYearId).toBe('fy-1405');
    /* idempotence: اجرای مجدد init چیزی تغییر نمی‌دهد */
    dbLayer.close();
    const st2 = dbLayer.init({ userData: dbDir, vaultFile, safeStorage: null });
    expect(st2.active).toBe(true);
    expect(st2.fiscalRecovery && st2.fiscalRecovery.recovered).toBeFalsy();
    const res2 = dbLayer.readAll();
    expect(res2.counts.fiscalYears).toBe(3);
  });
});
