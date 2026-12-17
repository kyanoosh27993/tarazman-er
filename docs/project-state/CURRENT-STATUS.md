# وضعیت فعلی پروژه (CURRENT-STATUS)

> **تاریخ:** ۱۴۰۵/۰۹/۲۶ — **نسخه کد:** 6.1.0 — **قانون:** این فایل پس از هر موج/نشست به‌روز می‌شود؛ هر ادامه‌ی کار اول آن را می‌خواند.

## آخرین رویداد

**موج ۱ نقشه راه ممیزی — رفع بحرانی‌ها (v6.1.0) اجرا و راستی‌آزمایی شد.** خروجی‌ها در همین کامیت/تگ:
- گزارش رسمی ۱۷ بندی: `docs/reports/WAVE-1-REPORT.md`
- هارنس رگرسیون ۲۳ آزمونی سبز: `scripts/regression-wave1.mjs`
- اجرای واقعی Electron/CDP با اعداد دقیق: `docs/shots/v6.1.0-*.png`
- رگرسیون: **PASS=۱۲ | FAIL=۰ | BLOCKED=۱ | NOT TESTED=۳** (قبل: PASS=۴/FAIL=۸) — `docs/testing/regression-results.md`
- دفتر یافته‌ها (بسته/نیمه‌بسته): `docs/audit/findings-register.md` بخش «وضعیت اجرا پس از موج ۱»

## وضعیت موج‌ها (واژگان مخزن)

| موج | وضعیت | شاهد |
|---|---|---|
| ممیزی ۵۰ کارشناس + شورا + نقشه راه (موج ۰) | Implemented | `docs/audit/` + `docs/council/` + `docs/roadmap/` |
| موج ۱ — رفع بحرانی‌ها (v6.1.0) | **Implemented** | `docs/reports/WAVE-1-REPORT.md` |
| موج ۲ — زیرساخت (v6.2.0): vitest+CI+persist+پشتیبان خودکار+LICENSE | Not Started | docs/roadmap/wave-02.md |
| موج ۳..۹ | Not Started | docs/roadmap/wave-0X.md |

## شواهد پایه

- `npx tsc --noEmit` → exit 0 · `next build` → موفق.
- هارنس: `node scripts/regression-wave1.mjs` → PASS=۲۳ FAIL=۰.
- اجرای واقعی: قفل/رمز/vault/تزریق مسدود/انتقال ۷-۳-۱۰/سند ۸۱۰۴-۸۱۰۵ متوازن/بازرسی صفر/کنسول صفر.
- استنادهای قانونی ۱۴۰۵ (مزد/سنوات/مسکن/بن/پله‌ها) در کامنت `lib/rules.ts` + بند ۸ گزارش موج ۱.

## نقطه دقیق ادامه

**شروع موج ۲ (v6.2.0)** طبق `docs/roadmap/wave-02.md` و چرخه الزامی `docs/roadmap/master-roadmap.md` — ورودی تست‌های موج ۱ مبنای رگرسیون موج ۲ است.
