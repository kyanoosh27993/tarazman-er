# FINAL-AUDIT-REPORT — ممیزی نهایی v7.2.0 (Tarazman_ERP)

- **تاریخ:** ۱۴۰۴/۰۹/۲۷ (2026-12-18)
- **نسخهٔ مبنا:** v7.1.0 (main @ `8c21b86` — Release با Setup/Portable/CHECKSUMS)
- **نسخهٔ هدف:** v7.2.0
- **شاخهٔ کاری:** `audit/fix-v7.2.0`
- **اصل حاکم:** قانون اول — بدون بازنویسی؛ اصلاحات موفق v7.1.0 حفظ شد؛ هر تغییر = ویرایش هدفمند حداقلی.

## خلاصهٔ مدیریتی

شش ایراد واقعی در ممیزی v7.2.0 پیدا شد و **همه بسته شدند** با تست بازتولید واقعی:

| # | شدت | ایراد | وضعیت |
|---|---|---|---|
| R-01 | P0 | پشتیبان‌های DPAPI بازیابی‌پذیر نبودند (IPC `backup:read` وجود نداشت) | ✅ بسته — لایه‌های دفاعی + تست رندتریپ |
| R-02 | P0 | گزارش موفقیت کاذب پشتیبان خودکار (نتیجهٔ `autoSave` await نمی‌شد) | ✅ بسته — سیاست زمان‌بندی خالص + تست |
| R-03 | P1 | ادعای نادرست «style attribute مشمول CSP نیست» — style-src بدون unsafe-inline استایل‌های SSR را مسدود می‌کرد | ✅ بسته — unsafe-inline استایل با توجیه + probe runtime |
| R-04 | P1 | `validateSender` فریم درختی/iframe را رد نمی‌کرد و منطق خالص قابل تست نبود | ✅ بسته — `senderDecision` خالص + ۸ حالت تست |
| R-05 | P2 | `ci.yml` خراب بود (`branches: ain, ...` — YAML نامعتبر) → CI روی push اجرا نمی‌شد | ✅ بسته — ترمیم + اعتبارسنجی YAML |
| R-06 | P1 | اعتبارسنجی بازیابی سطحی بود (بدون ارتباط‌ها/ID تکراری/نقش غیرمجاز/اتمیک) | ✅ بسته — `validateRestorePayload` + `restoreAll` اتمیک |

## جزئیات هر اصلاح

### R-01 (P0-01) — بازیابی پشتیبان رمزنگاری‌شده
**مشکل واقعی:** در v7.1.0 پشتیبان‌های خودکار با `safeStorage` (DPAPI) رمز می‌شدند اما رابط بازیابی راهی برای رمزگشایی نداشت؛ فایل `enc:v1:...` هرگز رمزگشایی نمی‌شد (اگر کاربر فایل پشتیبان خودکار را از مسیر userData در «بازگردانی از فایل» انتخاب می‌کرد، متن رمز مستقیم به `JSON.parse` می‌رسید و شکست می‌خورد).

**راهکار:** IPC جدید `backup:read` در `electron/main.cjs` با قرارداد
`BackupReadResult = { ok: true; json; encrypted } | { ok: false; error }`
و لایه‌های دفاعی به‌ترتیب:
1. `validateSender` (P1-06 تقویت‌شده)
2. `validateBackupFilename` — فقط نام فایل با الگوی `tarazman-auto-<ISO-stamp>.json`؛ جداکنندهٔ مسیر/`..`/نویسهٔ تهی/مسیر مطلق رد (منطق خالص در `electron/guards.cjs`)
3. `path.resolve` + `isInsideDirectory` مقید به `userData/auto-backups`
4. سقف حجم فایل ۱۲۸MB (هم‌سو با سقف payload IPC)
5. رمزگشایی `safeStorage.decryptString` با fallback صادقانهٔ plaintext قدیمی (سازگاری نسخه‌های قبل)
6. اعتبارسنجی JSON + ساختار payload پیش از تحویل به renderer

UI (بند ۱۱ تا ۱۴ فرمان): پنل پشتیبان در Settings با فهرست نسخه‌ها + نشان رمزنگاری هر فایل + دکمهٔ «بازیابی» مستقیم؛ پیش از بازیابی آمار کامل نمایش داده می‌شود؛ پشتیبان ایمنی جدید ساخته می‌شود؛ بازیابی ناموفق دادهٔ فعلی را تغییر نمی‌دهد.

### R-02 (P0-02) — گزارش موفقیت کاذب
**مشکل واقعی:** `Desktop.tsx` نتیجهٔ `bridge.autoSave(json)` را await نمی‌کرد و بلافاصله `tarazman-autobackup-at` را در localStorage می‌نوشت → حتی با دیسک پر/DPAPI خراب، «آخرین پشتیبان: همین الان» ثبت می‌شد و جبران عقب‌افتادگی ۲۴ ساعته هرگز فعال نمی‌شد.

**راهکار:** `run` async؛ نتیجه await؛ ثبت زمان فقط با `result.ok`؛ پیام صریح موفق/ناموفق به کاربر؛ گارد هم‌زمانی (`backupBusyRef`)؛ شکست → تلاش مجدد ۱۵ دقیقه بعد (`lib/backupPolicy.ts` خالص و تست‌شده)؛ زمان آخرین موفقیت از `backup:list → status.lastOkAt` (Main واقعی) خوانده می‌شود و localStorage فقط fallback است.

### R-03 (P1-05) — CSP و استایل
**مشکل واقعی (باگی که در v7.1.0 پنهان مانده بود):** کامنت `layout.tsx` ادعا می‌کرد «style attribute مشمول CSP نیست». طبق CSP3، style attribute (خروجی SSR و هر `setAttribute`) تابع `style-src` است؛ با `style-src 'self'` بدون `unsafe-inline`، استایل‌های inline خروجی SSR مسدود می‌شدند — اولین رندر قبل از Hydration بدون layout می‌شد.
**راهکار:** راستی‌آزمایی واقعی (probe `setAttribute('style')` + `getComputedStyle` روی بوت واقعی Electron)؛ سپس `style-src 'self' 'unsafe-inline'` با توجیه مستند: مقادیر استایل همگی developer-controlled، CSS مسیر اجرای کد ندارد، `script-src` همچنان hash-based بدون unsafe-inline. گزینهٔ حذف inline styles از ۴۰ ماژول = بازنویسی ممنوع (قانون اول). probe دائمی در smoke ویندوز (`STYLE_ATTR_APPLIED`, `CSP_STYLE_DIRECTIVE`) قبل/بعد از Hydration را پوشش می‌دهد.

### R-04 (P1-06) — validateSender
**مشکل:** منطق قدیمی عبارت مبهمی داشت (`u.pathname === '/index.html' || (...)`) و فریم فرستنده را با mainFrame مقایسه نمی‌کرد؛ تست‌پذیر هم نبود.
**راهکار:** منطق خالص `senderDecision` در `electron/guards.cjs`: پنجرهٔ زنده + sender == webContents پنجرهٔ اصلی + senderFrame موجود + برابر mainFrame (رد iframe درختی) + origin فقط `app://local`. هشت حالت در vitest؛ رد واقعی پنجرهٔ بیگانه در smoke (`IPC_SENDER_REJECT`).

### R-05 (P2-09) — ci.yml خراب
**مشکل:** خط `branches: ain, 'audit/**']` و `branches: ain]` — YAML نامعتبر → workflow بارگذاری نمی‌شد (CI از commit `78490d9` در v7.1.0 عملاً خاموش بود).
**راهکار:** ترمیم به `['main', 'audit/**']` و `['main']`؛ اعتبارسنجی YAML در چک‌لیست.

### R-06 (P1-04) — اعتبارسنجی بازیابی
**راهکار:** ماژول خالص `lib/restoreValidate.ts`: ساختار کل + آرایه‌ها + ID تکراری + ارتباط سند↔حساب، فاکتور/چک↔طرف‌حساب، حواله↔کالا/انبار، کاربر↔نقش + رد مجوز غیرمجاز (perms باید آرایهٔ رشته باشد) + کنترل schemaVersion (جدیدتر = رد، قدیمی‌تر = مهاجرت با fillMissing حفظ شد) + `sanitizeRestoredSettings` (whitelist کلیدها، حذف currentUserId/کلید ناشناس) + حذف رازها + اکشن `restoreAll` اتمیک در store (یک نوشتن persist؛ نوشتن خود Main اتمیک tmp+rename است).

## حفاظت‌های v7.1.0 که دست‌نخورده باقی ماند
A-01 گارد مسیر app:// (تست رگرسیون ادامه دارد)، A-02 openExternal، A-03 قفل ناوبری، A-04 CSP اسکریپت، A-05 سقف payload، A-06 پشتیبان رمز اتمیک، A-07 importJson سخت‌گیرانه، A-08 تعویض کاربر با رمز، A-09 گارد آخرین مدیر، A-10 پنجرهٔ چاپ قفل، B-02 audit log، B-05 rate-limit ورود، C-02 توابع یک‌پاس مالی.

## نتیجهٔ نهایی
- tsc: ۰ خطا — vitest: **۱۷۷/۱۷۷** — regression wave1: **۲۳/۲۳** — build: OK — smoke Electron واقعی: **۱۷/۱۷ PASS (exit 0)**
- npm audit: ۱۸ → **۱۵** (هر دو Critical حذف با ارتقای آزمایش‌شدهٔ vitest 3→5؛ باقی‌مانده همگی dev/build-chain — صفر در بستهٔ شیده‌شده)
- شواهد کامل: `TEST-EVIDENCE.md` — وضعیت انتشار: `RELEASE-READINESS.md`
