# ترازمان_ERP — نسخه دسکتاپ ویندوز (EXE)

<p dir="rtl">راهنمای کامل ساخت فایل نصبی و پرتابل ویندوز از سورس ترازمان_ERP با Electron.</p>

---

## خروجی‌ها

| فایل | نوع | اجرا |
|---|---|---|
| `release/Tarazman-ER-Setup-<نسخه>.exe` | نصب‌کننده NSIS (assisted) | نصب assisted فارسی: انتخاب مسیر نصب، شورتکات دسکتاپ و استارت‌منو («ترازمان_ERP»)، آن‌اینستالر کامل |
| `release/Tarazman-ER-Portable-<نسخه>.exe` | پرتابل | بدون نصب؛ یک فایل واحد که از هر جا اجرا می‌شود |

هر دو فایل **کاملاً مستقل و آفلاین** هستند: Electron runtime داخل فایل است و به Node/مرورگر/اینترنت نیازی نیست. داده‌ها در localStorage داخلی اپ ذخیره می‌شوند (همان کلید `tarazman-er-v1` نسخه وب).

> نکته: فایل EXE امضای دیجیتال ندارد؛ در اولین اجرا ممکن است Windows SmartScreen هشدار بدهد — «More info → Run anyway».

## ساخت روی ویندوز یا GitHub Actions (ساده‌ترین راه)

```bash
npm install
npm run dist:win    # = next build && electron-builder --win nsis portable
```

خروجی در پوشه `release/` قرار می‌گیرد. هیچ پچی لازم نیست.

## ساخت روی لینوکس (بدون wine)

1. بعد از `npm install` پچ بدون-wine را اجرا کنید:

```bash
python3 scripts/patch_electron_builder.py
```

   **چرا؟** electron-builder برای ساخت آن‌اینستالر، installer واسط را زیر wine اجرا می‌کند. این پچ همان مرحله را با `UninstallerReader` خالص-JS (مسیر macOS Catalina) انجام می‌دهد. خود `makensis` نیتیو لینوکسیِ داخل بسته NSIS الکترون‌بیلدر است و wine نمی‌خواهد.

2. سپس همان بیلد:

```bash
npm run dist:win
```

اگر wineِ قابل‌استفاده دارید، پچ اختیاری است و بیلد بدون آن هم wine را پیدا می‌کند.

## معماری بسته‌بندی

- `next.config.mjs` با `output: "export"` → خروجی ایستا در `out/` (~۱.۹MB)
- `electron/main.cjs` → پنجره دسکتاپ + سرو فایل‌های `out/` از پروتکل داخلی `app://local/…` تا مسیرهای مطلق Next (`/_next/...`) و localStorage روی origin پایدار کار کنند
- `electron/preload.cjs` → پل امن `contextBridge` (بند ۱۳): فقط `window.tarazmanPDF.save` در دسترس renderer است؛ ذخیره PDF با IPC `pdf:save` در main انجام می‌شود (پنجره مخفی + `printToPDF` + دیالوگ ذخیره ویندوز) — `contextIsolation: true` و `sandbox: true` حفظ شده‌اند
- `electron-builder` (کانفیگ در `package.json` کلید `build`) → asar فقط شامل `out/` + `electron/` + `package.json` (بدون node_modules — اپ کاملاً ایستا است)
- آیکون: `build/icon.ico` (حرف «ت» روی گرادیان بنفش شیشه‌ای با فونت وزیرمتن)

## ریلیز

فایل‌های EXE کنار ریلیزهای دیگر در گیت‌هاب: [Releases](https://github.com/kyanoosh27993/tarazman-er/releases)
