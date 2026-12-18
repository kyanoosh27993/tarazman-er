# دفتر ثبت باگ‌ها — ممیزی v7.1.0 (BUG-REGISTER)

> مبنا: SHA `be2b68c` — شاخه `audit/fix-v7.1.0`
>
> **وضعیت نهایی ۱۴۰۵/۰۹/۲۷:** همه A-01..A-10 و B-01..B-05 با تست بازتولید/شواهد اجرا **بسته شدند** (🟢). C-02 بسته شد؛ C-04 و D-01..D-07 مطابق جدول خودشان. جزئیات اصلاح هر شناسه: `FINAL-AUDIT-REPORT.md` §۲ و `TEST-EVIDENCE.md`.
> وضعیت‌ها: 🔴 باز | 🟡 اصلاح‌شده (منتظر راستی‌آزمایی نهایی) | 🟢 بسته‌شده با تست | ⛔ BLOCKED (ورودی صاحب برنامه) | ⚪ NOT TESTED (نیازمند GUI/محیط)

## P0 — بحرانی

| شناسه | فایل | شرح | ریشه | وضعیت |
|---|---|---|---|---|
| A-01 | electron/main.cjs:192-203 | Path traversal در سرو app:// — `fp.startsWith(DIST)` بعد از decodeURIComponent؛ `..%2f` یا symlink خروج از out را ممکن می‌کند | مسیر decode بعد از join؛ بدون resolve/realpath | 🔴 |
| A-02 | electron/main.cjs:49-52 | openExternal بدون اعتبارسنجی — javascript:/file:/data: به OS می‌رسد | setWindowOpenHandler مستقیم shell می‌دهد | 🔴 |
| A-03 | electron/main.cjs (نبود) | بدون will-navigate/did-navigate guard — ناوبری به origin ناشناس آزاد | — | 🔴 |
| A-04 | app/layout.tsx (نبود) | بدون CSP — static export بدون خط‌مشی محتوا | Next CSP را در static export اعمال نمی‌کند | 🔴 |
| A-05 | electron/main.cjs همه handlerها | بدون validateSender (senderFrame/origin) و بدون سقف payload | — | 🔴 |
| A-06 | electron/main.cjs:127-141 | پشتیبان خودکار plaintext — داده مالی بدون رمز در userData/auto-backups؛ هم‌چنین بدون atomic write و بدون ثبت زمان خطا | نوشتن مستقیم String(value) | 🔴 |
| A-07 | modules/Settings.tsx:77-118 | importJson: پشتیبان ایمنی در localStorage (سقف ~۵MB، شکست بی‌صدا)؛ merge با defaults رکورد قبلی را نگه می‌دارد؛ بدون سقف حجم؛ تأیید بدون شمارش همه حوزه‌ها | — | 🔴 |
| A-08 | modules/Settings.tsx:127-131 | تعویض کاربر بدون رمز — Settings مستقیم currentUserId را عوض می‌کند؛ UsersRoles رمز می‌خواهد | دو مسیر تغییر هویت | 🔴 |
| A-09 | modules/UsersRoles.tsx:112-116 | بدون گارد آخرین مدیر فعال — می‌توان آخرین مدیر را غیرفعال/حذف کرد و از سیستم بیرون ماند | — | 🔴 |
| A-10 | electron/main.cjs:159-185 | pdf:save بدون سقف طول HTML؛ پنجره مخفی بدون will-navigate guard | — | 🔴 |

## P1 — بسیار مهم

| شناسه | فایل | شرح | وضعیت |
|---|---|---|---|
| B-01 | lib/dataStamp.ts + مستندات | ادعای checksum پشتیبان بدون پیاده‌سازی — buildBackupPayload بدون checksum | 🔴 |
| B-02 | modules/UsersRoles.tsx | عملیات کاربر/نقش (ایجاد/ویرایش/حذف) بدون ثبت در auditLog | 🔴 |
| B-03 | .github/workflows/ci.yml | Node 20 در CI vs 22 در release — ناهماهنگی | 🔴 |
| B-04 | .github/workflows/release.yml | تگ EXE می‌سازد اما به Release attach نمی‌کند (فقط artifact) | 🔴 |
| B-05 | components/Desktop.tsx | ورود ناموفق بدون شمارش/محدودسازی محلی | 🔴 |

## P2 — متوسط

| شناسه | شرح | وضعیت |
|---|---|---|
| C-01 | next.config output export — بدون headers امن (X-Frame-Options در static توسط CSP پوشش داده می‌شود) | 🟡 با A-04 حل |
| C-02 | ارزیابی عملکرد ۱۰k/۵۰k/۱۰۰k رکورد — benchmark رسمی ثبت نشده | 🔴 |
| C-03 | Electron net-fetch برای فایل محلی — سرو app:// بدون cache headers | 🔴 |
| C-04 | toast بدون aria-live (دسترس‌پذیری) | 🔴 |

## P3 — آینده (خارج از دامنه انتشار v7.1.0)

| شناسه | شرح | وضعیت |
|---|---|---|
| D-01 | ارتقای majار vitest 5 (رفع critical dev-chain) — ریسک رگرسیون؛ چرخه بعدی | ⚪ |
| D-02 | ارتقای majار next 16 (رفع postcss high) — چرخه بعدی | ⚪ |
| D-03 | E2E Playwright-Electron کامل ۳۰ سناریو — نیازمند runner GUI | ⚪ |
| D-04 | مهاجرت IndexedDB/SQLite (DEC-29) | ⛔ تصمیم صاحب برنامه |
| D-05 | امضای EXE (گواهی Code Signing) | ⛔ ورودی صاحب برنامه |
| D-06 | اتصال واقعی سامانه مودیان (توکن) | ⛔ ورودی صاحب برنامه |
| D-07 | گزارش‌ساز سفارشی/پیش‌بینی روند (رأی شورا: فاز آینده) | ⚪ |

## نکته صادقانه درباره امنیت محلی

پرمیشن renderer + قفل رمز، حفاظت در برابر کاربر عادی است. فردی که به فایل‌های دستگاه دسترسی مدیرسیستم دارد می‌تواند حافظه/vault را بخواند (به‌طور معمول در نرم‌افزار تک‌کاربره محلی). این محدودیت در مستندات/README صادقانه ذکر می‌شود و به‌عنوان آسیب‌پذیری «باز» به حساب نمی‌آید — الگوی ذخیره‌سازی DPAPI همان استاندارد ممکن است.

## پیوست ممیزی v7.2.0 (۱۴۰۵/۰۹/۲۷) — تطبیق وضعیت‌های قدیمی با نتیجهٔ واقعی

- D-01 (ارتقای vitest) در v7.2.0 انجام و بسته شد: vitest 3→5.1.2 با اجرای کامل ۱۷۷/۱۷۷ (بررسی سازگاری واقعی).
- شش ایراد جدید (R-01..R-06) در ممیزی v7.2.0 یافت و بسته شد — دفتر: `../v7.2.0/BUG-REGISTER.md`. مهم‌ترین‌ها: بازیابی پشتیبان DPAPI (R-01)، گزارش موفقیت کاذب پشتیبان (R-02)، **ادعای نادرست همین دفتر/دستور v7.1.0 دربارهٔ style attribute و CSP (R-03 — style attribute مشمول style-src است)**، و ci.yml که از این نسخه عملاً خراب بود (R-05).
- npm audit: ۱۸→۱۵ (critical صفر).
