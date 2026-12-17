# معماری سیستم — tarazman-er v5.9.0

> این سند نقشه واقعی معماری در لحظه ممیزی (f526645) است — نه طراحی مطلوب. مشکلات معماری در یافته‌های گروه ۱ ثبت شده است.

## نمای کلان

```
┌────────────────────────────────────────────────────────────┐
│  Electron (desktop)          Next.js 15 (standalone web)   │
│  electron/main.cjs ─ IPC ─ renderer ─────────┐             │
│  electron/preload.cjs (pdf:save…)            │             │
├──────────────────────────────────────────────┼─────────────┤
│  React 19 UI — RTL — فونت Vazirmatn          │             │
│  app/layout.tsx + app/page.tsx (خالص client) │             │
│  components/: Desktop/Taskbar/WindowManager  │             │
│  (MDI پنجره شناور)، ui.tsx، DataList،        │             │
│  SearchableSelect، FitText، PrintInvoice     │             │
├──────────────────────────────────────────────┴─────────────┤
│  modules/registry.tsx — ۳۳ ماژول رجیسترشده                 │
│  dashboard, accounts, sanad, dailyconsol, treasury, checks,│
│  petty, items, partners, invoice, proforma, payroll,       │
│  moadian, invcount, reminders, sms, woo, reports, ledger,  │
│  floatrep, accreview, guarantees, checkbooks, kardex,      │
│  warehouse, production, currencies, yearend, verifiers,    │
│  usersroles, settings, printinvoice، comingsoon            │
├────────────────────────────────────────────────────────────┤
│  lib/store.ts (Zustand 5 + persist) — ۶۲۶ خط               │
│  مهاجرت نسخه‌دار، addSanadAuto، بازرسی یکپارچگی             │
├────────────────────────────────────────────────────────────┤
│  lib/rules.ts — ۲٬۱۳۱ خط: کل منطق کسب‌وکار                 │
│  اسناد خودکار (فروش/خرید/خزانه/چک/تنخواه/تولید)،           │
│  bookStock/weightedAvgCost، تراز آزمایشی،                  │
│  dailyConsolidation، قوانین ۱۴۰۵ (VAT/حقوق/بیمه)،          │
│  قانون یکپارچگی (docs/INTEGRATION-LAW.md)                  │
├────────────────────────────────────────────────────────────┤
│  localStorage (persist) — تک‌کلید JSON ~۵MB سقف            │
│  بدون بک‌اند/سرور/پایگاه‌داده خارجی — داده ۱۰۰٪ سمت کلاینت  │
└────────────────────────────────────────────────────────────┘
```

## نقشه ماژول‌ها و وابستگی‌ها

- **هسته منطق:** همه ماژول‌ها از `lib/store.ts` و `lib/rules.ts` وارد می‌کنند (import استاتیک — یافته T-R01: مونولیت).
- **جریان یکپارچگی (قانون INTEGRATION-LAW):** مبدأ (فاکتور/حواله/خزانه/چک/تنخواه/تولید) → `addSanadAuto` سند مالی + رکورد متناظر با `sourceRef` دوسویه → دریل کلیک‌پذیر دوطرفه → حذف فقط از مبدأ → بازرسی یکپارچگی در تب انبار.
- **تجمیع روزانه:** `dailyConsolidation(rules.ts)` از اسناد مبدأ زنده محاسبه می‌کند؛ ماژول DailyConsolidated با دریل دومرحله‌ای و تائید روز (dayConfirms با امضای مبدأها).
- **اتصال‌های بیرونی (همگی شبیه‌ساز/نمایشی):** Moadian (JSON)، Woo (پنل)، Sms (REST با fallback).

## نقشه فرم‌ها (ممیزی گروه ۳ — نقش ۱۷)

| ماژول | فرم‌های کلیدی |
|---|---|
| Sanad | سند دستی با کنترل تراز، چرخه پیش‌نویس→قطعی→قفل |
| Invoices | فاکتور فروش/خرید، برگشت‌ها، حواله خودکار، چاپ رسمی |
| Warehouses | رسید/حواله/انتقال/تبدیل + تب بازرسی یکپارچگی |
| InventoryCount | شمارش، مغایرت، اصلاحیه |
| Payroll | کارکنان، کارکرد، فیش، لیست بیمه CSV، wp/wh |
| Treasury/Checks/Checkbooks/PettyCash | دریافت/پرداخت/POS، چرخه چک صیاد، دسته‌چک، تضمینی |
| Items/Kardex | کالا ۳ واحد + ضرایب، نقطه سفارش، کاردکس |
| Production | دستور تولید با انبار مبدأ/مقصد |
| Reports/Ledger/AccountReview/FloatReport | ۴ تب + تراز ۶ قالب + گردش + تفضیلی دوگانه |
| DailyConsolidated | سند تجمیعی روزانه با دریل دومرحله‌ای |
| Moadian/Woo/Sms/Settings/YearEnd/UsersRoles/Verifiers | اتصال/تنظیمات/بستن سال/نقش‌ها |

## مشخصات انتشار

- `dist:win` = `next build && electron-builder --win nsis portable` — خروجی EXE نصبی + پرتابل (آخرین: v5.9.0 ریلیز گیت‌هاب).
- بدون CI؛ بدون به‌روزرسانی خودکار؛ بدون امضای کد (یافته‌های T-R05).
