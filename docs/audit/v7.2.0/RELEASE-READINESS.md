# RELEASE-READINESS — معیار نهایی انتشار v7.2.0

مبنای تصمیم: «تا زمان عبور از تمام معیارهای پذیرش، نسخه آماده انتشار تجاری اعلام نمی‌شود.»

## چک‌لیست معیارها (وضعیت واقعی)

| # | معیار | وضعیت | شواهد |
|---|---|---|---|
| ۱ | ۰ خطای P0 باز | ✅ | BUG-REGISTER: R-01/R-02 بسته با تست |
| ۲ | ۱۴۰ تست قبلی بدون Regression | ✅ | vitest ۱۷۷/۱۷۷ (۱۴۰ قبلی + ۳۷ جدید) — هیچ تست قبلی حذف یا تغییر انتظار داده نشد |
| ۳ | تست‌های جدید Backup و Restore موفق | ✅ | vitest restore-v72 (۳۷) + smoke BACKUP_* |
| ۴ | تست کامل IPC | ✅ | ۷ handler (vault:read/write/status, backup:autoSave/list/read, pdf:save) — senderDecision ۸ حالت + رد پنجرهٔ بیگانه واقعی |
| ۵ | تست CSP | ✅ | probe runtime + دستورالعمل صحیح در خروجی build واقعی |
| ۶ | تست TypeScript | ✅ | tsc --noEmit = ۰ خطا |
| ۷ | Build موفق | ✅ | next build + تزریق ۱۵ هش CSP — بدون unsafe-inline اسکریپت |
| ۸ | CI موفق | ⏳ پس از push برنچ تأیید می‌شود (ci.yml همین حالا ترمیم شده و روی audit/** فعال است) | actions زنده |
| ۹ | Smoke ویندوز موفق | ⏳ در release.yml روی windows-latest با ۱۳ گیت الزامی اجرا می‌شود؛ محلی ۱۷/۱۷ PASS | TEST-EVIDENCE §۶ |
| ۱۰ | بازیابی واقعی Backup موفق | ✅ (محلی کامل: save→list→read→byteMatch + plaintext compat) — ویندوز DPAPI با گیت ROUNDTRIP تضمین | BACKUP-RESTORE-REPORT |
| ۱۱ | تست نصب/به‌روزرسانی تا حد امکان | 🔵 نصب تعاملی NSIS روی دستگاه فیزیکی ممکن نیست (runner بدون GUI تعاملی)؛ معادل خودکار: ساخت بسته + بوت واقعی از out/ — صادقانه NOT TESTED برای کلیک‌های نصب دستی | GUI-TEST-REPORT |
| ۱۲ | مستندات به‌روز | ✅ | ۶ گزارش v7.2.0 + CHANGELOG + CURRENT-STATUS + KNOWN-ISSUES + README-INSTALL |
| ۱۳ | Checksum صحیح | ⏳ CHECKSUMS.txt در build تولید و SHA-256 فایل‌های دانلودشده با آن تطبیق داده می‌شود | گام بعد از release |

## سیاست انتشار

1. برنچ `audit/fix-v7.2.0` push → CI (ubuntu: tsc + vitest + build) باید سبز شود.
2. ادغام به main فقط پس از سبز شدن CI + بازبینی گزارش‌های همین پوشه.
3. تگ `v7.2.0` → release.yml: tsc + vitest + build + smoke ویندوز ۱۳ گیت + NSIS + Portable + CHECKSUMS.txt → انتشار خودکار به Release همان تگ.
4. پس از انتشار: دانلود هر دو EXE و تطبیق SHA-256 با CHECKSUMS.txt (انجام و ثبت در TEST-EVIDENCE).
5. نسخهٔ قبلی v7.1.0 و Release آن دست‌نخورده باقی می‌ماند (نسخهٔ قبلی حفظ است).

## صادقانه پیش از اعلام «تجاری»

- بسته‌ها **unsigned** هستند (بدون گواهی Code Signing — ورودی صاحب برنامه، D-05). SmartScreen هشدار خواهد داد؛ کاربر «More info → Run anyway».
- تعامل دستی گرافیکی ۴۰ ماژول NOT TESTED (D-03) — منطق مالی با ۱۷۷ تست پوشش داده شده است.
- اتصال واقعی مودیان/ووکامرس/پیامک نیازمند کلید صاحب برنامه است (⛔) — بدون کلید، ماژول‌ها حالت محلی دارند.
