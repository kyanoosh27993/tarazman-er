# ممیزی v8.1.0 — گزارش ۰۵: تراکنش و Persistence

فاز: ۴ | شاخه: `fix/v8.1.0-sqlite-fiscal-years` | تاریخ: ۲۰۲۶-۱۲-۲۱

## ۱. شکست واقعی تراکنش و Retry (بند ۵.۴ — الزام‌های «شکست DB Write/Transaction/Retry»)

آزمون `tests/db-transaction-persistence-v810.test.ts` (۴ تست — همه PASS، اجرای واقعی better-sqlite3):

| # | سناریو | نتیجه |
|---|---|---|
| T-01 | قفل `BEGIN EXCLUSIVE` خارجی → `applyDiff` **واقعاً شکست می‌خورد** (`ok:false`)؛ DB قبل=بعد (rollback کامل تراکنش)؛ کش diff commit نشده → همان diff پس از آزادسازی قفل با Retry موفق اعمال می‌شود | سبز |
| T-02 | دو تغییر غیرهم‌پوشان (حساب + سال مالی) — دو تراکنش اتمیک مستقل؛ بدون تداخل؛ شمارش‌ها دقیق | سبز |
| T-03 | **Crash واقعی‌نما**: کپی خام `tarazman-er.db` + `-wal` (قبل از checkpoint/close) → بستن سالم → بازگردانی نسخهٔ crash → بازگشایی → WAL همهٔ commitهای قطعی را بازمی‌گرداند (سند/سال مالی/سال فعال همه حاضر) | سبز |
| T-04 | `checkpoint()` موفق + `status()` اندازه‌ها را گزارش می‌کند؛ دوام apply→close→reopen | سبز |

## ۲. پوشش بقیهٔ الزامات ۵.۴

| الزام | وضعیت | شاهد |
|---|---|---|
| شکست Commit | همان T-01 (شکست در سطح commit قفل) | T-01 |
| بسته شدن ناگهانی/قطع برق | T-03 (WAL replay) + منطق WAL خود SQLite | T-03 |
| دو درخواست هم‌زمان | better-sqlite3 همگام/تک‌نخ است — سریال‌سازی ذاتی؛ T-02 تقریب درون‌پردازشی؛ رقابت واقعی چندپرداختی → CI ویندوز/فاز ۱۰ | T-02 |
| تغییر یک رکورد در دو عملیات هم‌زمان | آخرین write برنده؛ EntityCache هر بار از base خود diff می‌گیرد — هم‌ارز منطق write-through برنامه؛ ثبت صریح حالت چندپرداختی → فاز ۱۰ | — |
| Restart پس از Write | FY-006/S13/BR-001/T-04 | چند شاهد |
| WAL Checkpoint | T-04 + checkpoint خودِ close() | T-04 |
| بازیابی پس از Crash | T-03 | T-03 |
| قطع Renderer↔Main | مدیریت خطای IPC از موج‌های قبلی موجود؛ صحنهٔ واقعی Electron → فاز ۱۰ | NOT VERIFIED (فاز ۱۰) |

## ۳. بستن DB-006

DB-006 (تست شکست واقعی تراکنش و Retry) — **CLOSED (فاز ۴)**: T-01 شکست واقعی + rollback + retry را اجرایی اثبات کرد؛ طبق قانون ثبت، این ردیف با شاهد واقعی بسته می‌شود نه با ادعا.

## ۴. دوام Shutdown واقعی

صحنهٔ `flushOnExit`/`pagehide`/`beforeunload` در Renderer و پروتکل بستن Electron — نیازمند اجرای واقعی GUI → **NOT VERIFIED — فاز ۱۰** (DB-007 باز می‌ماند). منطق debounce/flush در store موجود و تست‌های persist-debounce (۸ تست) + persist-stamp-injection (۱۱ تست) سبز‌اند.

## Regression فاز ۴

کل مجموعه: **۳۳۶ پاس / ۰ شکست / ۷ اسکیپ** (۴ تست جدید) · `tsc --noEmit` صفر خطا.
