# گزارش ممیزی — نقش ۷: مهندس تست خودکار

| مورد | مقدار |
|---|---|
| گروه ممیزی | گروه ۱ — معماری و مهندسی |
| نقش | ۷ — مهندس تست خودکار |
| نسخه ممیزی‌شده | 5.9.0 / کامیت f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ |
| روش | تحلیل ایستا + تحقیق وب ابزارها؛ هیچ build/test اجرایی انجام نشد |

---

## الف) ممیزی بیرونی

منابع وب (تاریخ دسترسی: ۱۴۰۵/۰۹/۲۶):

1. **Vitest** — `https://vitest.dev/` (عنوان: «Vitest | Next Generation testing framework»، دسترسی موفق): پشتیبانی بومی TypeScript/ESM/Path alias؛ مناسب پروژه Next.js بدون نیاز به babel اضافه.
2. **Playwright — Electron class** — `https://playwright.dev/docs/api/class-electron` (عنوان «Playwright»، دسترسی موفق): API رسمی `_electron.launch()` برای راه‌اندازی اپ Electron واقعی، ارسال ورودی به پنجره اصلی و snapshot DOM — جواب مستقیم به سؤال «تست E2E با Electron».
3. **GitHub Actions** — `https://docs.github.com/en/actions` (دسترسی موفق): اجرای تست‌ها به‌صورت gate؛ برای electron-builder روی runner ویندوز رایگان نیز مستند است.
4. **Zustand — Persisting store data** — `https://zustand.docs.pmnd.rs/integrations/persisting-store-data` (دسترسی موفق): برای تست‌های store، الگوی ساخت store ایزوله با storage فرضی (mock) از توصیه‌های رسمی است.

**جمع‌بندی مقایسه:** زیرساخت لازم برای اتوماسیون در این پروژه از امروز «کاملاً غایب» اما «کاملاً ممکن» است: منطق مالی خالص است (بدون I/O)، alias مسیر `@/` در tsconfig پیکربندی شده، و خروجی E2E که تیم دستی اجرا می‌کند (CDP طبق PROGRESS.md) دقیقاً همان چیزی است که Playwright-Electron به تست قابل تکرار تبدیل می‌کند.

## ب) ممیزی درونی

شواهد بررسی‌شده:

- **ابزارهای موجود:** صفر — `rg --files | rg "test|spec|vitest|playwright"` → هیچ؛ `devDependencies` (`package.json:67-71`): فقط `@types/*`, `electron`, `electron-builder`, `typescript`. اسکریپت test نیست (`package.json:8-13`).
- **قابلیت تست واحد rules.ts:** توابع هدف خالص‌اند؛ وابستگی‌های خارجی فقط: `crypto.randomUUID` (`lib/rules.ts:1157-1161` — در Node ≥16.4 بومی موجود)، `jalaali-js` (پکیج خالص)، و در چند نقطه `todayJ()`/`todayStr()` از `lib/jalali.ts:7-10` که زمان واقعی سیستم را می‌خوانند — تنها نقطه نیاز به تزریق/mock در تست.
- **Alias مسیر:** `tsconfig.json` — مسیر `@/*` پیکربندی شده (مبنای importهای `@/lib/rules` در همه ماژول‌ها) → vitest با `alias` یکسان قابل اتصال است.
- **نقطه شروع E2E واقعی:** `electron/main.cjs:37` — `win.loadURL('app://local/index.html')` و پروتکل ثبت‌شده `app` (خط ۱۴-۱۷, ۶۳-۷۱)؛ Playwright-Electron می‌تواند `main.cjs` را مستقیم launch کند (خروجی static باید از قبل ساخته شده باشد — `next build`). تیم همین امروز چرخه CDP دستی دارد (PROGRESS.md نسخه ۵.۹: «اجراهای واقعی Electron از کلون تازه (CDP)») — یعنی مسیر E2E قبلاً به‌صورت دستی راه افتاده و فقط اسکریپت‌سازی نشده.
- **داده مرجع آماده تست:** PROGRESS.md مملو اعداد طلایی است (فاکتور خرید ۱۹,۷۰۰,۰۰۰+۱,۹۷۰,۰۰۰=۲۱,۶۷۰,۰۰۰؛ فروش ۴,۲۰۰,۰۰۰+۴۲۰,۰۰۰=۴,۶۲۰,۰۰۰؛ تولید واحد ۳,۰۸۲,۰۰۰؛ تجمیع روز ۶۸,۱۵۴,۰۰۰=۶۸,۱۵۴,۰۰۰؛ تراز ۵,۰۳۵,۳۴۴,۰۰۰) — عیناً قابل تبدیل به assertion.
- **نقطه‌های خطر برای تست‌پذیری:** `seedData()` (`lib/store.ts:180-326`) به `todayJ()` وابسته است (تاریخ‌های نسبی d1/d2) → تست snapshot مستقیم روی seed ناپایدار است؛ باید assertionها بر فیلدهای نابرابر نه تاریخ خام بسته شوند یا زمان تزریق شود.
- **UI تست‌پذیری فرمی:** فرم‌ها state محلی دارند و `save`ها با `window.confirm` بومی قطع می‌شوند (`modules/Sanad.tsx:113,137`, `modules/Invoices.tsx:145`) — در Playwright باید `dialog` هندل شود (`page.on('dialog')`).

## یافته‌ها

### T-R07-01

1. **شناسه:** T-R07-01
2. **نام کارشناس:** مهندس تست خودکار
3. **حوزه تخصصی:** راه‌اندازی چارچوب تست واحد
4. **شرح دقیق:** هیچ چارچوب تست در پروژه نصب نیست؛ در حالی که افزودن vitest به این کدبیز عملاً «آماده-روشن» است: منطق مالی خالص، TypeScript، alias آماده. هزینه عدمِ این زیرساخت در QA نقش ۶ مستند شد (T-R06-01 بحرانی). یافته این نقش، خودِ «نبود زیرساخت و راه‌اندازی آماده» است با نقشه دقیق اجرا.
5. **محل وقوع:** `package.json:8-13,67-71` (نبود اسکریپت test و devDeps تست)؛ ریشه مخزن (نبود vitest.config.ts)
6. **مراحل بازتولید:** `rg -n "vitest|jest" package.json` → صفر؛ `ls *.config.*` → فقط next.config.mjs و tsconfig.json.
7. **شواهد:** خروجی rg/ls در این ممیزی؛ مستند Vitest (الف-۱) به‌عنوان چارچوب مرجع. (نصب/اجرای واقعی در این ممیزی انجام نشد — **آزمایش‌نشده**؛ ماندگار در نقشه اجرا زیر.)
8. **اثر:** عملیاتی — مانع اصلی تحقق QA خودکار نقش ۶.
9. **شدت و اولویت:** بسیار مهم — اولویت ۱.
10. **راهکار پیشنهادی:** نصب vitest به‌عنوان devDep + پیکربندی alias هماهنگ با tsconfig + اسکریپت `test`؛ شروع با ۴ فایل تست: tax، invoice-sanad، stock، consolidation.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// vitest.config.ts — هماهنگ با tsconfig.json (alias @/*)
import { defineConfig } from 'vitest/config';
import path from 'node:path';
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
// package.json:
// "test": "vitest run",
// devDependencies: + "vitest": "^2.1.0"
```

12. **تست تأیید اصلاح:** پس از نصب: `npm test` → اجرای حداقل تست‌های `tests/tax.test.ts` (نمونه نقش ۶ — T-R06-01) با سبز؛ و اتصال به CI پیشنهادی T-R05-01.

### T-R07-02

1. **شناسه:** T-R07-02
2. **نام کارشناس:** مهندس تست خودکار
3. **حوزه تخصصی:** تزریق وابستگی زمان/نشان‌دهنده‌ها برای تست‌پذیری
4. **شرح دقیق:** تنها موانع واقعی تست واحد در `lib/rules.ts` و `lib/store.ts`، فراخوانی‌های زمان‌مبنا هستند: `todayJ()/todayStr()` در `seedData` (`lib/store.ts:181-186`)، در ثبت‌های auto-sanad ماژول‌ها (`modules/Checks.tsx:101` — `todayStr()` به‌عنوان تاریخ سند صیاد) و در `confirmDay` (`modules/DailyConsolidated.tsx:34-36`). بدون تزریق، تست‌های سناریو روز (مثل تجمیع یک روز مشخص) باید از تاریخ سیستم جعل کنند که شکننده است. راه‌حل سازگار با طراحی فعلی: تزریق اختیاری `now` در امضای توابع سازنده داده، بدون شکستن API (پارامتر اختیاری).
5. **محل وقوع:** `lib/jalali.ts:7-10` (منبع زمان)، مصرف‌کنندگان: `lib/store.ts:181-186`، `modules/Checks.tsx:101`، `modules/DailyConsolidated.tsx:34`
6. **مراحل بازتولید:** تلاش برای تست واحد «seedData باید سند افتتاحیه ۴ روز قبل امروز بسازد» → نتیجه وابسته به ساعت اجراست و در مرز شبانه‌روز flaky می‌شود.
7. **شواهد:** کد `lib/store.ts:181-186` — `const { jy, jm, jd } = todayJ(); const d1 = fmtJ(jy, jm, Math.max(1, jd - 4));` (نقل واقعی)؛ **آزمایش‌نشده اجرایی** (تحلیل ایستا).
8. **اثر:** عملیاتی — تست‌های flaky یا غیرممکن در مرز تاریخ؛ هزینه نگهداشت تست.
9. **شدت و اولویت:** متوسط — اولویت ۲.
10. **راهکار پیشنهادی:** پارامتر اختیاری `now?: JDate` در `seedData` و در توابع تولید سند خودکار ماژول‌ها؛ پیش‌فرض `todayJ()` (رفتار فعلی حفظ می‌شود)؛ در تست، مقدار ثابت تزریق شود.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/store.ts — تزریق زمان بدون شکستن API (پارامتر اختیاری)
import { todayJ, fmtJ, type JDate } from './jalali';
export function seedData(now?: JDate): Data {
  const { jy, jm, jd } = now ?? todayJ();
  const d1 = fmtJ(jy, jm, Math.max(1, jd - 4));
  /* ...بقیه عیناً... */
}
// tests/seed.test.ts:
// const fixed = { jy: 1405, jm: 9, jd: 26 };
// const d = seedData(fixed);
// expect(d.sanads[0].date).toBe('1405/09/22'); // قطعی، بدون وابستگی به ساعت سیستم
```

12. **تست تأیید اصلاح:** `npm test` → تست seed با تاریخ ثابت همیشه سبز (حتی در مرز نیمه‌شب اجرا)؛ رگرسیون UI بدون تغییر رفتار (پارامتر اختیاری است).

### T-R07-03

1. **شناسه:** T-R07-03
2. **نام کارشناس:** مهندس تست خودکار
3. **حوزه تخصصی:** اتوماسیون E2E روی Electron
4. **شرح دقیق:** چرخه E2E فعلی کاملاً دستی است: طبق PROGRESS.md نسخه ۵.۹، سناریوی یکپارچگی از کلون تازه با اجرای واقعی Electron و CDP اجرا و با اسکرین‌شات (`docs/shots/v5.9.0-final-review-audit.png`) مستند می‌شود. این دقیقاً همان فرایندی است که Playwright-Electron (منبع الف-۲) به «تست قابل تکرار در CI» تبدیل می‌کند: `_electron.launch({ args: ['electron/main.cjs'] })` پس از `next build`، سپس تعامل با DOM پنجره اول و خواندن متغیرهای store از طریق `evaluate`. چون داده‌ها در localStorage کلید مشخصی‌اند (`tarazman-er-v1` — `lib/store.ts:555`)، سناریوی «از صفر» با پیش‌بارگذاری یا پاک‌سازی کلید قطعی می‌شود.
5. **محل وقوع:** `electron/main.cjs:37` (entry URL)، `lib/store.ts:555` (کلید persist — قابل reset در تست)، PROGRESS.md نسخه ۵.۹ (چرخه دستی موجود)
6. **مراحل بازتولید:** وضعیت فعلی: تکرار سناریوی PROGRESS ۵.۸/۵.۹ فقط با دست (~۱۰+ قدم UI در هر اجرا)؛ محدود به حافظه و انگیزه اجراکننده.
7. **شواهد:** مستند Playwright-Electron (الف-۲)؛ مستند اجرای دستی PROGRESS.md (استناد درون‌مخزن طبق دستورالعمل — build در ممیزی اجرا نشد، پس اسکریپت E2E **آزمایش‌نشده** و صرفاً نقشه اجرا است).
8. **اثر:** عملیاتی — گران‌ترین بخش QA فعلی اتوماتیک نمی‌شود؛ ریسک خطای انسانی در رگرسیون ریلیز.
9. **شدت و اولویت:** پیشنهاد توسعه — اولویت ۳ (پس از T-R07-01).
10. **راهکار پیشنهادی:** اسکلت Playwright-Electron با دو سناریوی طلایی: (۱) «روز کاری کامل» برگرفته از PROGRESS ۵.۸ (۷ نوع سند → تجمیع ۶۸,۱۵۴,۰۰۰)؛ (۲) «بازرسی یکپارچگی صفر». هندل `dialog` برای confirmهای بومی.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// tests/e2e/app.e2e.spec.ts — اسکلت سازگار با main.cjs فعلی
import { test, expect, _electron, ElectronApplication, Page } from '@playwright/test';
import path from 'node:path';

let app: ElectronApplication; let page: Page;
test.beforeAll(async () => {
  app = await _electron.launch({ args: [path.join(__dirname, '../../electron/main.cjs')] });
  page = await app.firstWindow();
  await page.evaluate(() => localStorage.removeItem('tarazman-er-v1')); // seed تمیز مثل اجرای PROGRESS ۵.۹
  await page.reload();
});
test.afterAll(async () => { await app.close(); });

test('سناریوی طلایی: تجمیع روز باید متوازن باشد', async () => {
  await page.getByRole('button', { name: 'سند تجمیعی روزانه' }).click();
  await expect(page.getByText('جمع کل روز')).toContainText('۶۸,۱۵۴,۰۰۰'); // عدد مرجع PROGRESS.md ۵.۸
});
// playwright.config.ts: testDir 'tests/e2e' + webServer: دستور next build قبل از اجرا (خروجی out/)
```

12. **تست تأیید اصلاح:** اجرای `npx playwright test tests/e2e` پس از `next build` → دو سناریوی طلایی سبز در runner ویندوز CI؛ خروجی مقایسه شود با شواهد دستی PROGRESS.md (کنسول صفر، تجمیع متوازن).

## جمع‌بندی نقش

تصمیم معماری «منطق مالی خالص در rules.ts» بهترین دارایی تست‌پذیری این پروژه است — افزودن تست واحد به آن فقط نیاز به ۱۰ خط پیکربندی vitest دارد (T-R07-01). تنها موانع واقعی، وابستگی‌های زمان‌مبنای پراکنده‌اند که با یک پارامتر اختیاری قابل تزریق می‌شوند (T-R07-02). برای E2E، فاصله امروز تا اتوماسیون فقط «اسکریپت‌سازی چرخه دستی موجود» است: همان سناریوهای اعدادی که PROGRESS.md ثبت کرده، مستقیماً به assertionهای Playwright-Electron ترجمه می‌شوند (T-R07-03). ترتیب اجرا پیشنهادی: vitest (هفته ۱) → تزریق زمان (هم‌زمان) → اسکلت E2E (پس از پایدار شدن CI نقش ۵).
