# POST-RELEASE-VERIFICATION — تأیید پس از انتشار v7.2.0 (مأموریت QA — اصلاح شماره ۲)

> **تاریخ تهیه:** ۱۴۰۵/۰۹/۲۷ (2026-12-18) · **تهیه‌کننده:** چرخه ممیزی مأموریت QA v7.2.0 · **شاخه کار:** `audit/qa-v7.2.0-heavy-load`
> **هدف:** هماهنگ‌سازی شفاف و قابل ردیابی وضعیت Release، گزارش نهایی، Commitها و شواهد واقعی — بدون هیچ تغییری در تاریخچه Git و تگ منتشرشده.

## ۱. شناسه‌های ثابت (دست‌نخورده)

| مورد | مقدار واقعی | منبع راستی‌آزمایی |
|---|---|---|
| تگ `v7.2.0` (شیء annotated) | `c04e1dbad2787ec68511e26e97967214207e48f1` | `git rev-parse v7.2.0` — تغییر نکرده و **نباید** تغییر کند |
| Commit هدف تگ (Merge اصلاحات v7.2.0) | `d929a9369630dfc4e60b5b620fd4326bd851f667` | `git rev-parse v7.2.0^{commit}` |
| Commit اصلی اصلاحات (روی شاخه audit/fix-v7.2.0) | `889c0528916e31bd16b37509a72d9fd53e7830f5` | `git log` |
| Commit تکمیلی شواهد (docs پس از انتشار) | `1c8b17cb315f1287d9470f28a3dd92e7641ae16e` — 2026-12-18T05:26:03Z | `git log main` |
| نسخهٔ امنیتیِ پس از این گزارش (S-01) | Commit `59b5959` روی شاخهٔ `audit/qa-v7.2.0-heavy-load` — تگ v7.2.0 دست‌نخورده | بند ۶ همین گزارش |

## ۲. زمان دقیق اجرای تست‌ها (UTC)

| اجرا | شروع | پایان | نتیجه |
|---|---|---|---|
| CI شاخه audit/fix-v7.2.0 (tsc+vitest+build، ubuntu) — پیش از ادغام | 2026-12-18T05:14:22Z | 2026-12-18T05:15:13Z | ✅ موفق |
| CI روی main @ d929a93 (پس از Merge) | 2026-12-18T05:16:31Z | 2026-12-18T05:17:34Z | ✅ موفق |
| **Smoke ویندوز واقعی + ساخت بسته (release.yml، تگ v7.2.0)** | 2026-12-18T05:16:36Z | 2026-12-18T05:21:55Z | ✅ ۱۷/۱۷ PASS |
| انتشار Release (softprops، پس از سبز شدن گیت‌ها) | published_at = 2026-12-18T05:21:47Z | — | ✅ |
| CI روی main @ 1c8b17c (کامیت شواهد) | 2026-12-18T05:26:07Z | 2026-12-18T05:27:08Z | ✅ موفق |

**لینک‌های اجرا:**
- اجرای ویندوز Actions (smoke ۱۷ گامی + بسته‌سازی): https://github.com/kyanoosh27993/tarazman-er/actions/runs/50230978635
- اجرای CI (main @ 1c8b17c): https://github.com/kyanoosh27993/tarazman-er/actions/runs/50232206305
- اجرای CI (main @ d929a93): https://github.com/kyanoosh27993/tarazman-er/actions/runs/50230968396
- اجرای CI (شاخه audit/fix-v7.2.0 @ 889c052): https://github.com/kyanoosh27993/tarazman-er/actions/runs/50230683358

## ۳. نتیجه واقعی ۱۷ گام Smoke ویندوز (run تگ v7.2.0)

همه ۱۷ گام PASS (شواهد کامل: آرتیفکت `Tarazman-ER-windows-installers/smoke-main.log` در همان run و متن `TEST-EVIDENCE.md §۶`):

```
PASS BOOT · APP_URL · PRELOAD_BRIDGE · IPC_VAULT_READ · VAULT_STATUS ·
CSP_META · CSP_STYLE_DIRECTIVE · STYLE_ATTR_APPLIED · SSR_STYLE_PRESENT ·
TRAVERSAL_BLOCKED · RENDERER_CONTENT · BACKUP_SAVE · BACKUP_LIST ·
BACKUP_ROUNDTRIP · BACKUP_NAME_GUARD · BACKUP_PLAINTEXT_COMPAT · IPC_SENDER_REJECT
```

گیت‌های الزامی release.yml (۱۳ گام): BOOT، PRELOAD_BRIDGE، IPC_VAULT_READ، TRAVERSAL_BLOCKED، BACKUP_SAVE، BACKUP_ROUNDTRIP، BACKUP_NAME_GUARD، BACKUP_PLAINTEXT_COMPAT، IPC_SENDER_REJECT، VAULT_STATUS، CSP_STYLE_DIRECTIVE، STYLE_ATTR_APPLIED + ممنوعیت مطلق خط `^FAIL`.

## ۴. وضعیت واقعی DPAPI و رمزنگاری پشتیبان

| محیط | DPAPI | پشتیبان روی دیسک | رمزگشایی/رندتریپ |
|---|---|---|---|
| ویندوز واقعی (windows-latest) | ✅ فعال (`dpapi:true`) | `enc:v1:…` — رمزنگاری‌شده (`encrypted:true`) | ✅ `BACKUP_ROUNDTRIP byteMatch=true` |
| Linux sandbox (بدون DPAPI) | ❌ در دسترس نیست (`dpapi:false`) | plaintext صادقانه (`encrypted:false`) | ✅ `byteMatch=true` + سازگاری فایل legacy |

- سازگاری پشتیبان‌های قدیمی plaintext: `BACKUP_PLAINTEXT_COMPAT ok=true encrypted=false` روی هر دو پلتفرم.
- vault:status هرگز محتوای vault را افشا نمی‌کند (فقط هدر ۷ نویسه).

## ۵. تطبیق مستقل SHA-256 بسته‌های منتشرشده (پس از انتشار)

منبع ۱ — `CHECKSUMS.txt` داخل Release (تولید workflow):
```
f91687f5928a19fa0ebdaa0766aa3f1a7b3b589fe879a35f8d409aad24c45e7d  Tarazman-ER-Portable-7.2.0.exe
8ce9b49ea3d0b1d7dd21987770ec8a469f38823a475d0ea1d39e1193dca352cb  Tarazman-ER-Setup-7.2.0.exe
```
منبع ۲ — راستی‌آزمایی مستقل پس از انتشار (TEST-EVIDENCE §۸): دانلود هر دو EXE و `sha256sum` در Linux → **هر دو تطبیق ✅**
منبع ۳ — متادیتای API خود GitHub (`digest` هر asset) دقیقاً همان مقادیر بالا را گزارش می‌کند → **تطبیق سه‌گانه ✅**

## ۶. تفاوت شفاف «پیش از انتشار» و «پس از انتشار»

| دسته | موارد | زمان نسبت به انتشار |
|---|---|---|
| **PASS پیش از انتشار** | tsc ۰ خطا · vitest ۱۷۷/۱۷۷ · regression ۲۳/۲۳ · build سبز · CI شاخه و main · smoke ویندوز ۱۷/۱۷ (گیت‌ها قبل از انتشار خودکار) | قبل |
| **PASS پس از انتشار** | تطبیق سه‌گانه SHA-256 بسته‌های منتشرشده · CI روی کامیت شواهد 1c8b17c | بعد |
| **هاردنینگ پس از انتشار (S-01 — این گزارش)** | گارد Symbolic Link/Junction/TOCTOU در `backup:read` + ۱۷ سناریوی تست + گام smoke هجدهم `BACKUP_LINK_GUARD` + شغل تست ویندوز در ci.yml — روی شاخه `audit/qa-v7.2.0-heavy-load`، Commit `59b5959`؛ **شواهد ویندوز واقعی:** CI شاخه (تست Junction در vitest ویندوز) https://github.com/kyanoosh27993/tarazman-er/actions/runs/50252086790 ✅ و Smoke ویندوز کامل (گیت `BACKUP_LINK_GUARD` با `mklink /J` واقعی) https://github.com/kyanoosh27993/tarazman-er/actions/runs/50252097441 ✅ (2026-12-18)؛ **طبق قانون مأموریت، تگ v7.2.0 تغییر نمی‌کند و این تغییرات با نسخهٔ RC جدید (v7.2.1-RC) پس از عبور از همه آزمون‌ها منتشر می‌شود** | بعد |
| **NOT TESTED (صادقانه 🔵)** | نصب تعاملی NSIS روی دستگاه فیزیکی (runner GUI تعاملی ندارد) · E2E Playwright روی ۴۰ ماژول · اتصال واقعی مودیان/ووکامرس/پیامک | — |
| **BLOCKED (⛔)** | امضای EXE (Code Signing) و کلیدهای واقعی — نیازمند ورودی صاحب برنامه | — |
| **نیازمند ورودی صاحب برنامه** | مهاجرت IndexedDB/SQLite (D-04) · امضا (D-05) · کلید مودیان (D-06) | — |

## ۷. محدودیت‌های واقعی ثبت‌شده (بدون گارد نمایشی)

1. **Windows و O_NOFOLLOW:** ویندوز ثابت `O_NOFOLLOW` ندارد؛ جبران با لایهٔ `lstat` (رد Symbolic Link و Junction/Reparse Point) + تطبیق `dev/ino` فایل بازشده با fd. نبود O_NOFOLLOW به‌معنای مجاز بودن لینک تلقی نشده است.
2. **Hardlink (لینک فیزیکی):** Hardlink یک Reparse Point نیست و از دید `lstat`/`realpath`/`dev/ino` «خودِ فایل» است؛ هیچ API قابل‌حمل و امنی برای تشخیص آن هنگام خواندن وجود ندارد (نیازمند شمارش nlink و سیاست اختصاصی). ریسک عملی آن نیازمند دسترسی نوشتن به پوشهٔ پشتیبان + حق ساخت لینک روی فایل هدف است — به‌عنوان محدودیت واقعی ثبت شد، نه گارد صوری.
3. **FAT32/exFAT:** مقادیر `dev/ino` معتبر NTFS/POSIX در FAT32 تضمین نمی‌شود؛ مسیر نصب واقعی برنامه NTFS است.
4. **بسته‌ها unsigned هستند** (SmartScreen هشدار می‌دهد) — تا ورودی صاحب برنامه (D-05).
5. **تست Junction ویندوزی** در runner واقعی ویندوز اجرا می‌شود (ci.yml — شغل `unit-tests-windows` و release.yml — گام `BACKUP_LINK_GUARD`)؛ روی Linux به‌جای Junction، Symbolic Link معادل آزموده می‌شود.

## ۸. هماهنگی مستندات (همین چرخه)

- `docs/audit/v7.2.0/BUG-REGISTER.md` — ردیف S-01 (هاردنینگ پس از انتشار) با وضعیت ✅ اضافه شد.
- `docs/audit/v7.2.0/TEST-EVIDENCE.md` — بخش S-01 (smoke محلی ۱۸ گامی واقعی + تست‌های جدید) اضافه شد.
- `docs/audit/v7.2.0/FINAL-AUDIT-REPORT.md` — پیوست S-01 اضافه شد.
- `docs/audit/v7.2.0/RELEASE-READINESS.md` — یادداشت یخ‌زدگی تگ v7.2.0 و مسیر RC اضافه شد.
- `docs/project-state/CURRENT-STATUS.md` — رویداد «تأیید پس از انتشار + هاردنینگ S-01» ثبت شد.
- **Release Notes تگ v7.2.0** (که هنگام انتشار خالی بود) با خلاصه + لینک همین گزارش به‌روزرسانی شد — فقط متادیتای Release؛ هیچ تگ/کامیونی تغییر نکرده است.
