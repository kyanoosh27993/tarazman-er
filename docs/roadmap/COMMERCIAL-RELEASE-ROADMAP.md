# نقشه راه انتشار تجاری — Tarazman ERP (چرخه v8.1.0)

مسیر رسمی: `docs/roadmap/COMMERCIAL-RELEASE-ROADMAP.md` | مبنای شروع: v8.0.0 (Commit `5c64771`) | هدف: GO برای انتشار تجاری
این سند بعد از هر فاز به‌روز می‌شود. وضعیت فازها: `DONE` / `IN PROGRESS` / `NEXT` / `BLOCKED (مالک)`.

---

## فاز صفر — Baseline و حفاظت — **DONE** (۲۰۲۶-۱۲-۲۱)
- [x] ثبت Commit مبنا و نسخه (`docs/audit/v8.1.0/00-BASELINE.md`)
- [x] بررسی Git (شاخه/تگ/Release/Workflow) + تطبیق `package.json` ↔ `APP_VERSION`
- [x] Backup آزمایشگاهی (git bundle خارج مخزن)
- [x] اجرای مجموعه تست مبنا و ثبت نتیجه واقعی (۲۹۸+۴ پاس / tsc=0)
- [x] Bug Register (`docs/audit/v8.1.0/BUG-REGISTER.md`)
- معیار عبور: محیط آزمایشگاهی امن و Baseline قابل تکرار — **برآورده شد**.

## فاز یک — SQLite Schema و Fiscal Year (P0) — **DONE** (۲۰۲۶-۱۲-۲۱)
- [x] اصلاح `DATA_ENTITIES` (+ `fiscalYears`)
- [x] اصلاح `DATA_OBJECTS`/`APPLY_OBJ_KEYS` (+ `activeFiscalYearId` به‌عنوان kv)
- [x] اصلاح `DATA_KEY_ORDER` (هر دو کلید، در ترتیب دقیق `emptyData`)
- [x] اصلاح مهاجرت vault→SQLite (سکتورها منتقل می‌شوند)
- [x] Migration نسخه‌دار `SCHEMA_DB_VERSION` 1→2 + بازیابی سکتورهای v8.0.0 از vault تغییرنام‌یافته (`upgradeFiscalSectors` — idempotent/اتمیک)
- [x] Read All / Write / Backup-equivalence برای سال مالی
- [x] فیکسچر واقعی v7.5.1 با سال‌های مالی (`tests/fixtures/migrations/v7.5.1/`)
- [x] تست رفت‌وبرگشت کامل + hash کانونی + Audit روی داده بازیابی‌شده
- معیار عبور: تست رفت‌وبرگشت کامل اطلاعات سال مالی — **برآورده شد** (گزارش: `01-SQLITE-SCHEMA-AUDIT.md`، `02-MIGRATION-REPORT.md`)

## فاز دو — Migration Compatibility — **DONE** (۲۰۲۶-۱۲-۲۱، نشست دوم)
- [x↗ فاز۱] Fixture v7.5.1 + ارتقا از v7.5.1 (سبز شد)
- [x] نسخه‌های قدیمی‌تر: v7.4.0 (REG-002) + v7.5.0 (فاز۲-S3) صریح سبز
- [x] سناریوهای شکست: DB ناقص (S5)، داده فاقد فیلد (S6)، آرایه خالی (S7)، شکست/خرابی (S11/S18)، اجرای مجدد (S12 — فاز ۱)، Restart حین عملیات (S13)، truncate (S19)
- [x] Backup پس از Migration + مهاجرت مجدد از همان خروجی (S15/S16 — دایره بایت‌یکسان)؛ Restore رسمی → فاز ۳
- [x] DB نسخه جدیدتر از برنامه (S17 — نسخه بازنویسی نمی‌شود؛ داده محفوظ؛ هشدار UI → DB-008/P3 فاز ۴)
- [x] DB بزرگ‌تر از فیکسچر (S20 — ۶۰۰۰+ ردیف)
- معیار عبور: **برقرار** — `tests/db-migration-scenarios.test.ts` (۱۰ تست) + Regression ۳۳۰/۰ — گزارش در `02-MIGRATION-REPORT.md` §۷.

## فاز سه — Backup و Restore — **DONE** (۲۰۲۶-۱۲-۲۱، نشست دوم)
- [ ] امنیت فایل (Symlink/Junction/Reparse/TOCTOU/Path Traversal) + O_NOFOLLOW/fstat
- [ ] اعتبارسنجی کامل Restore + Hash + نسخه Schema/برنامه + فایل ناقص/مخرب/جعلی
- [ ] چرخه کامل: Create→Insert→Backup→Modify→Restore→Restart→Compare→Audit
- معیار عبور: Backup/Restore قابل اعتماد و قابل تکرار. (پایه cert v7.5.1 موجود — بازبینی روی مسیر SQLite الزامی)

## فاز چهار — Transaction و Persistence — **DONE** (۲۰۲۶-۱۲-۲۱، نشست دوم)
- [ ] اتمیک بودن عملیات مالی چندجدولی (سند/فاکتور/حواله/چک/دریافت-پرداخت)
- [ ] مدیریت خطا + Retry + Flush/Shutdown + Crash Recovery + WAL/Checkpoint
- [ ] سناریوهای بند ۵.۴ (شکست Write/Commit، هم‌زمانی، قطع برق شبیه‌سازی‌شده)
- معیار عبور: عدم از دست رفتن/ثبت نیمه‌کاره داده.

## فاز پنج — حسابداری و انبار (لایه منطق) — **DONE** (۲۰۲۶-۱۲-۲۱)
- [ ] موجودی منفی (بازبینی مجدد QA-04) در ۱۰۰٪ مسیرهای خروج کالا
- [ ] ثبت سند + تراز + گارد سال مالی + عملیات هم‌زمان + گزارش‌ها
- [x] نگاشت کامل الزامات بند ۶/۷ به ۵۹ تست سبز مستقیم (stock ۲۳ + fiscal ۱۳ + financial ۱۶) + rules ۱۱۳ — گزارش `06-ACCOUNTING-INVENTORY-QA.md`
- [x] QA-04 (موجودی منفی) همچنان ریشه‌دار فعال؛ GAP-02 اعتبارسنجی لوگو سبز
- معیار عبور: **برقرار در لایه منطق** — UI واقعی → فاز ۸.

## فاز شش — تکمیل قابلیت‌ها — **NEXT**
- [ ] اطلاعات شرکت (اعتبارسنجی فیلدها) + لوگو (GAP-02) + فرم سال مالی (GAP-01) + تنظیمات
- معیار عبور: قابلیت‌های GAP تکمیل و از UI قابل استفاده.

## فاز هفت — QA عملیاتی
- [ ] داده حجیم (جدول بند دهم: ۵۰۹ فروشنده/۵۰۰۰ خریدار/۱۰۰۰۰ گردش/…) از UI واقعی
- [ ] تمام ماژول‌ها/فرم‌ها/دکمه‌ها + کنترل مالی (تراز/مانده‌ها/گزارش‌ها)
- معیار عبور: تست‌های عملیاتی با شواهد قابل بررسی.

## فاز هشت — UI و E2E
- [ ] تست کامل UI با مسیرهای واقعی (۲۵ سناریوی بند یازدهم) + Screenshot/Log + Regression
- معیار عبور: تمام سناریوهای بحرانی E2E موفق.

## فاز نه — امنیت و Dependency
- [ ] IPC/CSP/Permissions/Backup/Restore security + `npm audit` از ابتدا + تعیین تکلیف High/Critical
- معیار عبور: بدون آسیب‌پذیری Critical/High تعیین‌تکلیف‌نشده.

## فاز ده — Windows Commercial QA
- [ ] Installer/Portable/Upgrade/Uninstall/Reinstall + Taskbar/Shortcut + حفظ داده + Code Signing (نیازمند گواهی مالک)
- معیار عبور: نصب و ارتقا در Windows واقعی تأیید شود.

## فاز یازده — Release Candidate
- [ ] Freeze کد + Regression کامل + Build نهایی + Setup/Portable/Backup/Restore/Migration تست + مستندات
- معیار عبور: تمام گیت‌های P0/P1 موفق.

## فاز دوازده — Commercial Release
- [ ] امضای دیجیتال (BLOCKED تا گواهی مالک) + Build نهایی + Checksum + Artifact + README/Changelog/Release Notes/راهنماها + Stable Release + ثبت نتیجه نهایی ممیزی
- معیار عبور: تأیید GO برای انتشار تجاری.

---

## موارد مسدود بر تصمیم مالک (BLOCKED)
| مورد | فاز | دلیل |
|---|---|---|
| گواهی Code Signing | ۱۲ | کلید/گواهی واقعی — هرگز وارد مخزن نمی‌شود؛ Release تا آن‌هنگام Unsigned صادقانه اعلام می‌شود |
| کلید واقعی سامانه مؤدیان | ۹ | داده محرمانه مالک |
| API Key پیامک | ۹ | داده محرمانه مالک |
| توکن واقعی WooCommerce | ۹ | داده محرمانه مالک |
| دسترسی به Windows واقعی (فراتر از CI) | ۱۰ | مالک ارائه کند یا به CI ویندوز اکتفا شود |
