# گزارش مبنا (BASELINE) — ممیزی v7.1.0

> تاریخ: ۱۴۰۵/۰۹/۲۷ — شاخه: `audit/fix-v7.1.0` — **SHA مبنا: `be2b68c185570f48b0ec56a33e560496747d9d79`** (origin/main)
> آخرین Release واقعی: `v7.0.0` (منتشرشده 2026-12-17T21:13:19Z با ۳ asset: Setup.exe / Portable.exe / CHECKSUMS.txt)

## ۱. مشخصات پروژه (واقعیت کد، نه مستندات)

| مورد | مقدار واقعی |
|---|---|
| نسخه package.json / dataStamp | 7.0.0 |
| Next.js / React / TypeScript | ^15 / ^19 / ^5 (نصب‌شده: next 15.x، react 19.3.1) |
| Electron / electron-builder | ^45.7.0 / ^26.18.0 |
| Node اجرا در CI فعلی / ورک‌فلو ریلیز | 20 (ci.yml) / 22 (release.yml) — **ناهماهنگ** |
| فایل‌های TS/TSX | ۶۷ فایل، ~۱۶٬۷۶۱ خط |
| ماژول‌ها (modules/) | ۴۱ فایل (۴۰ ماژول + registry) |
| مستندات MD | ۹۹ فایل |
| تست واحد | ۱۱۳ (tests/rules.test.ts) |
| هارنس رگرسیون | ۲۳ سناریو (scripts/regression-wave1.mjs) |
| Schema persist | version 7 (dataStamp.ts SCHEMA_VERSION=7) |

## ۲. نتیجه آزمون پایه (لاگ واقعی — پیش از هر تغییری)

| فرمان | خروجی | نتیجه |
|---|---|---|
| `npm ci` | added 353 packages, audited 354 | ✅ |
| `npx tsc --noEmit` | exit 0 | ✅ |
| `npx vitest run` | **113/113 passed** (753ms) | ✅ |
| `node scripts/regression-wave1.mjs` | **PASS=23 FAIL=0** | ✅ |
| `npm run build` | موفق (Static export، / در 243kB First Load) | ✅ |
| `npm audit` | **18 vulnerability (14 moderate, 2 high, 2 critical)** | ⚠️ تحلیل پایین |

### تحلیل npm audit — تفکیک صادقانه (همه در زنجیره ابزار توسعه، هیچ‌کدام در EXE نهایی بسته نمی‌شوند)

| پکیج | شدت | مسیر ورود | در EXE منتشر؟ |
|---|---|---|---|
| tinypool ≤2.1.0 (نصب‌شده 1.1.1) | **critical×2 (RCE با prototype pollution)** | vitest 3.2.4 → devDependency | ❌ خیر (فقط dev test runner) |
| vitest ≥2.1.0 <4.1.11 | **critical** (path traversal در mocker) | devDependency | ❌ خیر |
| tar <8.0.0 (نصب‌شده 7.5.24) | high×۲۰+ (symlink escape, DoS) | electron-builder 26 → devDependency | ❌ خیر (فقط build-time) |
| postcss ≤8.5.x | high (path traversal در source map) | next 15 → fixAvailable = **next 16.5.3 (major)** | ❌ خیر (خروجی static export؛ postcss در runtime نیست) |

**تصمیم:** ارتقای vitest به 5 (breaking) یا next به 16 (breaking) در میانه ممیزی امنیتی، خطر رگرسیون گسترده بدون سود امنیتی برای کاربر نهایی دارد. fixهای non-breaking موجود نیست (npm audit fix فقط major می‌دهد). این موارد در BUG-REGISTER با اولویت P3 (به‌روزرسانی majار در چرخه نگهداری بعدی) ثبت شدند و صادقانه در گزارش نهایی ذکر می‌شوند.

## ۳. Dependency Map (خلاصه — مسیر داده)

```
electron/main.cjs ── app://protocol ──> out/ (next static export)
     ├─ ipcMain.handle: vault:read/write (DPAPI safeStorage → userData/vault-store.txt)
     ├─ ipcMain.handle: backup:autoSave/list (userData/auto-backups — plaintext JSON! P0)
     └─ ipcMain.handle: pdf:save (پنجره مخفی printToPDF + showSaveDialog)
electron/preload.cjs ── contextBridge ──> tarazmanVault / tarazmanPDF / tarazmanBackup
lib/store.ts (zustand persist v7)
     ├─ vaultStorage (bridge→vault یا localStorage مرورگر)
     ├─ migrate/fillMissing (مهاجرت حساب‌های کدینگ + کدینگ سه‌سطحی کالا)
     ├─ currentPerms (مرجع پرمیشن — renderer-side؛ گیت Main ندارد)
     └─ addSanadAuto → assertSanadBalanced (گارد تراز مرکزی)
lib/rules.ts (۳٬۰۳۸ خط — قواعد مالی/انبار/حقوق/مالیات)
     └─ مصرف‌کننده: هر ۴۰ ماژول + tests + هارنس
modules/Settings.tsx ── exportJson/importJson (بازیابی دستی)
components/Desktop.tsx ── قفل/ورود + پشتیبان خودکار ۲۴h + هشدارهای persist
```

## ۴. تفکیک خطاهای قدیمی (موج ۱-۹ بسته‌شده) از شکاف‌های نوکشف v7.1.0

همه ۳۴ تصمیم موج ۱-۹ با شواهد اجرا بسته شده‌اند (WAVE-1..9-REPORT). **ممیز v7.1.0 این شکاف‌ها را که در موج‌ها باز مانده یا نادیده گرفته شده بودند، نو ثبت می‌کند** — فهرست کامل با اولویت در `BUG-REGISTER.md`:

### P0 (بحرانی — امنیت/داده)
- **A-01** Path traversal در `protocol.handle('app')`: `startsWith(DIST)` با `..%2f` قابل دورزدن است (decodeURIComponent بعد از join ناامن؛ نیاز به path.resolve/relative + realpath).
- **A-02** `shell.openExternal(url)` بدون هیچ اعتبارسنجی — javascript:/file:/data: به سیستم عامل می‌رسد.
- **A-03** بدون `will-navigate` guard — ناوبری renderer به origin ناشناس مسدود نیست.
- **A-04** بدون CSP در static export — حق مطلب بدون خط مشی: `object-src 'none'; frame-ancestors 'none'; base-uri 'self'` و غیره.
- **A-05** هیچ IPC handler فرستنده را اعتبارسنجی نمی‌کند (senderFrame/origin) و بدون سقف اندازه payload.
- **A-06** پشتیبان خودکار `backup:autoSave` **plaintext** روی دیسک می‌نویسد (داده مالی بدون رمز در userData/auto-backups) — برخلاف ادعای «بدون plaintext».
- **A-07** `importJson`: پشتیبان ایمنی در localStorage ذخیره می‌شود (سقف ~5MB → شکست بی‌صدا = بدون تسمه نجات)؛ ادغام `defaults.data` با `j.data` رکوردهای قبلی را نگه می‌دارد؛ بدون محدودیت حجم فایل؛ بدون اعتبارسنجی settings؛ بدون شمارش همه حوزه‌ها در تأیید.
- **A-08** تعویض کاربر در Settings **بدون رمز** (`setSetting({currentUserId})`) — دور زدن اثبات هویت UsersRoles (T-R11-02 به‌طور ناقص بسته شده بود).
- **A-09** بدون گارد «آخرین مدیر فعال» در حذف/غیرفعال‌سازی کاربر (delUser فقط self-delete را می‌بندد).
- **A-10** `pdf:save` پنجره مخفی را با HTML آرای renderer بار می‌کند؛ بدون سقف طول HTML و بدون قفل navigation روی آن.

### P1 (مهم)
- **B-01** ادعای «checksum SHA-256» در مستندات/گفتار موج ۱ برای فایل پشتیبان — `buildBackupPayload` هیچ checksumی تولید نمی‌کند (تنها CHECKSUMS ریلیز واقعی است). مستندات باید صادقانه اصلاح شوند یا checksum واقعی اضافه شود.
- **B-02** `delUser`/`delRole`/`saveUser`/`saveRole` بدون ثبت در auditLog (logAudit فقط در برخی ماژول‌ها بسته شده).
- **B-03** ci.yml Node 20 / release.yml Node 22 — ناهماهنگی محیط تست و انتشار.
- **B-04** release.yml با تگ ساخت می‌کند اما assetها را به Release وصل نمی‌کند (artifact می‌ماند) — گام دستی لازم است.
- **B-05** ورودی‌های ناموفق قفل برنامه شمارش/محدودسازی ندارند (rate-limit محلی ساده).

### P2/P3 — در BUG-REGISTER.md (از جمله ارتقای majار vitest/next، GUI/E2E، مهاجرت SQLite).

## ۵. مسیرهای ورود/پردازش/ذخیره/گزارش (ترسیم‌شده)

- ورود داده: ۴۰ فرم ماژول → zustand store (در حافظه) → persist → vaultStorage → IPC vault:write → DPAPI فایل
- گزارش‌گیری: rules.ts (توابع خالص) → Reports/Financials/Kardex/... → چاپ HTML → pdf:save (printToPDF)
- پشتیبان: Desktop (۲۴h) → backup:autoSave → فایل plaintext / دستی: exportJson (blob download)
- بازیابی: importJson → confirm → merge → setData (پیش‌شرط‌های A-07)

## ۶. محدودیت‌های محیط (صادقانه)

- GUI واقعی ویندوز/Electron در این محیط قابل اجرا نیست (بدون نمایشگر) → سناریوهای GUI انسانی **NOT TESTED** می‌مانند مگر روی runner ویندوز از طریق workflow اجرا شوند.
- گواهی Code Signing و توکن سامانه مودیان **BLOCKED** (نیازمند ورودی صاحب برنامه).
