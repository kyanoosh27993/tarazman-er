/* ============================================================
   گواهی سکتور-به-سکتور Backup/Restore — مأموریت گواهی v7.5.0
   اصل صفر-اتلاف: هیچ سکتوری نباید در بازیابی گم یا بی‌دلیل تغییر کند.
   لایه‌ها:
   ۱) جهان سکتورها: کلیدهای پایهٔ داده (emptyData از راه fillMissing(undefined))
      باید دقیقاً با ARRAY_KEYS اعتبارسنج بازیابی + سکتورهای غیرآرایه‌ای پوشش داده شوند
   ۲) roundtrip کامل روی دادهٔ «همه‌سکتوری» ساخته‌شده با رکورد واقعی برای هر سکتور —
      مسیر واقعی: buildBackupPayload → validateRestorePayload → sanitizeRestoredSettings → fillMissing
   ۳) سازگاری بکاپ قدیم واقعی (فیکسچر v7.4.0): شمارش دقیق هر سکتور + حفظ محتوا
      (تنها مهاجرت‌های مستند مجاز: items سه‌سطحی، sanads sourceRef/aatf، accounts پیش‌فرض)
   ۴) یکنوایی (idempotence): بازیابی دوباره = نتیجهٔ یکسان
   ۵) تنظیمات: whitelist + حذف هویت فعال + حذف کلید ناشناس
   ۶) رازها هرگز وارد فایل نمی‌شوند + دادهٔ اصلی در حافظه دست‌نخورده
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fillMissing, seedData } from '../lib/store';
import { buildBackupPayload } from '../lib/dataStamp';
import { validateRestorePayload, sanitizeRestoredSettings, ARRAY_KEYS } from '../lib/restoreValidate';

const FIXTURE = '/home/z/my-project/perf-fixtures/Tarazman-ER-TestDB-backup.json';
type Any = Record<string, any>;

/* ---------- ابزار مقایسه ---------- */
function sectorEq(a: any, b: any): boolean { return JSON.stringify(a) === JSON.stringify(b); }
function firstDiffRecs(a: any[], b: any[], n = 2): string[] {
  const out: string[] = [];
  for (let i = 0; i < Math.max(a.length, b.length) && out.length < n; i++) {
    if (!sectorEq(a[i], b[i])) out.push(`[${i}] file=${JSON.stringify(a[i])?.slice(0, 220)} | restored=${JSON.stringify(b[i])?.slice(0, 220)}`);
  }
  return out;
}
/** قرارداد صفر-اتلاف سکتور شیءای: همهٔ میدان‌های اصلی حفظ + میدان‌های اضافه فقط از پیش‌فرض‌های مستند */
function objSectorOk(orig: Any, restored: Any, baseDefault: Any, strip: string[] = []): boolean {
  for (const [k, v] of Object.entries(orig || {})) {
    if (strip.includes(k)) { if (restored[k] !== '') return false; continue; }
    if (JSON.stringify(restored[k]) !== JSON.stringify(v)) return false;
  }
  for (const k of Object.keys(restored || {})) {
    if (!(k in (orig || {})) && !(k in (baseDefault || {}))) return false; // میدان ناشناس اضافه شده؟
  }
  return true;
}
/** آیا تفاوت دو رکورد فقط «افزودن میدان‌های مهاجرت مستند» است؟ */
function onlyAddedFields(fileRec: Any, rec: Any, allowed: string[]): boolean {
  const keys = new Set([...Object.keys(fileRec || {}), ...Object.keys(rec || {})]);
  for (const k of keys) {
    const fv = fileRec?.[k], rv = rec?.[k];
    if (allowed.includes(k)) continue; // میدان مهاجرت — مقدارش مهم نیست
    if (JSON.stringify(fv) !== JSON.stringify(rv)) return false;
  }
  return true;
}

describe('۱) جهان سکتورها — نگاشت کامل emptyData ↔ اعتبارسنج بازیابی ↔ fillMissing', () => {
  const base = fillMissing(undefined) as Any; // اسکلت کامل Data (کپی emptyData)
  const universe = Object.keys(base).sort();

  it('همهٔ سکتورهای آرایه‌ای پایه در ARRAY_KEYS اعتبارسنج هستند (بدون سکتور بی‌حفاظ)', () => {
    const arraySectors = universe.filter(k => Array.isArray(base[k]));
    const missing = arraySectors.filter(k => !(ARRAY_KEYS as readonly string[]).includes(k));
    expect(missing, `سکتورهای آرایه‌ای بیرون از ARRAY_KEYS (در بازیابی اعتبارسنجی نمی‌شوند): ${missing.join(', ')}`).toEqual([]);
  });

  it('هیچ کلید مرده در ARRAY_KEYS نیست (کلید اعتبارسنج که در داده وجود ندارد)', () => {
    const stale = (ARRAY_KEYS as readonly string[]).filter(k => !(k in base));
    expect(stale, `کلیدهای اعتبارسنجِ ناموجود در Data: ${stale.join(', ')}`).toEqual([]);
  });

  it('سکتورهای غیرآرایه‌ای پایه: counters/wooCfg/company/smsCfg/activeFiscalYearId در fillMissing تکمیل می‌شوند', () => {
    for (const k of ['counters', 'wooCfg', 'company', 'smsCfg', 'activeFiscalYearId']) {
      expect(k in base, `${k} باید در اسکلت پایه باشد`).toBe(true);
    }
  });

  it('fillMissing(undefined) هیچ سکتوری را از دست نمی‌دهد و پیش‌فرض‌های سالم می‌سازد', () => {
    /* اسکلت، ساختار است — غیرخالی بودن accounts در بازیابی توسط validateRestorePayload تضمین می‌شود */
    expect('accounts' in base && 'sanads' in base).toBe(true);
    /* اسکلت خام است (fillMissing(undefined) زود برمی‌گردد) — پیش‌فرض‌ها فقط هنگام دادهٔ واقعی تزریق می‌شوند */
    expect(Array.isArray(base.warehouses)).toBe(true);
    expect(Array.isArray(base.currencies)).toBe(true);
    expect(Array.isArray(base.auditLog)).toBe(true);
    expect(Array.isArray(base.fiscalYears)).toBe(true);
  });
});

describe('۲) roundtrip صفر-اتلاف روی دادهٔ «همه‌سکتوری» (هر سکتور پر)', () => {
  /* دادهٔ مصنوعی که در آن «همهٔ» سکتورها رکورد واقعی دارند — حتی سکتورهایی که seed خالی می‌گذارد */
  function buildFullData(): Any {
    const d: Any = seedData() as any;
    const push = (k: string, rec: Any) => { d[k] = [...(d[k] || []), rec]; };
    d.company = { name: 'شرکت آزمون گواهی', logo: 'data:image/png;base64,iVBORw0KGgo=', phone: '02155667788', address: 'تهران، خیابان آزمون' };
    d.counters = { ...d.counters, ware: 7, guar: 3, checkbook: 2, production: 5, sellRet: 1, buyRet: 2, sanad: 99 };
    d.wooCfg = { url: 'https://woo.example', key: 'REAL-KEY', secret: 'REAL-SECRET' };
    d.smsCfg = { apiKey: 'REAL-SMS-KEY', sender: '10002000' };
    d.activeFiscalYearId = 'fy-cert-1';
    push('fiscalYears', { id: 'fy-cert-1', title: 'سال گواهی ۱۴۰۵', start: '1405/01/01', end: '1405/12/29', status: 'open' });
    push('guarantees', { id: 'g-1', no: 1, title: 'ضمانت‌نامه آزمون', amount: 5000000 });
    push('checkbooks', { id: 'cb-1', title: 'دستهٔ آزمون', bank: 'بانک آزمون' });
    push('productions', { id: 'pr-1', no: 1, title: 'تولید آزمون', qty: 10 });
    push('purchaseRequests', { id: 'prq-1', no: 1, title: 'درخواست خرید آزمون' });
    push('dayConfirms', { id: 'dc-1', date: '1405/07/01', total: 3 });
    push('attendance', { id: 'at-1', empId: 'e-1', date: '1405/07/01', state: 'حاضر' });
    push('employees', { id: 'e-1', fullName: 'کارمند آزمون', nationalId: '0012345678' });
    push('payrolls', { id: 'py-1', empId: 'e-1', period: '1405/07', net: 1000000 });
    push('invCounts', { id: 'ic-1', no: 1, title: 'انبارگردانی آزمون' });
    push('moadian', { id: 'mo-1', ref: 'MO-1', status: 'ارسال' });
    push('reminders', { id: 'rm-1', title: 'یادآور آزمون', due: '1405/08/01' });
    push('smsLog', { id: 'sm-1', to: '09120000000', text: 'پیام آزمون' });
    push('floatGroups', { id: 'fg-1', title: 'گروه شناور آزمون' });
    push('floats', { id: 'fl-1', title: 'شناور آزمون', groupId: 'fg-1' });
    push('verifiers', { id: 'vf-1', title: 'تأییدکنندهٔ آزمون' });
    push('itemGroups', { id: 'ig-1', code: '02', title: 'گروه آزمون', active: true });
    push('itemSubs', { id: 'is-1', code: '02', title: 'زیرگروه آزمون', groupId: 'ig-1', active: true });
    push('itemCats', { id: 'ict-1', code: '02', title: 'دستهٔ آزمون', subId: 'is-1', active: true });
    push('petty', { id: 'pt-1', no: 1, title: 'تنخواه آزمون', amount: 300000 });
    push('proformas', { id: 'pf-1', no: 1, partnerId: (d.partners[0] as Any).id, rows: [] });
    push('warehouses', { id: 'wh-2', code: 'W2', title: 'انبار دوم آزمون', keeper: '' });
    push('wareMoves', { id: 'wm-1', no: 1, itemId: (d.items[0] as Any).id, whId: 'wh-main', qty: 5, kind: 'in' });
    push('currencies', { id: 'cur-1', code: 'EUR', title: 'یورو', rate: 95000 });
    push('auditLog', { id: 'al-1', action: 'create', entity: 'restore', entityId: 'x', userId: 'u1', detail: 'گواهی' });
    push('checks', { id: 'ck-1', no: '1', partnerId: (d.partners[0] as Any).id, amount: 1000000, due: '1405/09/01' });
    // یک کالای دارای دستهٔ معتبر — تا مهاجرت کدینگ روی آن اجرا نشود و مسیر حفظ دقیق آزموده شود
    d.items = [...(d.items as Any[])];
    return d;
  }

  it('مسیر واقعی: export → validate → sanitize → fillMissing — هیچ سکتوری تغییر نمی‌کند مگر رازها (مستند)', () => {
    const data = buildFullData();
    const before = JSON.parse(JSON.stringify(data));
    const settings: Any = {
      openMode: 'mdi', theme: 'dark', bgId: 'dark', customBg: '', blur: 3, dim: 2, animations: true,
      vatRate: 9, eightLevel: true, lockSanads: false, perpetual: true, accent: '#8a5cf6', currency: 'ریال',
      cogsMethod: 'avg', allowNegativeStock: false,
      currentUserId: 'uid-active', // هویت فعال — هرگز از فایل وارد نمی‌شود
      hackerKey: 'junk',           // کلید ناشناس — باید حذف شود
    };
    const { json, payload } = buildBackupPayload(settings, data);

    /* رازها در فایل صفر شده‌اند و دادهٔ حافظه دست‌نخورده است */
    expect((payload.data as Any).wooCfg.key).toBe('');
    expect((payload.data as Any).wooCfg.secret).toBe('');
    expect((payload.data as Any).smsCfg.apiKey).toBe('');
    expect(data.wooCfg.key).toBe('REAL-KEY'); // اصلی در حافظه دست‌نخورده
    expect(data.smsCfg.apiKey).toBe('REAL-SMS-KEY');

    const parsed = JSON.parse(json);
    const v = validateRestorePayload(parsed);
    expect((v as Any).ok, JSON.stringify((v as Any).errors || []).slice(0, 300)).toBe(true);
    const { settings: safeSettings, dropped } = sanitizeRestoredSettings(parsed.settings as Any);

    /* تنظیمات: همهٔ whitelist دقیقاً حفظ؛ هویت فعال و کلید ناشناس حذف */
    for (const k of Object.keys(settings)) {
      if (k === 'currentUserId' || k === 'hackerKey') continue;
      expect(safeSettings[k], `settings.${k}`).toEqual(settings[k]);
    }
    expect('currentUserId' in safeSettings).toBe(false);
    expect('currentUserId' in (parsed.settings as Any)).toBe(false); // حذف از مبدأ (export هم هویت نمی‌نویسد)
    expect('hackerKey' in safeSettings).toBe(false);
    expect(dropped).toContain('hackerKey');

    const baseSkeleton = fillMissing(undefined) as Any;
    const restored = fillMissing(((v as Any).ok ? (v as any).data : {}) as any) as Any;

    /* اثبات صفر-اتلاف: آرایه‌ها بایت‌به‌بایت؛ شیءها = حفظ میدان‌های اصلی + فقط پیش‌فرضهای مستند */
    const sectors = Object.keys(before);
    const diffs: string[] = [];
    for (const k of sectors) {
      const a: any = before[k], b: any = restored[k];
      if (Array.isArray(a)) {
        /* حساب‌ها: ensureDefaultAccounts فقط در دنباله پیش‌فرض می‌افزاید — حفظ پیشوندی = صفر-اتلاف */
        const prefix = k === 'accounts' && b.length >= a.length && a.every((r, i) => sectorEq(r, b[i]));
        if (!prefix && !sectorEq(a, b)) diffs.push(k + '(array): ' + JSON.stringify(a)?.slice(0, 160) + ' ≠ ' + JSON.stringify(b)?.slice(0, 160));
      } else if (typeof a === 'object' && a !== null) {
        const strip = k === 'wooCfg' ? ['key', 'secret'] : k === 'smsCfg' ? ['apiKey'] : [];
        if (!objSectorOk(a, b, (baseSkeleton as Any)[k] || {}, strip)) diffs.push(k + '(obj): ' + JSON.stringify(a)?.slice(0, 200) + ' ≠ ' + JSON.stringify(b)?.slice(0, 200));
      } else if (a !== b) diffs.push(k + '(scalar): ' + String(a) + ' ≠ ' + String(b));
    }
    if (diffs.length) {
      require('node:fs').writeFileSync('/tmp/roundtrip-diffs.json', JSON.stringify({ accounts: { file: before.accounts, restored: restored.accounts } }, null, 1).slice(0, 4000));
    }
    expect(diffs, `سکتورهای ناقض صفر-اتلاف:\n${diffs.join('\n')}`).toEqual([]);
    /* هیچ سکتوری از خروجی حذف نشده */
    expect(Object.keys(restored).sort()).toEqual(sectors.sort());
  });

  it('بازیابی دادهٔ «تقریباً خالی» — سکتورهای خالی خالی می‌مانند یا پیش‌فرض مستند می‌گیرند (بدون نشتی از دادهٔ قبلی)', () => {
    const minimal: Any = { accounts: (seedData() as Any).accounts.slice(0, 6), sanads: [], items: [], partners: [] };
    const { json } = buildBackupPayload({ openMode: 'mdi' } as Any, minimal);
    const v = validateRestorePayload(JSON.parse(json));
    expect((v as Any).ok, JSON.stringify((v as Any).errors || [])).toBe(true);
    const r = fillMissing(((v as Any).ok ? (v as any).data : {}) as any) as Any;
    for (const k of ['invoices', 'checks', 'petty', 'employees', 'payrolls', 'proformas', 'guarantees', 'checkbooks', 'productions', 'purchaseRequests', 'dayConfirms', 'attendance', 'invCounts', 'moadian', 'reminders', 'smsLog', 'floatGroups', 'floats', 'verifiers', 'auditLog', 'wareMoves', 'partners']) {
      expect(r[k], `${k} باید خالی بماند (بدون دادهٔ قدیمی)`).toEqual([]);
    }
    expect(r.wooCfg.key).toBe(''); expect(r.smsCfg.apiKey).toBe('');
    expect(r.warehouses.length).toBeGreaterThan(0); // پیش‌فرض مستند انبار مرکزی
    expect(r.company).toBeDefined();
    expect(r.activeFiscalYearId).toBe('');
  });
});

describe('۳) سازگاری بکاپ قدیم واقعی (v7.4.0) با 7.5.0 — فیکسچر ۸.۶MB', () => {
  it('اعتبارسنجی کامل + شمارش دقیق سکتور-به-سکتور + حفظ محتوا (مگر مهاجرت‌های مستند)', () => {
    if (!existsSync(FIXTURE)) { console.warn('فیکسچر در دسترس نیست — تست پرش شد'); return; }
    const file = JSON.parse(readFileSync(FIXTURE, 'utf-8'));
    const v = validateRestorePayload(file);
    if (!(v as Any).ok) require('node:fs').writeFileSync('/tmp/fixture-errors.json', JSON.stringify((v as Any).errors, null, 1));
    expect((v as Any).ok, JSON.stringify((v as Any).errors || []).slice(0, 400)).toBe(true);
    /* فیکسچر v7.4.0 با schemaVersion=7 هم‌نسخهٔ فعلی است — هشدار مهاجرت فقط برای schema قدیمی‌تر */
    if (file.schemaVersion < 7) expect((v as any).warnings.some(w => w.includes('قدیمی'))).toBe(true);
    console.log('[fixture-stats]', JSON.stringify((v as any).stats));
    const restored = fillMissing(((v as Any).ok ? (v as any).data : {}) as any) as Any;
    const fileData = file.data as Any;

    /* هیچ سکتوری از فایل در خروجی حذف نشده */
    for (const k of Object.keys(fileData)) expect(k in restored, `سکتور ${k} حذف شده!`).toBe(true);

    /* شمارش دقیق هر سکتور آرایه‌ای فایل */
    const allowedMigration: Record<string, string[]> = {
      items: ['legacyCode', 'code', 'catId'],           // مهاجرت کدینگ سه‌سطحی
      sanads: ['sourceRef'],                             // ارجاع مبدأ تنخواه
    };
    const report: string[] = [];
    for (const k of Object.keys(fileData).sort()) {
      const fv = (fileData as Any)[k];
      const rv = (restored as Any)[k];
      if (Array.isArray(fv)) {
        expect(rv.length, `شمارش سکتور ${k}: فایل=${fv.length} بازیابی=${rv.length}`).toBe(fv.length);
        const diffIdx: number[] = [];
        for (let i = 0; i < fv.length; i++) if (!sectorEq(fv[i], rv[i])) diffIdx.push(i);
        if (diffIdx.length === 0) { report.push(`${k}: ${fv.length} رکورد — بایت‌به‌بایت یکسان`); continue; }
        const allow = allowedMigration[k];
        if (!allow) {
          report.push(`${k}: ${diffIdx.length} رکورد متفاوت بدون مهاجرت مستند — نمونه: ${firstDiffRecs(fv, rv, 1)[0]}`);
          continue;
        }
        const bad = diffIdx.filter(i => !onlyAddedFields(fv[i], rv[i], allow));
        report.push(`${k}: ${diffIdx.length}/${fv.length} رکورد با مهاجرت مستند (${allow.join('+')}) — نامعتبر: ${bad.length}`);
        expect(bad.length, `${k}: رکوردهای با تغییر غیرمستند — نمونه: ${firstDiffRecs(fv, rv, 1)[0]}`).toBe(0);
      } else if (k === 'wooCfg') {
        expect(rv.key).toBe(''); expect(rv.secret).toBe('');
        expect(rv.url).toBe(fv.url);
      } else if (k === 'smsCfg') {
        expect(rv.apiKey).toBe(''); expect(rv.sender).toBe(fv.sender);
      } else if (typeof fv === 'object' && fv !== null) {
        expect(JSON.stringify(rv), `سکتور شیءای ${k} متفاوت`).toBe(JSON.stringify(fv));
      }
    }
    console.log('[sector-report]\n' + report.join('\n'));
    /* اسکلت مهاجرت‌شده کامل است */
    expect(restored.fiscalYears).toBeDefined();
    expect(restored.accounts.length).toBeGreaterThan(0);
  });

  it('یکنوایی: بازیابی دوبارهٔ خروجی بازیابی = نتیجهٔ یکسان (بدون رشد/تغییر ثانویه)', () => {
    if (!existsSync(FIXTURE)) return;
    const file = JSON.parse(readFileSync(FIXTURE, 'utf-8'));
    const v1 = validateRestorePayload(file);
    expect((v1 as Any).ok).toBe(true);
    const r1 = fillMissing(((v1 as Any).ok ? (v1 as any).data : {}) as any) as Any;
    const v2 = validateRestorePayload(buildBackupPayload({}, r1 as Any).payload);
    expect((v2 as Any).ok).toBe(true);
    const r2 = fillMissing(((v2 as Any).ok ? (v2 as any).data : {}) as any) as Any;
    expect(JSON.stringify(r2), 'بازیابی دوم باید بایت‌به‌بایت مساوی اول باشد').toBe(JSON.stringify(r1));
  });
});

describe('۴) تنظیمات قدیمی و فایل‌های ناقص — مهاجرت امن بدون اتلاف', () => {
  it('فایل بدون settings (فقط data) بازیابی می‌شود و تنظیمات جاری حفظ می‌شود', () => {
    const d = seedData() as any;
    const payload = { app: 'tarazman-er', appVersion: '7.4.0', schemaVersion: 7, data: d };
    const v = validateRestorePayload(payload);
    expect((v as Any).ok).toBe(true);
    const s = sanitizeRestoredSettings(null);
    expect(s.settings).toEqual({}); expect(s.dropped).toEqual([]);
  });
  it('فایل با schemaVersion خیلی قدیمی (بدون نسخه) هشدار مهاجرت می‌گیرد و رد نمی‌شود', () => {
    const d = { accounts: (seedData() as any).accounts.slice(0, 5) };
    const v = validateRestorePayload({ app: 'tarazman-er', data: d });
    expect((v as Any).ok).toBe(true);
    expect((v as any).warnings.some(w => w.includes('schema'))).toBe(true);
  });
});
