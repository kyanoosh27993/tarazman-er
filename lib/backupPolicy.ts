/* ============================================================
   ممیزی v7.2.0 (P0-02) — سیاست زمان‌بندی پشتیبان خودکار (خالص و قابل تست)
   موفق → بازهٔ عادی ۲۴ ساعت؛ شکست → تلاش مجدد زودتر (۱۵ دقیقه) تا داده
   بدون پشتیبان نماند. Desktop.tsx از این مقادیر استفاده می‌کند. */

/** بازهٔ عادی پشتیبان خودکار — ۲۴ ساعت */
export const AUTO_BACKUP_MS = 24 * 60 * 60 * 1000;
/** تلاش مجدد پس از شکست — ۱۵ دقیقه (نه بلافاصله/سرکش، نه ۲۴ ساعت صبر) */
export const BACKUP_RETRY_MS = 15 * 60 * 1000;

/** تأخیر بعدی بر اساس نتیجهٔ آخرین تلاش — خالص */
export function nextBackupDelayMs(lastResult: { ok: boolean }): number {
  return lastResult && lastResult.ok ? AUTO_BACKUP_MS : BACKUP_RETRY_MS;
}

/** آیا پشتیبان سر موعد است؟ — خالص (lastOkAtMs = آخرین موفقیت واقعی از Main یا localStorage) */
export function isBackupDue(lastOkAtMs: number | null, now: number): boolean {
  return !lastOkAtMs || now - lastOkAtMs >= AUTO_BACKUP_MS;
}
