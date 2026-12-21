# ممیزی v8.1.0 — گزارش ۰۴: Backup و Restore

فاز: ۳ | شاخه: `fix/v8.1.0-sqlite-fiscal-years` | تاریخ: ۲۰۲۶-۱۲-۲۱

## ۱. چرخهٔ الزامی سند مالک (بند چهارم) — اجرای واقعی

فایل آزمون: `tests/backup-restore-fiscal-v810.test.ts` (۲ تست — هر دو PASS در سندباکس، اجرای واقعی better-sqlite3):

```
Create DB (مهاجرت vault) → Insert (stateA) → Backup (snapshot خروجی read-all)
→ Modify (تخریب کنترل‌شده: حذف سال مالی ۱۴۰۴ + خالی‌کردن طرف‌حساب‌ها)
→ Restore (applyDiff به سمت snapshot — همان مسیری که Renderer پس از Restore طی می‌کند)
→ Restart (close + reopen) → Read all
→ مقایسه با snapshot: بایت‌یکسان کل شیء data ✓
→ integrationAudit(fillMissing(restored)) = صفر block ✓
```

نتیجه: سال مالی ۱۴۰۴ حذف‌شده **برگشت**؛ سال فعال `fy-1405` پایدار؛ طرف‌حساب برگشت؛ هیچ سکتوری تغییر نکرد. Restore دوم متوالی = دلتای خالی (idempotent).

## ۲. پوشش لایه‌های امنیتی Backup (از ممیزی‌های گواهی‌شدهٔ قبلی + راستی‌آزمایی نشست دوم)

| کنترل | وضعیت | شاهد |
|---|---|---|
| مسیر auto-backups مقید (بدون traversal) | سبز | backup-path-hardening.test.ts (۱۷ تست؛ ۲ ویندوزی → CI ویندوز سبز در c6108b2) |
| Junction/Reparse (S-01 ویندوز) | سبز | unit-tests-windows در CI (۲ اسکیپ لینوکسی — روی ویندوز واقعی اجرا می‌شود) |
| realpath + تطبیق dev/ino + فایل معمولی | سبز | همان فایل |
| رمزنگاری auto-backup + کلید | سبز | backup-fs-v750.test.ts (۱۴ تست) |
| اعتبارسنجی Restore (validate/sanitize/fillMissing) | سبز | backup-sector-roundtrip.test.ts (۱۰ تست) + restore-v72.test.ts (۳۷ تست) |
| سکتور سال مالی در Backup/Restore | **سبز (جدید این فاز)** | S15/S16 + فاز۳ بالا |
| فایل ناقص/truncate | سبز | S19 |
| hash/اندازه/ID تکراری در Restore | سبز | restore-v72 (۳۷ تست) + sector-roundtrip §۳ |

## ۳. نتیجه فاز ۳

چرخهٔ کامل Backup→Modify→Restore→Restart با سکتور سال مالی در SQLite **بایت‌یکسان** گواهی شد — شکاف «Restore در حافظه، گم پس از Restart» (CERT-01 نسخهٔ SQLite) بسته شد. Regression کل: **۳۳۲ پاس / ۰ شکست / ۷ اسکیپ**.

## NOT VERIFIED / باقی‌مانده

- Symlink/TOCTOU روی ویندوز دستی → فاز ۱۰ (پوشش CI ویندوز سبز برای Junction موجود است)
- GUI واقعی Backup/Restore (دکمه‌ها) → فاز ۸
