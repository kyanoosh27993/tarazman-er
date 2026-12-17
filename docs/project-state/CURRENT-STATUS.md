# وضعیت فعلی پروژه (CURRENT-STATUS)

> **تاریخ:** ۱۴۰۵/۰۹/۲۶ — **نسخه کد:** 6.5.0 — **قانون:** این فایل پس از هر موج/نشست به‌روز می‌شود؛ هر ادامه‌ی کار اول آن را می‌خواند.

## آخرین رویداد

**موج ۵ نقشه راه ممیزی — مالیات/حقوق/HR (v6.5.0) اجرا و راستی‌آزمایی شد.** خروجی‌ها: گزارش ۱۷ بندی `docs/reports/WAVE-5-REPORT.md` + ماژول‌های TaxCenter/Hr + taxChecklist/art104Tax/taxPenalty/endOfServiceSettlement/insuranceListCsv + یادآور عملکرد همیشگی و کارپوشه — vitest **۱۰۱/۱۰۱** · هارنس ۲۳/۲۳ · tsc/build سبز. (رویداد قبلی: موج ۴ — audit trail/COGS برگشتی/POS/صورت‌های مالی.) خروجی‌ها در همین کامیت/تگ:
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
| موج ۶..۹ | Not Started | docs/roadmap/wave-0X.md |

## شواهد پایه

- `npx tsc --noEmit` → exit 0 · `next build` → موفق · `npx vitest run` → 95/95 · `node scripts/regression-wave1.mjs` → PASS=۲۳ FAIL=۰
- CI سه‌گامی روی push سبز
- persist نسخه ۷ + dataStamp + پشتیبان خودکار + auditLog (فیلد جدید با fillMissing سازگار)

## نقطه دقیق ادامه

**شروع موج ۶ (v6.6.0)** طبق `docs/roadmap/wave-06.md` — مغایرت‌گیری بانکی (DEC-23 — T-R37-1)، چرخه خرید (DEC-24)، aging پرداختنی‌ها (DEC-25).
