/* ============================================================
   موج ۱۰ — تست مهاجرت روی فیکسچر واقعی v7.4.0 (بند ۱۲ سند موج)
   اجرا: TARAZ_REAL_VAULT=<مسیر vault-store.txt واقعی> npx vitest run tests/db-real-fixture.test.ts
   در CI (بدون env) skip می‌شود. پذیرش:
   ۱) شمارش جدول‌ها == شمارش JSON واقعی (۵٬۵۰۹ طرف‌حساب / ۲٬۱۰۲ حواله / ۵٬۲۴۸ سند / ۳٬۰۰۰ چک ...)
   ۲) بازسازی بایت‌یکسان (کل شیء data و هر موجودیت)
   ۳) بازرس یکپارچگی برنامه (integrationAudit) صفر خرابی پس از مهاجرت */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DATA_ENTITIES, buildDataFromRows } from '../lib/dbSchema';
import { fillMissing } from '../lib/store';
import { integrationAudit } from '../lib/rules';
const dbLayer = require('../electron/db.cjs');

const REAL = process.env.TARAZ_REAL_VAULT || '';
const run = REAL ? describe : describe.skip;

run('مهاجرت واقعی v7.4.0 → SQLite', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'taraz-real-'));
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });

  let vaultData: Record<string, unknown> = null as unknown as Record<string, unknown>;
  let timingMs = 0;

  beforeAll(() => {
    const vaultFile = join(tmp, 'vault-store.txt');
    copyFileSync(REAL, vaultFile);
    const raw = JSON.parse(require('node:fs').readFileSync(vaultFile, 'utf8'));
    vaultData = raw.state.data;
    const t0 = Date.now();
    const st = dbLayer.init({ userData: join(tmp, 'userData'), vaultFile, safeStorage: null });
    timingMs = Date.now() - t0;
    if (!st.active) throw new Error('db init failed: ' + st.reason);
    console.log('[real-fixture] migration+init ms =', timingMs, '| renamed:', st.migratedFromVault?.renamed);
  });

  it('شمارش همهٔ جدول‌ها == شمارش JSON واقعی — صفر ردیف گم‌شده', () => {
    const res = dbLayer.readAll();
    expect(res.ok).toBe(true);
    const summary: Record<string, number> = {};
    for (const e of DATA_ENTITIES) {
      const src = Array.isArray(vaultData[e]) ? (vaultData[e] as unknown[]).length : 0;
      summary[e] = res.counts[e];
      expect(res.counts[e]).toBe(src);
    }
    console.log('[real-fixture] counts:', JSON.stringify(summary));
    /* اعداد کلیدی مأموریت QA (حقیقت نهایی UI) */
    expect(summary.partners).toBe(5509);
    expect(summary.wareMoves).toBe(2102);
    expect(summary.sanads).toBe(5248);
    expect(summary.checks).toBe(3000);
    expect(summary.checkbooks).toBe(20);
    expect(summary.treasuries).toBe(600);
    expect(summary.petty).toBe(62);
    expect(summary.productions).toBe(20);
  });

  it('بازسازی بایت‌یکسان — کل شیء data و تک‌تک موجودیت‌ها', () => {
    const res = dbLayer.readAll();
    const rebuilt = buildDataFromRows(res.entities, res.objs);
    /* v8.1.0 — فیکسچر v7.4.0 فاقد سکتورهای سال مالی است؛ مقایسهٔ انصاف‌مند:
       هر دو طرف با fillMissing (همان کاری که hydrate واقعی برنامه می‌کند) نرمال می‌شوند.
       برای دادهٔ v7.5.0+ که سکتورها را دارد، مقایسهٔ خام بایت‌یکسان است (tests/db-migrate-v751-fixture.test.ts). */
    const norm = (d: unknown) => fillMissing(d as never);
    expect(JSON.stringify(norm(rebuilt))).toBe(JSON.stringify(norm(vaultData)));
    for (const e of DATA_ENTITIES) {
      const src = Array.isArray(vaultData[e]) ? (vaultData[e] as unknown[]) : [];
      const dst = (rebuilt as Record<string, unknown[]>)[e] || [];
      expect(JSON.stringify(dst)).toBe(JSON.stringify(src));
    }
  });

  it('سکتورهای سال مالی در فیکسچر قدیمی v7.4.0: خالی و بدون خطا — سازگاری رو به عقب (v8.1.0)', () => {
    const res = dbLayer.readAll();
    expect(res.counts.fiscalYears).toBe(0);
    const rebuilt = buildDataFromRows(res.entities, res.objs) as Record<string, unknown>;
    expect(rebuilt.fiscalYears).toEqual([]);
    expect(rebuilt.activeFiscalYearId).toBeNull();
    const hydrated = fillMissing(rebuilt as never) as unknown as Record<string, unknown>;
    expect(hydrated.fiscalYears).toEqual([]);
    expect(hydrated.activeFiscalYearId).toBe('');
    /* سال مالی خالی = گارد سند بی‌اثر — سازگاری داده‌های قدیمی (openFiscalYearOfDate) */
  });

  it('بازرس یکپارچگی برنامه پس از مهاجرت: صفر خرابی (همان وضعیت v7.4.0)', () => {
    const issues = integrationAudit(vaultData as never);
    const blocks = issues.filter((i) => i.severity === 'block');
    console.log('[real-fixture] integration issues:', issues.length, '| blocks:', blocks.length);
    expect(blocks.length).toBe(0);
  });

  it('تنظیمات و آبجکتی‌ها منتقل شده‌اند', () => {
    const res = dbLayer.readAll();
    expect(res.objs && (res.objs as Record<string, unknown>).settings).toBeTruthy();
    expect(res.stamp).toBeTruthy();
    expect(existsSync(join(tmp, 'vault-store.txt.migrated-v7'))).toBe(true);
  });
});
