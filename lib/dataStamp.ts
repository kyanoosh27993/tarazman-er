/* ============================================================
   موج ۲ (v6.2.0) — زیرساخت داده: dataStamp، partialize، payload پشتیبان
   تصمیمات شورا: DEC-15 (persist بهینه + dataStamp ضدتضاد دو نمونه — T-R08-01،
   T-R04-02، T-R01-01) و DEC-10 (پشتیبان خودکار — T-R50-1/2/3) و DEC-14 (هارنس تست).
   این ماژول عمداً خالص (بدون DOM/Zustand) است تا در vitest قابل تست واحد باشد. */

/** نسخه برنامه — منبع یگانه شماره نسخه در dataStamp و payload پشتیبان
 *  (با package.json هم‌گام نگه داشته می‌شود؛ تست هم‌نسخگی در tests دارد) */
export const APP_VERSION = '8.0.0';

/** نسخه schema داده ذخیره‌شده — هم‌ارز persist version در store.ts */
export const SCHEMA_VERSION = 7;

export type DataStamp = {
  appVersion: string;   // نسخه برنامه‌ای که داده را نوشت
  schemaVersion: number; // نسخه schema (هم‌ارز persist version)
  savedAt: string;      // ISO — زمان آخرین نوشتن
  instanceId: string;   // شناسه نمونهٔ جاری برنامه (هر بار اجرا جدید)
};

/** ساخت مهر داده برای هر نوشتن */
export function makeDataStamp(instanceId: string, savedAt?: string): DataStamp {
  return {
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    savedAt: savedAt || new Date().toISOString(),
    instanceId,
  };
}

/** مقایسه semver ساده ( major.minor.patch ) — برای هشدار «داده از نسخه جدیدتر» */
export function semverGreater(a: string, b: string): boolean {
  const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return true;
    if ((pa[i] || 0) < (pb[i] || 0)) return false;
  }
  return false;
}

export type StampVerdict = 'none' | 'external-write' | 'newer-version';

/** تصمیم خالص برخورد مهر — قابل تست واحد:
 *  - storedStamp ندارد یا مخرب → 'none' (داده قدیمی بدون مهر — سازگاری)
 *  - savedAt ذخیره‌شده ≠ آخرین مهرِ شناخته‌شده ما → نمونهٔ دیگری بین آخرین شناخت ما و
 *    الان داده را نوشته → 'external-write' (T-R01-01)
 *  - نسخه برنامهٔ نویسنده از نسخه جاری جدیدتر → 'newer-version' (T-R08-01 بخش هشدار نسخه) */
export function decideStampConflict(
  storedStamp: DataStamp | undefined | null,
  lastKnown: DataStamp | undefined,
  ownVersion: string = APP_VERSION,
): StampVerdict {
  if (!storedStamp || typeof storedStamp !== 'object' || !storedStamp.savedAt) return 'none';
  if (!lastKnown || !lastKnown.savedAt) return 'none';
  const external = storedStamp.savedAt !== lastKnown.savedAt;
  const newer = semverGreater(String(storedStamp.appVersion || ''), ownVersion);
  if (newer) return 'newer-version';
  if (external) return 'external-write';
  return 'none';
}

/** استخراج مهر از متن JSON خام ذخیره‌شده — بدون پرتاب خطا (داده قدیمی/مخرب = بدون مهر) */
export function extractStamp(raw: string | null | undefined): DataStamp | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    const st = j?.dataStamp;
    if (st && typeof st === 'object' && typeof st.savedAt === 'string') return st as DataStamp;
    return null;
  } catch {
    return null;
  }
}

/* ---------------- DEC-15 — partialize: وضعیت UI خارج از persist ----------------
   فقط داده مالی (data) و تنظیمات کاربر (settings) ذخیره می‌شود؛ windows/zTop/
   activeWinId/single/toast/locked/dataLost/ready وضعیت نشست UI هستند و نباید
   در حامل داده باشند (کاهش حجم + جلوگیری از «وضعیت پنجره زندهٔ نمونهٔ دیگر») */
export const PERSIST_UI_KEYS = ['ready', 'locked', 'dataLost', 'windows', 'zTop', 'activeWinId', 'single', 'toast', 'storageError', 'stampVerdict'] as const;

export function persistPartialize(state: Record<string, unknown>): Record<string, unknown> {
  return { settings: state.settings, data: state.data };
}

/* ---------------- DEC-10 — payload پشتیبان خودکار (بدون راز + مهر نسخه) ----------------
   همان قالب خروجی دستی Settings (بازیابی از فایل با همان importJson کار می‌کند) —
   برای پشتیبان دوره‌ای Electron هر ۲۴ ساعت (T-R50-1) */
export function buildBackupPayload(
  settings: unknown,
  data: Record<string, any>,
  now?: string,
): { json: string; payload: Record<string, unknown> } {
  const stripSecrets = (d: Record<string, any>) => ({
    ...d,
    wooCfg: { ...(d.wooCfg || {}), key: '', secret: '' },
    smsCfg: { ...(d.smsCfg || {}), apiKey: '' },
  });
  const payload = {
    app: 'tarazman-er',
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now || new Date().toISOString(),
    autoBackup: true,
    /* گواهی سکتورها v7.5.0 — هویت کاربر فعال هرگز وارد فایل بکاپ نمی‌شود (حذف از مبدأ —
       هم‌راستا با A-07/P1-04؛ دفاع مرز بازیابی نیز در sanitizeRestoredSettings پابرجاست) */
    settings: { ...(settings as Record<string, unknown> || {}), currentUserId: undefined },
    data: stripSecrets(data),
  };
  return { json: JSON.stringify(payload), payload };
}

/* ---------------- PERF-QA-01 — تزریق سبک مهر در حامل ----------------
 * ریشه‌یابی واقعی (پروفایل CPU + آزمایش انباشت نشست): هر ذخیره پیش از این
 * JSON.parse و JSON.stringify «کل حامل» را دوبار انجام می‌داد + کل payload را
 * از Main به رندرر برمی‌گرداند (برای استخراج مهر) — همه O(اندازهٔ داده).
 * تزریق پیش از آخرین «}» خروجی بایت‌یکسان با JSON.stringify({...j, dataStamp})
 * می‌سازد چون JSON.stringify آبجکت همیشه با «}» می‌بندد و dataStamp آخرین کلید است.
 * ورودی نامعتبر → مسیر قدیمی (parse+stringify) به‌عنوان fallback — هم‌ارزی حفظ می‌شود. */
export function injectStamp(value: string, stamp: DataStamp): string {
  if (typeof value === 'string' && value.length >= 2
      && value.charCodeAt(0) === 0x7b /* { */
      && value.charCodeAt(value.length - 1) === 0x7d /* } */) {
    /* حامل خالی {}: بدون کاما — وگرنه JSON نامعتبر می‌شد */
    if (value.length === 2) return '{"dataStamp":' + JSON.stringify(stamp) + '}';
    return value.slice(0, -1) + ',"dataStamp":' + JSON.stringify(stamp) + '}';
  }
  try {
    const j = JSON.parse(value);
    return JSON.stringify({ ...j, dataStamp: stamp });
  } catch {
    return value; /* همان رفتار قدیمی: حامل غیرقابل‌پارس → بدون مهر (extractStamp=null) */
  }
}
