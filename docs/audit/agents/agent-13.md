# گزارش ممیزی — نقش ۱۳: متخصص امنیت API و اتصالات بیرونی

| سربرگ | مقدار |
|---|---|
| گروه | گروه ۲ (نقش‌های ۹ تا ۱۴) — امنیت و زیرساخت |
| پروژه | tarazman-er — ERP حسابداری فارسی RTL (Electron دسکتاپ + وب Next.js) |
| نسخه / کامیت | 5.9.0 / f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| دامنه نقش | برنامه هیچ API سمت خود ندارد (خروجی ایستا `output:"export"`)؛ اتصالات بیرونی: ووکامرس، سامانه مودیان، وب‌سرویس پیامک — محل ذخیره کلیدها و اعتبارسنجی ورودی |
| روش | ایستا + بررسی دسترس‌پذیری مستندات مرجع؛ **هیچ سرویس بیرونی حقیقی هدف تماس تستی قرار نگرفت** (پایبندی به مأموریت) |

---

## الف) ممیزی بیرونی — استانداردهای مرجع (تحقیق وب)

| مرجع | نکته مرتبط | لینک | تاریخ دسترسی | نتیجه دسترسی |
|---|---|---|---|---|
| OWASP API Security Top 10 (2023) | API1 BOLA، API2 Broken Authentication (نگهداشت راز)، API4 Unrestricted Resource Consumption، API8 Security Misconfiguration، API10 Unsafe Consumption of APIs | https://owasp.org/API-Security/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 — عناوین API1 تا API10 از متن صفحه استخراج و تأیید شد |
| OWASP Top 10 (2021) | A02 Cryptographic Failures (ذخیرهٔ راز)، A05 Security Misconfiguration | https://owasp.org/Top10/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP ASVS | V6.3 (Random Values)، V6.2 (رمزنگاری داده در rest)، V12 (Files/Communications)، V14.5 (پیکربندی شبکه) | https://owasp.org/www-project-application-security-verification-standard/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Cheat Sheet — HTML5/Local Storage | نگهداشت راز در Web Storage ممنوع در صورت وابستگی امنیتی به آن | https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| مستند امنیت Electron | مدیریت محتوای ناشناس و شبکه از renderer | https://www.electronjs.org/docs/latest/tutorial/security | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| MDN Web Storage | دسترس‌پذیری رازها برای هر اسکریپت همان origin | https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |

---

## ب) ممیزی درونی — شواهد کد

1. **راز ووکامرس داخل استور مالی:** `lib/store.ts:42` — `export type WooCfg = { url: string; key: string; secret: string; enabled: boolean; lastSync: string };` و seed/empty در `store.ts:301,317`؛ ثبت از UI: `modules/Woo.tsx:14-18` (secret با `type="password"` ولی ذخیرهٔ متنی).
2. **راز پیامک:** `lib/rules.ts:2019` — `export type SmsCfg = { provider: SmsProvider; apiKey: string; sender: string; origin: string };`؛ برای ملی‌پیامک حتی «نام کاربری:رمز عبور» در یک فیلد: `modules/Sms.tsx:70-72` و ذخیره در persist: `Sms.tsx:77`.
3. **فراخوانی بیرونی مستقیم از renderer:** `lib/rules.ts:2027-2047`
   ```ts
   if (cfg.provider === 'kavenegar') {
     const url = `https://api.kavenegar.com/v1/${encodeURIComponent(cfg.apiKey)}/sms/send.json?receptor=${encodeURIComponent(phone)}&message=${encodeURIComponent(text)}...`;
     const res = await fetch(url, { method: 'GET' });
   ```
4. **تست اتصال ووکامرس بدون شبکه:** `modules/Woo.tsx:20-24`
   ```ts
   const test = () => {
     if (!cfg.url || !cfg.key) { ... return; }
     setData({ wooCfg: { ...cfg, lastSync: todayStr() } });
     showToast('اتصال آزمایشی موفق بود — این نسخه دمو...');
   };
   ```
5. **اعتبارسنجی URL ووکامرس:** `Woo.tsx:15` — `if (form.url && !/^https?:\/\/.+/.test(form.url))` — فقط شِما، بدون اعتبارسنجی دقیق دامنه؛ http ناامن هم پذیرفته است.
6. **مودیان = شبیه‌ساز درون‌برنامه‌ای:** `modules/Moadian.tsx:64-67` (تعیین وضعیت خریدار با کلیک کاربر)، `modules/Moadian.tsx:131-138` (پنل «شبیه‌ساز سرور مرکز مودیان»)، `lib/rules.ts:2053-2057` — `const accepted = Math.random() < 0.8;`
7. **خروجی JSON مودیان بدون امضا:** `Moadian.tsx:91-96` (`downloadJson`).
8. **رازها در پشتیبان JSON:** `modules/Settings.tsx:59-66` — `JSON.stringify({ settings, data })` شامل `data.wooCfg` و `data.smsCfg`.
9. **مثبت:** escaping در مسیر چاپ PDF: `lib/pdf.ts:36-37` — `String(s ?? '').replace(/&/g,'&amp;')...`.

---

## یافته‌ها

### T-R13-01 — کلیدها/رازهای سرویس‌های بیرونی داخل persist مالی و در فایل پشتیبان JSON

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R13-01 |
| ۲ نام کارشناس | متخصص امنیت API (agent-13) |
| ۳ حوزه | مدیریت راز (OWASP API2، A02) |
| ۴ شرح دقیق | Consumer Key/Secret ووکامرس و کلید API کاوه‌نگار و «نام کاربری:رمز» ملی‌پیامک، همگی داخل همان کلید persist `tarazman-er-v1` (کنار دیتای مالی) نگه داشته می‌شوند و تابع «خروجی JSON» آن‌ها را داخل فایل پشتیبان هم کپی می‌کند. پیام‌دهنده‌های UI ادعای امنیت دارند («کلیدها فقط در حافظه محلی مرورگر شما ذخیره می‌شوند» — Woo.tsx:47) اما همین حافظه در T-R11-01 نشان داده شد که بدون رمز و خوانا است؛ فایل پشتیبان هم plaintext است (T-R14-01). |
| ۵ محل وقوع | `lib/store.ts:42,301,317`؛ `lib/rules.ts:2019`؛ `modules/Woo.tsx:14-18`؛ `modules/Sms.tsx:70-77`؛ `modules/Settings.tsx:59-66` |
| ۶ مراحل بازتولید | ۱) ماژول پیامک → اتصال وب‌سرویس → کلید را ذخیره کنید؛ ۲) `JSON.parse(localStorage.getItem('tarazman-er-v1')).state.data.smsCfg.apiKey` → کلید متنی؛ ۳) «خروجی JSON» → فایل شامل apiKey/secret بدون رمز |
| ۷ شواهد | کد واقعی بالا؛ خوانا بودن persist به‌صورت داینامیک در ممیزی امروز اثبات شد (SEED_OK — بنگرید T-R10-01)؛ تست ارسال واقعی به سرویس‌ها: **آزمایش‌نشده** (ممنوع در مأموریت) |
| ۸ اثر | مالی/امنیتی: سوءاستفاده از اعتبار پیامک (هزینهٔ مستقیم)، دسترسی به فروشگاه ووکامرس با credential؛ نشت از مسیر فایل پشتیبان/اشتراک‌گذاری |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | نگهداشت راز فقط در main process با `safeStorage` (DPAPI)؛ renderer هرگز راز را نبیند؛ پشتیبان JSON بدون راز |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// electron/preload.cjs + main.cjs — vault راز\ncontextBridge.exposeInMainWorld('tarazmanSecrets', {\n  set: (k: 'sms' | 'woo', v: string) => ipcRenderer.invoke('secrets:set', k, v),\n  sendSms: (cfg: Omit<SmsCfg, 'apiKey'>, phone: string, text: string) => ipcRenderer.invoke('sms:send', cfg, phone, text),\n});\n// main: secrets با safeStorage.encryptString ذخیره و فقط برای ارسال بازگشایی می‌شود\n``` |
| ۱۲ تست تأیید اصلاح | پس از اصلاح: apiKey نه در localStorage نه در export؛ ارسال پیامک از مسیر IPC کار می‌کند — **آزمایش‌نشده** |

### T-R13-02 — کلید API کاوه‌نگار در Query String درخواست GET (نشت به لاگ‌ها/پروکسی‌ها)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R13-02 |
| ۲ نام کارشناس | agent-13 |
| ۳ حوزه | طراحی فراخوانی API (API8/API10، ASVS V9) |
| ۴ شرح دقیق | ارسال پیامک با GET و کلید در URL ساخته می‌شود؛ کلید در پارامتر مسیر URL است و در هر لاگ (پروکسی سازمانی، لاگ سرور CDN، تاریخچهٔ ابزارهای شبکه) قابل ثبت است. فراخوانی هم مستقیماً از renderer است (بدون پروکسی)، و خود برنامه به CORS و مشکلاتش اذعان دارد (`Sms.tsx:60`). برای ملی‌پیامک اعتبارنامه در body POST است (بهتر) ولی همچنان سمت renderer. |
| ۵ محل وقوع | `lib/rules.ts:2029-2033` (kavenegar GET)، `lib/rules.ts:2035-2041` (melipayamak POST)، `modules/Sms.tsx:60` (هشدار CORS) |
| ۶ مراحل بازتولید | ایستا: الگوی URL بالا را بخوانید؛ کلید پس از `/v1/{apiKey}/` در همان URL است. داینامیک به سرویس: **آزمایش‌نشده** (ممنوع) |
| ۷ شواهد | کد واقعی؛ مستندات عمومی کاوه‌نگار برای مسیر API (ارجاع مستقیم در کد) — هرگونه تست زنده انجام نشد |
| ۸ اثر | امنیتی/مالی: افشای کلید → ارسال پیامک با هزینهٔ صاحب حساب؛ سوءاستفادهٔ بلندمدت بدون توجه کاربر |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | انتقال ارسال به main process (پروکسی داخلی) با کلید از vault؛ خروجی فقط ok/error |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// electron/main.cjs (TS)\nipcMain.handle('sms:send', (_e, cfg: { provider: string; apiKey?: string; sender?: string }, phone: string, text: string) => {\n  if (cfg.provider === 'kavenegar') {\n    const key = cfg.apiKey || '';\n    const url = `https://api.kavenegar.com/v1/${key}/sms/send.json`;\n    return net.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ receptor: phone, message: text, ...(cfg.sender ? { sender: cfg.sender } : {}) }) })\n      .then(r => ({ ok: r.ok }));\n  }\n  return Promise.resolve({ ok: false });\n});\n``` |
| ۱۲ تست تأیید اصلاح | در DevTools شبکهٔ renderer هیچ درخواستی با کلید دیده نشود؛ ارسال از main موفق — **آزمایش‌نشده** |

### T-R13-03 — «بررسی اتصال» ووکامرس همیشه پیام موفقیت می‌دهد (بدون هیچ فراخوانی شبکه)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R13-03 |
| ۲ نام کارشناس | agent-13 |
| ۳ حوزه | صحت وضعیت اتصال / API6 (Sensitive Business Flows) از منظر اعتماد |
| ۴ شرح دقیق | دکمهٔ «بررسی اتصال» فقط `lastSync` را به‌روز می‌کند و پیام «اتصال آزمایشی موفق بود» می‌دهد — هیچ درخواستی به فروشگاه زده نمی‌شود. کاربر مالی با یک نقطهٔ تائید کاذب (نشان «اتصال پیکربندی‌شده» + تاریخ بررسی) تصمیم می‌گیرد؛ در سناریوی واقعی یعنی همگام‌سازی فاکتور/موجودی با یک اتصالِ شاید کاملاً خراب. ضمناً اعتبارسنجی URL فقط regex است و `http://` را هم می‌پذیرد (ارسال credential روی متن ساده در مسیر ناامن). |
| ۵ محل وقوع | `modules/Woo.tsx:20-24` (test)، `Woo.tsx:15` (regex)، `Woo.tsx:29` (Badge «اتصال پیکربندی‌شده») |
| ۶ مراحل بازتولید | ۱) آدرس غلط مانند `https://shop-not-exists.invalid` + کلیدهای ساختگی ذخیره کنید؛ ۲) «بررسی اتصال» → پیام «موفق بود» و Badge سبز؛ ۳) آنلاین نیستنید هم همین است |
| ۷ شواهد | کد واقعی test بالا (بدون fetch)؛ تست زنده به فروشگاه: **آزمایش‌نشده** (ممنوع) |
| ۸ اثر | عملیاتی/مالی: تصمیم بر اساس وضعیت کاذب؛ از دست رفتن سفارش‌ها؛ نقض اعتماد کاربر |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | تست واقعی با endpoint سلامت ووکامرس + الزام https + پیام خطای واقعی |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst test = async () => {\n  if (!cfg.url || !cfg.key) { showToast('ابتدا آدرس و کلیدها را ذخیره کنید', 'bad'); return; }\n  if (!/^https:\\/\\//.test(cfg.url)) { showToast('تنها https مجاز است', 'bad'); return; }\n  try {\n    const res = await fetch(`${cfg.url.replace(/\\/+$/, '')}/wp-json/wc/v3/system_status?consumer_key=${encodeURIComponent(cfg.key)}&consumer_secret=${encodeURIComponent(cfg.secret)}`, { mode: 'cors' });\n    showToast(res.ok ? 'اتصال واقعی موفق بود' : `پاسخ فروشگاه: HTTP ${res.status}`, res.ok ? 'ok' : 'bad');\n  } catch {\n    showToast('اتصال برقرار نشد (شبکه/CORS)', 'bad');\n  }\n};\n``` |
| ۱۲ تست تأیید اصلاح | دامنهٔ ناموجود → پیام خطا (نه موفقیت)؛ فروشگاه واقعی → وضعیت صحیح — **آزمایش‌نشده** |

### T-R13-04 — وضعیت کارپوشهٔ مودیان با کلیک کاربر و شبیه‌ساز `Math.random` تعیین می‌شود؛ خروجی JSON بدون امضا

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R13-04 |
| ۲ نام کارشناس | agent-13 |
| ۳ حوزه | یکپارچگی دادهٔ تنظیمی/مالیاتی (API10 Unsafe Consumption، A08) |
| ۴ شرح دقیق | ماژول مودیان هیچ اتصال حقیقی ندارد (خودش اذعان کرده: Moadian.tsx:168)؛ اما «تأیید خریدار/رد خریدار» را با دو دکمه به دست کاربر می‌دهد و استعلام ابری با `Math.random` پاسخ می‌سازد؛ شمارهٔ مالیاتی «پیش‌نویس» در UI تولید می‌شود و فایل JSON اسکیما با هیچ امضایی دانلود می‌شود. ریسک: کاربر وضعیت شبیه‌سازی‌شده را واقعی می‌پندارد و خروجی دستی را به سامانهٔ رسمی می‌برد — تصمیم مالیاتی مبتنی بر دادهٔ جعل‌پذیر (همان وکتور دستکاری localStorage). |
| ۵ محل وقوع | `modules/Moadian.tsx:52-62` (send — تولید شمارهٔ پیش‌نویس)، `Moadian.tsx:64-67` و `Moadian.tsx:205-206` (دکمه‌های تأیید/رد خریدار)، `Moadian.tsx:69-82` (استعلام شبیه‌سازی)، `lib/rules.ts:2053-2057` (`Math.random()<0.8`)، `Moadian.tsx:91-96` (downloadJson) |
| ۶ مراحل بازتولید | ۱) صورتحساب را «ارسال» کنید؛ ۲) «استعلام» → نتیجهٔ تصادفی؛ یا «تأیید خریدار» را دستی بزنید؛ ۳) JSON دانلود کنید — بدون امضا |
| ۷ شواهد | کد واقعی بالا؛ اذعان درون‌برنامه: «در این نسخه اتصال واقعی به سرور سامانه مودیان شبیه‌سازی شده است» (Moadian.tsx:168) |
| ۸ اثر | مالی/حقوقی: تعهد مالیاتی مبتنی بر وضعیت جعل‌پذیر؛ اشتباه در مهلت ۳۰ روزهٔ خریدار |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | تا پیش از اتصال واقعی: برچسب «شبیه‌سازی» روی همهٔ وضعیت‌ها + مسدودسازی دانلود JSON بدون تائید صریح + پس از اتصال: اعتبارسنجی پاسخ با امضای سامانه |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/rules.ts — تائید صریح منشأ شبیه‌سازی\nexport function moadianStatusBadge(d: MoadianDoc): { label: string; sim: boolean } {\n  return { label: MOADIAN_LABELS.status[d.status], sim: true }; // تا اتصال واقعی همهٔ وضعیت‌ها sim=true\n}\n// Moadian.tsx — دکمهٔ دانلود با هشدار:\n<MetalButton size="sm" onClick={() => { if (!window.confirm('این JSON شبیه‌سازی است و برای سامانهٔ رسمی معتبر نیست؛ دانلود شود؟')) return; downloadJson(d); }}>JSON</MetalButton>\n``` |
| ۱۲ تست تأیید اصلاح | هر Badge وضعیت باید پسوند «(شبیه‌سازی)» داشته باشد؛ دانلود بدون confirm رخ ندهد |

### T-R13-05 — اعتبارسنجی ورودی ناهمگون بین ماژول‌ها (خلأ الگوی واحد)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R13-05 |
| ۲ نام کارشناس | agent-13 |
| ۳ حوزه | اعتبارسنجی ورودی (API8، ASVS V5) |
| ۴ شرح دقیق | تنها اعتبارسنجی‌ها: regex تلفن در پیامک (`Sms.tsx:15` — `^09\\d{9}$`)، regex آدرس ووکامرس (`Woo.tsx:15`) و `trim` رشته‌ها؛ فیلدهایی مانند شماره ملی طرف‌حساب/کارمند، یادداشت مودیان، متن پیامک و شناسهٔ حافظهٔ مالیاتی بدون الگو/طول‌سنجی می‌پذیرند. ریسک XSS فعلی پایین است چون React escape می‌کند و PDF هم esc دارد (`lib/pdf.ts:36-37` — نکتهٔ مثبت)؛ اما دادهٔ آلوده وارد پایگاه محلی می‌شود و در خروجی‌ها/چاپ ظاهر می‌شود. |
| ۵ محل وقوع | `modules/Partners.tsx` (ورودی آزاد nationalId — بررسی ساختاری)، `modules/Moadian.tsx:159` (note آزاد)، `modules/Sms.tsx:37` (`text.replace('{نام}')` بدون سقف طول)، `app` — نمونهٔ مثبت: `lib/pdf.ts:36-37` |
| ۶ مراحل بازتولید | ۱) طرف‌حساب با nationalId = `abc` ذخیره می‌شود؛ ۲) پیامک با متن ۵۰۰۰ کاراکتری ساخته می‌شود (فقط شمارندهٔ نرخ پیامک می‌شود) |
| ۷ شواهد | کد مذکور؛ تست تزریق اسکریپت به خروجی PDF با دادهٔ آلوده: **آزمایش‌نشده** (esc در کد موجود است — ریسک پایین) |
| ۸ اثر | عملیاتی/مالی: دادهٔ کثیف در گزارش‌ها و صورتحساب‌ها؛ هزینهٔ پیامک با متن‌های بی‌حد |
| ۹ شدت و اولویت | **کم‌اهمیت** — P3 |
| ۱۰ راهکار پیشنهادی | ماژول کوچک اعتبارسنجی مشترک (validators) و استفاده در همهٔ فرم‌ها |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/validators.ts (جدید)\nexport const isNationalId = (v: string) => /^\\d{10}$/.test(v.trim());\nexport const isMobile = (v: string) => /^09\\d{9}$/.test(v.trim());\nexport const clampText = (v: string, max: number) => v.slice(0, max);\n// Sms.tsx:\nif (text.length > 400) { showToast('متن پیامک حداکثر ۴۰۰ کاراکتر', 'bad'); return; }\n``` |
| ۱۲ تست تأیید اصلاح | nationalId نامعتبر رد شود؛ متن >۴۰۰ رد شود؛ tsc exit 0 |

### T-R13-06 — بدون الگوی مصرف API امن: نبود rate limit، timeout، retry و ثبت خطای ساخت‌یافته

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R13-06 |
| ۲ نام کارشناس | agent-13 |
| ۳ حوزه | انضباط مصرف API (API4) |
| ۴ شرح دقیق | حلقهٔ ارسال پیامک (`Sms.tsx:35-45`) دانه‌به‌دانه fetch می‌زند بدون timeout، بدون تأخیر بین پیام‌ها و بدون سقف تعداد در هر بار (فقط سقف نمایشی اعتبار ۵۰۰ در UI است)؛ خطاها فقط toast می‌شوند و در `smsLog` خلاصهٔ ۲۰۰ کاراکتری JSON سرور ذخیره می‌شود. این الگو هم ریسک هزینه دارد هم در آیندهٔ اتصال واقعی مودیان/ووکامرس تکرار می‌شود. |
| ۵ محل وقوع | `modules/Sms.tsx:34-45`؛ `lib/rules.ts:2033,2040-2041` (`JSON.stringify(j).slice(0,200)`) |
| ۶ مراحل بازتولید | ایستا: کد حلقه؛ داینامیک به سرویس: **آزمایش‌نشده** (ممنوع) |
| ۷ شواهد | کد بالا — هیچ AbortController/timeout/delay در مسیر |
| ۸ اثر | مالی: شارژ پیامک در خطاها/تکرار؛ عملیاتی: گم شدن علت خرابی‌ها |
| ۹ شدت و اولویت | **پیشنهاد توسعه** |
| ۱۰ راهکار پیشنهادی | helper امن fetch با timeout/retry/تأخیر و سقف دسته |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nexport async function guardedFetch(url: string, init: RequestInit = {}, opts: { timeoutMs?: number; delayMs?: number } = {}): Promise<Response> {\n  const ctrl = new AbortController();\n  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);\n  try {\n    const res = await fetch(url, { ...init, signal: ctrl.signal });\n    if (opts.delayMs) await new Promise(r => setTimeout(r, opts.delayMs));\n    return res;\n  } finally { clearTimeout(t); }\n}\n``` |
| ۱۲ تست تأیید اصلاح | شبیه‌سازی سرور کند (mock) → abort در ۱۵ ثانیه و پیام خطای ساخت‌یافته |

---

## جمع‌بندی نقش ۱۳

این برنامه «API سمت خودش» ندارد؛ ریسک API در سه چیز خلاصه می‌شود: (۱) رازها در همان مخزنِ بی‌حفاظِ دیتای مالی و حتی در فایل پشتیبان (T-R13-01)، (۲) الگوی فراخوانی ناایمن (کلید در GET، بدون پروکسی — T-R13-02)، و (۳) وضعیت‌های کاذب/شبیه‌سازی‌شده‌ای که مثل واقعیت نمایش داده می‌شوند (ووکامرس T-R13-03، مودیان T-R13-04). اعتبارسنجی ورودی و انضباط مصرف API هم نیازمند یک لایهٔ مشترک است (T-R13-05/06). نکات مثبت ثبت‌شده: escape در مسیر چاپ PDF و اذعان صادقانهٔ خود کد به شبیه‌سازی بودن مودیان. هیچ سرویس بیرونی در این ممیزی تماس تستی نگرفت.
