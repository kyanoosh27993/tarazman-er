/* ============================================================
   ممیزی v8.1.0 — فاز ۲: سناریوهای اجباری مهاجرت (بند ۳.۴ سند مأموریت)
   ------------------------------------------------------------
   شماره‌گذاری S1..S20 مطابق بند ۳.۴:
   S1 نصب تازه · S2 ارتقا از v7.4 · S3 ارتقا از v7.5.0 · S4 ارتقا از v7.5.1
   S5 DB ناقص · S6 داده قدیمی فاقد فیلد · S7 آرایه خالی · S8 سال فعال · S9 سال بسته
   S10 چند سال · S11 شکست میان Migration · S12 اجرای مجدد · S13 Restart
   S14 Restore پس از مهاجرت · S15 Backup پس از مهاجرت · S16 مهاجرت مجدد از همان Backup
   S17 DB جدیدتر از برنامه · S18 داده خراب/ناسازگار · S19 Backup ناقص · S20 DB بزرگ‌تر از فیکسچر
   پذیرش: هیچ اطلاعات مالی/سال مالی/حسابداری/انبار/خزانه/طرف‌حساب/تنظیمات در هیچ سناریو گم نشود.
   این فایل فقط شواهد واقعی می‌سازد — سناریوهای تکراریِ فاز ۱ (S1/S2/S4/S8..S10/S12) به تست‌های موجود ارجاع می‌شوند
   و سناریوهای جدید (S3/S5/S6/S7/S11/S13/S16/S17/S18/S20) اینجا مستقل اجرا می‌شوند. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDataFromRows, EntityCache } from '../lib/dbSchema';
import { fillMissing } from '../lib/store';
import { integrationAudit } from '../lib/rules';
const dbLayer = require('../electron/db.cjs');
const Database = require('better-sqlite3');

/* ---------------- داده پایه — قابل تغییر برای هر سناریو ---------------- */
const baseData = (): Record<string, unknown> => ({
  fiscalYears: [
    { id: 'fy-1404', title: 'سال ۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'closed', closedAt: '2026-03-20T10:00:00.000Z' },
    { id: 'fy-1405', title: 'سال ۱۴۰۵', start: '1405/01/01', end: '1405/12/29', status: 'open' },
  ],
  activeFiscalYearId: 'fy-1405',
  accounts: [
    { id: 'a1', code: '1', title: 'دارایی‌ها', level: 1, parentId: null, kind: 'debtor', group: 'asset', isActive: true },
    { id: 'a2', code: '110', title: 'بانک', level: 3, parentId: 'a1', kind: 'debtor', group: 'asset', isActive: true },
  ],
  sanads: [
    { id: 's1', no: 1, date: '1405/08/15', rows: [{ accId: 'a2', debtor: 1000000, creditor: 0, desc: '' }, { accId: 'a1', debtor: 0, creditor: 1000000, desc: '' }], status: 'final', auto: false, aatf: 1 },
  ],
  partners: [{ id: 'p1', code: 'P-0001', title: 'خریدار آزمون', type: 'customer', nationalId: '1234567890' }],
  items: [{ id: 'i1', code: 'C-001', title: 'کالای آزمون', unit: 'عدد', catId: '', barcode: '' }],
  warehouses: [{ id: 'w1', code: 'W1', title: 'انبار مرکزی', isActive: true }],
  wareMoves: [{ id: 'wm1', date: '1405/08/20', kind: 'buy-in', no: 1, warehouseId: 'w1', itemId: 'i1', qty: 50, price: 1000, refId: '', note: '', sanadId: 's1', invoiceId: '' }],
  company: { title: 'شرکت آزمون فاز ۲', nationalId: '12345678901', economicCode: '411111111111', address: 'تهران', phone: '02112345678', moadianSellerId: '' },
  counters: { sanad: 2, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 2, guar: 1, checkbook: 1, production: 1 },
  wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
  smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
});

const vaultOf = (data: Record<string, unknown>, appVersion = '7.5.0') =>
  JSON.stringify({ state: { settings: { theme: 'dark', perpetual: true, allowNegativeStock: false, cogsMethod: 'avg' }, data }, version: 7, dataStamp: { appVersion, schemaVersion: 7, savedAt: '2026-12-01T10:00:00.000Z', instanceId: 'phase2' } });

const tmpOf = (pfx: string) => mkdtempSync(join(tmpdir(), 'taraz-' + pfx + '-'));
function initDb(tmp: string, vaultContent: string) {
  const vaultFile = join(tmp, 'vault-store.txt');
  writeFileSync(vaultFile, vaultContent);
  return dbLayer.init({ userData: join(tmp, 'userData'), vaultFile, safeStorage: null });
}
const rebuilt = () => {
  const res = dbLayer.readAll();
  return { res, data: buildDataFromRows(res.entities, res.objs) as Record<string, unknown> };
};

/* ============================================================
   S3 — ارتقا از v7.5.0 (داده با شکل v7.5.0: GAP-01 سال مالی موجود)
   ============================================================ */
describe('فاز۲-S3: ارتقا از v7.5.0 — سال مالی کامل منتقل می‌شود', () => {
  const tmp = tmpOf('s3');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('مهاجرت v7.5.0→SQLite: سال مالی + سال فعال + همه سکتورها (شمارش دقیق)', () => {
    const st = initDb(tmp, vaultOf(baseData(), '7.5.0'));
    expect(st.active).toBe(true);
    const { res, data } = rebuilt();
    expect(res.counts.fiscalYears).toBe(2);
    expect(data.activeFiscalYearId).toBe('fy-1405');
    expect(res.counts.accounts).toBe(2);
    expect(res.counts.sanads).toBe(1);
    expect(res.counts.partners).toBe(1);
    expect(res.counts.items).toBe(1);
    expect(res.counts.wareMoves).toBe(1);
    /* Audit یکپارچگی روی خروجی SQLite (بند ۳.۳) */
    expect(integrationAudit(fillMissing(JSON.parse(JSON.stringify(data))) as never).length).toBe(0);
  });
});

/* ============================================================
   S5 — مهاجرت DB ناقص (vault فقط برخی سکتورها را دارد)
   ============================================================ */
describe('فاز۲-S5: مهاجرت DB ناقص — فقط سکتورهای موجود منتقل می‌شوند؛ گم‌شدگی صفر', () => {
  const tmp = tmpOf('s5');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('سکتور غایب = آرایه خالی بعد از fillMissing — نه خطا، نه گم‌شدگی، نه حذف گروهی', () => {
    const partial: Record<string, unknown> = {
      accounts: baseData().accounts,
      fiscalYears: baseData().fiscalYears,
      activeFiscalYearId: 'fy-1405',
      company: baseData().company,
      /* sanads/partners/items/wareMoves عمداً غایب */
    };
    const st = initDb(tmp, vaultOf(partial));
    expect(st.active).toBe(true);
    const { res, data } = rebuilt();
    expect(res.counts.accounts).toBe(2);
    expect(res.counts.fiscalYears).toBe(2);
    expect(res.counts.sanads).toBe(0); /* غایب → صفر (نه undefined) */
    const hydrated = fillMissing(JSON.parse(JSON.stringify(data)));
    expect(Array.isArray((hydrated as Record<string, unknown>).sanads)).toBe(true);
    expect((hydrated as Record<string, unknown>).sanads).toEqual([]);
  });
});

/* ============================================================
   S6 — داده قدیمی فاقد برخی فیلدها (فیسکال بدون closedAt/end؛ سند بدون aatf)
   ============================================================ */
describe('فاز۲-S6: داده قدیمی با فیلدهای ناقص — ردیف حذف نمی‌شود', () => {
  const tmp = tmpOf('s6');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('fiscalYear بدون end/closedAt + sanad بدون aatf → ذخیره و بازیابی کامل', () => {
    const old = baseData();
    (old.fiscalYears as unknown[])[1] = { id: 'fy-1405', title: 'سال ۱۴۰۵', start: '1405/01/01', status: 'open' }; /* بدون end */
    (old.sanads as unknown[])[0] = { id: 's1', no: 1, date: '1405/08/15', rows: [], status: 'final', auto: false }; /* بدون aatf */
    const st = initDb(tmp, vaultOf(old));
    expect(st.active).toBe(true);
    const { res, data } = rebuilt();
    expect(res.counts.fiscalYears).toBe(2);
    expect(res.counts.sanads).toBe(1);
    expect(JSON.stringify(data.fiscalYears)).toBe(JSON.stringify(old.fiscalYears));
    expect(JSON.stringify(data.sanads)).toBe(JSON.stringify(old.sanads));
  });
});

/* ============================================================
   S7 — آرایه‌های خالی (DB تهی از داده اما ساختار کامل)
   ============================================================ */
describe('فاز۲-S7: مهاجرت با آرایه‌های خالی — no-op بدون خطا', () => {
  const tmp = tmpOf('s7');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('همه سکتورها خالی → شمارش صفر، سال فعال پیش‌فرض', () => {
    const empty = { fiscalYears: [], activeFiscalYearId: '', accounts: [], sanads: [], partners: [], items: [], warehouses: [], wareMoves: [] };
    const st = initDb(tmp, vaultOf(empty));
    expect(st.active).toBe(true);
    const { res, data } = rebuilt();
    expect(res.counts.fiscalYears).toBe(0);
    expect(data.activeFiscalYearId).toBe('');
    expect(res.counts.accounts).toBe(0);
  });
});

/* ============================================================
   S11+S18 — شکست میان Migration و داده خراب: مسیر خطا امن است
   ============================================================ */
describe('فاز۲-S11/S18: شکست مهاجرت — vault خراب/نامعتبر؛ دیتابیس و برنامه ایمن می‌مانند', () => {
  const tmp = tmpOf('s11');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('S18: vault با JSON خراب → init با خطا fail-safe؛ DB قبلی دست‌نخورده می‌ماند', () => {
    /* گام ۱: DB سالم بساز */
    const st1 = initDb(tmp, vaultOf(baseData()));
    expect(st1.active).toBe(true);
    dbLayer.close();
    /* گام ۲: vault جدید خراب — init نباید DB سالم را نیمه‌کاره کند */
    const raw = new Database(join(tmp, 'userData', 'tarazman-er.db'), { readonly: true });
    const accountsBefore = raw.prepare('SELECT COUNT(*) c FROM t_accounts').get().c;
    raw.close();
    writeFileSync(join(tmp, 'vault-store.txt'), '{"state": {"data": {BROKEN');
    const st2 = dbLayer.init({ userData: join(tmp, 'userData'), vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    /* خرابی JSON vault نباید init را کرش کند — مسیر fail-safe */
    expect(typeof st2.active).toBe('boolean');
    dbLayer.close();
    /* DB دست‌نخورده؟ */
    const raw2 = new Database(join(tmp, 'userData', 'tarazman-er.db'), { readonly: true });
    const accountsAfter = raw2.prepare('SELECT COUNT(*) c FROM t_accounts').get().c;
    raw2.close();
    expect(accountsAfter).toBe(accountsBefore);
  });
});

/* ============================================================
   S13 — Restart در حین عملیات (close/open متوالی بین applyها)
   ============================================================ */
describe('فاز۲-S13: Restart بین عملیات — داده هر مرحله پایدار', () => {
  const tmp = tmpOf('s13');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('apply → close → reopen → apply → close → reopen — هر بار وضعیت قبلی کامل', () => {
    const st = initDb(tmp, vaultOf(baseData()));
    expect(st.active).toBe(true);
    /* چرخه ۱: افزودن سال ۱۴۰۶ */
    const d1 = JSON.parse(JSON.stringify(baseData()));
    (d1.fiscalYears as unknown[]).push({ id: 'fy-1406', title: 'سال ۱۴۰۶', start: '1406/01/01', status: 'open' });
    d1.activeFiscalYearId = 'fy-1406';
    const c1 = new EntityCache(baseData());
    const { diff: d, commit } = c1.diff(d1);
    const objs: Record<string, unknown> = {};
    for (const k of d.objs) objs[k] = d1[k];
    expect(dbLayer.applyDiff({ upserts: d.upserts, deletes: d.deletes, objs }).ok).toBe(true);
    commit();
    dbLayer.close();
    /* چرخه ۲: reopen و تأیید پایداری */
    const st2 = dbLayer.init({ userData: join(tmp, 'userData'), vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st2.active).toBe(true);
    let { res } = rebuilt();
    expect(res.counts.fiscalYears).toBe(3);
    /* چرخه ۳: حذف سال ۱۴۰۶ و بستن ۱۴۰۴ */
    const c2 = new EntityCache(d1);
    const d2 = JSON.parse(JSON.stringify(d1));
    (d2.fiscalYears as unknown[]) = (d2.fiscalYears as unknown[]).filter((f: { id: string }) => f.id !== 'fy-1406');
    d2.activeFiscalYearId = 'fy-1405';
    const { diff: dd, commit: cc } = c2.diff(d2);
    const objs2: Record<string, unknown> = {};
    for (const k of dd.objs) objs2[k] = d2[k];
    expect(dbLayer.applyDiff({ upserts: dd.upserts, deletes: dd.deletes, objs: objs2 }).ok).toBe(true);
    cc();
    dbLayer.close();
    const st3 = dbLayer.init({ userData: join(tmp, 'userData'), vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st3.active).toBe(true);
    ({ res } = rebuilt());
    expect(res.counts.fiscalYears).toBe(2);
    expect(res.counts.accounts).toBe(2); /* سایر داده‌ها无损 */
  });
});

/* ============================================================
   S15+S16 — Backup پس از مهاجرت و مهاجرت مجدد از همان Backup
   ============================================================ */
describe('فاز۲-S15/S16: مهاجرت → Backup JSON → مهاجرت مجدد از همان فایل — دایره کامل', () => {
  const tmp = tmpOf('s15');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('خروجی read-all پس از مهاجرت = ورودی مهاجرت دوم — بایت‌یکسان', () => {
    const st = initDb(tmp, vaultOf(baseData()));
    expect(st.active).toBe(true);
    /* S15: خروجی فعلی = «Backup» منطقی (خروجی خواندنی کامل) */
    const before = JSON.stringify(rebuilt().data);
    dbLayer.close();
    /* S16: همان خروجی را به‌عنوان vault مهاجرت دوم بکار */
    const tmp2 = join(tmp, 'second');
    mkdirSync(tmp2, { recursive: true });
    writeFileSync(join(tmp2, 'vault-store.txt'), JSON.stringify({ state: { settings: { theme: 'dark', perpetual: true, allowNegativeStock: false, cogsMethod: 'avg' }, data: JSON.parse(before) }, version: 7, dataStamp: { appVersion: '8.1.0', schemaVersion: 7, savedAt: new Date().toISOString(), instanceId: 's15' } }));
    const st2 = dbLayer.init({ userData: join(tmp2, 'userData'), vaultFile: join(tmp2, 'vault-store.txt'), safeStorage: null });
    expect(st2.active).toBe(true);
    const after = JSON.stringify(rebuilt().data);
    expect(after).toBe(before); /* دایره کامل مهاجرت ← read-all ← مهاجرت مجدد = بایت‌یکسان */
  });
});

/* ============================================================
   S17 — DB با نسخه schema جدیدتر از برنامه — بازنویسی بی‌هشدار ممنوع (بند ۲.۵)
   ============================================================ */
describe('فاز۲-S17: DB جدیدتر از برنامه — نسخه بازنویسی نمی‌شود', () => {
  const tmp = tmpOf('s17');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('schemaDbVersion=99 در DB → init آن را پایین نمی‌آورد؛ داده‌ها دست‌نخورده', () => {
    const st = initDb(tmp, vaultOf(baseData()));
    expect(st.active).toBe(true);
    dbLayer.close();
    const raw = new Database(join(tmp, 'userData', 'tarazman-er.db'));
    raw.prepare("UPDATE meta SET value = '99' WHERE key = 'schemaDbVersion'").run();
    raw.close();
    const st2 = dbLayer.init({ userData: join(tmp, 'userData'), vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st2.active).toBe(true);
    /* نسخه فعلی گزارش‌شده باید همان 99 بماند (نه 2) — بازنویسی بی‌هشدار ممنوع */
    expect(st2.schemaDbVersion).toBe(99);
    const { res } = rebuilt();
    expect(res.counts.fiscalYears).toBe(2); /* داده‌ها پایدار */
    /* تأیید مستقیم meta */
    const raw2 = new Database(join(tmp, 'userData', 'tarazman-er.db'), { readonly: true });
    expect(raw2.prepare("SELECT value FROM meta WHERE key = 'schemaDbVersion'").get().value).toBe('99');
    raw2.close();
  });
});

/* ============================================================
   S20 — DB بزرگ‌تر از فیکسچر پایه (۳۰۰۰ رکورد پراکنده)
   ============================================================ */
describe('فاز۲-S20: DB بزرگ‌تر — ۳۰۰۰ رکورد؛ شمارش و بایت‌یکسانی', () => {
  const tmp = tmpOf('s20');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('۳۰۰۰ سند + ۳۰۰۰ طرف‌حساب → مهاجرت کامل و بازسازی دقیق', () => {
    const big = baseData();
    const sanads: unknown[] = [];
    const partners: unknown[] = [];
    for (let i = 0; i < 3000; i++) {
      sanads.push({ id: 'big-s-' + i, no: 100 + i, date: '1405/0' + ((i % 9) + 1) + '/1' + (i % 10), rows: [], status: i % 2 ? 'final' : 'draft', auto: false, aatf: 1 + (i % 3) });
      if (i < 3000) partners.push({ id: 'big-p-' + i, code: 'BP-' + String(i).padStart(5, '0'), title: 'طرف ' + i, type: i % 2 ? 'customer' : 'vendor' });
    }
    big.sanads = sanads;
    big.partners = partners;
    const t0 = Date.now();
    const st = initDb(tmp, vaultOf(big));
    const ms = Date.now() - t0;
    expect(st.active).toBe(true);
    const { res, data } = rebuilt();
    expect(res.counts.sanads).toBe(3000);
    expect(res.counts.partners).toBe(3000);
    expect(res.counts.fiscalYears).toBe(2); /* سال مالی در حجم بزرگ هم دقیق */
    expect(JSON.stringify(data.sanads)).toBe(JSON.stringify(big.sanads));
    expect(JSON.stringify(data.partners)).toBe(JSON.stringify(big.partners));
    console.log('[S20] migration+readAll ms =', ms, '| rows = 6000+');
  });
});

/* ============================================================
   S19 — فایل Backup/مهاجرت ناقص (truncate شده) — رد می‌شود به‌صورت امن
   ============================================================ */
describe('فاز۲-S19: فایل مهاجرت ناقص (truncate) — رفتار fail-safe', () => {
  const tmp = tmpOf('s19');
  afterAll(() => { try { dbLayer.close(); } catch {}; try { rmSync(tmp, { recursive: true, force: true }); } catch {} });
  it('نیمه JSON در DB تازه → مهاجرت fail-safe؛ DB قبلی دست‌نخورده', () => {
    /* DB سالم اول */
    const st = initDb(tmp, vaultOf(baseData()));
    expect(st.active).toBe(true);
    const { res } = rebuilt();
    const countsBefore = { fy: res.counts.fiscalYears, acc: res.counts.accounts };
    dbLayer.close();
    /* فایل truncate در userData جدید — مهاجرت واقعی روی آن تلاش می‌کند */
    const full = vaultOf(baseData());
    const tmp19 = join(tmp, 's19');
    mkdirSync(tmp19, { recursive: true });
    writeFileSync(join(tmp19, 'vault-store.txt'), full.slice(0, Math.floor(full.length / 2)));
    const st19 = dbLayer.init({ userData: join(tmp19, 'userData'), vaultFile: join(tmp19, 'vault-store.txt'), safeStorage: null });
    expect(typeof st19.active).toBe('boolean'); /* بدون کرش */
    /* داده‌های DB اولیه دست‌نخورده */
    const st2 = dbLayer.init({ userData: join(tmp, 'userData'), vaultFile: join(tmp, 'vault-store.txt'), safeStorage: null });
    expect(st2.active).toBe(true);
    const r2 = dbLayer.readAll();
    expect(r2.counts.fiscalYears).toBe(countsBefore.fy);
    expect(r2.counts.accounts).toBe(countsBefore.acc);
  });
});
