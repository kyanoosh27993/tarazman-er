# ممیزی v8.1.0 — گزارش ۰۱: Schema و مسیر سال مالی SQLite

فاز: **۱ (P0 — DB-001/DB-002)** | شاخه: `fix/v8.1.0-sqlite-fiscal-years` | تاریخ: ۲۰۲۶-۱۲-۲۱

---

## ۱. دامنه بازبینی

مسیر کامل ذخیره‌سازی/بازخوانی SQLite در مبنا بازبینی شد: `lib/dbSchema.ts` (طرح خالص)، `electron/db.cjs` (Main)، `lib/store.ts` (write-through/hydrate)، `electron/main.cjs`+`preload.cjs` (مرز IPC پنج‌اندپوینتی)، تست‌های DB و مسیر Restore (`lib/restoreValidate.ts`).

## ۲. یافته‌ها

1. **[P0] DB-001:** `fiscalYears` در `DATA_ENTITIES` نبود — مهاجرت/apply/read-all هر سه مسیر سکتور را می‌ریختند (تحلیل کامل در `00-BASELINE.md` §۶).
2. **[P0] DB-002:** `activeFiscalYearId` هیچ مالک ذخیره‌سازی نداشت — در `DATA_OBJECTS`/`APPLY_OBJ_KEYS`/`DATA_KEY_ORDER` غایب بود.
3. **[P1] DB-003:** Audit یکپارچگی مهاجرت روی ورودی اولیه اجرا می‌شد نه خروجی SQLite.
4. تک‌منبعی فهرست‌ها برقرار است (dbSchema.ts خالص + آینه بایت‌یکسان در db.cjs + تست قفل) — پس از اصلاح نیز حفظ شد؛ هیچ فهرست سومی وجود ندارد (`APPLY_OBJ_KEYS = ['settings', ...DATA_OBJECTS]` — تست قفل).
5. گارد امنیتی apply (رد کلیدهای ناشناخته obj/entity) دست‌نخورده و فعال می‌ماند — تست «کلیدهای آبجکتی ناشناخته پذیرفته نمی‌شوند» همچنان سبز.
6. مسیر Restore برای سال مالی در v8.1.0 کامل می‌شود: `restoreAll` → state → diff (اکنون با fiscalYears/activeFiscalYearId) → `db:apply` → پایدار پس از Restart — در v8.0.0 این یعنی سال‌های مالیِ Restore شده گم می‌شدند.

## ۳. اصلاح اعمال‌شده

### ۳.۱ `lib/dbSchema.ts` (منبع یگانه طرح)
- `DATA_ENTITIES` += `'fiscalYears'` (۳۴ موجودیت) → جدول `t_fiscalYears(id, ord, date, kind, no, ref1, ref2, payload)` + ۵ ایندکس (DDL خودکار).
- `PROJECTIONS.fiscalYears`: `date=start`، `kind=status` (باز/بسته) — کوئری‌های داغ سال مالی از SQL قابل استفاده‌اند.
- `DATA_OBJECTS` += `'activeFiscalYearId'` — فیلد اسکالر رشته‌ای سطح‌بالا در kv ذخیره می‌شود (`obj:activeFiscalYearId`، رفت‌وبرگشت JSON رشته دقیق است)؛ **طبق تحلیل مالکیت، Entity ردیفی تعریف نشد** (بند ۲.۲ سند مالک).
- `DATA_KEY_ORDER`: درج هر دو کلید بین `smsCfg` و `guarantees` — دقیقاً جایگاه آن‌ها در `emptyData` (`lib/store.ts`)؛ ترتیب بازسازی read-all دوباره با کل شیء state هم‌تراز شد.
- `SCHEMA_DB_VERSION`: ۱ → **۲**.

### ۳.۲ `electron/db.cjs` (آینه Main)
- آینه‌ها به‌روز شدند (`DATA_ENTITIES`/`APPLY_OBJ_KEYS`/`PROJ.fiscalYears`/`SCHEMA_DB_VERSION=2`).
- `migrateFromVault`: حلقه کلیدهای kv از خود `APPLY_OBJ_KEYS` می‌آید (حذف فهرت موازی)؛ `activeFiscalYearId` و همه سکتورهای آرایه‌ای (شامل `fiscalYears`) منتقل می‌شوند.
- **`upgradeFiscalSectors` (مهاجرت نسخه‌دار v1→v2):** اگر DB موجود `schemaDbVersion=1` باشد و سکتورهای سال مالی را نداشته باشد، از فایل `vault-store.txt.migrated-v7` (دست‌نخورده از مهاجرت v8.0.0) بازیابی می‌کند — **اتمیک** (تراکنش واحد + مهر نسخه داخل تراکنش)، **idempotent** (گارد «سکتور موجود؟» + `ON CONFLICT(id)` + skip در نسخه ۲)، **بدون پرتاب** (شکست فقط ثبت می‌شود و ارتقا دفعه بعد دوباره تلاش می‌کند — نسخه schema بدون موفقیت بالا نمی‌رود)، **صدادار** (`status.fiscalRecovery` + مهرهای `fiscalRecoveryAt/Counts` در meta + لاگ Main).
- `init`: منطق نسخه‌دار — DDL idempotent (جدول جدید در DBهای قدیمی ساخته می‌شود) → migration یک‌باره (موجود) → upgrade نسخه‌دار (جدید) → مهر نسخه فقط پس از موفقیت.
- `module.exports` += `SCHEMA_DB_VERSION` (برای تست قرارداد).

### ۳.۳ `electron/main.cjs`
- لاگ init شامل `fiscalRecovery` شد — رد قابل ممیزی در لاگ Main.

## ۴. پوشش تست اضافه‌شده (۲۲ تست جدید)

- `tests/db-fiscal-v810.test.ts` (۱۵ تست): قرارداد خالص + قفل ترتیب `DATA_KEY_ORDER` ↔ `fillMissing({})`، رفت‌وبرگشت SQLite واقعی، چرخه apply+دوام، ارتقای شبیه‌سازی‌شده v8.0.0→v8.1.0 + idempotence + no-op نصب تازه.
- `tests/db-migrate-v751-fixture.test.ts` (۶ تست): مهاجرت فیکسچر واقعی v7.5.1 (شمارش/بایت‌یکسان/hash کانونی/Audit روی خروجی SQLite/مسیر نوشتن/ارتقا).
- `tests/db-migrate.test.ts`: سکتور سال مالی به داده سنتزی کامل اضافه شد + تست مخصوص سکتورها (۹ تست).
- `tests/db-real-fixture.test.ts`: مقایسه نرمال‌شده با `fillMissing` (سازگاری رو به عقب v7.4.0) + تست صریح سکتورهای خالی (۵ تست — از ۴).

## ۵. نتیجه فاز

- معیار عبور «تست رفت‌وبرگشت کامل اطلاعات سال مالی»: **برآورده** — مقدار دقیق، hash کانونی، سال فعال، وضعیت باز/بسته، دوام پس از Restart، بازیابی از ارتقای v8.0.0 — همه با better-sqlite3 واقعی.
- P0 باز مرتبط با این فاز: **صفر**.
- پس‌اثر سازگاری: DBهای v8.1.0 با برنامه v8.0.0 باز نمی‌شوند به‌شکلی که داده خراب کنند — برنامه v8.0.0 جدول جدید را نمی‌شناسد اما سایر جدول‌ها را درست می‌خواند و مسیر vault آن است؛ چون نسخه schema meta=2 > انتظار v8.0.0 نیست (v8.0.0 مهر ۱ را می‌خواند/می‌نویسد)، رفتار: v8.0.0 از همان DB با سکتورهای ناشناخته ادامه می‌دهد (بدون خرابی) — سناریوی «برنامه قدیمی‌تر از DB» در فاز ۲ تست صریح می‌شود.
