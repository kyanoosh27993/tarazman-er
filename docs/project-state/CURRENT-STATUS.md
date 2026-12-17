# وضعیت فعلی پروژه (CURRENT-STATUS)

> **تاریخ:** ۱۴۰۵/۰۹/۲۶ — **نسخه کد:** 6.3.0 — **قانون:** این فایل پس از هر موج/نشست به‌روز می‌شود؛ هر ادامه‌ی کار اول آن را می‌خواند.

## آخرین رویداد

**موج ۳ نقشه راه ممیزی — فرم‌ها/جداول/RTL/چاپ (v6.3.0) اجرا و راستی‌آزمایی شد.** خروجی‌ها در همین کامیت/تگ:
- گزارش رسمی ۱۷ بندی: `docs/reports/WAVE-3-REPORT.md`
- DEC-16: Select خودکار جستجوگر (>۱۲ گزینه + اجباری فاکتور با keywords) + DateRangeInput با میان‌برها + خطای درجای + Escape/ARIA
- DEC-17: چاپ bidi-isolate + واحد پول کاربر (amountForCurrency) + A4 افقی پویا
- DEC-32: ۵ ماژول Verifiers/Currencies/Reminders/Treasury/Moadian به DataList
- vitest: ۸۶/۸۶ · هارنس موج ۱: ۲۳/۲۳ · tsc/build سبز

## وضعیت موج‌ها (واژگان مخزن)

| موج | وضعیت | شاهد |
|---|---|---|
| ممیزی + شورا + نقشه راه (موج ۰) | Implemented | docs/audit + council + roadmap |
| موج ۱ — رفع بحرانی‌ها (v6.1.0) | Implemented | docs/reports/WAVE-1-REPORT.md |
| موج ۲ — زیرساخت (v6.2.0) | Implemented | docs/reports/WAVE-2-REPORT.md |
| موج ۳ — فرم‌ها/RTL/چاپ (v6.3.0) | **Implemented** | docs/reports/WAVE-3-REPORT.md |
| موج ۴ — حسابداری و مالی (v6.4.0) | Not Started | docs/roadmap/wave-04.md |
| موج ۵..۹ | Not Started | docs/roadmap/wave-0X.md |

## شواهد پایه

- `npx tsc --noEmit` → exit 0 · `next build` → موفق · `npx vitest run` → 86/86 · `node scripts/regression-wave1.mjs` → PASS=۲۳ FAIL=۰
- CI سه‌گامی روی push سبز (workflow v6.2.0 — بدون تغییر)
- persist نسخه ۷ + dataStamp + پشتیبان خودکار ۲۴ ساعته (موج ۲) — بدون تغییر در موج ۳

## نقطه دقیق ادامه

**شروع موج ۴ (v6.4.0)** طبق `docs/roadmap/wave-04.md` — audit trail کامل (DEC-18)، COGS میانگین متحرک (DEC-19)، POS (DEC-20)، صورت‌های مالی استاندارد ترازنامه/سود و زیان جامع (DEC-21).
