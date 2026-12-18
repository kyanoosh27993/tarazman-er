# GUI-TEST-REPORT — v7.2.0 (ماتریس تست ۴۰ ماژول — صادقانه)

## ۱. روش پوشش در این چرخه (شفاف)

| لایه | ابزار | وضعیت |
|---|---|---|
| بوت واقعی اپ + رندر renderer + پل preload + IPC | smoke ویندوز (release.yml) — اجرا شده: ۱۷/۱۷ PASS | ✅ TESTED |
| استایل/تم/CSP قبل و بعد از Hydration (probe setAttribute + getComputedStyle + SSR style) | همان smoke (STYLE_ATTR_APPLIED, SSR_STYLE_PRESENT, CSP_STYLE_DIRECTIVE) | ✅ TESTED |
| منطق ثبت/ویرایش/اعتبارسنجی/محاسبات مالی همهٔ حوزه‌ها | vitest ۱۷۷ تست (سند ناتراز، خرید/فروش/برگشت، خزانه، چک، حقوق/بیمه/مالیات، انبار دائمی/انتقال/تبدیل/ضایعات، گزارش‌ها، نرخ VAT، سال مالی) | ✅ TESTED (منطق) |
| تعامل گرافیکی دستی هر ۴۰ ماژول (کلیک/چاپ/رزولوشن) | Playwright-Electron نصب نیست؛ اجرا نشد | 🔵 NOT TESTED (دستی) — مؤجل D-03 |

قانون صادقانه: «منطق درست» ≠ «UI دستی آزموده». موارد NOT TESTED در جدول پایین علامت خورده‌اند.

## ۲. سناریوهای عمومی طراحی‌شده (برای هر ۴۰ ماژول — چک‌لیست اجرای دستی بعدی)

بازکردن فرم (MDI/Single) — بستن — ثبت — ویرایش — حذف — جستجو — مرتب‌سازی — فیلتر — اعتبارسنجی ورودی — چاپ/ذخیرهٔ PDF — ذخیره — بارگذاری مجدد (F5/بازکردن دوباره) — کنترل دسترسی نقش‌ها — خطاهای ورودی — نمایش پیام (toast) — تغییر تم (۵ تم + اکسنت + بلور/تیرگی) — تغییر رزولوشن (min 1024×640).

## ۳. ماتریس ماژول‌ها (پوشش خودکار فعلی)

| ماژول | سناریوهای مالی خاص | پوشش خودکار منطق | تعامل دستی |
|---|---|---|---|
| dashboard | نمایش خلاصه | بوت واقعی + RENDERER_CONTENT | 🔵 |
| sanad | ثبت سند ناتراز باید رد شود | ✅ financial-v71 (throw بدون عوارض جانبی) | 🔵 |
| financials (خرید/فروش/برگشت/دریافت/پرداخت) | چرخه کامل خرید تا فروش، VAT، بهای تمام‌شده | ✅ financial-v71 + rules | 🔵 |
| treasury (دریافت/پرداخت) | تخصیص فاکتور، POS، ارز | ✅ rules/financial | 🔵 |
| checks / checkbooks | وضعیت چک، سند خودکار چک | ✅ rules | 🔵 |
| guarantees | انتظامی تضمین (حساب ۸۱۰۱+) | ✅ rules | 🔵 |
| payroll / hr | معافیت حقوق، بیمه ۷/۲۰/۳، حضور | ✅ rules (RATES_1405) | 🔵 |
| items / itemGroups | کدینگ سه‌سطحی، مهاجرت کد | ✅ store fillMissing تست ضمنی | 🔵 |
| warehouses (رسید/حواله/انتقال/تبدیل/ضایعات/کارانه) | موجودی، میانگین موزون | ✅ financial-v71 one-pass (هم‌ارزی دقیق) | 🔵 |
| inventory (invcount) | شمارش | ✅ rules | 🔵 |
| production | مواد/محصول/سربار | ✅ rules (recipe) | 🔵 |
| partners | طرف‌حساب‌ها، aging | ✅ rules (agingRows) | 🔵 |
| invoice / proforma / printinvoice | چاپ سربرگ رسمی، ماده ۹۶ | ✅ rules + pdf قفل v7.1.0 | 🔵 |
| ledger / reports / dailyconsol | تراز تا ۱۰۰k رکورد | ✅ PERF benchmark + balanceUntil | 🔵 |
| yearend | اختتام سال | ✅ rules | 🔵 |
| tax / moadian | صورتحساب رسمی — اتصال واقعی ⛔ کلید صاحب برنامه | ✅ قالب/اعتبارسنجی محلی | 🔵 + ⛔ |
| bankrecon / petty / floatrep / currencies / smart | منطق مربوطه | ✅ rules | 🔵 |
| users / usersroles / verifiers | رمز، نقش، آخرین مدیر | ✅ rules + A-08/A-09 + B-02 | 🔵 |
| settings | پشتیبان/بازیابی/وضعیت رمزنگاری | ✅ کامل v7.2.0 (تست + smoke) | 🔵 (جز بازیابی که smoke پشتش است) |
| auditlog / reminders / sms / woo | ثبت رخداد، وب‌سرویس ⛔ کلید | ✅ rules/B-02 | 🔵 + ⛔ |
| accreview / comingsoon | بازبینی/به‌زودی | بوت واقعی | 🔵 |

## ۴. وضعیت CSP/ظاهر (P1-05) — نتایج واقعی

- probe setAttribute style → computedWidth=77px (استایل اعمال می‌شود — رگرسیون دائمی در smoke)
- عنصر با style attribute در DOM زنده (خروجی SSR) موجود و اعمال‌شده
- دستورالعمل `style-src 'self' 'unsafe-inline'` درست؛ `unsafe-eval` غایب؛ script-src hash-based
- تم تاریک/روشن/سفارشی: مبنای تم‌ها کلاس‌های globals.css + متغیرهای CSS است (بدون مسدودسازی)؛ تغییر تم runtime با CSSOM (allowed)
- فونت فارسی vazirmatn: فایل CSS خارجی self + font-src self/data — OK
- چاپ: پنجرهٔ مخفی printToPDF (قفل v7.1.0 حفظ شده) — تست چاپ فیزیکی 🔵 دستی

## ۵. نتیجه
اتوماسیون این چرخه: ۱۷ گام smoke واقعی + ۱۷۷ تست واحد + ۲۳ regression — همه سبز.
تعامل دستی گرافیکی هر ماژول: NOT TESTED — طبق قانون مأموریت صادقانه اعلام و در D-03 مؤجل ثبت شد.
