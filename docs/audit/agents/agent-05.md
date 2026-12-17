# گزارش ممیزی — نقش ۵: مهندس DevOps و استقرار

| مورد | مقدار |
|---|---|
| گروه ممیزی | گروه ۱ — معماری و مهندسی |
| نقش | ۵ — مهندس DevOps و استقرار |
| نسخه ممیزی‌شده | 5.9.0 / کامیت f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ |
| روش | تحلیل ایستا (بدون build/install) + تحقیق وب بهترین‌شیوه‌ها |

---

## الف) ممیزی بیرونی

منابع وب (تاریخ دسترسی: ۱۴۰۵/۰۹/۲۶):

1. **GitHub Actions documentation** — `https://docs.github.com/en/actions` (عنوان: «GitHub Actions documentation - GitHub Docs»، دسترسی موفق): استاندارد صنعتی برای build/تست/انتشار خودکار؛ برای این مخزن که روی GitHub است (`git remote -v` → `github.com/kyanoosh27993/tarazman-er`)، راه‌اندازی workflow رایگان و بومی است.
2. **electron-builder** — `https://electron-builder.js.org/` (دسترسی موفق — انتقال به عنوان «electron-builder - JS.ORG»): پشتیبانی رسمی انتشار به GitHub Releases با فیلد `publish` و به‌روزرسانی خودکار با `electron-updater` برای NSIS؛ این پروژه هیچ‌کدام را ندارد.
3. **Electron Security** — `https://www.electronjs.org/docs/latest/tutorial/security` (عنوان: «Security | Electron»، دسترسی موفق): توصیه‌های contextIsolation/sandbox/CSP — معیار مقایسه بخش امنیتی بند ب.
4. **Next.js Static Exports** — `https://nextjs.org/docs/app/building-your-application/deploying/static-exports` (دسترسی موفق): `output: "export"` مسیر رسمی برای خروجی ایستا — انتخاب پروژه درست و به‌روز است.
5. **MDN Web Storage** — `https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API` (دسترسی موفق): مبنای ارزیابی دوام داده در استقرار دسکتاپ.

**جمع‌بندی مقایسه:** خط تولید ریلیز این پروژه (next build → electron-builder NSIS+Portable) برای «توسعه‌گر منفرد» ساده و کاراست — شواهد موفقیت: PROGRESS.md نسخه ۵.۹، خروجی `Tarazman-ER-Setup-5.9.0.exe` (۱۲۱,۵۶۵,۶۴۲ بایت) و `Tarazman-ER-Portable-5.9.0.exe` (۱۱۰,۴۱۷,۸۳۷ بایت) با انتشار GitHub Release (استناد درون‌مخزنی؛ در این ممیزی build اجرا نشد). اما زنجیره «قابل‌اعتماد صنعتی» ناقص است: بدون CI، بدون امضا، بدون به‌روزرسانی خودکار، و با نقطه ضعف جزئی در هندلر پروتکل.

## ب) ممیزی درونی

فایل‌ها و رفتار واقعی:

- **نبود CI:** `ls .github` → وجود ندارد (exit 2). هیچ workflow، هیچ job build/test، هیچ gate قبل از انتشار.
- **اسکریپت‌ها:** `package.json:8-13` — فقط `dev/build/start/dist:win`؛ هیچ `lint`، هیچ `test`، هیچ `typecheck` مجزا (tsc دستی اجرا شده طبق PROGRESS.md). `dist:win = next build && electron-builder --win nsis portable`.
- **پیکربندی builder:** `package.json:14-56` — `appId: ir.tarazman.er`، NSIS assisted با شورتکات فارسی، portable، آیکن از `build/icon.ico`؛ **بدون فیلد `publish`** و بدون `electron-updater` در dependencies → به‌روزرسانی خودکار وجود ندارد؛ کاربر باید EXE جدید را دستی از GitHub Releases بگیرد.
- **امضا:** `DESKTOP-WINDOWS.md:19` صراحتاً مستند: «فایل EXE امضای دیجیتال ندارد؛ در اولین اجرا ممکن است Windows SmartScreen هشدار بدهد» — بدون پیکربندی `win.sign`/`signtool` در `package.json`.
- **main.cjs:** `electron/main.cjs:1-105` — پنجره با `contextIsolation: true, sandbox: true, nodeIntegration: false` (خط ۲۸-۳۳) — مطابق توصیه رسمی Electron (الف-۳). منو حذف، لینک بیرونی به مرورگر (خط ۴۱-۴۴) — درست.
- **هندلر پروتکل:** `electron/main.cjs:63-71` — مسیر از URL ساخته و با `if (!fp.startsWith(DIST)) return new Response('Forbidden', ...)` گارد می‌شود؛ این گارد همان الگوی ناقص «startsWith بدون جداکننده» است (جزئیات در T-R05-03).
- **next.config.mjs:1-7** — `allowedDevOrigins: ["*"]` (فقط dev) + `output: "export"` + `images.unoptimized`.
- **پین‌ کردن وابستگی‌ها:** `package.json:57-70` — caret ranges (`^15`, `^19`, `^45.7.0`) با `package-lock.json` موجود؛ بدون فیلد `engines`.
- **نسخه‌گذاری و تگ‌ها:** `git tag` → زنجیره کامل v3.1 تا v5.9.0 روی origin (استناد PROGRESS.md نسخه ۵.۹: ls-remote تأیید شده) — انضباط ریلیز خوب.

## یافته‌ها

### T-R05-01

1. **شناسه:** T-R05-01
2. **نام کارشناس:** مهندس DevOps
3. **حوزه تخصصی:** یکپارچه‌سازی مداوم و دروازه کیفیت
4. **شرح دقیق:** هیچ CI وجود ندارد (`ls .github` خالی). تنها کنترل کیفیت فعلی اجرای دستی `npx tsc --noEmit` و تست‌های دستی Electron قبل از هر release است (PROGRESS.md هر موج). ریسک عملی: یک push اشتباه بدون تگ، ممکن است مرجع main را بشکند و تا راه‌اندازی بعدی دستی کسی متوجه نشود؛ و هر release به «حافظه یک نفر» وابسته است که مرحله tsc/build/تست دستی را کامل اجرا کند.
5. **محل وقوع:** ریشه مخزن — نبود `.github/workflows/*`؛ `package.json:8-13` (نبود اسکریپت gate)
6. **مراحل بازتولید:** `ls -la .github` در ریشه مخزن → یافت نمی‌شود.
7. **شواهد:** خروجی `ls .github` (exit 2) در این ممیزی؛ مستند GitHub Actions (الف-۱) به‌عنوان معیار؛ شواهد اجرای دستی: PROGRESS.md نسخه ۵.۹ («npm install + npx tsc --noEmit صفر خطا + next build موفق روی کلون تازه»).
8. **اثر:** عملیاتی — انتشارهای دست‌ساز؛ ریسک رگرسیون بی‌دروازه.
9. **شدت و اولویت:** بسیار مهم — اولویت ۱.
10. **راهکار پیشنهادی:** workflow سبک روی push/tag: install → tsc → next build → (اختیاری) تست‌های vitest آینده (نقش ۷) → در tag: electron-builder و انتشار Release با `publish`.
11. **نمونه کد اصلاح TypeScript واقعی:**

```yaml
# .github/workflows/release.yml — gate و انتشار برای همین package.json
name: release
on:
  push:
    tags: ['v*']
  pull_request:
jobs:
  build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx tsc --noEmit          # همان gate دستی فعلی PROGRESS.md
      - run: npm run build             # next build
      - run: npx electron-builder --win nsis portable
        env: { GH_TOKEN: '${{ secrets.GITHUB_TOKEN }}' }
        if: startsWith(github.ref, 'refs/tags/v')
```

12. **تست تأیید اصلاح:** push یک تگ آزمایشی `v0-test.1` → مشاهده اجرای Actions سبز و آپلود دو EXE در Release پیش‌نمایش؛ در PR بدون تگ، فقط gate اجرا شود.

### T-R05-02

1. **شناسه:** T-R05-02
2. **نام کارشناس:** مهندس DevOps
3. **حوزه تخصصی:** توزیع و به‌روزرسانی خودکار
4. **شرح دقیق:** کاربران EXE نصبی دریافت می‌کنند اما سازوکار آپدیت خودکار ندارد: `electron-updater` در dependencies نیست (`package.json:57-66`)، فیلد `publish` در پیکربندی build نیست (`package.json:14-56`) و main.cjs هیچ منطق `autoUpdater` ندارد (`electron/main.cjs:1-105` کامل بررسی شد). برای اپ مالی که قوانین سالانه (نرخ ۱۴۰۵→۱۴۰۶) و باگ‌های مالی حساس دارد، وابسته‌بودن کاربر به دانلود دستی از GitHub Release، خطر ادامه کار روی نسخه قدمتی با محاسبات نادرست را ایجاد می‌کند.
5. **محل وقوع:** `package.json:14-56` (بدون publish)، `package.json:57-66` (بدون electron-updater)، `electron/main.cjs` (بدون autoUpdater)
6. **مراحل بازتولید:** جستجوی `rg -n "autoUpdater|electron-updater|publish" package.json electron/` → صفر نتیجه.
7. **شواهد:** تحلیل ایستا (rg)؛ مستند electron-builder (الف-۲) که جریان رسمی publish+auto-update را تعریف می‌کند؛ ریلیزهای دستی در PROGRESS.md ۵.۹.
8. **اثر:** عملیاتی/مالی — کاربران روی نسخه‌های کهنه با قوانین مالی عقب‌مانده؛ هزینه پشتیبانی.
9. **شدت و اولویت:** بسیار مهم — اولویت ۲.
10. **راهکار پیشنهادی:** افزودن `electron-updater`، فیلد `publish: { provider: 'github' }`، و چک آپدیت پس از آماده شدن پنجره با اعلان غیرمزاحم (دانلود دستی یا نصب خاموش پس از restart — انتخاب‌پذیر از تنظیمات).
11. **نمونه کد اصلاح TypeScript واقعی:**

```js
// electron/main.cjs — پس از createWindow()
const { autoUpdater } = require('electron-updater');
app.whenReady().then(() => {
  autoUpdater.autoDownload = false; // تصمیم با کاربر — سازگار با ماهیت آفلاین اپ
  autoUpdater.on('update-available', (info) => {
    win?.webContents.send('update:available', { version: info.version });
  });
  autoUpdater.on('update-downloaded', () => autoUpdater.quitAndInstall());
  autoUpdater.checkForUpdates().catch(() => { /* آفلاین: بی‌صدا رد شود */ });
});
// package.json → build: "publish": { "provider": "github", "owner": "kyanoosh27993", "repo": "tarazman-er" }
// dependencies: "electron-updater": "^6.3.0"  |  preload: ipcRenderer.on('update:available', cb) برای toast در UI
```

12. **تست تأیید اصلاح:** انتشار نسخه آزمایشی v5.9.1-test به Release → اجرای نسخه ۵.۹.۰ نصب‌شده → باید اعلان «نسخه جدید موجود است» بیاید؛ آفلاین بودن → بدون خطا اجرا ادامه یابد.

### T-R05-03

1. **شناسه:** T-R05-03
2. **نام کارشناس:** مهندس DevOps
3. **حوزه تخصصی:** سخت‌سازی (hardening) استقرار
4. **شرح دقیق:** هندلر پروتکل `app://` مسیر فایل را با `path.join(DIST, p)` می‌سازد و با `fp.startsWith(DIST)` رد می‌کند (`electron/main.cjs:63-71`). الگوی startsWithout-separator یک حفره کلاسیک است: مسیری که به رشته‌ای با پیشوند یکسان ولی پوشه متفاوت resolve شود (`DIST/../out2/x` → `/app/out2/x`)، گارد را با false-positive می‌گذرد چون رشته با `DIST` شروع می‌شود. در این اپ اثر عملی محدود است (فقط فایل‌های کنار out قابل خواندن‌اند) اما الگوی درست باید جایگزین شود — مخصوصاً چون مهاجرت‌های آینده ممکن است پوشه‌های هم‌ریشه اضافه کنند. توصیه امنیتی رسمی Electron (الف-۳) اصل «less privileged / محدودسازی مسیر» را تأیید می‌کند.
5. **محل وقوع:** `electron/main.cjs:63-71` — دقیقاً: `const fp = path.join(DIST, p); if (!fp.startsWith(DIST)) return new Response('Forbidden', { status: 403 });`
6. **مراحل بازتولید:** تحلیل: درخواست `app://local/../out2/secret.txt` در ساختاری که `out2` هم‌ریشه `out` باشد → `path.join` نتیجه را می‌سازد و startsWith علامت مجاز می‌زند (بررسی ایستا؛ در EXE فعلی اجرا نشد — **آزمایش‌نشده**).
7. **شواهد:** کد خط ۶۳-۷۱ main.cjs؛ مرجع الگو: توصیه‌های امنیتی Electron (الف-۳).
8. **اثر:** امنیتی — قرائت فایل خارج از ریشه انتشار در سناریوهای فرضی؛ عملیاتی — پایین اما ارزان‌قابل‌رفع.
9. **شدت و اولویت:** متوسط — اولویت ۲.
10. **راهکار پیشنهادی:** گارد مرزی با `path.relative` + تأیید جداکننده، و نرمال‌سازی p پیش از join.
11. **نمونه کد اصلاح TypeScript واقعی:**

```js
// electron/main.cjs — هندلر پروتکل با گارد مرزی درست
protocol.handle('app', (request) => {
  const u = new URL(request.url);
  let p = decodeURIComponent(u.pathname);
  if (p === '/' || p === '') p = '/index.html';
  const fp = path.join(DIST, p);
  const rel = path.relative(DIST, fp);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return new Response('Forbidden', { status: 403 });
  }
  /* ...ادامه بدون تغییر... */
});
```

12. **تست تأیید اصلاح:** با dev اجرای Electron (فقط توسعه): درخواست‌های `app://local/../out2/x` و `app://local/..%2f..%2f/x` باید 403 شوند؛ فایل‌های معمول (index.html, _next/*) همان‌طور که طبق PROGRESS.md کار می‌کرده‌اند، کار کنند.

### T-R05-04

1. **شناسه:** T-R05-04
2. **نام کارشناس:** مهندس DevOps
3. **حوزه تخصصی:** اعتماد زنجیره توزیع (code signing) و هویت نسخه
4. **شرح دقیق:** خروجی‌ها unsigned هستند و همینطور مستند شده (`DESKTOP-WINDOWS.md:19` — هشدار SmartScreen و راهنمای «More info → Run anyway»). برای اپ مالی، هشدار امنیتی ویندوز در اولین اجرا، نرخ رها شدن نصب را بالا می‌برد و برای یک محصول تجاری بالقوه، مانع اعتماد است. گواهی Code Signing (OV/EV) و پیکربندی `win.sign` در electron-builder (منبع الف-۲) راه استاندارد است؛ حداقل‌کار قابل‌انجام بدون گواهی: ثبت hashهای SHA-256 هر release در متن Release تا کاربران بتوانند صحت فایل دانلودی را بسناسند.
5. **محل وقوع:** `package.json:30-43` (`win` بدون `sign`)، `DESKTOP-WINDOWS.md:19`
6. **مراحل بازتولید:** دانلود `Tarazman-ER-Setup-5.9.0.exe` (شاهد PROGRESS.md ۵.۹) از Release → اجرا → SmartScreen؛ یا `Get-AuthenticodeSignature` در PowerShell → `NotSigned`.
7. **شواهد:** سند درون‌مخزن DESKTOP-WINDOWS.md (نقل در ب)؛ PROGRESS.md ۵.۹ (فایل‌ها و حجم دقیق)؛ مستند electron-builder برای پیکربندی امضا.
8. **اثر:** عملیاتی/اعتماد — مانع نصب برای کاربران نهایی ناآشنا؛ امنیتی — بدون hash مرجع، فایل مخدوش‌شده قابل‌تشخیص نیست.
9. **شدت و اولویت:** متوسط — اولویت ۲.
10. **راهکار پیشنهادی:** فاز ۱ (فوری): انتشار checksum SHA-256 در هر Release + نمایش hash در DESKTOP-WINDOWS.md؛ فاز ۲: خرید گواهی و پیکربندی امضا در electron-builder.
11. **نمونه کد اصلاح TypeScript واقعی:**

```bash
# بخشی از فرایند انتشار (اسکریپت scripts/release-notes.ps1 یا دستی):
# CertUtil -hashfile release/Tarazman-ER-Setup-5.9.0.exe SHA256
# CertUtil -hashfile release/Tarazman-ER-Portable-5.9.0.exe SHA256
# و درج دو hash در متن GitHub Release + جدول DESKTOP-WINDOWS.md:
# | فایل | SHA-256 |
# | Tarazman-ER-Setup-5.9.0.exe | <hash> |
```

12. **تست تأیید اصلاح:** دانلود EXE از Release → `CertUtil -hashfile ... SHA256` → تطبیق با hash منتشرشده؛ پس از خرید گواهی: `Get-AuthenticodeSignature` → Status=Valid.

### T-R05-05

1. **شناسه:** T-R05-05
2. **نام کارشناس:** مهندس DevOps
3. **حوزه تخصصی:** پیکربندی محیط توسعه
4. **شرح دقیق:** `next.config.mjs:3` مقدار `allowedDevOrigins: ["*"]` همه مبدأها را در dev مجاز می‌کند. این فلگ فقط محیط توسعه را می‌گیرد و در خروجی static export اثری ندارد، اما در توسعه شبکه‌ای (اجرای dev روی IP تیمی)، اجازه probe از هر origin داده می‌شود. ارزان است که به لیست صریح محدود شود. نکته جانبی مثبت: `package.json` بدون فیلد `engines` است؛ با توجه به وابستگی به Node 20+ برای جریان build فعلی، تعیین `engines` مانع بیلدهای محیط ناسازگار می‌شود.
5. **محل وقوع:** `next.config.mjs:3`؛ `package.json:2-7`
6. **مراحل بازتولید:** `cat next.config.mjs` → `allowedDevOrigins: ["*"]`.
7. **شواهد:** کد؛ مستند Next.js Static Exports (الف-۴) برای تأیید مسیر build.
8. **اثر:** امنیتی (کم) در dev؛ عملیاتی — reproducibility build.
9. **شدت و اولویت:** کم‌اهمیت — اولویت ۳.
10. **راهکار پیشنهادی:** مبدأ صریح dev + فیلد engines.
11. **نمونه کد اصلاح TypeScript واقعی:**

```js
// next.config.mjs
const nextConfig = {
  allowedDevOrigins: ["localhost:3000", "192.168.1.0/24"], // فقط شبکه توسعه
  output: "export",
  images: { unoptimized: true },
};
// package.json:
// "engines": { "node": ">=20" },
```

12. **تست تأیید اصلاح:** `npm run dev` → باز شدن از مبدأ مجاز کار کند؛ از مبدأ خارج فهرست، dev هشدار Next بدهد؛ build همچنان موفق (شاهد مبنا: PROGRESS.md).

## جمع‌بندی نقش

خط استقرار فعلی — ریلیز دستی منظم با تگ‌بندی کامل، خروجی دوگانه نصبی/پرتابل، و مستندسازی صادقانه محدودیت‌ها (unsigned، localStorage) — برای یک توسعه‌گر منفرد از میانگین بالاتر است. اما برای محصول مالی باید سه ستون صنعتی اضافه شود: CI/CD (T-R05-01)، به‌روزرسانی خودکار (T-R05-02)، و اعتماد زنجیره توزیع با checksum/امضا (T-R05-04). رفع گارد پروتکل (T-R05-03) یک وصله پنج‌خطی است و باید در نزدیک‌ترین patch برود. هیچ‌یک از این اصلاحات به معماری فعلی برنمی‌خورد و همه با شواهد ریلیز موجود PROGRESS.md قابل اعتبارسنجی‌اند.
