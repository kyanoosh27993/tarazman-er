# گزارش ممیزی — نقش ۱۴: متخصص پشتیبان‌گیری و بازیابی

| سربرگ | مقدار |
|---|---|
| گروه | گروه ۲ (نقش‌های ۹ تا ۱۴) — امنیت و زیرساخت |
| پروژه | tarazman-er — ERP حسابداری فارسی RTL (Electron دسکتاپ + وب Next.js) |
| نسخه / کامیت | 5.9.0 / f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| دامنه نقش | ذخیره/بازیابی JSON در Settings، سناریوی خرابی، رمزگذاری پشتیبان، بازیابی خودکار |
| روش | ایستا + تست داینامیک محلی (persist و چرخهٔ export/import ساختاری)؛ کد تغییر نکرد |

---

## الف) ممیزی بیرونی — استانداردهای مرجع (تحقیق وب)

| مرجع | نکته مرتبط | لینک | تاریخ دسترسی | نتیجه دسترسی |
|---|---|---|---|---|
| OWASP Top 10 (2021) | A02 Cryptographic Failures (پشتیبان بدون رمز)، A08 Software and Data Integrity Failures (فایل بازیابی بدون اعتبارسنجی) | https://owasp.org/Top10/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP ASVS | V6.2 (رمزنگاری دادهٔ حساس در rest)، V8.2 (Client-side Data Protection)، V5 (Validation) برای فایل ورودی | https://owasp.org/www-project-application-security-verification-standard/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Cheat Sheet — HTML5/Local Storage | شکنندگی و تاثیرپذیری استور محلی و ضرورت حفاظت دادهٔ حساس آن | https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| MDN Web Storage API | پاک‌شدنی بودن استور توسط کاربر/مرورگر؛ محدودیت حجم (quota) — مبنای سناریوی خرابی این گزارش | https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| مستند امنیت Electron | مدیریت دادهٔ حساس و نشست در اپ دسکتاپ | https://www.electronjs.org/docs/latest/tutorial/security | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| CIS Benchmarks | کنترل‌های بازیابی پس از حادثه در سطح اندپوینت (Backup/Recovery) | https://www.cisecurity.org/cis-benchmarks | ۱۴۰۵/۰۹/۲۶ | HTTP 403 برای fetch خودکار (محدودیت ربات) — نقل مستقیم ادعا نمی‌شود |

---

## ب) ممیزی درونی — شواهد کد

1. **تنها مکانیزم پشتیبان‌گیری = export دستی JSON:** `modules/Settings.tsx:59-66`
   ```ts
   const exportJson = () => {
     const blob = new Blob([JSON.stringify({ settings, data }, null, 2)], { type: 'application/json' });
     const a = document.createElement('a');
     a.href = URL.createObjectURL(blob);
     a.download = `tarazman-er-backup-${Date.now()}.json`;
     a.click();
     showToast('خروجی گرفته شد');
   };
   ```
2. **بازیابی بدون اعتبارسنجی/مهاجرت:** `modules/Settings.tsx:68-80`
   ```ts
   const j = JSON.parse(String(r.result));
   if (j.settings) setSetting(j.settings);
   if (j.data) setData(j.data);
   showToast('داده‌ها بازگردانی شد');
   ```
3. **سازگارسازی اسکیم فقط در rehydrate/migrate:** `lib/store.ts:557-572` — `fillMissing` از مسیر setData دور است (پایهٔ یافتهٔ T-R11-04).
4. **حذف کامل داده با یک confirm:** `modules/Settings.tsx:228-229`
   ```tsx
   <MetalButton icon="trash" variant="danger" onClick={() => { if (window.confirm('همه داده‌ها پاک شود؟ (تنظیمات می‌ماند)')) { resetData(true); showToast('داده‌ها پاک شد'); } }}>پاک‌سازی کامل</MetalButton>
   ```
5. **persist بدون نسخهٔ پشتیبان درونی:** `lib/store.ts:486-575` — هیچ snapshot/چرخه‌ای وجود ندارد؛ پیام راهنمای خود برنامه: «داده‌ها در همین مرورگر ذخیره می‌شوند (localStorage)؛ برای جابه‌جایی بین دستگاه‌ها از خروجی/بازگردانی استفاده کنید» (`Settings.tsx:231`).
6. **تست داینامیک محلی (۱۴۰۵/۰۹/۲۶):** ساختار persist خوانده شد (`state.data` + `state.settings` در کلید `tarazman-er-v1`) — همان ساختاری که export/import با آن کار می‌کند.

---

## یافته‌ها

### T-R14-01 — پشتیبان JSON بدون رمزنگاری و شامل رازها + کل دادهٔ مالی/PII

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R14-01 |
| ۲ نام کارشناس | متخصص پشتیبان‌گیری و بازیابی (agent-14) |
| ۳ حوزه | رمزگذاری پشتیبان (A02، ASVS V6.2/V8.2) |
| ۴ شرح دقیق | فایل `tarazman-er-backup-<Date.now()>.json` کامل‌ترین کپی سازمان است: تمام اسناد، فاکتورها، حقوق و PII کارکنان، طرف‌حساب‌ها + رازهای ووکامرس/پیامک + `settings`. این فایل plaintext است، بدون هشدار حساسیت تولید می‌شود و معمولاً به پوشهٔ Downloads می‌رود — جایی که با هم‌ه‌چیزِ روزمره قاطی می‌شود. یک فایل پشتیبان در واقع «کل شرکت در یک فایل بی‌قفل» است. |
| ۵ محل وقوع | `modules/Settings.tsx:59-66`؛ محتوای رازها: `lib/store.ts:42` و `lib/rules.ts:2019` |
| ۶ مراحل بازتروید | کلیک «خروجی JSON» → فایل را باز کنید: تمام دیتا + `data.wooCfg.secret` و `data.smsCfg.apiKey` متنی است |
| ۷ شواهد | کد exportJson بالا؛ ترکیب persist اثبات‌شده داینامیک امروز؛ تحلیل محتوای فایل خروجی واقعی: **آزمایش‌نشده** (برای عدم تولید فایل پشتیبان حاوی داده در محیط ممیزی) |
| ۸ اثر | مالی/حقوقی: افشای کامل مالی شرکت از مسیر فایل معمولی؛ امنیتی: سوءاستفادهٔ رازها |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | رمزنگاری فایل با passphrase (PBKDF2→AES-GCM) + جداسازی رازها از export + هشدار حساسیت |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nasync function encryptBackup(json: string, pass: string): Promise<string> {\n  const enc = new TextEncoder();\n  const salt = crypto.getRandomValues(new Uint8Array(16));\n  const iv = crypto.getRandomValues(new Uint8Array(12));\n  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);\n  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);\n  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(json));\n  return JSON.stringify({ fmt: 'tarazman-er-enc-v1', salt: [...salt], iv: [...iv], ct: btoa(String.fromCharCode(...new Uint8Array(ct))) });\n}\n// exportJson: از کاربر passphrase بگیر (Modal + ورودی) و blob رمزشده بنویس\n``` |
| ۱۲ تست تأیید اصلاح | فایل خروجی باید ساختار `fmt: tarazman-er-enc-v1` داشته باشد و با رمز نادرست باز نشود؛ بازیابی با رمز درست = دیتای سالم |

### T-R14-02 — بازیابی بدون اعتبارسنجی، بدون مهاجرت، و بدون پشتیبان خودکار پیش از overwrite

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R14-02 |
| ۲ نام کارشناس | agent-14 |
| ۳ حوزه | بازیابی ایمن (A08، ASVS V5) |
| ۴ شرح دقیق | `importJson` هر JSON خوانا را می‌پذیرد: نه اسکیم چک می‌شود، نه نسخهٔ بکاپ تشخیص داده می‌شود، نه `fillMissing` اجرا می‌شود (فقط در rehydrate)، و نه پیش از جایگزینی یک snapshot از وضعیت فعلی گرفته می‌شود. بازیابیِ «settings-only» یا «data-only» بدون هشدار انجام می‌شود و می‌تواند وضعیت `currentUserId`/نقش‌ها یا روابط رکوردها را ناسازگار کند — یعنی خودِ عملیات بازیابی می‌تواند منبع خرابی باشد. |
| ۵ محل وقوع | `modules/Settings.tsx:68-80`؛ وابستگی به `fillMissing`: `lib/store.ts:326-380,557-561` |
| ۶ مراحل بازتروید | ۱) فایل `{"data":{"sanads":[]}}` بسازید؛ ۲) «بازگردانی از فایل»؛ ۳) پیام «داده‌ها بازگردانی شد» — بدون هیچ اعتبارسنجی/مهاجرت و بدون snapshot قبلی |
| ۷ شواهد | کد importJson بالا؛ مسیر fillMissing فقط در migrate/onRehydrate (store.ts:557-572) |
| ۸ اثر | عملیاتی/مالی: خرابی خاموش داده، گزارش‌های ناسازگار، از دست رفتن وضعیت درست قبلی |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | الگوی سه‌گامی: snapshot خودکار قبل → اعتبارسنجی + مهاجرت → تأیید دو مرحله‌ای با خلاصهٔ محتوا |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst importJson = (f: File | undefined) => {\n  if (!f) return;\n  const r = new FileReader();\n  r.onload = () => {\n    try {\n      const j = JSON.parse(String(r.result)) as { settings?: Partial<Settings>; data?: Partial<Data> };\n      const d = j.data;\n      const ok = !!d && ['accounts','sanads','items','partners','counters'].every(k => (d as any)[k] != null);\n      if (!ok) throw new Error('schema');\n      const prev = { settings, data }; // snapshot وضعیت فعلی برای بازگشت\n      if (!window.confirm(`بازگردانی: ${faNum(d!.sanads.length)} سند و ${faNum(d!.invoices.length)} فاکتور جایگزین دادهٔ فعلی می‌شود. ادامه؟`)) return;\n      setData(fillMissing(d!)); setSetting(j.settings || settings); // نیاز به export fillMissing\n      lastRestoreSnapshot.current = prev;\n      showToast('بازگردانی انجام شد — امکان بازگشت تا بستن برنامه فعال است');\n    } catch { showToast('فایل نامعتبر است', 'bad'); }\n  };\n  r.readAsText(f);\n};\n``` |
| ۱۲ تست تأیید اصلاح | فایل بدون اسکیم → پیام «نامعتبر»؛ فایل معتبر → snapshot قبلی قابل بازگشت؛ بکاپ نسخهٔ قدیم → پس از fillMissing سالم |

### T-R14-03 — بدون پشتیبان‌گیری خودکار/زمان‌بندی‌شده؛ تخریب کل داده با یک confirm؛ RPO عملاً نامحدود

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R14-03 |
| ۲ نام کارشناس | agent-14 |
| ۳ حوزه | پیوستگی کسب‌وکار / سناریوی خرابی |
| ۴ شرح دقیق | تنها نسخهٔ داده در localStorage است و اگر پروفایل مرورگر/اپ پاک شود، کوتا سرریز شود، JSON خام خراب شود یا کاربر بدون بکاپ «پاک‌سازی کامل» را بزند — همهٔ تاریخ مالی از بین می‌رود و هیچ بازیابی خودکاری نیست. «بازنشانی به نمونه» و «پاک‌سازی کامل» فقط با یک `window.confirm` از دادهٔ واقعی به دیتای نمونه می‌روند و مسیر بازگشتی ندارند. برای ERP مالی، این یعنی RPO برابرِ فاصلهٔ آخرین export دستی (اغلب هیچ‌وقت). |
| ۵ محل وقوع | `modules/Settings.tsx:222-231` (فقط export/import دستی)، `Settings.tsx:228-229` (wipe/reset)، `lib/store.ts:486-575` (بدون snapshot)، `components/DataList.tsx:110-120` (تنها مصرف مستقل localStorage که try/catch دارد) |
| ۶ مراحل بازتروید | سناریو ۱: پاک کردن Data اپ دسکتاپ از تنظیمات ویندوز → باز کردن اپ → seed نو؛ سناریو ۲: کلیک پاک‌سازی کامل + confirm → خالی؛ سناریو ۳ (خرابی JSON خام): **آزمایش‌نشده** |
| ۷ شواهد | کد بالا؛ غیاب هر scheduler/snapshot در مخزن (`rg -n "setInterval.*backup|snapshot" lib modules electron` → بدون نتیجهٔ مرتبط) |
| ۸ اثر | عملیاتی/مالی: از دست رفتن غیرقابل‌جبران دادهٔ مالی؛ توقف کامل کار حسابداری |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | snapshot چرخشی درون‌persist + export خودکار زمان‌بندی‌شده از main (مسیر قابل انتخاب کاربر) + تأیید دوباز یک برای wipe |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/store.ts — snapshot چرخشی (۳ نسخه)\nconst SNAP = 'tarazman-er-snapshots';\nexport function rotateSnapshot(): void {\n  const cur = localStorage.getItem('tarazman-er-v1');\n  if (!cur) return;\n  const snaps: { at: string; body: string }[] = JSON.parse(localStorage.getItem(SNAP) || '[]');\n  if (snaps.length && Date.now() - new Date(snaps[0].at).getTime() < 6 * 3600 * 1000) return;\n  localStorage.setItem(SNAP, JSON.stringify([{ at: new Date().toISOString(), body: cur }, ...snaps].slice(0, 3)));\n}\n// فراخوانی در onRehydrateStorage بعد از ready=true\n``` |
| ۱۲ تست تأیید اصلاح | سه بار در فواصل >۶ ساعت باز کردن اپ → سه snapshot؛ بازگردانی دستی آخرین snapshot بعد از wipe → دیتای پیش از wipe بازمی‌گردد |

### T-R14-04 — فرادادهٔ پشتیبان ناکافی: بدون نسخهٔ برنامه، بدون تاریخ خوانا، بدون checksum

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R14-04 |
| ۲ نام کارشناس | agent-14 |
| ۳ حوزه | قابلیت مدیریت پشتیبان |
| ۴ شرح دقیق | فایل خروجی فقط `{settings, data}` است: هیچ `appVersion`، هیچ `createdAt` خوانا، هیچ hash صحت و هیچ شناسهٔ صاحب حساب ندارد؛ نام فایل هم `Date.now()` خام است. در بازیابی پس از مدت‌ها (یا روی دستگاه دیگر) نمی‌توان تشخیص داد این پشتیبان از کدام نسخهٔ برنامه/کدام سال مالی است و آیا فایل سالم به مقصد رسیده است. |
| ۵ محل وقوع | `modules/Settings.tsx:63` (`tarazman-er-backup-${Date.now()}.json`) و `Settings.tsx:60` (بدون فیلد فراداده) |
| ۶ مراحل بازتروید | export بگیرید → فایل را باز کنید → سه فیلد بالا وجود ندارد |
| ۷ شواهد | کد exportJson |
| ۸ اثر | عملیاتی: انتخاب فایل غلط در بازیابی؛ بی‌اعتمادی به سلامت فایل |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | پاکت فراداده‌دار با SHA-256 |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nasync function withMetadata(payload: string): Promise<string> {\n  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));\n  const sha = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');\n  return JSON.stringify({ app: 'tarazman-er', appVersion: '5.9.0', createdAt: new Date().toISOString(), sha256: sha, payload: JSON.parse(payload) });\n}\n``` |
| ۱۲ تست تأیید اصلاح | خروجی جدید شامل sha256 صحیح payload است؛ دستکاری payload → عدم تطابق hash در import |

### T-R14-05 — بازیابی جزئی (فقط settings یا فقط data) بدون هشدار و بدون پیش‌نمایش

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R14-05 |
| ۲ نام کارشناس | agent-14 |
| ۳ حوزه | تجربهٔ ایمن بازیابی |
| ۴ شرح دقیق | import مستقل برای `settings` و `data` تصمیم می‌گیرد؛ کاربر نمی‌داند کدام بخش اعمال شده و چه چیزی تغییر می‌کند؛ نه پیش‌نمایش diff هست، نه خلاصهٔ تعداد رکوردها. در ترکیب با T-R14-02، بازیابی جزئیِ settings می‌تواند `currentUserId` را به کاربر دیگری ببرد (تغییر هویت فعال بی‌اجازه — پیوند با T-R12-01). |
| ۵ محل وقوع | `modules/Settings.tsx:73-76` |
| ۶ مراحل بازتروید | فایل فقط‌settings با `currentUserId` دلخواه بسازید → بازیابی → کاربر فعال بدون اطلاع عوض شد |
| ۷ شواهد | کد importJson |
| ۸ اثر | عملیاتی/امنیتی: هویت فعال ناخواسته؛ نیمه‌بازیابی بدون وضوح |
| ۹ شدت و اولویت | **کم‌اهمیت** — P3 |
| ۱۰ راهکار پیشنهادی | خلاصهٔ پیش از اعمال + کنترل‌چک انتخاب بخش‌ها + رد کردن currentUserId از import |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst { settings: incS, data: incD } = j;\nconst parts = [incS && 'تنظیمات', incD && 'داده‌ها'].filter(Boolean).join(' و ');\nif (!window.confirm(`این فایل ${parts} را اعمال می‌کند. ادامه؟`)) return;\nif (incS) { const { currentUserId: _drop, ...safeS } = incS; setSetting(safeS); } // هویت فعال از import نمی‌آید\n``` |
| ۱۲ تست تأیید اصلاح | import فقط-settings → confirm نشان می‌دهد فقط تنظیمات؛ currentUserId تغییر نکند |

### T-R14-06 — بدون آزمون بازیابی و بدون DR Plan مستند

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R14-06 |
| ۲ نام کارشناس | agent-14 |
| ۳ حوزه | تضمین بازیابی (DR) |
| ۴ شرح دقیق | هیچ سند DR/دستورالعمل پشتیبان‌گیری برای کاربر وجود ندارد (README/DESKTOP-WINDOWS فقط نصب) و هیچ تست دوره‌ای بازیابی (restore drill) تعریف نشده؛ در ERP مالی، «پشتیبانِ تست‌نشده» پشتیبان نیست. |
| ۵ محل وقوع | `README.md`، `DESKTOP-WINDOWS.md` (بدون بخش بازیابی)؛ مخزن (بدون تست) |
| ۶ مراحل بازتروید | بازبینی دو سند → غیاب مبحث پشتیبان/بازیابی |
| ۷ شواهد | ساختار فعلی اسناد؛ چنگال تازگی: PROGRESS.md/CHANGELOG.md نیز فاقد DR |
| ۸ اثر | عملیاتی: در بحران، تصمیم‌گیری اکتشافی و پرریسک |
| ۹ شدت و اولویت | **پیشنهاد توسعه** |
| ۱۰ راهکار پیشنهادی | بخش «پشتیبان‌گیری و بازیابی» در DESKTOP-WINDOWS.md + رویهٔ ماهانهٔ restore drill |
| ۱۱ نمونه کد اصلاح TypeScript | ```md\n<!-- DESKTOP-WINDOWS.md — بخش پیشنهادی -->\n## پشتیبان‌گیری و بازیابی\n1. هفتگی: تنظیمات → خروجی JSON → نگهداری در مسیر شبکه/دیسک دوم\n2. ماهانه: روی یک دستگاه آزمایشی «بازگردانی از فایل» را کامل تست کنید و تراز آزمایشی را با چاپ مقایسه کنید\n3. حداکثر عمر پشتیبان قابل‌اتکا: ۷ روز\n``` |
| ۱۲ تست تأیید اصلاح | یک drill ماهانهٔ مستند با تاریخ و نتیجه (سالم/ناسالم) |

---

## جمع‌بندی نقش ۱۴

زنجیرهٔ پشتیبان/بازیابی این ERP «دستی، بی‌رمز، بی‌اعتبارسنجی و بی‌ضمانت» است: خروجی JSON بدون رمز و شامل رازها (T-R14-01)، بازیابی بی‌حفاظ بدون snapshot قبلی و بدون مهاجرت (T-R14-02)، و نبودِ کامل هر سازوکار خودکار در برابر سه سناریوی خرابی واقعی (پاک شدن پروفایل، کوتا، wipe تصادفی — T-R14-03). فراداده و تجربهٔ بازیابی هم ناقص است (T-R14-04/05) و هیچ DR Plan مستندی وجود ندارد (T-R14-06). اولویت‌ها: رمزنگاری پشتیبان و حذف رازها → پوشِ snapshot/تأیید دو مرحله‌ای در import → snapshot چرخشی خودکار → مستندسازی و drill. هماهنگ با T-R11-04/06 و T-R13-01.
