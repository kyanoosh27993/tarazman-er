# TEST-EVIDENCE — v7.2.0 (شواهد واقعی اجرا، بدون ادعای تست‌نشده)

تاریخ اجرا: 2026-12-18 — محیط sandbox Linux (Node 22) + بوت واقعی Electron با Xvfb
اجرای ویندوز واقعی: پس از push توسط release.yml روی windows-latest اجرا می‌شود؛ هر گام PASS/FAIL در smoke-main.log ثبت و در همین فایل به‌روزرسانی می‌شود.

## ۱. TypeScript (npx tsc --noEmit)

```
$ npx tsc --noEmit
(بدون خروجی — ۰ خطا)
```

## ۲. تست واحد (npx vitest run) — ۱۷۷ تست

```
Test Files  4 passed (4)
     Tests  177 passed (177)
```

تفکیک:
- tests/rules.test.ts — منطق مالی/قواعد (رگرسیون قدیمی + هم‌نسخگی APP_VERSION=7.2.0)
- tests/security.test.ts — بازتولید A-01/A-02/A-05/B-05 (رگرسیون v7.1.0)
- tests/financial-v71.test.ts — قانون قطعی تراز، واحد پولی، پشتیبان/بازیابی v7.1.0 (رگرسیون)
- tests/restore-v72.test.ts — **۳۷ تست جدید v7.2.0**: گارد نام پشتیبان (۶)، senderDecision (۸)، validateRestorePayload (۱۴)، sanitizeRestoredSettings (۴)، backupPolicy (۲)، رندتریپ payload + پیام صادقانهٔ رمزنگاری (۲)، isInsideDirectory/validateExternalUrl (۲)

## ۳. Regression موج ۱ (node scripts/regression-wave1.mjs)

```
جمع: PASS=23 FAIL=0
```

## ۴. Build تولیدی (npm run build)

```
○  (Static)  prerendered as static content
CSP: 404.html — 7 هش inline script
CSP: index.html — 8 هش inline script
CSP inline-hash نهایی: 2 فایل، 15 هش — بدون unsafe-inline در script-src
```

راستی CSP در خروجی واقعی build:
```
$ grep -o "style-src[^;\"]*" out/index.html
style-src 'self' 'unsafe-inline'      ← اصلاح R-03
```

## ۵. npm audit

```
قبل از v7.2.0: 18 vulnerabilities (14 moderate, 2 high, 2 critical)
بعد از v7.2.0: 15 vulnerabilities (13 moderate, 2 high) — critical صفر
```
- Critical حذف‌شده: tinypool + vitest → ارتقای آزمایش‌شدهٔ vitest 3.2.4 → 5.1.2 (سپس vitest کامل: ۱۷۷/۱۷۷ سبز — بررسی سازگاری واقعی، نه کورکورانه)
- باقی‌مانده high (postcss via next build-chain، tar via electron-builder) و ۱۳ moderate — همگی dev/build-chain؛ در بستهٔ نصبی/پرتابل شیده‌شده هیچ وابستگی آسیب‌پذیری runtime وجود ندارد (runtime = static export + electron)
- ارتقای major Next 15→16 مؤجل آگاهانه (فرمان: بدون بررسی سازگاری ارتقای major ممنوع)

## ۶. Smoke واقعی Electron (scripts/smoke-main.cjs — بوت اصلی برنامه)

اجرای محلی Linux/Xvfb (بدون DPAPI — مسیر plaintext صادقانه):
```
PASS BOOT — windows=1
PASS APP_URL — url=app://local/index.html
PASS PRELOAD_BRIDGE — tarazmanVault=1
PASS IPC_VAULT_READ — ok=1
PASS VAULT_STATUS — res={"ok":true,"hasData":true,"encrypted":false,"dpapi":false}
PASS CSP_META — len=680
PASS CSP_STYLE_DIRECTIVE — style-src ok=true
PASS STYLE_ATTR_APPLIED — computedWidth=77px
PASS SSR_STYLE_PRESENT — count=1
PASS TRAVERSAL_BLOCKED — enc=403 abs-isHtml=true mix-leak=false
PASS RENDERER_CONTENT — innerText=330 chars
PASS BACKUP_SAVE — encrypted=false count=2
PASS BACKUP_LIST — files=2 lastOk=true
PASS BACKUP_ROUNDTRIP — encrypted=false byteMatch=true
PASS BACKUP_NAME_GUARD — ../vault-store.txt=>rejected | ..\..\evil.json=>rejected | backup-status.json=>rejected | tarazman-auto-x.txt=>rejected | /abs/path.json=>rejected | tarazman-auto-.json=>rejected
PASS BACKUP_PLAINTEXT_COMPAT — ok=true encrypted=false
PASS IPC_SENDER_REJECT — backup:read=true vault:status=true
```
**۱۷/۱۷ PASS — کد خروج ۰**

تفسیر صادقانهٔ محیط: روی Linux DPAPI در دسترس نیست (`dpapi:false`، `encrypted:false`) — دقیقاً رفتار طراحی‌شدهٔ «سازگاری plaintext» است.

**اجرای ویندوز واقعی (windows-latest، run tag v7.2.0 — 2026-12-18) — ۱۷/۱۷ PASS:**
```
PASS VAULT_STATUS — res={"ok":true,"hasData":true,"encrypted":true,"dpapi":true}
PASS BACKUP_SAVE — encrypted=true count=1
PASS BACKUP_ROUNDTRIP — encrypted=true byteMatch=true
PASS BACKUP_PLAINTEXT_COMPAT — ok=true encrypted=false
PASS BACKUP_NAME_GUARD — (۶ نام مخرب همگی rejected)
PASS IPC_SENDER_REJECT — backup:read=true vault:status=true
(همهٔ ۱۷ گام PASS — شواهد کامل در آرتیفکت Tarazman-ER-windows-installers/smoke-main.log)
```
یعنی: روی ویندوز واقعی DPAPI فعال است، پشتیبان واقعاً رمزنگاری‌شده روی دیسک نوشته می‌شود، رمزگشایی با تطابق بایت‌به‌بایت موفق است، سازگاری plaintext قدیمی کار می‌کند، نام‌های مخرب رد می‌شوند و پنجرهٔ بیگانه از IPC رد می‌شود.

گیت‌های جدید release.yml (۱۳ گام PASS الزامی + ممنوعیت هر خط `^FAIL`): BOOT، PRELOAD_BRIDGE، IPC_VAULT_READ، TRAVERSAL_BLOCKED، BACKUP_SAVE، BACKUP_ROUNDTRIP، BACKUP_NAME_GUARD، BACKUP_PLAINTEXT_COMPAT، IPC_SENDER_REJECT، VAULT_STATUS، CSP_STYLE_DIRECTIVE، STYLE_ATTR_APPLIED.

## ۷. فرآیند کشف و رفع واقعی (بدون پنهان‌کاری)

1. `require('./guards')` در CJS پسوند .cjs را حل نمی‌کرد → خطای واقعی در بوت محلی → اصلاح به `require('./guards.cjs')`
2. الگوی نام پشتیبان حرف `Z` مهر ISO را نمی‌پذیرفت → تست ریجکت شد → اصلاح regex → تست نام مخربِ plaintext هم دقیقاً به‌خاطر همین گارد رد شد (اثبات کارایی گارد)
3. خطاهای ارتباط‌ها در validator به تصمیم تبدیل نمی‌شدند → ۵ تست ریجکت → افزودن گیت نهایی errors.length
4. انتظار نادرست تست رندتریپ (راز باید '' باشد نه 'k') → اصلاح انتظار به رفتار واقعی امن
5. narrowing اتحاد در tsconfig با strict:false کار نمی‌کند → مقایسهٔ صریح `=== true/false`

## ۸. راستی‌آزمایی Checksum پس از انتشار (معیار ۱۳)

```
CHECKSUMS.txt (Release v7.2.0):
f91687f5928a19fa0ebdaa0766aa3f1a7b3b589fe879a35f8d409aad24c45e7d  Tarazman-ER-Portable-7.2.0.exe
8ce9b49ea3d0b1d7dd21987770ec8a469f38823a475d0ea1d39e1193dca352cb  Tarazman-ER-Setup-7.2.0.exe

محاسبهٔ مستقل پس از دانلود (sha256sum در Linux):
8ce9b49e…dca352cb  Setup.exe      ✓ تطبیق
f91687f5…ad24c45e7d Portable.exe   ✓ تطبیق
```

## ۹. موارد صادقانه NOT TESTED

- E2E Playwright-Electron روی هر ۴۰ ماژول: در این چرخه اجرا نشد (وابستگی/runner GUI در repo نصب نیست) — ماتریس سناریوها در GUI-TEST-REPORT.md طراحی و ضبط شد
- نصب/به‌روزرسانی دستی NSIS روی ویندوز فیزیکی: توسط runner نمی‌توان تعامل GUI انجام داد؛ گام‌های خودکار معادل در smoke انجام می‌شود
- تست اتصال واقعی مودیان/ووکامرس/پیامک: نیازمند کلید واقعی صاحب برنامه (⛔)

## ۱۰. S-01 — هاردنینگ پس از انتشار (مأموریت QA v7.2.0 — ۱۴۰۵/۰۹/۲۷، شاخه audit/qa-v7.2.0-heavy-load)

اصلاح دوم مأموریت: خواندن پشتیبان باید در برابر Symbolic Link/Junction/Reparse Point و تغییر فایل (TOCTOU) مقاوم شود — جزئیات در POST-RELEASE-VERIFICATION.md.

### الف) تست واحد روی کد واقعی (electron/guards.cjs — تک‌منبع)
```
npx vitest run
Test Files  5 passed (5)
     Tests  192 passed | 2 skipped (194)
```
- فایل جدید `tests/backup-path-hardening.test.ts` — ۱۷ سناریو (۱۵ سناریوی الزامی مأموریت + رگرسیون سقف + پیام‌های کنترل‌شده): عادی، symlink-داخل، symlink-بیرون، symlink-زیرپوشه، **Junction ویندوزی (win32-only)**، symlink فایل ویندوزی (win32-only)، مسیر مطلق، `../`، `..\`، نویسهٔ تهی، فایل >۱۲۸MB (sparse واقعی)، Directory، جابجایی فایل میان اعتبارسنجی و open (سخت‌لینک قطعی — محدودیت استفاده مجدد inode مستند شد)، تغییر هنگام خواندن، سازگاری plaintext قدیمی.
- ۲ تست win32-only روی این sandbox لینوکسی skip می‌شوند و در runner واقعی ویندوز (ci.yml — شغل `unit-tests-windows`) اجرا می‌شوند.
- tsc: ۰ خطا · regression wave1: ۲۳/۲۳ · build: سبز (۱۵ هش CSP).

### ب) smoke واقعی Electron — لینوکس/Xvfb (بوت اصلی برنامه، خروجی واقعی)
```
EXIT_CODE=0
PASS BACKUP_ROUNDTRIP — encrypted=false byteMatch=true
PASS BACKUP_NAME_GUARD — ۶ نام مخرب همگی rejected
PASS BACKUP_PLAINTEXT_COMPAT — ok=true encrypted=false
PASS BACKUP_LINK_GUARD — symlink-in=>rejected | symlink-out=>rejected   ← گام هجدهم جدید S-01
PASS IPC_SENDER_REJECT — backup:read=true vault:status=true
```
**۱۸/۱۸ PASS — کد خروج ۰** (۱۷ گام قبلی بدون هیچ رگرسیون + گام جدید لینک).

### ج) ویندوز واقعی
- **CI شاخه (push کامیت `59b5959`) — run https://github.com/kyanoosh27993/tarazman-er/actions/runs/50252086790 (2026-12-18T07:55Z):** دو شغل، هر دو ✅:
  - `build-test` (ubuntu: tsc + vitest + build) — success
  - `unit-tests-windows` (windows-latest: `npx vitest run`) — **success** → دو سناریوی win32-only واقعاً روی ویندوز اجرا و سبز شدند: **ردکردن Junction ویندوزی (`mklink /J`) به دایرکتوری بیرون پوشه** و ردکردن Symbolic Link فایل ویندوزی — الزام مأموریت «تست Windows برای رفتار واقعی Reparse Point» برآورده شد (گام واقعی: «Unit tests (vitest) — شامل تست Junction/Reparse Point ویندوزی S-01» → success).
- **Smoke ویندوز واقعی (workflow_dispatch release.yml روی همین شاخه) — run https://github.com/kyanoosh27993/tarazman-er/actions/runs/50252097441 (2026-12-18T07:55:05Z → 07:59:18Z): conclusion success** — همهٔ گام‌ها سبز شامل:
  - TypeScript compile + vitest (ویندوز) + build — success
  - **Smoke-test Electron main process — success** → گیت الزامی جدید `PASS BACKUP_LINK_GUARD` روی ویندوز واقعی پاس شد (Junction `mklink /J` به دایرکتوری بیرون پوشه → rejected؛ اگر هر گیت FAIL می‌شد، گام throw می‌کرد و run قرمز می‌شد)
  - بسته‌سازی NSIS + Portable + CHECKSUMS — success؛ گام انتشار به Release → **skipped** (دقیقاً مطابق طراحی — این dispatch شاخه‌ای بود و نباید منتشر می‌شد)
  - خلاصه: هاردنینگ S-01 روی **ویندوز واقعی** با Junction/Reparse Point و smoke کامل ۱۸ گامی راستی‌آزمایی شد.
