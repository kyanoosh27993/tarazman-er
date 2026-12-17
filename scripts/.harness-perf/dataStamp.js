"use strict";
/* ============================================================
   موج ۲ (v6.2.0) — زیرساخت داده: dataStamp، partialize، payload پشتیبان
   تصمیمات شورا: DEC-15 (persist بهینه + dataStamp ضدتضاد دو نمونه — T-R08-01،
   T-R04-02، T-R01-01) و DEC-10 (پشتیبان خودکار — T-R50-1/2/3) و DEC-14 (هارنس تست).
   این ماژول عمداً خالص (بدون DOM/Zustand) است تا در vitest قابل تست واحد باشد. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERSIST_UI_KEYS = exports.SCHEMA_VERSION = exports.APP_VERSION = void 0;
exports.makeDataStamp = makeDataStamp;
exports.semverGreater = semverGreater;
exports.decideStampConflict = decideStampConflict;
exports.extractStamp = extractStamp;
exports.persistPartialize = persistPartialize;
exports.buildBackupPayload = buildBackupPayload;
/** نسخه برنامه — منبع یگانه شماره نسخه در dataStamp و payload پشتیبان
 *  (با package.json هم‌گام نگه داشته می‌شود؛ تست هم‌نسخگی در tests دارد) */
exports.APP_VERSION = '7.0.0';
/** نسخه schema داده ذخیره‌شده — هم‌ارز persist version در store.ts */
exports.SCHEMA_VERSION = 7;
/** ساخت مهر داده برای هر نوشتن */
function makeDataStamp(instanceId, savedAt) {
    return {
        appVersion: exports.APP_VERSION,
        schemaVersion: exports.SCHEMA_VERSION,
        savedAt: savedAt || new Date().toISOString(),
        instanceId,
    };
}
/** مقایسه semver ساده ( major.minor.patch ) — برای هشدار «داده از نسخه جدیدتر» */
function semverGreater(a, b) {
    const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) > (pb[i] || 0))
            return true;
        if ((pa[i] || 0) < (pb[i] || 0))
            return false;
    }
    return false;
}
/** تصمیم خالص برخورد مهر — قابل تست واحد:
 *  - storedStamp ندارد یا مخرب → 'none' (داده قدیمی بدون مهر — سازگاری)
 *  - savedAt ذخیره‌شده ≠ آخرین مهرِ شناخته‌شده ما → نمونهٔ دیگری بین آخرین شناخت ما و
 *    الان داده را نوشته → 'external-write' (T-R01-01)
 *  - نسخه برنامهٔ نویسنده از نسخه جاری جدیدتر → 'newer-version' (T-R08-01 بخش هشدار نسخه) */
function decideStampConflict(storedStamp, lastKnown, ownVersion = exports.APP_VERSION) {
    if (!storedStamp || typeof storedStamp !== 'object' || !storedStamp.savedAt)
        return 'none';
    if (!lastKnown || !lastKnown.savedAt)
        return 'none';
    const external = storedStamp.savedAt !== lastKnown.savedAt;
    const newer = semverGreater(String(storedStamp.appVersion || ''), ownVersion);
    if (newer)
        return 'newer-version';
    if (external)
        return 'external-write';
    return 'none';
}
/** استخراج مهر از متن JSON خام ذخیره‌شده — بدون پرتاب خطا (داده قدیمی/مخرب = بدون مهر) */
function extractStamp(raw) {
    if (!raw)
        return null;
    try {
        const j = JSON.parse(raw);
        const st = j?.dataStamp;
        if (st && typeof st === 'object' && typeof st.savedAt === 'string')
            return st;
        return null;
    }
    catch {
        return null;
    }
}
/* ---------------- DEC-15 — partialize: وضعیت UI خارج از persist ----------------
   فقط داده مالی (data) و تنظیمات کاربر (settings) ذخیره می‌شود؛ windows/zTop/
   activeWinId/single/toast/locked/dataLost/ready وضعیت نشست UI هستند و نباید
   در حامل داده باشند (کاهش حجم + جلوگیری از «وضعیت پنجره زندهٔ نمونهٔ دیگر») */
exports.PERSIST_UI_KEYS = ['ready', 'locked', 'dataLost', 'windows', 'zTop', 'activeWinId', 'single', 'toast', 'storageError', 'stampVerdict'];
function persistPartialize(state) {
    return { settings: state.settings, data: state.data };
}
/* ---------------- DEC-10 — payload پشتیبان خودکار (بدون راز + مهر نسخه) ----------------
   همان قالب خروجی دستی Settings (بازیابی از فایل با همان importJson کار می‌کند) —
   برای پشتیبان دوره‌ای Electron هر ۲۴ ساعت (T-R50-1) */
function buildBackupPayload(settings, data, now) {
    const stripSecrets = (d) => ({
        ...d,
        wooCfg: { ...(d.wooCfg || {}), key: '', secret: '' },
        smsCfg: { ...(d.smsCfg || {}), apiKey: '' },
    });
    const payload = {
        app: 'tarazman-er',
        appVersion: exports.APP_VERSION,
        schemaVersion: exports.SCHEMA_VERSION,
        exportedAt: now || new Date().toISOString(),
        autoBackup: true,
        settings,
        data: stripSecrets(data),
    };
    return { json: JSON.stringify(payload), payload };
}
