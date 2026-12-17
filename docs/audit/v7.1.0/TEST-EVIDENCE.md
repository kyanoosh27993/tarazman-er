# شواهد تست ممیزی v7.1.0 (TEST-EVIDENCE)

> هر ردیف: فرمان واقعی + خروجی واقعی + محل شاهد. هیچ PASS بدون اجرا ثبت نشده است.
> محیط عامل: Linux sandbox (Node v24.23.0) برای تست‌های واحد/کامپایل؛ محیط runner واقعی ویندوز برای Electron/بسته‌بندی.

## ۱. چرخه تست محلی (شاخه audit/fix-v7.1.0 — کامیت 0bf3ae7)

| فرمان | خروجی واقعی | نتیجه |
|---|---|---|
| `npx tsc --noEmit` | exit 0 بدون خطا | ✅ |
| `npx vitest run` | **Tests 140 passed (140)** — 3 فایل: rules 113 + security 11 + financial-v71 16 | ✅ |
| `node scripts/regression-wave1.mjs` | `جمع: PASS=23 FAIL=0` | ✅ |
| `npm run build` | Static export موفق + `CSP inline-hash نهایی: 2 فایل، 15 هش` (بدون unsafe-inline) | ✅ |
| `node scripts/perf-benchmark.mjs` | جدول ۱۰k/۵۰k/۱۰۰k — صحت همه ✓ (PERF-REPORT.md) | ✅ |
| `npm audit` | 18 (14 moderate/2 high/2 critical) — **همه در زنجیره dev** (vitest/tinypool/tar/postcss→next)؛ هیچ‌کدام در EXE نهایی نیست — تحلیل در BASELINE-REPORT §۲ | ⚠️ مستند |

## ۲. تست‌های بازتولید امنیتی جدید (tests/security.test.ts — 11 تست، همه سبز)

- A-01: `..%2f`/`%2e%2e`/backslash/null-byte/`..` → 403؛ مسیرهای سالم (HTML/JS/CSS/PNG/favicon/فارسی/SPA-root) → 200؛ encoding خراب → 400 کنترل‌شده
- A-02: javascript/file/data/app/http/ftp/خالی/URL خراد رد؛ https سالم مجاز؛ https با userinfo رد
- A-05: سقف 128MB payload (بالای سقف رد)
- B-05: ۵ خطای پیاپی → قفل ۳۰s؛ ریست شمارنده پس از ۶۰s

## ۳. تست‌های مالی جدید (tests/financial-v71.test.ts — 16 تست، همه سبز)

- قانون قطعی: سند تراز ok؛ سند ناتراز → throw با اختلاف دقیق ۱ ریال؛ **addSanadAuto throw بدون افزودن سند (sanads.length unchanged)**
- پول صحیح: جمع صحیح ریال بدون رانش float؛ تبدیل تومان فقط مرزی با گردکردن
- پشتیبان: `SECRET_KEY_X`/`SECRET_SECRET_Y`/`SMS_SECRET_Z` هرگز در JSON نیست؛ accounts>30 سالم در پشتیبان
- بازیابی: جایگزینی کامل — رکورد کهنه `stale-partner-should-disappear` حذف؛ راز فایل پاک؛ URL غیرسری می‌ماند
- dataStamp: سازگاری بدون مهر؛ newer-version با 999.0.0؛ external-write با savedAt متفاوت
- هم‌ارزی C-02: `weightedAvgCostAll`≡`weightedAvgCost`، `bookStockAll`≡`bookStock`، `warehouseStockAll`≡`warehouseStock` روی داده مختلط (۴ نوع فاکتور × ۷ نوع حرکت + رد نمایشی) — ۳/۳

## ۴. Smoke-test واقعی Electron روی runner ویندوز (windows-latest)

اجرای کامل workflow `build-win-release` روی شاخه `audit/fix-v7.1.0`. تاریخچه سه اجرا (صادقانه):

| Run | SHA | نتیجه | درس |
|---|---|---|---|
| 50178179873 | 78490d9 | ❌ | inline-JS در PowerShell با backtick قاطی شد (ParserError) — اسکریپت به فایل مخزن منتقل شد |
| 50179135308 | e688889 | ❌ | `registerSchemesAsPrivileged` بعد از ready صدا شد — require قبل از whenReady اصلاح شد |
| 50179960248 | 78a0be1 | ❌ (۵/۶ PASS) | BOOT/APP_URL/PRELOAD/IPC/CSP/RENDERER سبز؛ پروب traversal با net.request به scheme داخلی نرسید → fetch از renderer (مسیر واقعی حمله) |
| 50179960248 | 78a0be1 | ❌ (۵/۶ PASS) | پروب net.request به scheme داخلی نرسید → fetch از renderer |
| 50181467680 | 0e7e416 | ❌ (۶/۷) | کشف مهم: fetch خود WHATWG `../..` را به `/etc/passwd` pre-resolve می‌کند — پروب باید ادعای درست را آزماید |
| 50182298344 | 9285b47 | ❌ (۶/۷) | `/etc/passwd` → 200: تحلیل نشان داد prefix `.` مسیر resolve شده را داخل out نگه می‌دارد → fallback SPA (بدون نشت). ادعای امنیتی به «هیچ محتوای فایل خارج از out سرو نشود» اصلاح شد |
| **50183111749** | **4c78da8** | **✅ success (۷/۷ PASS)** | نهایی — کل workflow سبز شامل ساخت EXEها |

**خروجی smoke-log اجرای موفق نهایی (کپی واقعی لاگ runner — run 50183111749):**
```
PASS BOOT — windows=1
PASS APP_URL — url=app://local/index.html
PASS PRELOAD_BRIDGE — tarazmanVault=1
PASS IPC_VAULT_READ — ok=1
PASS CSP_META — mode=name
PASS TRAVERSAL_BLOCKED — enc=403 abs-isHtml=true mix-leak=false
PASS RENDERER_CONTENT — innerText=330 chars
```
تفسیر: encoded `..%2f` → 403 از گارد raw-url؛ مسیرهای pre-resolved به fallback SPA می‌افتند (مثل هر وب‌سرور) و **بدون نشت محتوای فایل سیستمی** (نه root:، نه [boot loader]، فقط HTML).

## ۵. ساخت بسته‌های ویندوز (خروجی همان workflow)

| مرحله | شاهد |
|---|---|
| electron-builder NSIS + Portable | release/Tarazman-ER-Setup-7.1.0.exe + Tarazman-ER-Portable-7.1.0.exe (artifact: Tarazman-ER-windows-installers) |
| CHECKSUMS.txt | فرمت استاندارد sha256sum (بدون BOM) — هر دو EXE |
| attach خودکار به Release | فقط روی تگ v* (softprops/action-gh-release) — در انتشار v7.1.0 شاهد دارد |

## ۶. NOT TESTED — صادقانه

- **GUI انسانی**: ۴۰ ماژول (باز/بست/فیلتر/چاپ/تم‌ها/DPI 100-200%) — نیازمند انسان روی ویندوز؛ هیچ ادعایی مطرح نشد.
- **نصب/حذف/به‌روزرسانی تعاملی NSIS**: تنظیمات خودکار electron-builder استاندارد؛ اما دیده‌شدنی توسط انسان تست نشد.
- **E2E Playwright ۳۰ سناریویی**: زیرساخت smoke جایش را تا حد بوت/IPC/CSP/traversal پر کرده؛ سناریوهای کامل فرم‌ها Playwright در فاز بعد.

## ۷. BLOCKED — نیازمند ورودی صاحب برنامه

- گواهی Code Signing (امضای EXE — SmartScreen) — DEC-30
- توکن سامانه مودیان (اتصال واقعی) — DEC-31
- تأیید نرخ‌های قانونی سال مالی جاری توسط حسابدار (نرخ‌های ۱۴۰۵ کدنویسی شده‌اند — استناد در tests)
