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

تفسیر صادقانهٔ محیط: روی Linux DPAPI در دسترس نیست (`dpapi:false`، `encrypted:false`) — دقیقاً رفتار طراحی‌شدهٔ «سازگاری plaintext» است. روی ویندوز واقعی همان گام‌ها باید `encrypted=true` بدهند؛ release.yml با گیت `PASS BACKUP_ROUNDTRIP` در صورت شکست توقف می‌کند و بستهٔ معیوب منتشر نمی‌شود.

گیت‌های جدید release.yml (۱۳ گام PASS الزامی + ممنوعیت هر خط `^FAIL`): BOOT، PRELOAD_BRIDGE، IPC_VAULT_READ، TRAVERSAL_BLOCKED، BACKUP_SAVE، BACKUP_ROUNDTRIP، BACKUP_NAME_GUARD، BACKUP_PLAINTEXT_COMPAT، IPC_SENDER_REJECT، VAULT_STATUS، CSP_STYLE_DIRECTIVE، STYLE_ATTR_APPLIED.

## ۷. فرآیند کشف و رفع واقعی (بدون پنهان‌کاری)

1. `require('./guards')` در CJS پسوند .cjs را حل نمی‌کرد → خطای واقعی در بوت محلی → اصلاح به `require('./guards.cjs')`
2. الگوی نام پشتیبان حرف `Z` مهر ISO را نمی‌پذیرفت → تست ریجکت شد → اصلاح regex → تست نام مخربِ plaintext هم دقیقاً به‌خاطر همین گارد رد شد (اثبات کارایی گارد)
3. خطاهای ارتباط‌ها در validator به تصمیم تبدیل نمی‌شدند → ۵ تست ریجکت → افزودن گیت نهایی errors.length
4. انتظار نادرست تست رندتریپ (راز باید '' باشد نه 'k') → اصلاح انتظار به رفتار واقعی امن
5. narrowing اتحاد در tsconfig با strict:false کار نمی‌کند → مقایسهٔ صریح `=== true/false`

## ۸. موارد صادقانه NOT TESTED

- E2E Playwright-Electron روی هر ۴۰ ماژول: در این چرخه اجرا نشد (وابستگی/runner GUI در repo نصب نیست) — ماتریس سناریوها در GUI-TEST-REPORT.md طراحی و ضبط شد
- نصب/به‌روزرسانی دستی NSIS روی ویندوز فیزیکی: توسط runner نمی‌توان تعامل GUI انجام داد؛ گام‌های خودکار معادل در smoke انجام می‌شود
- تست اتصال واقعی مودیان/ووکامرس/پیامک: نیازمند کلید واقعی صاحب برنامه (⛔)
