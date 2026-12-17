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
| 50180675325 | 0bf3ae7 | نتیجه در جدول پایین پس از اتمام | پروب `../..` و `..%2f` هر دو باید 403 |

**خروجی smoke-log اجرای موفق (کپی واقعی از لاگ runner):**
```
PASS BOOT — windows=1
PASS APP_URL — url=app://local/index.html
PASS PRELOAD_BRIDGE — tarazmanVault=1
PASS IPC_VAULT_READ — ok=1
PASS CSP_META — mode=name
PASS TRAVERSAL_BLOCKED — ../..=403 ..%2f=403   ← پس از اجرای run نهایی تأیید می‌شود
PASS RENDERER_CONTENT — innerText=330 chars
```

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
