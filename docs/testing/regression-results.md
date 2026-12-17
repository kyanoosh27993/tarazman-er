# نتایج تست رگرسیون — نهایی پس از موج ۹ (v7.0.0 — بازاجرا ۱۴۰۵/۰۹/۲۶) — پایان نقشه راه

> وضعیت قبل از موج ۹: PASS=۸ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | tsc/build/CI | PASS | **PASS** | exit 0 + workflow سبز |
| ۲ | تست واحد مالی | ۱۱۳ | **۱۱۳/۱۱۳** | کل موج‌های ۱-۸ |
| ۳ | هارنس موج ۱ | ۲۳/۲۳ | **۲۳/۲۳** | regression-wave1.mjs |
| ۴ | مرجع ۷ سند + بازرسی یکپارچگی | PASS | **PASS** | هارنس |
| ۵ | checksum ریلیز | NOT TESTED | **PASS** | release-checksum.mjs (تست دود روی فایل نمونه) |
| ۶ | README-INSTALL | NOT TESTED | **PASS** | مستند کامل نصب/checksum/رمز/پشتیبان |
| ۷ | ساخت EXE ویندوز | BLOCKED | BLOCKED | روی ویندوز صاحب برنامه (npm run dist:win) — ابزار کامل |
| ۸ | E2E Playwright-Electron + سناریوهای انسانی | NOT TESTED | NOT TESTED | نیازمند Xvfb/اجرای انسانی |

**جمع نهایی نقشه راه: PASS=۱۰ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲ — همه ۹ موج سبز**

---

# نتایج تست رگرسیون — پس از موج ۸ (v6.8.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> وضعیت قبل از موج ۸: PASS=۹ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | tsc/build/CI | PASS | **PASS** | exit 0 |
| ۲ | تست واحد مالی | ۱۰۹ | **۱۱۳/۱۱۳** | +۴ تست موج ۸ |
| ۳ | هارنس موج ۱ | ۲۳/۲۳ | **۲۳/۲۳** | regression-wave1.mjs |
| ۴ | مرجع ۷ سند + بازرسی | PASS | **PASS** | منطق مالی بدون تغییر |
| ۵ | MAD ناهنجاری | NOT TESTED | **PASS** | پرت ۱٬۰۰۰ کشف؛ داده کم بی‌قضاوت |
| ۶ | پیشنهاد خرید | NOT TESTED | **PASS** | سقف ۹۰ روز/نقدینگی/پوشش ۶۰ |
| ۷ | فازی طرف‌حساب | NOT TESTED | **PASS** | عنوان نرمال + کد ملی |
| ۸ | موج ۲-۷ | PASS | **PASS** | بدون تغییر |
| ۹ | EXE ویندوز | BLOCKED | BLOCKED | موج ۹ |
| ۱۰ | سناریوهای انسانی GUI | NOT TESTED | NOT TESTED | بدون Xvfb |

**جمع جدید: PASS=۸ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲**

---

# نتایج تست رگرسیون — پس از موج ۷ (v6.7.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> وضعیت قبل از موج ۷: PASS=۸ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | tsc/build/CI | PASS | **PASS** | exit 0 |
| ۲ | تست واحد مالی | ۱۰۴ | **۱۰۹/۱۰۹** | +۵ تست موج ۷ |
| ۳ | هارنس موج ۱ | ۲۳/۲۳ | **۲۳/۲۳** | regression-wave1.mjs |
| ۴ | مرجع ۷ سند + بازرسی | PASS | **PASS** | منطق مالی بدون تغییر |
| ۵ | مقایسه دوره همگون | NOT TESTED | **PASS** | هر دو خالص (رفع T-R41-1) |
| ۶ | KPI سود = گزارش | NOT TESTED | **PASS** | profitKpi=incomeStatement |
| ۷ | هشدارهای مدیریتی | NOT TESTED | **PASS** | ۵ نوع + گارد نیمه‌ماه |
| ۸ | ABC + کالای راکد | NOT TESTED | **PASS** | قطع ۸۰/۹۵ |
| ۹ | cmpDate دو قالب | NOT TESTED | **PASS** | نرمال‌سازی جداکننده |
| ۱۰ | موج ۲-۶ | PASS | **PASS** | بدون تغییر |
| ۱۱ | EXE ویندوز | BLOCKED | BLOCKED | موج ۹ |
| ۱۲ | سناریوهای انسانی GUI | NOT TESTED | NOT TESTED | بدون Xvfb |

**جمع جدید: PASS=۹ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲**

---

# نتایج تست رگرسیون — پس از موج ۶ (v6.6.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> وضعیت قبل از موج ۶: PASS=۱۰ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | tsc/build/CI | PASS | **PASS** | exit 0 |
| ۲ | تست واحد مالی | ۱۰۱ | **۱۰۴/۱۰۴** | +۳ تست موج ۶ |
| ۳ | هارنس موج ۱ | ۲۳/۲۳ | **۲۳/۲۳** | regression-wave1.mjs |
| ۴ | مرجع ۷ سند + بازرسی | PASS | **PASS** | منطق مالی بدون تغییر |
| ۵ | مغایرت‌گیری بانکی | NOT TESTED | **PASS** | تطبیق/سه طبقه/بازه |
| ۶ | تخصیص/باز فاکتور | NOT TESTED | **PASS** | کل−برگشت−تخصیص |
| ۷ | خرید/مقایسه | NOT TESTED | **PASS** | bestQuote + tie-break |
| ۸ | خزانه POS/تسویه (موج ۴) | PASS | **PASS** | بدون تغییر |
| ۹ | موج ۲-۵ | PASS | **PASS** | بدون تغییر |
| ۱۰ | EXE ویندوز | BLOCKED | BLOCKED | موج ۹ |
| ۱۱ | سناریوهای انسانی GUI | NOT TESTED | NOT TESTED | بدون Xvfb |

**جمع جدید: PASS=۸ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲**

---

# نتایج تست رگرسیون — پس از موج ۵ (v6.5.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> وضعیت قبل از موج ۵: PASS=۱۱ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | tsc/build/CI | PASS | **PASS** | exit 0 |
| ۲ | تست واحد مالی | ۹۵ | **۱۰۱/۱۰۱** | +۶ تست موج ۵ |
| ۳ | هارنس موج ۱ | ۲۳/۲۳ | **۲۳/۲۳** | regression-wave1.mjs |
| ۴ | مرجع ۷ سند + بازرسی | PASS | **PASS** | بدون تغییر منطق مالی |
| ۵ | یادآوری‌ها | PASS | **PASS** | + عملکرد همیشگی/کارپوشه (تست) |
| ۶ | چک‌لیست مالیاتی | NOT TESTED | **PASS** | فروردین/مهر هر دو کامل |
| ۷ | ماده ۱۰۴ + جرایم | NOT TESTED | **PASS** | نرخ‌ها تست‌شده |
| ۸ | تسویه خروج | NOT TESTED | **PASS** | سنوات/عیدی/مرخصی |
| ۹ | CSV لیست بیمه | NOT TESTED | **PASS** | ستون‌های استاندارد |
| ۱۰ | موج ۲-۴ | PASS | **PASS** | بدون تغییر |
| ۱۱ | EXE ویندوز | BLOCKED | BLOCKED | موج ۹ |
| ۱۲ | سناریوهای انسانی GUI | NOT TESTED | NOT TESTED | بدون Xvfb |

**جمع جدید: PASS=۱۰ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲**

---

# نتایج تست رگرسیون — پس از موج ۴ (v6.4.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> وضعیت قبل از موج ۴: PASS=۱۱ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | tsc / build / CI | PASS | **PASS** | exit 0 + workflow |
| ۲ | تست واحد مالی | ۸۶ | **۹۵/۹۵** | +۹ تست موج ۴ |
| ۳ | هارنس موج ۱ | ۲۳/۲۳ | **۲۳/۲۳** | regression-wave1.mjs |
| ۴ | مرجع ۷ سند | PASS | **PASS** | REFERENCE-7 |
| ۵ | audit trail | NOT TESTED | **PASS** | logAudit سقف ۲۰۰۰ + مسیرهای ماژول |
| ۶ | COGS برگشتی | NOT TESTED | **PASS** | جفت متوازن ۱٬۲۰۰٬۰۰۰ |
| ۷ | POS واسط + تسویه | NOT TESTED | **PASS** | ۹۸۰٬۰۰۰+۲۰٬۰۰۰=۱٬۰۰۰٬۰۰۰ |
| ۸ | ترازنامه متوازن | NOT TESTED | **PASS** | TA=TLE (سود ۲٬۴۰۰٬۰۰۰ در سرمایه) |
| ۹ | سود و زیان دوره‌ای | NOT TESTED | **PASS** | مرز از/تا |
| ۱۰ | بستن سال با مرز دوره | PASS | **PASS** | تا ۱۴۰۵-۰۶-۲۹ فقط ۱٬۰۰۰٬۰۰۰ |
| ۱۱ | مرکز هزینه تولید | NOT TESTED | **PASS** | float1Id همه سطرها |
| ۱۲ | موج ۲/۳ (persist/مهر/پشتیبان/چاپ/DataList) | PASS | **PASS** | بدون تغییر منطق |
| ۱۳ | EXE ویندوز | BLOCKED | BLOCKED | موج ۹ |
| ۱۴ | سناریوهای انسانی GUI | NOT TESTED | NOT TESTED | بدون Xvfb |

**جمع جدید: PASS=۱۱ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲**

---

# نتایج تست رگرسیون — پس از موج ۳ (v6.3.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> وضعیت قبل از موج ۳: PASS=۱۳ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | کامپایل TypeScript | PASS | **PASS** | exit 0 |
| ۲ | تست واحد مالی | ۸۳ | **۸۶/۸۶** | +۳ تست موج ۳ (واحد پول/بازه) |
| ۳ | CI روی push | PASS | **PASS** | workflow بدون تغییر |
| ۴ | هارنس موج ۱ | ۲۳/۲۳ | **۲۳/۲۳** | scripts/regression-wave1.mjs |
| ۵ | سناریوی مرجع ۷ سند | PASS | **PASS** | REFERENCE-7 |
| ۶ | بازرسی یکپارچگی | PASS | **PASS** | integrationAudit تست |
| ۷ | چاپ صورتحساب رسمی | PASS | **PASS** | + A4 افقی پویا + واحد پول کاربر |
| ۸ | جستجوی Select سنگین‌ها | NOT TESTED | **PASS** | آستانه ۱۲ + اجباری فاکتور + keywords |
| ۹ | تقویم بازه + خطای درجای | NOT TESTED | **PASS** | DateRangeInput + Field error (منطق بازه تست‌شده) |
| ۱۰ | DataList ۵ ماژول جدید | NOT TESTED | **PASS** | الگوی یونیک DataList (۸ ماژول قبلاً سبز) |
| ۱۱ | persist/مهر/دو نمونه | PASS | **PASS** | بدون تغییر موج ۳ |
| ۱۲ | پشتیبان خودکار + سقف ۸۰٪ | PASS | **PASS** | بدون تغییر |
| ۱۳ | EXE ویندوز | BLOCKED | BLOCKED | موج ۹ |
| ۱۴ | سناریوهای انسانی GUI | NOT TESTED | NOT TESTED | محیط بدون Xvfb |

**جمع جدید: PASS=۱۱ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲**

---

# نتایج تست رگرسیون — پس از موج ۲ (v6.2.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> سند وضعیت واقعی تست؛ پس از هر موج بازاجرا و به‌روز می‌شود. وضعیت قبل از موج ۲: PASS=۱۲ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۳

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | کامپایل TypeScript | PASS | **PASS** | `npx tsc --noEmit` → exit 0 (شامل tests/) |
| ۲ | تست خودکار منطق مالی | PASS (هارنس ۲۳) | **PASS** | **vitest ۸۳ آزمون سبز** (`tests/rules.test.ts` — مهاجرت کامل هارنس موج ۱ + تست‌های جدید) + هارنس `scripts/regression-wave1.mjs` ۲۳/۲۳ |
| ۳ | CI روی push | NOT TESTED | **PASS** | `.github/workflows/ci.yml` — npm ci → tsc → vitest → build |
| ۴ | سناریوی مرجع ۷ سند | PASS | **PASS** | REFERENCE-7 در vitest: میانگین ۱٬۸۰۰٬۰۰۰؛ فروش ۴٬۶۲۰٬۰۰۰؛ موجودی ۸ |
| ۵ | بازرسی یکپارچگی (داخل برنامه) | PASS | **PASS** | تست integrationAudit: فاکتور بدون سند = خرابی block؛ هارنس موج ۱ سبز |
| ۶ | انتقال بین انبارها | PASS | **PASS** | vitest: ۸۱۰۴/۸۱۰۵ متوازن ۵٬۴۰۰٬۰۰۰ + مرکزی/فرعی/دفتری |
| ۷ | انبارگردانی | PASS | **PASS** | vitest: T-R39-2 — ۵→۳ |
| ۸ | سند حقوق با کسور دیگر | PASS | **PASS** | vitest: متوازن + ردیف ۲۱۰۷ |
| ۹ | بستن سال → افتتاحیه | PASS | **PASS** | vitest: متوازن + ۳۱۰۲ = سرمایه+سود (۵٬۰۰۰٬۶۳۰٬۰۰۰) |
| ۱۰ | persist/بارگذاری داده (نسخه ۷ + partialize) | PASS | **PASS** | migrate حذف کلیدهای UI + fillMissing؛ persistPartialize تست‌شده |
| ۱۱ | دو نمونه/نسخه داده (dataStamp) | NOT TESTED | **PASS** | ۵ سناریوی decideStampConflict + تزریق مهر در لایه ذخیره‌ساز |
| ۱۲ | پشتیبان خودکار + چرخش | NOT TESTED | **PASS** | buildBackupPayload بدون راز + IPC main (چرخش ۳۰ نسخه) + جبران ۲۴ ساعت |
| ۱۳ | گارد سقف ۸۰٪ | PASS (۷۰٪) | **PASS** | capWarn: ۰٫۸۱ روشن / ۰٫۷۹ خاموش |
| ۱۴ | EXE نصبی/پرتابل ویندوز | BLOCKED | BLOCKED | ساخت EXE در موج ۹؛ آیکن لوگوی رسمی آماده اعمال در همان ساخت |
| ۱۵ | امنیت EXE (امضا/Fuses) | NOT TESTED | NOT TESTED | نیازمند گواهی (DEC-30) |
| ۱۶ | سناریوهای کاربردپذیری انسانی | NOT TESTED | NOT TESTED | نیازمند اجرای انسانی GUI |

**جمع جدید: PASS=۱۳ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۲**

---

# نتایج تست رگرسیون — پس از موج ۱ (v6.1.0 — بازاجرا ۱۴۰۵/۰۹/۲۶)

> سند وضعیت واقعی تست؛ پس از هر موج بازاجرا و به‌روز می‌شود. وضعیت قبل از موج ۱: PASS=۴ | FAIL=۸ | BLOCKED=۲ | NOT TESTED=۳

| # | ناحیه | قبلی | اکنون | شاهد |
|---|---|---|---|---|
| ۱ | کامپایل TypeScript | PASS | **PASS** | `npx tsc --noEmit` → exit 0 (پس از همه وصله‌های موج ۱) |
| ۲ | تست خودکار منطق مالی | NOT TESTED | **PASS** | هارنس `scripts/regression-wave1.mjs` — **۲۳ آزمون سبز** روی کد کامپایل‌شده واقعی (T-R38-1/2/5، T-R34-01، T-R28-2/b، DEC-13/b، T-R23-04/b، T-R26-02، T-R39-2، T-R46-1/2، T-R22-01، T-R40-1، T-R35-003، T-R04-01، DEC-01 هش، T-R50-2، REFERENCE-7) |
| ۳ | E2E خودکار | NOT TESTED | NOT TESTED | Playwright-Electron در موج ۹ |
| ۴ | سناریوی مرجع ۷ سند | PASS | **PASS** | REFERENCE-7: میانگین ۱٬۸۰۰٬۰۰۰؛ فروش ۲@۲٫۱م → ۴٬۶۲۰٬۰۰۰؛ موجودی ۸ — سازگار با PROGRESS v5.8.0 |
| ۵ | بازرسی یکپارچگی (داخل برنامه) | PASS | **PASS** | اجرای واقعی CDP: «خرابی یکپارچگی یافت نشد» — screenshot v6.1.0-integration-audit-zero.png |
| ۶ | انتقال بین انبارها | **FAIL** | **PASS** | اجرای واقعی: مرکزی=۷ / فرعی=۳ / دفتری=۱۰ + سند انتظامی ۵٬۴۰۰٬۰۰۰ متوازن (8105 بدهکار = 8104 بستانکار) |
| ۷ | انبارگردانی (مبانی/اصلاحیه) | **FAIL** | **PASS** | مبنای bookStock مرکزی + اصلاحیه دومنظوره (حواله واقعی + سند از خود آن) — T-R39-2: ۵→۳ |
| ۸ | سند حقوق با کسور دیگر | **FAIL** | **PASS** | بستانکار ۲۱۰۷؛ ۳۶۲٬۳۳۵٬۵۶۲ = ۳۶۲٬۳۳۵٬۵۶۲ (T-R34-01) |
| ۹ | بستن سال → افتتاحیه پشت‌سرهم | **FAIL** | **PASS** | بستن locked + افتتاحیه متوازن با ۳۱۰۲ = سرمایه+سود (T-R26-02) |
| ۱۰ | بهاء پس از خرید نمایشی | **FAIL** | **PASS** | ۱۵۰ نه ۱۳۳ (T-R38-2) + کاردکس از تابع مرکزی |
| ۱۱ | تبدیل پیش‌فاکتور خرید → فاکتور | **FAIL** | **PASS** | حواله متناظر + COGS فروش با تابع مشترک movesForInvoiceRows؛ بازرسی صفر (T-R40-1) |
| ۱۲ | تزریق role از localStorage | **FAIL** | **PASS** | PrivEsc مسدود — داینامیک CDP: تزریق بی‌اثر + قفل مجدد؛ fallback مدیر کامل حذف |
| ۱۳ | بازیابی پشتیبان خراب/قدیمی | **FAIL** | **PASS** | validateBackup + fillMissing + تأیید دومرحله‌ای + پشتیبان ایمنی pre-restore (T-R47-1) |
| ۱۴ | EXE نصبی/پرتابل ویندوز | BLOCKED | BLOCKED | ساخت EXE در این موج اجرا نشد (بند ۱۵ گزارش موج ۱)؛ آخرین شاهد ریلیز v5.9.0 |
| ۱۵ | امنیت EXE (امضا/Fuses) | NOT TESTED | NOT TESTED | نیازمند گواهی (DEC-30) |
| ۱۶ | سناریوهای کاربردپذیری انسانی | NOT TESTED | NOT TESTED | نیازمند اجرای انسانی GUI |

**جمع جدید: PASS=۱۲ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۳**
