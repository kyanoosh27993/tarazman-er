# وضعیت فعلی پروژه (CURRENT-STATUS)

> **تاریخ:** ۱۴۰۵/۰۹/۲۹ — **نسخه کد:** 7.2.0 — مأموریت QA سنگین (شاخه main پس از ادغام‌ها) — **قانون:** این فایل پس از هر موج/نشست به‌روز می‌شود؛ هر ادامه‌ی کار اول آن را می‌خواند.

## آخرین رویداد

**مأموریت v7.5.0 — فازهای ۲ و ۳ کامل شد (۱۴۰۵/۱۰/۰۱ — شاخه audit/v7.5.0-commercial-readiness):** فاز ۲ — اعتبارسنجی محتوا به لایهٔ خالص منتقل + ۱۴ تست فایل‌سیستم واقعی + smoke لینوکس ۱۸/۱۸ + ارزیابی رسمی BUG-750-02. فاز ۳ — GAP-01 سال مالی (پنل + گارد مرکزی addSanadAuto + Restore) و GAP-02 لوگو (فرم + اعتبارسنجی + سربرگ چاپ) — vitest **۲۶۱/۲۶۱** · tsc/build/رگرسیون سبز · UI واقعی همه PASS شامل Restart دومنشست. گزارش‌ها: `docs/audit/v7.5.0/PHASE-02-BACKUP-SECURITY.md` و `PHASE-03-FEATURE-GAPS.md`. **نقطه دقیق ادامه: فاز ۴ — اندازه‌گیری عملکرد واقعی + تصمیم و اجرای SQLite (بند ۵ فرمان — بدون تأیید کارفرما).**

**مأموریت v7.5.0 — فاز ۱ کامل شد (۱۴۰۵/۱۰/۰۱ — شاخه audit/v7.5.0-commercial-readiness):** گارد ممنوعیت موجودی منفی در لایهٔ دامنه (رفع P0/QA-04) — `lib/stockPolicy.ts` + گاردهای مرکزی در rules.ts + سیم‌کشی همهٔ مسیرهای ثبت/حذف + کلید تنظیمات مدیر + Audit؛ vitest **۲۳۴/۲۳۴** · رگرسیون ۲۳/۲۳ · tsc/build سبز · تست UI واقعی ۸/۸ PASS از فرم‌ها در محیط ایزوله TARAZMAN-QA-7.5.0 (`scripts/qa/phase1-negstock.cjs`). مستندات: `docs/audit/v7.5.0/{INITIAL-BASELINE,PHASE-01-INVENTORY,BUG-REGISTER}.md`. **نقطه دقیق ادامه: فاز ۲ — سخت‌سازی امنیت Backup/Restore (چک‌لیست ۱۵گانه بخش ۳ فرمان) سپس فاز ۳ (GAP-01 سال مالی + GAP-02 لوگو).**

**رویداد محیط + قانون جدید ماندگاری شواهد QA — نشست ۱۴۰۵/۰۹/۲۹:** بازیافت sandbox پروفایل آزمون را به اسنپ‌شات ۲۰۲۶-۱۲-۱۸ ۰۹:۲۷ برگرداند و داده فازهای ۳-ب (پایان)/۴/۵ که فقط محلی حفظ شده بود مفقود شد؛ روایت آن‌ها در گیت‌هاب (کامیت‌های 808b59a، 97a106e، 85bf191، a3a3605) سالم است اما شواهد عینی (vault/state/log) هرگز پوش نشده بود. **آشتی‌دهی اجباری از UI اجرا شد:** حقیقت فعلی vault = ۶۷۹ طرف‌حساب (تأمین‌کننده ۴۹۹ — مفقود 0..9 · خریدار ۱۷۲ — مفقود 172..4999 · ۸ ردیف خارج از پلن perf-*/prof-*) · سند=۱ · فاکتور=۰ · گردش انبار=۰ · چک=۰. **قانون جدید دائم:** پس از هر دسته ثبت، چهار شاهد (`qa-state/vault-store.txt.gz`، `state.json`، `qa-evidence.log`، `missing-partners.json`) به مخزن پوش می‌شود و هیچ نشست بدون پوش موفق بسته نمی‌شود؛ ازسرگیری هر نشست = بازگردانی qa-state + آشتی‌دهی UI. بازسازی به ترتیب: ترمیم ۱۰ تأمین‌کننده + حذف ۸ ردیف خارج از پلن ← ادامه فاز ۳-ب (۴٬۸۲۸ خریدار) ← بازسازی فاز ۴ ← بازسازی فاز ۵ ← اجرای فاز ۶ (چک‌ها — اسکریپت آن هنوز نوشته نشده و باید طبق قواعد هارنس ساخته شود) ← فازهای ۷-۹. شرح کامل: `docs/audit/v7.2.0/QA-PROGRESS.md` §رویداد محیط.

**مأموریت QA v7.2.0 — آزمون سنگین عملیاتی (سابقه ۱۴۰۵/۰۹/۲۷-۰۹/۲۸):** دو اصلاح مأموریت کامل و در ویندوز/لینوکس واقعی اثبات شد: (۱) هاردنینگ S-01 گارد خواندن پشتیبان در برابر Symbolic Link/Junction/TOCTOU — ۱۷ سناریوی تست، smoke لینوکس ۱۸/۱۸، تست Junction در runner ویندوز (CI سبز) و smoke ویندوز با گیت `BACKUP_LINK_GUARD` (run 50252097441)؛ (۲) `POST-RELEASE-VERIFICATION.md` با SHAs/زمان‌ها/لینک‌های Actions/تطبیق سه‌گانه SHA-256 و تفکیک صادقانه پیش/پس از انتشار + Release Notes به‌روزرسانی شد. **آزمون سنگین با هارنس CDP فقط-DOM (بدون وابستگی) از فرم‌های واقعی در پروفایل ایزوله شروع شد:** فاز ۱ کامل (شرکت فرضی، نرخ مالیات، انبارهای W2/W3، Backup واقعی درون‌برنامه‌ای) · فاز ۲ کامل (۴ زیرگروه/۴ دسته + ۱۲ کالا با EAN-13 معتبر + ریسیپی BOM) · فاز ۳-الف کامل (**۵۰۹/۵۰۹ تأمین‌کننده**) · فاز ۳-ب در جریان (**۱۷۲/۵۰۰۰ خریدار**). **یافته‌های واقعی:** باگ QA-01 (خروجی JSON فایل نمی‌داد) کشف→رفع→بازآزمون شد؛ PERF-QA-01 (کندی خطی ثبت با داشبورد باز) مستند شد؛ GAP-01 (فرم ثبت سال مالی وجود ندارد) و GAP-02 (فیلد لوگوی شرکت) به‌عنوان شکاف قابلیت ثبت شدند. دفتر پیشرفت و راهنمای ازسرگیری: `docs/audit/v7.2.0/QA-PROGRESS.md`.

**مأموریت QA v7.2.0 — اصلاحات امنیتی/مستنداتی + شروع آزمون سنگین — شاخه audit/qa-v7.2.0-heavy-load (۱۴۰۵/۰۹/۲۷):** (۱) هاردنینگ S-01: خواندن پشتیبان در برابر Symbolic Link/Junction/Reparse Point و TOCTOU بسته شد — `assertSafeBackupPath`/`readSafeBackupFile` در guards.cjs وصل به handler واقعی `backup:read`؛ ۱۷ سناریوی تست جدید؛ smoke لینوکس **۱۸/۱۸ PASS** (گام جدید `BACKUP_LINK_GUARD`)؛ تست Junction ویندوزی در runner واقعی ویندوز (شغل جدید `unit-tests-windows` در ci.yml + گیت release.yml). (۲) `docs/audit/v7.2.0/POST-RELEASE-VERIFICATION.md` — شناسه‌های ثابت تگ/کامیت‌ها، زمان‌های دقیق تست‌ها، لینک‌های اجرای Actions، نتیجهٔ smoke ویندوز ۱۷/۱۷، وضعیت DPAPI، رندتریپ، تطبیق سه‌گانهٔ SHA-256 بسته‌ها، تفکیک صادقانهٔ PASS پیش/پس از انتشار و NOT TESTED/BLOCKED؛ پنج گزارش ممیزی هماهنگ شد (BUG-REGISTER ردیف S-01، TEST-EVIDENCE §۱۰، پیوست FINAL-AUDIT، یادداشت RELEASE-READINESS) و Release Notes خالیِ تگ v7.2.0 با خلاصه و لینک گزارش تکمیلی به‌روزرسانی شد (فقط متادیتا — تگ و تاریخچه دست‌نخورده). vitest **۱۹۲/۱۹۲** · هارنس ۲۳/۲۳ · tsc ۰ · build سبز.

**ممیزی نهایی v7.2.0 — شاخه audit/fix-v7.2.0 (۱۴۰۵/۰۹/۲۷):** شش ایراد واقعی یافت و با تست بسته شد: R-01 بازیابی پشتیبان DPAPI ناممکن بود → IPC امن `backup:read` + UI بازیابی مستقیم با پشتیبان ایمنی و آمار پیش از جایگزینی؛ R-02 گزارش موفقیت کاذب پشتیبان خودکار → await نتیجه + retry ۱۵دقیقه + خواندن status واقعی Main؛ R-03 ادعای نادرست v7.1.0 درباره CSP/style attribute (SSR بدون استایل می‌شد) → style-src 'unsafe-inline' با توجیه + probe دائمی؛ R-04 validateSender فریم درختی را رد نمی‌کرد → senderDecision خالص تست‌شده؛ R-05 ci.yml از v7.1.0 خراب بود (YAML نامعتبر — CI خاموش) → ترمیم؛ R-06 بازیابی بدون بررسی ارتباط‌ها/ID تکراری/نقش غیرمجاز و غیراتمیک → validateRestorePayload + restoreAll اتمیک. vitest **۱۷۷/۱۷۷** (۳۷ جدید) · هارنس ۲۳/۲۳ · tsc ۰ · build سبز · smoke Electron واقعی **۱۷/۱۷ PASS** · npm audit ۱۸→۱۵ (critical صفر با ارتقای آزمایش‌شده vitest 3→5). مستندات: `docs/audit/v7.2.0/` (FINAL-AUDIT/BUG-REGISTER/TEST-EVIDENCE/BACKUP-RESTORE/GUI-TEST/RELEASE-READINESS).

**ممیزی جامع v7.1.0 (فرمان ۲۲ مرحله‌ای) — شاخه audit/fix-v7.1.0:** مرور سورس‌محور ۱۰ شکاف P0 امنیتی + ۵ P1 یافت و همه با تست بازتولید بسته شد: path traversal پروتکل app://، openExternal بدون اعتبارسنجی، نبود CSP/will-navigate/اعتبارسنجی فرستنده IPC، پشتیبان خودکار plaintext، importJson ناامن (تسمه localStorage/merge)، تعویض کاربر بدون رمز، حذف آخرین مدیر؛ + بهینه‌سازی C-02 (توابع یک‌پاس موجودی/میانگین با اثبات هم‌ارزی)؛ + smoke-test واقعی Electron روی runner ویندوز در release.yml و attach خودکار assetها به Release تگ. شواهد: vitest **۱۴۰/۱۴۰** (۲۷ تست جدید) · هارنس ۲۳/۲۳ · tsc/build سبز · benchmark PERF-REPORT. مستندات ممیزی: `docs/audit/v7.1.0/` (BASELINE/BUG-REGISTER/FINAL-AUDIT/PERF). رویداد قبلی (موج ۹):

**موج ۹ (نهایی) — v7.0.0 اجرا شد؛ نقشه راه ممیزی ۹ موجی کامل شد و برنامه آماده ریلیز تجاری است.** خروجی‌ها: گزارش نهایی ۱۷ بندی `docs/reports/WAVE-9-REPORT.md` + `scripts/release-checksum.mjs` (DEC-30 checksum) + `README-INSTALL.md` — vitest **۱۱۳/۱۱۳** · هارنس ۲۳/۲۳ · tsc/build سبز · CI سبز. **گام صاحب برنامه هم اجرا شد — ۱۴۰۵/۰۹/۲۶:** ریلیز v7.0.0 منتشر شد؛ EXE نصبی NSIS + پرتابل با آیکن لوگوی رسمی روی runner واقعی ویندوز (workflow_dispatch ورک‌فلو `.github/workflows/release.yml`) ساخته و به همراه CHECKSUMS.txt (راستی‌آزمایی sha256) در GitHub Releases آپلود شد. از این پس هر پوش تگ نسخه، بسته‌ها را خودکار می‌سازد. خروجی‌ها: گزارش ۱۷ بندی `docs/reports/WAVE-8-REPORT.md` + ماژول Smart (MAD ناهنجاری قیمت خرید، پیشنهاد خرید قانون‌مند، فازی طرف‌حساب) — vitest **۱۱۳/۱۱۳** · هارنس ۲۳/۲۳ · tsc/build سبز. (رویدادهای قبلی: موج ۷ داشبورد/KPI/ABC، موج ۶ مغایرت‌گیری بانکی/خرید، موج ۵ مالیات/HR، موج ۴ audit/صورت‌های مالی.) خروجی‌ها: گزارش ۱۷ بندی `docs/reports/WAVE-7-REPORT.md` + KPI سود با منبع یگانه + پنل هشدار مدیریتی + سرمایه راکد + ABC + رفع بحرانی T-R41-1 (مبنای همگون) + رفع باگ ریشه‌ای cmpDate — vitest **۱۰۹/۱۰۹** · هارنس ۲۳/۲۳ · tsc/build سبز. (رویدادهای قبلی: موج ۶ مغایرت‌گیری بانکی/خرید، موج ۵ مالیات/HR، موج ۴ audit/صورت‌های مالی.) خروجی‌ها: گزارش ۱۷ بندی `docs/reports/WAVE-6-REPORT.md` + ماژول‌های BankRecon (رفع بحرانی T-R37-1)/Purchasing + تخصیص فاکتور در خزانه + bankReconcile/invoiceAllocationSummary/bestQuote — vitest **۱۰۴/۱۰۴** · هارنس ۲۳/۲۳ · tsc/build سبز. (رویدادهای قبلی: موج ۵ مالیات/HR، موج ۴ audit/صورت‌های مالی.) خروجی‌ها: گزارش ۱۷ بندی `docs/reports/WAVE-5-REPORT.md` + ماژول‌های TaxCenter/Hr + taxChecklist/art104Tax/taxPenalty/endOfServiceSettlement/insuranceListCsv + یادآور عملکرد همیشگی و کارپوشه — vitest **۱۰۱/۱۰۱** · هارنس ۲۳/۲۳ · tsc/build سبز. (رویداد قبلی: موج ۴ — audit trail/COGS برگشتی/POS/صورت‌های مالی.) خروجی‌ها در همین کامیت/تگ:
- گزارش رسمی ۱۷ بندی: `docs/reports/WAVE-4-REPORT.md`
- Audit Trail (DEC-18): `data.auditLog` + `store.audit` + پنجره `modules/AuditLog.tsx`
- COGS برگشتی (DEC-19): `sanadRowsCogsReturn` + POS واسط ۸۱۰۶ + تسویه با کارمزد ۵۲۰۷
- مرکز هزینه/سربار (DEC-20): `costCenterId` تولید + `overheadVariance`
- صورت‌های مالی (DEC-21): `modules/Financials.tsx` — ترازنامه متوازن مستقل از کدینگ + سود و زیان دوره‌ای + PDF؛ بستن سال با مرز دوره
- vitest: **۹۵/۹۵** · هارنس موج ۱: ۲۳/۲۳ · tsc/build سبز
- باگ کشف‌شده با تست و رفع‌شده: علامت هزینه در net ترازنامه

## وضعیت موج‌ها (واژگان مخزن)

| موج | وضعیت | شاهد |
|---|---|---|
| ممیزی + شورا + نقشه راه (موج ۰) | Implemented | docs/audit + council + roadmap |
| موج ۱ — رفع بحرانی‌ها (v6.1.0) | Implemented | docs/reports/WAVE-1-REPORT.md |
| موج ۲ — زیرساخت (v6.2.0) | Implemented | docs/reports/WAVE-2-REPORT.md |
| موج ۳ — فرم‌ها/RTL/چاپ (v6.3.0) | Implemented | docs/reports/WAVE-3-REPORT.md |
| موج ۴ — حسابداری و مالی (v6.4.0) | **Implemented** | docs/reports/WAVE-4-REPORT.md |
| موج ۵ — مالیات/حقوق/HR (v6.5.0) | **Implemented** | docs/reports/WAVE-5-REPORT.md |
| موج ۶ — خزانه/بانک/خرید (v6.6.0) | **Implemented** | docs/reports/WAVE-6-REPORT.md |
| موج ۷ — داشبورد مدیریتی (v6.7.0) | **Implemented** | docs/reports/WAVE-7-REPORT.md |
| موج ۸ — هوشمندسازی پایه (v6.8.0) | **Implemented** | docs/reports/WAVE-8-REPORT.md |
| موج ۹ — انتشار تجاری (v7.0.0) | **Implemented — پایان نقشه راه** | docs/reports/WAVE-9-REPORT.md |

## شواهد پایه

- `npx tsc --noEmit` → exit 0 · `next build` → موفق · `npx vitest run` → 95/95 · `node scripts/regression-wave1.mjs` → PASS=۲۳ FAIL=۰
- CI سه‌گامی روی push سبز
- persist نسخه ۷ + dataStamp + پشتیبان خودکار + auditLog (فیلد جدید با fillMissing سازگار)

## نقطه دقیق ادامه

**پس از ریلیز v7.0.0:** نگهداری با همان چرخه چهار آزمون + موارد نیازمند ورودی صاحب برنامه (گواهی امضا DEC-30، کلید مودیان DEC-31، مهاجرت ذخیره‌ساز DEC-29) و فازهای آینده ثبت‌شده در KNOWN-ISSUES. کاندیدای بعدی قابل اجرا با ابزار موجود: E2E Playwright-Electron با xvfb در CI (بند ۱۴ گزارش موج ۹).
