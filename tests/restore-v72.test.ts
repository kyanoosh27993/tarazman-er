/* ممیزی v7.2.0 — تست‌های بازتولید بازیابی پشتیبان و IPC (P0-01/P0-02/P1-03/P1-04/P1-06)
 * همهٔ منطق تصمیم از electron/guards.cjs و lib/restoreValidate.ts و lib/backupPolicy.ts
 * (تک‌منابع همان کدی که Main/Renderer استفاده می‌کنند) تست واحد می‌شود؛
 * راستی‌آزمایی runtime روی ویندوز واقعی در scripts/smoke-main.cjs (release.yml) انجام می‌شود. */
import { describe, it, expect } from 'vitest';
import {
  validateBackupFilename, senderDecision, isInsideDirectory, validateExternalUrl,
} from '../electron/guards.cjs';
import {
  validateRestorePayload, sanitizeRestoredSettings, restoreStatsMessage,
} from '../lib/restoreValidate';
import { nextBackupDelayMs, isBackupDue, AUTO_BACKUP_MS, BACKUP_RETRY_MS } from '../lib/backupPolicy';
import { buildBackupPayload, SCHEMA_VERSION, APP_VERSION } from '../lib/dataStamp';

/* ---------- P0-01 — گارد نام فایل پشتیبان ---------- */
describe('P0-01 — گارد نام فایل پشتیبان (backup:read)', () => {
  it('نام استاندارد پشتیبان خودکار مجاز است', () => {
    expect(validateBackupFilename('tarazman-auto-2026-12-18T10-30-00-000Z.json')).toEqual({ ok: true, name: 'tarazman-auto-2026-12-18T10-30-00-000Z.json' });
  });
  it('پیمایش مسیر با .. رد می‌شود', () => {
    expect(validateBackupFilename('../vault-store.txt').ok).toBe(false);
    expect(validateBackupFilename('sub/tarazman-auto-x.json').ok).toBe(false);
    expect(validateBackupFilename('tarazman-auto-a/../../x.json').ok).toBe(false);
  });
  it('backslash و مسیر مطلق ویندوزی رد می‌شوند', () => {
    expect(validateBackupFilename('..\\..\\evil.json').ok).toBe(false);
    expect(validateBackupFilename('C:\\Users\\x\\tarazman-auto-a.json').ok).toBe(false);
    expect(validateBackupFilename('/etc/tarazman-auto-a.json').ok).toBe(false);
  });
  it('فایل وضعیت و پسوند ناهمخوان و نام خالی رد می‌شوند', () => {
    expect(validateBackupFilename('backup-status.json').ok).toBe(false);
    expect(validateBackupFilename('tarazman-auto-x.txt').ok).toBe(false);
    expect(validateBackupFilename('tarazman-auto-.json').ok).toBe(false);
    expect(validateBackupFilename('').ok).toBe(false);
    expect(validateBackupFilename(null as any).ok).toBe(false);
    expect(validateBackupFilename(42 as any).ok).toBe(false);
  });
  it('نویسهٔ تهی رد می‌شود', () => {
    expect(validateBackupFilename('tarazman-auto-x.json\0.txt').ok).toBe(false);
  });
});

/* ---------- P1-06 — تصمیم‌گیر فرستنده IPC ---------- */
describe('P1-06 — senderDecision (validateSender خالص)', () => {
  const valid = {
    winAlive: true,
    senderIsMainWindow: true,
    frameExists: true,
    frameUrl: 'app://local/index.html',
    mainFrameUrl: 'app://local/index.html',
  };
  it('فرستندهٔ معتبر (پنجرهٔ اصلی + فریم ریشه + app://local) مجاز است', () => {
    expect(senderDecision(valid)).toEqual({ ok: true });
  });
  it('پنجرهٔ ناموجود/نابود رد می‌شود', () => {
    expect(senderDecision({ ...valid, winAlive: false }).ok).toBe(false);
  });
  it('sender پنجرهٔ دیگر رد می‌شود', () => {
    expect(senderDecision({ ...valid, senderIsMainWindow: false }).ok).toBe(false);
  });
  it('senderFrame ناموجود رد می‌شود', () => {
    expect(senderDecision({ ...valid, frameExists: false }).ok).toBe(false);
  });
  it('origin بیگانه (data:/file:/http:) رد می‌شود', () => {
    for (const u of ['data:text/html,<h1>x</h1>', 'file:///C:/x.html', 'http://evil.example/index.html', 'javascript:0']) {
      expect(senderDecision({ ...valid, frameUrl: u, mainFrameUrl: u }).ok).toBe(false);
    }
  });
  it('فریم درختی (فریم فرستنده ≠ فریم ریشه) رد می‌شود', () => {
    expect(senderDecision({ ...valid, frameUrl: 'app://local/iframe.html' }).ok).toBe(false);
    expect(senderDecision({ ...valid, frameUrl: 'https://evil.example/frame.html' }).ok).toBe(false);
  });
  it('URL خراب رد می‌شود (بدون crash)', () => {
    expect(senderDecision({ ...valid, frameUrl: '::::', mainFrameUrl: 'app://local/index.html' }).ok).toBe(false);
  });
});

/* ---------- P0-01/P1-04 — اعتبارسنجی payload بازیابی ---------- */
function basePayload(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    app: 'tarazman-er',
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: '2026-12-18T00:00:00Z',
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
    },
    ...over,
  };
}

describe('P1-04 — validateRestorePayload', () => {
  it('payload سالم کامل تأیید می‌شود و آمار درست است', () => {
    const v = validateRestorePayload(basePayload());
    expect(v.ok).toBe(true);
    if (v.ok === true) {
      expect(v.stats.sanads).toBe(1);
      expect(v.stats.invoices).toBe(1);
      expect(v.stats.accounts).toBe(2);
      expect(v.stats.users).toBe(1);
      expect(v.warnings.length).toBe(0);
    }
  });
  it('شیء مخرب/غیر JSON رد می‌شود', () => {
    expect(validateRestorePayload(null).ok).toBe(false);
    expect(validateRestorePayload('str').ok).toBe(false);
    expect(validateRestorePayload([]).ok).toBe(false);
  });
  it('پشتیبان برنامهٔ دیگر رد می‌شود', () => {
    expect(validateRestorePayload(basePayload({ app: 'other-app' })).ok).toBe(false);
  });
  it('schemaVersion جدیدتر رد می‌شود؛ قدیمی‌تر با هشدار مجاز است (مهاجرت)', () => {
    const newer = validateRestorePayload(basePayload({ schemaVersion: SCHEMA_VERSION + 1 }));
    expect(newer.ok).toBe(false);
    if (newer.ok === false) expect(newer.errors[0]).toContain('جدیدتر');
    const older = validateRestorePayload(basePayload({ schemaVersion: SCHEMA_VERSION - 1 }));
    expect(older.ok).toBe(true);
    if (older.ok === true) expect(older.warnings.some(w => w.includes('مهاجرت'))).toBe(true);
  });
  it('appVersion جدیدتر رد می‌شود', () => {
    expect(validateRestorePayload(basePayload({ appVersion: '99.0.0' })).ok).toBe(false);
  });
  it('دادهٔ ناموجود/ناهم‌ساخت رد می‌شود', () => {
    expect(validateRestorePayload({ app: 'tarazman-er' }).ok).toBe(false);
    const p = basePayload();
    (p.data as any).sanads = 'not-array';
    expect(validateRestorePayload(p).ok).toBe(false);
  });
  it('حساب‌های خالی رد می‌شوند', () => {
    const p = basePayload();
    (p.data as any).accounts = [];
    expect(validateRestorePayload(p).ok).toBe(false);
  });
  it('شناسهٔ تکراری در حساب‌ها رد می‌شود', () => {
    const p = basePayload();
    (p.data as any).accounts.push({ id: 'a1', code: '1103', title: 'تکراری' });
    const v = validateRestorePayload(p);
    expect(v.ok).toBe(false);
    if (v.ok === false) expect(v.errors.join(' ')).toContain('تکراری');
  });
  it('ردیف سند با ارجاع به حساب ناموجود رد می‌شود', () => {
    const p = basePayload();
    ((p.data as any).sanads[0].rows as any[]).push({ id: 'r3', accountId: 'ghost', desc: 'x', bed: 5, bes: 0 });
    const v = validateRestorePayload(p);
    expect(v.ok).toBe(false);
    if (v.ok === false) expect(v.errors.join(' ')).toContain('حساب ناموجود');
  });
  it('فاکتور با طرف‌حساب ناموجود رد می‌شود', () => {
    const p = basePayload();
    ((p.data as any).invoices[0] as any).partnerId = 'ghost';
    const v = validateRestorePayload(p);
    expect(v.ok).toBe(false);
    if (v.ok === false) expect(v.errors.join(' ')).toContain('طرف‌حساب ناموجود');
  });
  it('چک با طرف‌حساب ناموجود رد می‌شود', () => {
    const p = basePayload();
    ((p.data as any).checks[0] as any).partnerId = 'ghost';
    expect(validateRestorePayload(p).ok).toBe(false);
  });
  it('حوالهٔ انبار با کالای/انبار ناموجود رد می‌شود', () => {
    const p = basePayload();
    ((p.data as any).wareMoves[0] as any).itemId = 'ghost';
    expect(validateRestorePayload(p).ok).toBe(false);
    const p2 = basePayload();
    ((p2.data as any).wareMoves[0] as any).warehouseId = 'ghost';
    expect(validateRestorePayload(p2).ok).toBe(false);
  });
  it('کاربر با نقش ناموجود رد می‌شود', () => {
    const p = basePayload();
    ((p.data as any).users[0] as any).roleId = 'ghost';
    expect(validateRestorePayload(p).ok).toBe(false);
  });
  it('مجوز غیرمجاز (perms غیرآرایه/غیررشته) رد می‌شود', () => {
    const p = basePayload();
    ((p.data as any).roles[0] as any).perms = 'ALL'; // رشته به‌جای آرایه — تلاش برای ارتقای مجوز
    const v = validateRestorePayload(p);
    expect(v.ok).toBe(false);
    if (v.ok === false) expect(v.errors.join(' ')).toContain('مجوز');
    const p2 = basePayload();
    ((p2.data as any).roles[0] as any).perms = [123];
    expect(validateRestorePayload(p2).ok).toBe(false);
  });
  it('counters/company/wooCfg/smsCfg غیر شیء رد می‌شوند', () => {
    const p = basePayload();
    (p.data as any).counters = [1];
    expect(validateRestorePayload(p).ok).toBe(false);
  });
});

describe('P1-04 — sanitizeRestoredSettings (whitelist تنظیمات)', () => {
  it('کلیدهای شناخته‌شده پاس می‌شوند و currentUserId حذف می‌شود', () => {
    const r = sanitizeRestoredSettings({ theme: 'dark', blur: 14, currentUserId: 'attacker', animations: true });
    expect(r.settings.theme).toBe('dark');
    expect(r.settings.blur).toBe(14);
    expect('currentUserId' in r.settings).toBe(false);
    expect(r.dropped).toContain('currentUserId');
  });
  it('کلیدهای ناشناس/حساس حذف می‌شوند (نه ورود به برنامه)', () => {
    const r = sanitizeRestoredSettings({ evilKey: 'x', adminFlag: true, theme: 'light', vatRate: 10 });
    expect('evilKey' in r.settings).toBe(false);
    expect('adminFlag' in r.settings).toBe(false);
    expect(r.dropped.sort()).toEqual(['adminFlag', 'evilKey']);
  });
  it('نوع ناهمخوان حذف می‌شود (blur رشته‌ای → drop)', () => {
    const r = sanitizeRestoredSettings({ blur: 'big' as any });
    expect('blur' in r.settings).toBe(false);
  });
  it('ورودی غیر شیء → تنظیمات خالی بدون crash', () => {
    expect(sanitizeRestoredSettings(null).settings).toEqual({});
    expect(sanitizeRestoredSettings([1]).settings).toEqual({});
  });
});

/* ---------- P0-02 — سیاست زمان‌بندی پشتیبان ---------- */
describe('P0-02 — سیاست زمان‌بندی پشتیبان (بدون گزارش کاذب)', () => {
  it('موفق → بازهٔ عادی ۲۴ ساعت؛ شکست → تلاش مجدد ۱۵ دقیقه', () => {
    expect(nextBackupDelayMs({ ok: true })).toBe(AUTO_BACKUP_MS);
    expect(nextBackupDelayMs({ ok: false })).toBe(BACKUP_RETRY_MS);
    expect(AUTO_BACKUP_MS).toBe(24 * 60 * 60 * 1000);
    expect(BACKUP_RETRY_MS).toBe(15 * 60 * 1000);
  });
  it('سرموعد بودن بر اساس آخرین موفقیت واقعی', () => {
    const now = 1_000_000_000_000;
    expect(isBackupDue(null, now)).toBe(true);
    expect(isBackupDue(now - AUTO_BACKUP_MS - 1, now)).toBe(true);
    expect(isBackupDue(now - AUTO_BACKUP_MS + 1000, now)).toBe(false);
  });
});

/* ---------- P0-01 — payload پشتیبان + gards مسیر ---------- */
describe('P0-01 — سازگاری payload پشتیبان با اعتبارسنجی بازیابی', () => {
  it('payload ساخته‌شده با buildBackupPayload از اعتبارسنج بازیابی عبور می‌کند (رندتریپ منطق)', () => {
    const st = { settings: { theme: 'dark', blur: 10 } } as any;
    const data = {
      accounts: [{ id: 'a1', code: '1101', title: 'صندوق' }],
      sanads: [], invoices: [], items: [], partners: [], checks: [],
      roles: [{ id: 'r1', title: 'مدیر', perms: ['*.*'] }],
      users: [{ id: 'u1', username: 'admin', fullName: 'م', roleId: 'r1', active: true }],
      warehouses: [], wareMoves: [], wooCfg: { key: 'k', secret: 's' }, smsCfg: { apiKey: 'a' },
    };
    const { json } = buildBackupPayload(st.settings, data);
    const v = validateRestorePayload(JSON.parse(json));
    expect(v.ok).toBe(true);
    if (v.ok === true) {
      /* رازها هرگز وارد پشتیبان نمی‌شوند — buildBackupPayload کلید/رمز را می‌زند */
      expect((v.data as any).wooCfg.key).toBe('');
      expect((v.data as any).wooCfg.secret).toBe('');
      expect((v.data as any).smsCfg.apiKey).toBe('');
      expect(v.rawSettings).toEqual({ theme: 'dark', blur: 10 });
    }
  });
  it('پیام آمار بازیابی وضعیت رمزنگاری را صادقانه می‌گوید', () => {
    const v = validateRestorePayload(basePayload());
    expect(v.ok).toBe(true);
    if (v.ok === true) {
      const enc = restoreStatsMessage(v, true, 'تست');
      const plain = restoreStatsMessage(v, false, 'تست');
      expect(enc).toContain('رمزنگاری‌شده');
      expect(plain).toContain('بدون رمزنگاری');
    }
  });
});

describe('گاردهای پایه — isInsideDirectory / validateExternalUrl (تک‌منبع guards.cjs)', () => {
  it('مسیر داخل پوشه مجاز، بیرون رد', () => {
    expect(isInsideDirectory('/root/out', '/root/out/index.html')).toBe(true);
    expect(isInsideDirectory('/root/out', '/root/secret.txt')).toBe(false);
    expect(isInsideDirectory('/root/out', '/root/out/../secret.txt')).toBe(false);
  });
  it('openExternal: https سالم مجاز، بقیه رد (رگرسیون A-02)', () => {
    expect(validateExternalUrl('https://example.com/x')).toBe(true);
    expect(validateExternalUrl('http://example.com/x')).toBe(false);
    expect(validateExternalUrl('javascript:alert(1)')).toBe(false);
    expect(validateExternalUrl('https://user@evil.com')).toBe(false);
    expect(validateExternalUrl('file:///C:/x')).toBe(false);
  });
});
