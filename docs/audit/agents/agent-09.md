# گزارش ممیزی — نقش ۹: متخصص ارشد امنیت سایبری

| سربرگ | مقدار |
|---|---|
| گروه | گروه ۲ (نقش‌های ۹ تا ۱۴) — امنیت و زیرساخت |
| پروژه | tarazman-er — ERP حسابداری فارسی RTL (Electron دسکتاپ + وب Next.js) |
| نسخه / کامیت | 5.9.0 / f526645c2c3f33c1840f8d2077a8bc085767a3b5 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| دامنه نقش | سطح حمله کل برنامه؛ داده مالی محلی (localStorage)؛ نصب EXE ویندوز؛ نبود احراز هویت |
| روش | تحلیل ایستای کامل + تست داینامیک فقط در محیط محلی (وب/دیو سرور)؛ کد تغییر نکرد |
| شواهد کلی | `npx tsc --noEmit` → exit 0 (اجرای مجدد امروز)؛ تست داینامیک مرورگری روی `localhost:3111` (جزئیات در یافته‌ها) |

---

## الف) ممیزی بیرونی — استانداردهای مرجع (تحقیق وب)

| مرجع | نکته مرتبط با این پروژه | لینک | تاریخ دسترسی | نتیجه دسترسی |
|---|---|---|---|---|
| مستند رسمی امنیت Electron | «Enable context isolation / Enable process sandboxing / Define a Content-Security-Policy (script-src 'self') / Do not use shell.openExternal with untrusted content / Validate the sender of all IPC messages / will-navigate handler» | https://www.electronjs.org/docs/latest/tutorial/security | ۱۴۰۵/۰۹/۲۶ | HTTP 200 — عبارت‌ها مستقیماً از متن صفحه استخراج شد |
| مستند رسمی Fuses Electron | سخت‌سازی باینری پس از پک (RunAsNode، InspectArguments و…) | https://www.electronjs.org/docs/latest/tutorial/fuses | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Top 10 (2021) | A01 Broken Access Control، A02 Cryptographic Failures، A05 Security Misconfiguration، A07 Identification and Authentication Failures، A08 Software and Data Integrity Failures، A09 Security Logging and Monitoring Failures | https://owasp.org/Top10/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP ASVS | V3 (Session/Authentication)، V4 (Access Control)، V6 (Stored Crypto)، V9 (Communications) — چون برنامه «مشکل اصلاح‌نشده در طراحی» دارد، سطح ۱ (L1) هم کامل برآورده نشده است | https://owasp.org/www-project-application-security-verification-standard/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Cheat Sheet — HTML5/Local Storage | «any authentication … can be bypassed by a user with local privileges … avoid storing any sensitive information in local storage» | https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html | ۱۴۰۵/۰۹/۲۶ | HTTP 200 — نقل مستقیم |
| CIS Benchmarks | معیار سخت‌سازی اندپوینت ویندوز و اپلیکیشن دسکتاپ (کنترل دسترسی محلی، لاگ) | https://www.cisecurity.org/cis-benchmarks | ۱۴۰۵/۰۹/۲۶ | HTTP 403 برای fetch خودکار (محدودیت ربات) — فقط به‌عنوان مرجع نام‌برده شد و ادعای نقل مستقیم نمی‌شود |
| MDN Web Storage | «A user or process with access to the browser profile can read or modify stored data» | https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |

**جمع‌بندی نگاشت بیرونی:** معماری فعلی دو ستون مثبت دارد (contextIsolation/sandbox/nodeIntegration=false در `electron/main.cjs:29-34`) اما چهار ستون توصیه‌شدهٔ همان مستند رسمی — CSP، اعتبارسنجی `shell.openExternal`، هندلر `will-navigate`، اعتبارسنجی فرستندهٔ IPC و Fuses — یا غایب‌اند یا ناقص. در لایهٔ دسترسی، A01/A07 OWASP (نبود احراز هویت + کنترل دسترسی نمایشی) جدی‌ترین انطباق‌ناپذیری است.

---

## ب) ممیزی درونی — شواهد کد

1. **پیکربندی پنجره اصلی (نقاط مثبت):** `electron/main.cjs:29-34`
   ```js
   webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') },
   ```
2. **پل preload محدود:** `electron/preload.cjs:7-9` فقط `window.tarazmanPDF.save` را expose می‌کند — توصیهٔ رسمی رعایت شده.
3. **بازکردن لینک بیرونی بدون اعتبارسنجی:** `electron/main.cjs:42-45`
   ```js
   win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
   ```
4. **هیچ CSP وجود ندارد:** `app/layout.tsx:10-16` فاقد `<meta http-equiv="Content-Security-Policy">`؛ `electron/main.cjs` فاقد `onHeadersReceived`. تست داینامیک روی وب‌سرور محلی: هیچ هدر CSP/XFO/XCTO برگردانده نشد.
5. **fallback کامل مدیریتی بدون احراز هویت:** `lib/store.ts:620-626`
   ```ts
   export function currentPerms(s: { settings: Settings; data: Data }) {
     const uid2 = s.settings.currentUserId;
     const u = s.data.users.find(x => x.id === uid2);
     if (!u) return { perms: ['*.*'], userId: '', fullName: 'مدیر سیستم' };
   ```
6. **Fuses و امضای کد:** `package.json:14-57` (بخش `build` electron-builder) نه afterPack/Fuses دارد نه `win.certificateFile` — باینری EXE امضانشده توزیع می‌شود.
7. **پروتکل app:// :** `electron/main.cjs:88-89` — `path.join(DIST, p)` سپس `if (!fp.startsWith(DIST))` بدون `path.sep`.

---

## یافته‌ها

### T-R09-01 — نبود کامل احراز هویت و fallback خودکار به «مدیر کامل»

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R09-01 |
| ۲ نام کارشناس | متخصص ارشد امنیت سایبری (agent-09) |
| ۳ حوزه | احراز هویت / سطح حمله کل برنامه (OWASP A07، ASVS V3) |
| ۴ شرح دقیق | کل برنامه (دسکتاپ و وب) هیچ نوع احراز هویت ندارد: هیچ رمز عبوری در مدل `User` وجود ندارد (`lib/rules.ts:1520`)، هیچ صفحه/مودال لاگینی وجود ندارد، و اگر `settings.currentUserId` به کاربری ناموجود اشاره کند، `currentPerms` بی‌قید و شرط `['*.*']` (مدیر کامل) برمی‌گرداند. نتیجه: هر کسی که به دستگاه (یا به فایل localStorage) دسترسی داشته باشد، کل دیتای مالی را می‌بیند، دستکاری می‌کند و می‌تواند هویت هر کاربری را بگیرد. در تست داینامیک محلی، فقط با دستکاری localStorage، دکمه‌های مدیریتی («کاربر جدید»، «نقش جدید») ظاهر شدند — بدون هیچ اعتبارنامه‌ای. |
| ۵ محل وقوع | `lib/store.ts:620-626` (fallback `['*.*']`)، `lib/store.ts:566-569` (کاربر پیش‌فرض = اولین کاربر = admin)، `lib/rules.ts:1520` (User بدون password) |
| ۶ مراحل بازتولید | ۱) `npm run dev` و بازکردن صفحه؛ ۲) در کنسول: `JSON.parse(localStorage.getItem('tarazman-er-v1')).state.settings.currentUserId='attacker-bogus-id'` و ذخیره؛ ۳) reload؛ ۴) باز کردن ماژول «کاربران و نقش‌ها» → دکمه‌های «کاربر جدید» و «نقش جدید» نمایان است (مدیر کامل) |
| ۷ شواهد | کد واقعی بالا + **تست داینامیک انجام‌شده (محلی، ۱۴۰۵/۰۹/۲۶، مرورگر headless روی localhost:3111):** گام میانی با `currentUserId=hesabdar` → `NO_ADMIN_BUTTONS (hesabdar gated in UI)`؛ سپس با id ناموجود → `ADMIN_BUTTONS:["کاربر جدید","نقش جدید"] | NO_GATING_HINT`. یعنی ارتقای نقش فقط با یک مقدار localStorage ممکن شد. اپ EXE پکیج‌شده: **آزمایش‌نشده** (فقط تحلیل ایستا) |
| ۸ اثر | امنیتی: افشای کامل دیتای مالی/PII و امکان دستکاری ترازها؛ مالی: جعل اسناد بدون ردپا؛ عملیاتی: بی‌اعتبار شدن کل مدل نقش‌ها |
| ۹ شدت و اولویت | **بحرانی** — فوری (P0) |
| ۱۰ راهکار پیشنهادی | افزودن رمز عبور hash‌شده (WebCrypto PBKDF2/Argon2 از طریق preload)، صفحه قفل در شروع برنامه، و حذف fallback `['*.*']` به نفع «بدون دسترسی» |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/store.ts — حذف fallback خطرناک\nexport function currentPerms(s: { settings: Settings; data: Data }): { perms: string[]; userId: string; fullName: string } {\n  const u = s.data.users.find(x => x.id === s.settings.currentUserId && x.active);\n  if (!u) return { perms: [], userId: '', fullName: 'کاربر ناشناس — بدون دسترسی' };\n  const r = s.data.roles.find(x => x.id === u.roleId);\n  return { perms: r?.perms || [], userId: u.id, fullName: u.fullName };\n}\n``` |
| ۱۲ تست تأیید اصلاح | تکرار گام ۶: با id ناموجود، دکمه‌های «کاربر جدید/نقش جدید» نباید ظاهر شوند و باید پیام «بدون دسترسی» دیده شود؛ `npx tsc --noEmit` exit 0 |

### T-R09-02 — `shell.openExternal` بدون اعتبارسنجی URL

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R09-02 |
| ۲ نام کارشناس | agent-09 |
| ۳ حوزه | سطح حمله Electron (توصیهٔ رسمی: «Do not use shell.openExternal with untrusted content») |
| ۴ شرح دقیق | هر `window.open` از renderer با هر schemeی (`file:`، `ms-settings:`، پروتکل‌های دلخواه ویندوز) مستقیماً با `shell.openExternal` در سیستم‌عامل باز می‌شود؛ هیچ allowlistی روی `http/https` وجود ندارد. اگر داده‌ای که از localStorage/پشتیبان JSON وارد می‌شود روزی به‌صورت لینک رندر شود (یا در نسخه‌های بعد لینک‌سازی شود)، مسیر اجرای هندلرهای دلخواه ویندوز باز است. |
| ۵ محل وقوع | `electron/main.cjs:42-45` |
| ۶ مراحل بازتولید | ایستا: کد بالا را بخوانید. داینامیک در EXE پکیج‌شده: **آزمایش‌نشده** (نیازمند نصب EXE که در محیط ممیزی انجام نشد) |
| ۷ شواهد | ```js\nwin.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });\n``` (کد واقعی، main.cjs:42-45)؛ مخالفت مستند رسمی Electron (لینک بخش الف، تاریخ دسترسی ۱۴۰۵/۰۹/۲۶) |
| ۸ اثر | امنیتی: اجرای هندلرهای سیستم‌عامل دلخواه از مسیر محتوای ناشناس؛ عملیاتی: باز شدن صفحات فیشینگ از داخل اپ مالی |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | Allowlist سخت‌گیرانهٔ scheme/domin قبل از openExternal |
| ۱۱ نمونه کد اصلاح | ```ts\n// electron/main.cjs (TS/CJS)\nconst SAFE_EXTERNAL = /^https?:\\/\\//i;\nwin.webContents.setWindowOpenHandler(({ url }) => {\n  if (SAFE_EXTERNAL.test(url)) setImmediate(() => shell.openExternal(url));\n  return { action: 'deny' };\n});\n``` |
| ۱۲ تست تأیید اصلاح | تست محلی: `window.open('file:///C:/Windows')` از کنسول renderer نباید پنجرهٔ سیستم باز کند؛ `window.open('https://example.com')` باید باز کند — **آزمایش‌نشده** (در EXE) |

### T-R09-03 — فقدان کامل Content-Security-Policy

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R09-03 |
| ۲ نام کارشناس | agent-09 |
| ۳ حوزه | پیکربندی امنیتی (OWASP A05؛ توصیهٔ ۴ مستند رسمی Electron) |
| ۴ شرح دقیق | نه در `app/layout.tsx` متا CSP هست، نه `main.cjs` هدری تزریق می‌کند، نه `next.config.mjs` هدر تعریف می‌کند. با سبک اپ تک‌صفحه‌ای و داده‌محورِ localStorage، CSP خط دفاعی مؤثر مقابل XSS حاصل از دادهٔ تزریقی (مثلاً از بازگردانی JSON دستکاری‌شده) است و اکنون صفر است. |
| ۵ محل وقوع | `app/layout.tsx:10-16`؛ `electron/main.cjs` (کل فایل فاقد CSP)؛ `next.config.mjs:1-9` |
| ۶ مراحل بازتولید | تست داینامیک محلی (انجام شد): `curl -D - http://localhost:3111/` → هیچ هدر CSP/X-Frame-Options/X-Content-Type-Options برگردانده نشد؛ `layout.tsx` هم متا CSP ندارد |
| ۷ شواهد | کد واقعی layout.tsx فقط `lang/dir/data-theme` دارد؛ خروجی curl (بدون CSP)؛ توصیهٔ رسمی Electron: «Content-Security-Policy: script-src 'self'» |
| ۸ اثر | امنیتی: در صورت بروز هر نقطهٔ تزریق HTML، اجرای اسکریپت بیرونی/درون‌صفحه‌ای ناممکن‌مانع نیست؛ مالی: سرقت دیتای مالی از renderer |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | متا CSP در layout + تزریق هدر در main (برای مسیر app://) |
| ۱۱ نمونه کد اصلاح TypeScript | ```tsx\n// app/layout.tsx\nconst CSP = \"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://api.kavenegar.com https://rest.payamak-panel.com; object-src 'none'; frame-ancestors 'none'\";\n<head><meta httpEquiv=\"Content-Security-Policy\" content={CSP} /></head>\n``` |
| ۱۲ تست تأیید اصلاح | `curl -D -` باید CSP برگرداند؛ در DevTools خطای CSP برای اسکریپت‌های inline خارج از allowlist — پس از اصلاح بازتست |

### T-R09-04 — نبود هندلر `will-navigate` برای مقیدسازی ناوبری

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R09-04 |
| ۲ نام کارشناس | agent-09 |
| ۳ حوزه | ناوبری renderer (توصیهٔ رسمی Electron) |
| ۴ شرح دقیق | `main.cjs` فقط `setWindowOpenHandler` دارد؛ ناوبری هم‌پنجره (مثلاً `location.href` یا فرم/لینک بدون target) به originهای دیگر مسدود نمی‌شود. پنجرهٔ مالی می‌تواند به یک origin بیرونی برود و localStorage همان origin مستقل است، اما خروج از اپ و رفتار نامطمئن کاربر را می‌سازد؛ مستند رسمی الگوی دقیق را می‌دهد. |
| ۵ محل وقوع | `electron/main.cjs:42-46` (فقط setWindowOpenHandler) |
| ۶ مراحل بازتولید | ایستا: جستجوی `will-navigate` در مخزن → صفر نتیجه. داینامیک: **آزمایش‌نشده** در EXE |
| ۷ شواهد | `rg "will-navigate" .` → بدون نتیجه؛ الگوی رسمی در لینک بخش الف (دسترسی ۱۴۰۵/۰۹/۲۶) |
| ۸ اثر | امنیتی/عملیاتی: خروج ناخواسته از محیط اپ؛ امکان فیشینگ درون‌پنجره‌ای |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | افزودن `web-contents-created` + `will-navigate` با allowlist `app://local` |
| ۱۱ نمونه کد اصلاح | ```ts\napp.on('web-contents-created', (_e, contents) => {\n  contents.on('will-navigate', (event, url) => {\n    if (!url.startsWith('app://local/')) event.preventDefault();\n  });\n});\n``` |
| ۱۲ تست تأیید اصلاح | از renderer: تلاش ناوبری به `https://example.com` باید بلاک شود — **آزمایش‌نشده** |

### T-R09-05 — توزیع EXE بدون امضای کد، بدون Fuses و بدون updater امن

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R09-05 |
| ۲ نام کارشناس | agent-09 |
| ۳ حوزه | یکپارچگی نرم‌افزار/توزیع (OWASP A08:2021) |
| ۴ شرح دقیق | پیکربندی electron-builder (`package.json:14-57`) نه گواهی امضا دارد، نه checksum عمومی، نه فازهای Fuse (`@electron/fuses`)، و مکانیزم به‌روزرسانی خودکار تعریف نشده است؛ `nsis oneClick:false` و نصب با دسترسی کاربر. باینری امضانشده هشدار SmartScreen می‌گیرد و در مسیر توزیع (لینک/رسانه) قابل جایگزینی است؛ کاربر مالی نمی‌تواند اصالت EXE را تشخیص دهد. |
| ۵ محل وقوع | `package.json:14-57` (build)، غیاب afterPack/fuses و signing |
| ۶ مراحل بازتولید | ایستا: بازبینی package.json؛ اجرای `npm run dist:win` در این محیط (ویندوز/نصب): **آزمایش‌نشده** |
| ۷ شواهد | کد واقعی package.json (کلید `win` بدون certificate؛ بدون `afterPack`)؛ مستند Fuses Electron (لینک الف، دسترسی ۱۴۰۵/۰۹/۲۶) |
| ۸ اثر | امنیتی/مالی: توزیع نسخهٔ دستکاری‌شده → سرقت/خراب‌کاری دیتای مالی؛ عملیاتی: بی‌خبری کاربر از وصله‌های امنیتی Electron (مثلاً CVEهای مرورگر پایه — چراغ هشدار نسخهٔ Chrome در همین ممیزی) |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | امضای کد (سفارش گواهی)، انتشار SHA-256 کنار هر release، فعال‌سازی Fuses، افزودن updater (electron-updater) با کانال امضاشده |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// scripts/afterPack.cjs\nconst { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');\nmodule.exports = async function afterPack(context: { appOutDir: string; electronPlatformName: string }) {\n  const exe = context.electronPlatformName === 'win32' ? 'Tarazman ER.exe' : 'Tarazman ER';\n  await flipFuses(require('path').join(context.appOutDir, exe), {\n    version: FuseVersion.V1,\n    [FuseV1Options.RunAsNode]: false,\n    [FuseV1Options.EnableNodeCliInspectArguments]: false,\n    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,\n  });\n};\n``` + `"win": { "certificateSubjectName": "...", "signingHashAlgorithms": ["sha256"] }` |
| ۱۲ تست تأیید اصلاح | `signtool verify /pa Tarazman-ER-Setup-5.9.0.exe` → Valid؛ اجرای اپ با `ELECTRON_RUN_AS_NODE=1` باید مسدود شود — **آزمایش‌نشده** |

### T-R09-06 — سخت‌سازی ناکافی پروتکل `app://` (چک مسیر بدون `path.sep`)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R09-06 |
| ۲ نام کارشناس | agent-09 |
| ۳ حوزه | پروتکل داخلی / کنترل مسیر فایل |
| ۴ شرح دقیق | چک `startsWith(DIST)` بدون پسوند جداکننده، دایرکتوری‌های خواهر با پیش‌بخش مشترک را عبور می‌دهد (مثلاً اگر کنار `out` پوشهٔ `out-backup` باشد، `app://local/../out-backup/x` پس از نرمال‌سازی `path.join` به مسیری می‌رسد که با `DIST` پیش‌بخش مشترک دارد). پیمایش واقعی به بالادست `DIST` عمدتاً توسط نرمال‌سازی URL-parser (scheme استاندارد) و `path.join` خنثی می‌شود؛ اما الگوی صحیح چک است. |
| ۵ محل وقوع | `electron/main.cjs:84-95` |
| ۶ مراحل بازتولید | ایستا: منطق `path.join` + `startsWith`. داینامیک روی EXE: **آزمایش‌نشده** |
| ۷ شواهد | ```js\nconst fp = path.join(DIST, p);\nif (!fp.startsWith(DIST)) return new Response('Forbidden', { status: 403 });\n``` (main.cjs:88-89) |
| ۸ اثر | امنیتی: خواندن احتمالی فایل‌های هم‌جوار پکیج (اثر عملی کم؛ سطح حمله محلی) |
| ۹ شدت و اولویت | **کم‌اهمیت** — P3 |
| ۱۰ راهکار پیشنهادی | `path.resolve` + چک با `DIST + path.sep` |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst fp = path.resolve(DIST, p);\nif (fp !== DIST && !fp.startsWith(DIST + path.sep)) return new Response('Forbidden', { status: 403 });\n``` |
| ۱۲ تست تأیید اصلاح | `app://local/../anything` باید 403 دهد و `app://local/index.html` باید 200 — **آزمایش‌نشده** در EXE |

---

## جمع‌بندی نقش ۹

معماری Electron سه پرچم طلایی را درست گرفته (contextIsolation، sandbox، nodeIntegration=false) و preload حداقلی است؛ این را صریحاً مثبت ثبت می‌کنم. اما سطح حملهٔ کل برنامه از سمت «انسان با دسترسی محلی» کاملاً باز است: هیچ احراز هویتی وجود ندارد و یک مقدار localStorage برنامه را به «مدیر کامل» تحویل می‌دهد (اثبات داینامیک در همین ممیزی). چهار توصیهٔ صریح مستند رسمی Electron (CSP، openExternal، will-navigate، validateSender/Fuses) نادیده مانده و زنجیرهٔ توزیع EXE (امضا/checksum/updater) ناموجون است. اولویت اول: قفل برنامه با رمز + حذف fallback `['*.*']`؛ اولویت دوم: CSP و سخت‌سازی IPC/ناوبری؛ سپس زنجیرهٔ توزیع. تحویل به نقش‌های ۱۰ (نفوذ)، ۱۱ (دیتابیس)، ۱۲ (IAM) برای تعمیق یافته‌های مرتبط انجام شد.
