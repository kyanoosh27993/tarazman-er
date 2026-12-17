# گزارش ممیزی — نقش ۱۰: متخصص تست نفوذ اخلاقی

| سربرگ | مقدار |
|---|---|
| گروه | گروه ۲ (نقش‌های ۹ تا ۱۴) — امنیت و زیرساخت |
| پروژه | tarazman-er — ERP حسابداری فارسی RTL (Electron دسکتاپ + وب Next.js) |
| نسخه / کامیت | 5.9.0 / f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| دامنه مجاز | **فقط تحلیل ایستا + اجرای محیط محلی** — هیچ سرویس بیرونی (ووکامرس/مودیان/کاوه‌نگار/ملی‌پیامک) هدف قرار نگرفت |
| روش | ایستا (کد‌خوانی کامل مسیرهای IPC/پروتکل/دسترسی) + داینامیک محلی: `next dev -p 3111` + مرورگر headless؛ کد تغییر نکرد |
| صداقت | هر جا تست داینامیک ممکن نبود، صریحاً «آزمایش‌نشده» نوشته شده است |

---

## الف) ممیزی بیرونی — استانداردهای مرجع (تحقیق وب)

| مرجع | نکته مرتبط | لینک | تاریخ دسترسی | نتیجه دسترسی |
|---|---|---|---|---|
| OWASP Testing Guide (WSTG) | WSTG-CLNT، WSTG-ATHN/ATHZ (آزمون کنترل دسترسی و نشست)، WSTG-CONF (پیکربندی) — الگوی مراحل تست این گزارش | https://owasp.org/www-project-web-security-testing-guide/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Top 10 | A01 Broken Access Control، A05 Security Misconfiguration، A07 Identification and Authentication Failures، A09 Logging Failures | https://owasp.org/Top10/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| مستند امنیت Electron | «Validate the sender of all IPC messages»، CSP، will-navigate، shell.openExternal | https://www.electronjs.org/docs/latest/tutorial/security | ۱۴۰۵/۰۹/۲۶ | HTTP 200 — عبارت‌ها از متن صفحه |
| OWASP ASVS | V1.6 (IPC/Architecture)، V4 Access Control، V14 Config | https://owasp.org/www-project-application-security-verification-standard/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| MDN Web Storage | خواندنی/دستکاری‌پذیر بودن localStorage توسط کاربر پروفایل | https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |

---

## ب) ممیزی درونی — شواهد کد (سطح حمله از منظر نفوذ)

1. **ذخیره‌سازی وضعیت و پرمیشن در همان localStorage خام:** `lib/store.ts:554-556`
   ```ts
   {
     name: 'tarazman-er-v1',
     version: 5,
   ```
   — کل `data` (اسناد، فاکتورها، کاربران، نقش‌ها) و `settings.currentUserId` در یک JSON متنی.
2. **fallback مدیر کامل:** `lib/store.ts:623` — `if (!u) return { perms: ['*.*'], userId: '', fullName: 'مدیر سیستم' };`
3. **IPC بدون اعتبارسنجی فرستنده:** `electron/main.cjs:53` — `ipcMain.handle('pdf:save', async (_e, payload) => {` — هیچ چک senderId/sandbox و هیچ سقفی روی `payload.html` وجود ندارد؛ در خط 61 مستقیم روی دیسک نوشته می‌شود: `fs.writeFileSync(tmpFile, html, 'utf8');`
4. **پروتکل app:// :** `electron/main.cjs:88-89` — `path.join` + `startsWith(DIST)` بدون `path.sep`.
5. **پیکربندی دیو سرور:** `next.config.mjs:3` — `allowedDevOrigins: ["*"]`؛ و `next dev` به‌صورت پیش‌فرض روی همهٔ اینترفیس‌ها bind می‌شود (شاهد داینامیک پایین).
6. **گیتینگ صرفاً UI:** `modules/Sanad.tsx:21-26` فقط `hasPerm(me.perms, ...)` روی دکمه‌ها؛ هیچ لایه‌ای بین UI و `setData` نیست (`lib/store.ts:551` — `setData: (d) => set(s => ({ data: { ...s.data, ...d } }))`).

**لاگ تست داینامیک محلی (انجام‌شده، ۱۴۰۵/۰۹/۲۶):**
```
npx tsc --noEmit                     → exit 0
next dev -p 3111                     → "Ready in 1633ms" — banner: Network: http://21.0.10.20:3111 (bind همه اینترفیس‌ها)
curl -s -o /dev/null -w ... :3111/   → HTTP 200
curl -D - :3111/                     → بدون CSP / X-Frame-Options / X-Content-Type-Options
localStorage 'tarazman-er-v1'        → JSON متنی خوانا؛ users: admin|bfa5d240… ; hesabdar|966f7743…
currentUserId=hesabdar → reload      → NO_ADMIN_BUTTONS (gating UI کار می‌کند)
currentUserId='attacker-bogus-id' → reload → ADMIN_BUTTONS:["کاربر جدید","نقش جدید"] | NO_GATING_HINT
```

---

## یافته‌ها

### T-R10-01 — ارتقای کامل نقش (PrivEsc) با یک مقدار localStorage — بدون هیچ اعتبارنامه

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R10-01 |
| ۲ نام کارشناس | متخصص تست نفوذ اخلاقی (agent-10) |
| ۳ حوزه | کنترل دسترسی / نفوذ محلی (OWASP A01+A07، WSTG-ATHZ) |
| ۴ شرح دقیق | تنها «حائل امنیتی» برنامه، مقدار `settings.currentUserId` در localStorage است؛ چون برای id ناموجود fallback `['*.*']` دارد، مهاجم (یا هر کاربر کنجکاو) بدون هیچ رمزی خود را مدیر کامل می‌کند. این در محیط محلی به‌صورت داینامیک اثبات شد. در اپ دسکتاپ همین localStorage از مسیر `%APPDATA%\ir.tarazman.er` با ویرایشگر متنی قابل تغییر است. |
| ۵ محل وقوع | `lib/store.ts:620-626` (fallback)، `lib/store.ts:554-556` (persist خام) |
| ۶ مراحل بازتولید | ۱) اجرای اپ/دیو سرور؛ ۲) `const st=JSON.parse(localStorage.getItem('tarazman-er-v1')); st.state.settings.currentUserId='attacker-bogus-id'; localStorage.setItem('tarazman-er-v1', JSON.stringify(st));` ۳) reload؛ ۴) ماژول «کاربران و نقش‌ها» → دکمه‌های «کاربر جدید/نقش جدید» فعال است |
| ۷ شواهد | **تست داینامیک انجام‌شده (محلی):** قبل از دستکاری با کاربر hesabdar: `NO_ADMIN_BUTTONS (hesabdar gated in UI)`؛ بعد از دستکاری: `ADMIN_BUTTONS:["کاربر جدید","نقش جدید"] | NO_GATING_HINT — full admin without auth`. کد واقعی fallback در store.ts:623. EXE پکیج‌شده: **آزمایش‌نشده** |
| ۸ اثر | امنیتی/مالی: دستکاری آزاد اسناد، فاکتورها و مانده‌ها بدون ردپا؛ نفوذ داخلی ساده‌ترین سناریوی واقعی ERP تک‌دستگاهی است |
| ۹ شدت و اولویت | **بحرانی** — P0 |
| ۱۰ راهکار پیشنهادی | حذف fallback + قفل برنامه با رمز + integrity check روی persist (HMAC) + جاسازی نقش فعال فقط پس از لاگین |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/store.ts — حداقل اصلاح مسیر نفوذ\nexport function currentPerms(s: { settings: Settings; data: Data }): { perms: string[]; userId: string; fullName: string } {\n  const u = s.data.users.find(x => x.id === s.settings.currentUserId && x.active);\n  if (!u) return { perms: [], userId: '', fullName: 'بدون دسترسی' };\n  return { perms: s.data.roles.find(r => r.id === u.roleId)?.perms ?? [], userId: u.id, fullName: u.fullName };\n}\n``` |
| ۱۲ تست تأیید اصلاح | تکرار دقیق مراحل ۶ → انتظار: هیچ دکمهٔ مدیریتی ظاهر نشود و toast «بدون دسترسی» — پس از اصلاح بازتست داینامیک |

### T-R10-02 — کانال IPC `pdf:save` بدون اعتبارسنجی فرستنده و بدون سقف محتوا

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R10-02 |
| ۲ نام کارشناس | agent-10 |
| ۳ حوزه | IPC Electron (توصیهٔ رسمی: «Validate the sender of all IPC messages») |
| ۴ شرح دقیق | `pdf:save` از هر renderer باز می‌شود؛ `payload.html` بدون چک اندازه/الگو، در فایل temp نوشته و در پنجرهٔ مخفی load می‌شود. یک payload چندصدهزارباره (مثلاً حلقهٔ تکرار از کنسول) فایل temp بزرگ می‌سازد و رندر printToPDF را سنگین می‌کند؛ error path هم پیام خطای خام سیستم را به renderer برمی‌گرداند. خطر مطلق پایین است (sandbox فعال)، اما الگوی اعتبارسنجی فرستنده غایب است و در آینده با افزودن IPCهای بیشتر به الگوی خطرناک تبدیل می‌شود. |
| ۵ محل وقوع | `electron/main.cjs:53-80` (به‌ویژه 57-61) |
| ۶ مراحل بازتولید | ایستا: کد را بخوانید. داینامیک: **آزمایش‌نشده** (EXE پکیج‌شده در این محیط نصب/اجرا نشد) |
| ۷ شواهد | ```js\nipcMain.handle('pdf:save', async (_e, payload) => {\n  const html = String(payload?.html || '');\n  ...\n  fs.writeFileSync(tmpFile, html, 'utf8');\n``` (کد واقعی)؛ توصیهٔ رسمی Electron (لینک الف، دسترسی ۱۴۰۵/۰۹/۲۶) |
| ۸ اثر | عملیاتی: پر شدن دیسک/قفل شدن چاپ در سناریوی سوءاستفاده؛ امنیتی: الگوی IPC باز برای توسعهٔ آینده |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | سقف اندازه (مثلاً ۵MB)، چک فرستندهٔ مجاز، و فرمت‌بندی خطای عمومی |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst MAX_HTML = 5 * 1024 * 1024;\nipcMain.handle('pdf:save', async (_e: Electron.IpcMainInvokeEvent, payload: { html?: unknown; filename?: unknown }) => {\n  const html = typeof payload?.html === 'string' ? payload.html : '';\n  if (!html) return { ok: false, error: 'محتوای چاپ خالی است' };\n  if (html.length > MAX_HTML) return { ok: false, error: 'حجم چاپ بیش از حد مجاز است' };\n  /* ...ادامه بدون تغییر... */\n});\n``` |
| ۱۲ تست تأیید اصلاح | تست محلی EXE: ارسال html با ۱۰MB → پیام «بیش از حد مجاز» و عدم ساخت temp — **آزمایش‌نشده** |

### T-R10-03 — دیو سرور روی همهٔ اینترفیس‌ها + `allowedDevOrigins: "*"` (افشای LAN)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R10-03 |
| ۲ نام کارشناس | agent-10 |
| ۳ حوزه | پیکربندی محیط اجرا (OWASP A05) |
| ۴ شرح دقیق | در محیط توسعه، سرور بدون hostname مشخص bind کامل می‌کند و `allowedDevOrigins` wildcard است؛ روی شبکهٔ اداری، هر ماشین دیگر می‌تواند صفحهٔ اپ مالی را باز کند و دادهٔ نمونه/دادهٔ همان نشست را ببیند (بدون هیچ احراز هویتی — به T-R09-01/ T-R10-01 وابسته). در بیلد دسکتاپ (`output:"export"`) این مسیر نیست؛ ریسک مخصوص زمان توسعه/دمو است. |
| ۵ محل وقوع | `next.config.mjs:3`؛ اسکریپت `dev` در `package.json:9` (`next dev -p 3000` بدون `-H`) |
| ۶ مراحل بازتولید | ۱) `npm run dev`؛ ۲) از ماشین دیگر LAN: `http://<IP>:3000` |
| ۷ شواهد | **داینامیک انجام‌شده (۱۴۰۵/۰۹/۲۶):** لاگ `next dev -p 3111` → `Network: http://21.0.10.20:3111`؛ curl محلی → HTTP 200 بدون هیچ auth |
| ۸ اثر | امنیتی/مالی: نمایش دیتای مالی روی شبکهٔ داخلی در جریان توسعه/دمو |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | `next dev -H 127.0.0.1` و حذف wildcard؛ برای دمو، tunnel موقت با auth |
| ۱۱ نمونه کد اصلاح TypeScript | ```json\n// package.json (اسکریپت‌ها)\n"dev": "next dev -p 3000 -H 127.0.0.1",\n"start": "next start -p 3000 -H 127.0.0.1"\n``` + `allowedDevOrigins: ["localhost"]` در next.config.mjs |
| ۱۲ تست تأیید اصلاح | پس از اصلاح، لاگ باید فقط `Local: http://localhost:3000` نشان دهد و curl از IP شبکه fail شود |

### T-R10-04 — فقدان کامل هدرهای امنیتی HTTP (کشف داینامیک)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R10-04 |
| ۲ نام کارشناس | agent-10 |
| ۳ حوزه | پیکربندی پاسخ HTTP (A05 / WSTG-CONF) |
| ۴ شرح دقیق | پاسخ صفحه هیچ‌یک از CSP، X-Frame-Options (یا frame-ancestors)، X-Content-Type-Options و Referrer-Policy را ندارد. در خروجی ایستای Electron اثر عملی کمتر است، اما همان بیلد وب (deploy وب یا دیو) را بدون لایهٔ دفاعی می‌گذارد و امتیاز پیکربندی ASVS V14.4 را می‌سوزاند. |
| ۵ محل وقوع | `next.config.mjs` (بدون headers)، `app/layout.tsx` (بدون متا CSP) |
| ۶ مراحل بازتولید | `curl -s -D - http://localhost:3111/` و بررسی هدرها |
| ۷ شواهد | **داینامیک انجام‌شده:** خروجی هدرها هیچ‌یک از چهار هدر مذکور را نداشت (فیلتر rg خالی) |
| ۸ اثر | امنیتی: حذف لایه‌های دفاعی در برابر embedding/ mime-sniffing؛ عملیاتی: نقص انطباق ASVS |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | افزودن هدرها در نسخهٔ وب + متا CSP برای خروجی ایستا (بخش الف agent-09: T-R09-03) |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// next.config.mjs — برای نسخهٔ وب سروردار\nconst nextConfig = {\n  async headers() {\n    return [{ source: '/(.*)', headers: [\n      { key: 'X-Content-Type-Options', value: 'nosniff' },\n      { key: 'X-Frame-Options', value: 'DENY' },\n      { key: 'Referrer-Policy', value: 'no-referrer' },\n    ] }];\n  },\n};\n``` |
| ۱۲ تست تأیید اصلاح | تکرار curl → سه هدر باید حاضر باشند |

### T-R10-05 — عملیات تخریبی فقط با یک `window.confirm` و بدون هیچ لاگ امنیتی

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R10-05 |
| ۲ نام کارشناس | agent-10 |
| ۳ حوزه | لاگ و ردیابی (OWASP A09) |
| ۴ شرح دقیق | «پاک‌سازی کامل» (`Settings.tsx:228`)، «بازنشانی به نمونه» (۲۲۹)، حذف سند/کاربر/نقش و بازگردانی JSON — همه بدون ثبت هیچ رویدادی انجام می‌شوند؛ هیچ Audit Log ساختاری (چه‌کسی، چه‌زمانی، چه چیزی) وجود ندارد؛ فقط `dayConfirms` برای تائید روز است (با sig جعل‌پذیر — بنگرید T-R11-03). نفوذگر/کاربر بی‌احتیاط می‌تواند بدون ردپا تخریب کند. |
| ۵ محل وقوع | `modules/Settings.tsx:228-229`؛ غیاب هر logger در کل مخزن (`rg "console.log|audit" --glob '!node_modules'` → مورد معنادار صفر) |
| ۶ مراحل بازتولید | کلیک «پاک‌سازی کامل» → confirm → همهٔ داده‌ها می‌رود؛ هیچ جا چیزی ثبت نشده است |
| ۷ شواهد | ```tsx\n<MetalButton icon="trash" variant="danger" onClick={() => { if (window.confirm('همه داده‌ها پاک شود؟ (تنظیمات می‌ماند)')) { resetData(true); ... } }}>پاک‌سازی کامل</MetalButton>\n``` (کد واقعی) |
| ۸ اثر | عملیاتی/مالی: از دست رفتن ادلهٔ تحلیل حادثه؛ عدم امکان پاسخ‌گویی |
| ۹ شدت و اولویت | **کم‌اهمیت** — P3 (در غیاب auth اثرش در T-R10-01 ادغام شده) |
| ۱۰ راهکار پیشنهادی | لاگ رویداد محلی append-only (ردیف‌های {ts, actorId, action, target}) در persist جدا + نمایش در داشبورد مدیر |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nexport type AuditEntry = { ts: string; actorId: string; action: 'reset'|'import'|'delete'|'roleEdit'; target: string };\nexport function pushAudit(data: Data, e: AuditEntry): Data['auditLog'] {\n  return [...(data.auditLog || []), { ...e, ts: new Date().toISOString() }].slice(-2000);\n}\n``` |
| ۱۲ تست تأیید اصلاح | انجام «پاک‌سازی کامل» → ردیف audit با ts/actor ثبت شود |

### T-R10-06 — نبود هیچ تست امنیتی خودکار در چرخهٔ build

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R10-06 |
| ۲ نام کارشناس | agent-10 |
| ۳ حوزه | CI/پیکربندی پروژه |
| ۴ شرح دقیق | اسکریپت‌ها فقط dev/build/start/dist هستند؛ نه `npm audit`، نه تست هدر/CSP، نه چک Fuses، نه تست رگرسیون پرمیشن (مثل همان سناریوی PrivEsc این گزارش که در یک تست e2e قابل خودکارسازی کامل است). |
| ۵ محل وقوع | `package.json:8-13` |
| ۶ مراحل بازتولید | بازبینی scripts |
| ۷ شواهد | کد واقعی scripts؛ خروجی tsc امروز فقط type-check بود |
| ۸ اثر | عملیاتی: رگرسیون‌های امنیتی بی‌سروصدا برمی‌گردند |
| ۹ شدت و اولویت | **پیشنهاد توسعه** |
| ۱۰ راهکار پیشنهادی | افزودن `security:audit` به scripts (npm audit + تست e2e هدر + سناریوی localStorage) |
| ۱۱ نمونه کد اصلاح TypeScript | ```json\n"security:audit": "npm audit --omit=dev && node scripts/check-headers.mjs && node scripts/check-perms-esc.mjs"\n``` |
| ۱۲ تست تأیید اصلاح | اجرای `npm run security:audit` در CI → exit 0/1 معنادار |

---

## جمع‌بندی نقش ۱۰

در چارچوب مجاز (ایستا + محیط محلی)، موفق‌ترین سناریوی نفوذ، ساده‌ترین هم بود: یک خط localStorage = مدیر کامل؛ این با تست داینامیک اثبات شد و دیگر فرضیه نیست. سطح حملهٔ IPC و پروتکل داخلی بسته به sandbox پایین است ولی الگوی اعتبارسنجی فرستنده/سقف را ندارد و باید پیش از افزودن IPCهای بعدی درست شود. دو کشف داینامیک جانبی (bind شبکه‌ای دیو سرور و فقدان هدرهای امنیتی) گزارش شد. همهٔ مسیرهای مختص EXE پکیج‌شده صادقانه «آزمایش‌نشده» علامت خورده‌اند؛ هیچ سرویس بیرونی لمس نشد. همکاری با agent-09 (توصیه‌های Electron) و agent-12 (تصمیم‌های IAM) ادامه دارد.
