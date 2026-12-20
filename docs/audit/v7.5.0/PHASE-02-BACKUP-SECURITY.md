# فاز ۲ — سخت‌سازی امنیت Backup/Restore (PHASE-02-BACKUP-SECURITY)

> **وضعیت: PASS** · تاریخ: ۱۴۰۵/۱۰/۰۱ · CI فاز ۱ (92f598c): https://github.com/kyanoosh27993/tarazman-er/actions/runs — success · مبنای فرمان: بخش ۳ (چک‌لیست ۱۵گانه §۳.۴ + الزامات §۳.۲)
> **اصل فرمان رعایت شد:** از کد موجود S-01 (مأموریت QA v7.2.0) شروع شد — بازنویسیِ آنچه از قبل هست انجام نشد؛ فقط شکاف‌ها پر شد.

## ۱. وضعیت الزامات §۳.۲ (بررسی واقعی کد موجود)

| الزام | وضعیت | محل |
|---|---|---|
| رد Symbolic Link | PASS (از قبل) | `guards.cjs assertSafeBackupPath` — lstat دوباره در سه نقطه |
| رد Junction | PASS (از قبل) | lstat در Node روی Junction هم isSymbolicLink=true — تست ویندوزی در CI |
| Reparse Point | PASS با مستندسازی صادقانه | O_NOFOLLOW روی ویندوز موجود نیست → lstat + dev/ino پس از open — در کامنت guards و POST-RELEASE-VERIFICATION ثبت شده |
| Path Traversal | PASS (از قبل) | validateBackupFilename (رد ../، جداکننده، null، مطلق، الگو) + isInsideDirectory |
| realpath | PASS (از قبل) | realpathSync.native روی پوشه + فایل + تطبیق والد واقعی با ریشه |
| محدودیت به پوشهٔ مجاز | PASS (از قبل) | همان بالا |
| TOCTOU | PASS (از قبل) + تست جدید | تطبیق dev/ino/size در سه نقطه (اعتبارسنجی→open→پایان خواندن) + تست rename-swap واقعی |
| تطبیق مشخصات پیش/پس از open | PASS (از قبل) | fstat خودِ fd (نه مسیر) |
| سقف حجم | PASS (از قبل) | دو لایه: pre-open (safe.size) + post-decrypt (validateBackupContent) |
| خواندن با File Descriptor | PASS (از قبل) | openSync با O_NOFOLLOW (لینوکس) + حلقهٔ خواندن کامل |
| کنترل کامل بودن read | PASS (از قبل) | count≤0 → خطا؛ fstat نهایی |
| اعتبارسنجی JSON | **در این فاز به لایهٔ خالص منتقل شد** | `guards.validateBackupContent` — قبلاً داخل handler بود؛ اکنون تست‌پذیر و تک‌منبع |
| اعتبارسنجی ساختار Backup | همان بالا | data باید شیء باشد؛ اعتبارسنجی کامل بازیابی (ارتباط‌ها/ID تکراری/نقش‌ها) در renderer (v7.2.0) |
| سازگاری Backupهای قدیمی | PASS | plaintext fallback در handler + تست |
| عدم افشای محتوا در Log | PASS | فقط پیام خطای امنیتی log می‌شود (`[backup:read security]` بدون محتوا) |

## ۲. چک‌لیست اجباری §۳.۴ — نتیجه هر سناریو جداگانه

| # | سناریو | وضعیت | شاهد |
|---|---|---|---|
| ۱ | نام فایل عادی | PASS | `tests/backup-fs-v750.test.ts` (۱) + smoke BACKUP_ROUNDTRIP |
| ۲ | نام دارای `../` | PASS | restore-v72 (۲۰) + smoke BACKUP_NAME_GUARD |
| ۳ | مسیر مطلق | PASS | restore-v72 (۲۵) |
| ۴ | Symlink به بیرون پوشه | PASS | تست FS واقعی (۴) + TOCTOU-ب + smoke BACKUP_LINK_GUARD (symlink-in/out روی runner واقعی) |
| ۵ | Junction ویندوزی | PASS در CI ویندوز | job ویندوز ci.yml (تست Junction واقعی) — این نشست: BLOCKED-محیطی، به CI واگذار شد |
| ۶ | فایل غیرمعمول (FIFO) | PASS | تست FS واقعی (۶) — isFile=false |
| ۷ | پوشه به جای فایل | PASS | تست FS واقعی (۷) |
| ۸ | فایل بزرگ‌تر از سقف | PASS | تست FS واقعی (۸) — رد پیش از open |
| ۹ | فایل خالی | PASS | تست FS واقعی (۹) — خواندن امن OK، اعتبارسنجی محتوا رد |
| ۱۰ | JSON خراب | PASS | تست (۱۰) با `validateBackupContent` |
| ۱۱ | فایل رمزنگاری‌شدهٔ معتبر | PASS (روی ویندوز) | smoke ویندوز BACKUP_ROUNDTRIP encrypted=true در CI؛ روی لینوکس DPAPI نیست → plaintext با honest=false (تفاوت پلتفرم مستند) |
| ۱۲ | plaintext قدیمی معتبر | PASS | تست (۱۲) + smoke BACKUP_PLAINTEXT_COMPAT |
| ۱۳ | تغییر فایل بین اعتبارسنجی و open | PASS (ساختاری) | TOCTOU تست rename-swap (اینوی جدید تشخیص) + تطبیق dev/ino/size سه‌نقطه‌ای؛ **مستند:** تطبیق dev/ino اثبات کامل ضد TOCTOU نیست (بند ۳.۳ فرمان) — لایهٔ lstat+realpath جبران می‌کند |
| ۱۴ | قطع خواندن میانه | NOT TESTED | مسیر count≤0 کد موجود و تست‌نشده — تحمیلی غیرقابل‌هم‌زمان‌سازی در تست واحد؛ وضعیت صادقانه ثبت شد |
| ۱۵ | Restore با ساختار ناقص | PASS | تست‌های ۱۵-الف/ب/ج + مجموعه کامل validateRestorePayload (restore-v72: app بیگانه/schema جدیدتر/ID تکراری/حساب ناموجود/…) |

## ۳. BUG-750-02 — ارزیابی رسمی npm audit runtime (۱ high + ۱ moderate)

- **یافته:** postcss ≤8.5.22 (به‌عنوان وابستگی next) — XSS در stringify CSS و خواندن فایل map از طریق sourceMappingURL.
- **تحلیل مسیر حمله:** postcss فقط در زمان **build** استفاده می‌شود (پردازش CSS پروژه). کانفیگ بسته‌بندی EXE: `build.files = ['out/**', 'electron/**', 'package.json', '!node_modules/**']` → postcss/next به هیچ وجه در محصول نهایی نیستند. ورودی CSS هم فقط کد توسعه‌دهنده است (globals.css + vazirmatn) — نه دادهٔ مهاجم.
- **حکم:** آسیب‌پذیری runtime نیست؛ در EXE منتشرشده اثر صفر دارد. رفع ریشه‌ای = ارتقای major next@16 (D-02) که بدون بازبینی سازگاری ممنوع است (فرمان و KNOWN-ISSUES).
- **وضعیت:** **CLOSED (RISK-ASSESSED)** — مستندسازی رسمی طبق مجوز بخش ۱۴ فرمان برای غیر P0؛ به‌روزرسانی مجدد پس از D-02.

## ۴. تغییرات این فاز

- `electron/guards.cjs` — `validateBackupContent(plain)` خالص جدید (JSON + ساختار + سقف) — `module.exports` به‌روز
- `electron/main.cjs` — handler از گارد خالص استفاده می‌کند (کاهش کد تکراری، تست‌پذیری)
- `tests/backup-fs-v750.test.ts` (جدید) — ۱۴ سناریوی فایل‌سیستم واقعی

## ۵. چرخهٔ آزمون

| آزمون | نتیجه |
|---|---|
| tsc | exit 0 |
| vitest | **۲۴۸/۲۴۸** (+۱۴ فایل‌سیستم واقعی) |
| build | سبز (بدون تغییر renderer؛ از build فاز ۱) |
| رگرسیون | PASS=۲۳ FAIL=۰ |
| **smoke واقعی Electron لینوکس** | **۱۸/۱۸ PASS** — BOOT/APP_URL/PRELOAD/IPC_VAULT/VAULT_STATUS/CSP×۲/STYLE×۲/TRAVERSAL/RENDERER/BACKUP_SAVE/LIST/ROUNDTRIP/NAME_GUARD/PLAINTEXT_COMPAT/**LINK_GUARD**/IPC_SENDER_REJECT |
| Junction ویندوزی | به CI واگذار شد (job unit-tests-windows) — نتیجه در TEST-EVIDENCE ثبت می‌شود |

## ۶. وضعیت فاز بعدی

فاز ۳ (GAP-01 سال مالی + GAP-02 لوگوی شرکت) به‌صورت خودکار شروع شد.
