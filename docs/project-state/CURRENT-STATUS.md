# وضعیت فعلی پروژه (CURRENT-STATUS)

> **تاریخ:** ۱۴۰۵/۰۹/۲۶ — **نسخه کد:** 6.2.0 — **قانون:** این فایل پس از هر موج/نشست به‌روز می‌شود؛ هر ادامه‌ی کار اول آن را می‌خواند.

## آخرین رویداد

**موج ۲ نقشه راه ممیزی — زیرساخت (v6.2.0) اجرا و راستی‌آزمایی شد** + **لوگوی رسمی صاحب برنامه در مخزن سیم‌کشی شد.** خروجی‌ها در همین کامیت/تگ:
- گزارش رسمی ۱۷ بندی: `docs/reports/WAVE-2-REPORT.md`
- چارچوب تست واحد: `vitest.config.mts` + `tests/rules.test.ts` — **۸۳ آزمون سبز** (مهاجرت کامل ۲۳ آزمون هارنس موج ۱)
- CI سه‌گامی: `.github/workflows/ci.yml` (npm ci → tsc → vitest → next build)
- persist نسخه ۷ (partialize) + dataStamp ضدتضاد دو نمونه: `lib/dataStamp.ts` + `lib/store.ts`
- پشتیبان خودکار ۲۴ ساعت Electron + چرخش ۳۰ نسخه + گارد سقف ۸۰٪: `electron/main.cjs` + `electron/preload.cjs` + بنرهای Desktop
- LICENSE/EULA + ماتریس ریسک: `LICENSE`
- **لوگو:** `build/icon.ico` (EXE نصب/اجرا)، `electron/icons/icon.png` (پنجره/تسک‌بار)، `app/favicon.ico`، `public/logo.png` (سایدبار + پرده قفل) — آیکن EXE در ریلیز بعدی اعمال می‌شود
- باگ کشف‌شده با تست واحد و رفع‌شده: validSayadId (ارقام فارسی شناسه صیادی)

## وضعیت موج‌ها (واژگان مخزن)

| موج | وضعیت | شاهد |
|---|---|---|
| ممیزی ۵۰ کارشناس + شورا + نقشه راه (موج ۰) | Implemented | `docs/audit/` + `docs/council/` + `docs/roadmap/` |
| موج ۱ — رفع بحرانی‌ها (v6.1.0) | Implemented | `docs/reports/WAVE-1-REPORT.md` |
| موج ۲ — زیرساخت (v6.2.0): vitest+CI+persist+پشتیبان خودکار+LICENSE | **Implemented** | `docs/reports/WAVE-2-REPORT.md` |
| موج ۳ — فرم‌ها/RTL/چاپ (v6.3.0) | Not Started | docs/roadmap/wave-03.md |
| موج ۴..۹ | Not Started | docs/roadmap/wave-0X.md |

## شواهد پایه

- `npx tsc --noEmit` → exit 0 · `next build` → موفق (Route /=121kB؛ logo.png/favicon.ico در out/)
- `npx vitest run` → **83 passed (83)** — الزام ≥۵۰ DEC-14 برآورده
- `node scripts/regression-wave1.mjs` → PASS=۲۳ FAIL=۰ (هارنس موج ۱ مبنای رگرسیون — سبز ماند)
- CI `.github/workflows/ci.yml` روی push اجرا می‌شود (npm ci → tsc → vitest → build)
- استنادهای قانونی ۱۴۰۵ در کامنت `lib/rules.ts` (موج ۱) — بدون تغییر در این موج

## نقطه دقیق ادامه

**شروع موج ۳ (v6.3.0)** طبق `docs/roadmap/wave-03.md` — فرم‌ها/RTL/چاپ: SearchableSelect + تقویم بازه + خطای درجای + Escape/ARIA + سلول‌های چاپ RTL و A4 عریض (DEC-16، DEC-17، DEC-32، K9، K11). ورودی تست‌های موج ۱/۲ مبنای رگرسیون است.
