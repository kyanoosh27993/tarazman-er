# گزارش ممیزی — نقش ۱۱: متخصص امنیت پایگاه داده

| سربرگ | مقدار |
|---|---|
| گروه | گروه ۲ (نقش‌های ۹ تا ۱۴) — امنیت و زیرساخت |
| پروژه | tarazman-er — ERP حسابداری فارسی RTL (Electron دسکتاپ + وب Next.js) |
| نسخه / کامیت | 5.9.0 / f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| دامنه نقش | «پایگاه داده» این پروژه = localStorage کلاینت (Zustand persist)؛ بدون سرور/DB بیرونی |
| روش | ایستا + تست داینامیک محلی؛ کد تغییر نکرد |

---

## الف) ممیزی بیرونی — استانداردهای مرجع (تحقیق وب)

| مرجع | نکته مرتبط | لینک | تاریخ دسترسی | نتیجه دسترسی |
|---|---|---|---|---|
| OWASP Cheat Sheet — HTML5/Local Storage | «any authentication … can be bypassed by a user with local privileges … avoid storing any sensitive information in local storage»؛ «A single XSS can be used to steal all the data in these objects»؛ توصیهٔ رمزنگاری برای threat دسترسی به دستگاه | https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html | ۱۴۰۵/۰۹/۲۶ | HTTP 200 — نقل مستقیم از متن صفحه |
| MDN Web Storage API | «A user or process with access to the browser profile can read or modify stored data; do not assume … confidentiality» | https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Top 10 (2021) | A02 Cryptographic Failures (داده در rest بدون رمز)، A08 Data Integrity Failures | https://owasp.org/Top10/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP ASVS | V6.2 (الگوریتم‌های رمزنگاری در rest)، V4.1 (کنترل دسترسی عمومی)، V8.2 (Client-side Data Protection) | https://owasp.org/www-project-application-security-verification-standard/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| CIS Benchmarks | کنترل‌های سطح ویندوز برای حفاظت از پروفایل کاربر/دیسک (BitLocker، کنترل دسترسی NTFS) | https://www.cisecurity.org/cis-benchmarks | ۱۴۰۵/۰۹/۲۶ | HTTP 403 برای fetch خودکار (محدودیت ربات) — نقل مستقیم ادعا نمی‌شود |
| مستند امنیت Electron | زمینهٔ پروفایل دادهٔ Chromium در اپ دسکتاپ | https://www.electronjs.org/docs/latest/tutorial/security | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |

---

## ب) ممیزی درونی — شواهد کد

1. **persist خام و بدون رمز:** `lib/store.ts:486-488, 554-556`
   ```ts
   export const useStore = create<Store>()(
     persist(
       (set, get) => ({ ... }),
   ```
   ```ts
     {
       name: 'tarazman-er-v1',
       version: 5,
   ```
2. **نوع داده شامل PII حساس:** `lib/store.ts:54-58` (employees/payrolls)، seed واقعی با ملیت/شبا/حقوق: `lib/store.ts:248-249`
   ```ts
   { id: uid(), code: 'E-01', title: 'علی محمدی', nationalId: '0079123456', personnelNo: '۱۰۱', baseSalary: 220_000_000, ... accountNo: 'IR120190000012345678901', active: true },
   ```
3. **امضای تائید روز = رشتهٔ متنی ساده:** `lib/rules.ts:1900-1903`
   ```ts
   export function consolOriginSig(origins: ConsolOrigin[]): string {
     return origins.map(o => `${o.docId}:${o.amount}`).sort().join('|');
   }
   ```
4. **وضعیت سند (قطعی/قفل) در همان JSON قابل ویرایش:** `lib/store.ts:551` — `setData: (d) => set(s => ({ data: { ...s.data, ...d } }))`؛ و `modules/Sanad.tsx:24-25` فقط UI را می‌بندد.
5. **سازگارسازی اسکیم فقط در rehydrate/migrate:** `lib/store.ts:326-380` (`fillMissing`) — فقط از `migrate` (557-561) و `onRehydrateStorage` (562-572) صدا می‌خورد؛ مسیر `setData` از Settings هیچ سازگارسازی ندارد.
6. **تست داینامیک محلی (۱۴۰۵/۰۹/۲۶):** `localStorage.getItem('tarazman-er-v1')` → JSON متنی کامل خوانا (SEED_OK)؛ کاربران و نقش‌ها و تنظیمات همه در یک کلید.

---

## یافته‌ها

### T-R11-01 — کل دیتای مالی و PII در rest بدون رمزنگاری در localStorage

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R11-01 |
| ۲ نام کارشناس | متخصص امنیت پایگاه داده (agent-11) |
| ۳ حوزه | حفاظت داده در rest (OWASP A02، ASVS V6/V8، HTML5 Cheat Sheet) |
| ۴ شرح دقیق | ترازنامه، اسناد، فاکتورها، حقوق کارکنان (کد ملی/شبا/حقوق)، طرف‌حساب‌ها و رازهای اتصالات — همه در یک کلید localStorage به‌صورت JSON متنی. هیچ `safeStorage` (DPAPI ویندوز) و هیچ رمزنگاری با master-password وجود ندارد. هر کسی که به پروفایل ویندوز/فایل LevelDB دسترسی داشته باشد (همکار، نرم‌افزار جاسوسی، سرقت لپ‌تاپ) کل تاریخ مالی را می‌خواند؛ OWASP صریحاً چنین استفاده‌ای را منع کرده است. |
| ۵ محل وقوع | `lib/store.ts:486-488` (persist بدون storage رمز‌شده)، `lib/store.ts:248-250` (seed PII)، غیاب `safeStorage` در `electron/main.cjs` |
| ۶ مراحل بازتولید | ۱) اجرای اپ؛ ۲) مسیر `%APPDATA%\ir.tarazman.er\Local Storage\leveldb` را باز کنید یا در کنسول renderer: `JSON.parse(localStorage.getItem('tarazman-er-v1'))` — کل دیتا متنی است |
| ۷ شواهد | **داینامیک انجام‌شده (محلی):** خواندن موفق JSON با کاربران و نقش‌ها (`SEED_OK`)؛ کد واقعی persist بالا؛ نقل OWASP (بخش الف) |
| ۸ اثر | مالی: افشای کامل دیتای مالی شرکت؛ حقوقی: افشای PII کارکنان (کد ملی/شبا)؛ امنیتی: هدف‌گذاری آسان برای بدافزار مخصوص |
| ۹ شدت و اولویت | **بحرانی** — P0 (ماهیت دادهٔ مالی) |
| ۱۰ راهکار پیشنهادی | در اپ دسکتاپ: رمزنگاری payload با `safeStorage` (DPAPI) و/یا master password (PBKDF2→AES-GCM)؛ حداقل: رمزنگاری فیلدهای حساس (حقوق/شبا) |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// electron/preload.cjs (TS) + lib/store.ts — استورج رمزشده\ncontextBridge.exposeInMainWorld('tarazmanVault', {\n  read: () => ipcRenderer.invoke('vault:read'),\n  write: (v: string) => ipcRenderer.invoke('vault:write', v),\n});\n// lib/store.ts\nconst vaultStorage: StateStorage = {\n  getItem: async () => { try { return await window.tarazmanVault.read(); } catch { return null; } },\n  setItem: async (_n, value) => { await window.tarazmanVault.write(value); },\n  removeItem: async () => { await window.tarazmanVault.write(''); },\n};\ncreateJSONStorage(() => vaultStorage)\n``` |
| ۱۲ تست تأیید اصلاح | پس از اصلاح، محتوای leveldb/localStorage نباید رشتهٔ قابل‌فهم اسناد را نشان دهد؛ بازیابی داده پس از restart باید سالم باشد — **آزمایش‌نشده** (نیازمند اپ دسکتاپ) |

### T-R11-02 — «چندکاربره روی یک ویندوز»: دادهٔ همهٔ کاربران در یک JSON مشترک بدون جداسازی

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R11-02 |
| ۲ نام کارشناس | agent-11 |
| ۳ حوزه | جداسازی چنداستفده‌ای / مدل Own |
| ۴ شرح دقیق | مدل نقش‌ها/Own ادعای تفکیک دارد، اما همهٔ رکوردها (اسناد همه، فاکتورهای همه، حقوق همه) همیشه کامل در همان یک JSON حاضرند؛ «Own» فقط در `hasPerm` هنگام رندر UI اعمال می‌شود (`lib/rules.ts:1535-1548`). هیچ row-level security واقعی، هیچ انکریپشن رکوردی و هیچ نشست کاربری مستقل وجود ندارد؛ روی یک ویندوزِ مشترک، هر کاربرِ «فعال» می‌تواند با یک سوئیچ (یا با localStorage — T-R10-01) به همهٔ داده برسد. |
| ۵ محل وقوع | `lib/rules.ts:1535-1548` (Own فقط در چک پرمیشن UI)، `lib/store.ts:551` (setData بی‌فیلتر)، `modules/UsersRoles.tsx:79-82` (سوئیچ کاربر بدون credential) |
| ۶ مراحل بازتولید | با کاربر «مشاهده‌گر»: ماژول کاربران را باز کنید و «ورود با این کاربر» را بزنید → هویت عوض می‌شود بدون هیچ رمزی؛ دادهٔ کامل اسناد دیگران از Reports/Ledger قابل مشاهده است |
| ۷ شواهد | کد واقعی بالا + خود اذعان برنامه: `modules/UsersRoles.tsx:147` — «برنامه تک‌کاربره روی مرورگر است؛ مدل نقش‌ها مطابق مدل مرجع شبیه‌سازی شده» |
| ۸ اثر | مالی/عملیاتی: بی‌معنا شدن تفکیک دسترسی در محیط چندنفرهٔ واقعی (اتاق حسابداری با یک PC مشترک) |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | رمز عبور برای هر کاربر + اعمال Own در توابع تولید/فیلتر داده (نه فقط UI) + ثبت createdBy الزامی روی همهٔ رکوردها |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/store.ts — اعمال Own در سطح داده\nexport function filterDataForViewer(data: Data, me: { perms: string[]; userId: string }): Data {\n  const canAll = me.perms.includes('get.*');\n  if (canAll) return data;\n  return { ...data,\n    sanads: data.sanads.filter(s => canAll || s.createdBy === me.userId || hasPerm(me.perms, 'get', 'sanad')),\n    invoices: data.invoices.filter(i => canAll || i.createdBy === me.userId || hasPerm(me.perms, 'get', 'invoice')),\n  };\n}\n``` |
| ۱۲ تست تأیید اصلاح | با نقش مشاهده‌گر، لیست اسناد فقط رکوردهای createdBy خودش را نشان دهد؛ تست e2e با دو کاربر — **آزمایش‌نشده** |

### T-R11-03 — یکپارچگی/انکارناپذیری ضعیف: «امضا»ی متنی و وضعیت سندِ قابل ویرایش

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R11-03 |
| ۲ نام کارشناس | agent-11 |
| ۳ حوزه | Integrity / Non-repudiation (OWASP A08) |
| ۴ شرح دقیق | `consolOriginSig` فقط چسباندن `docId:amount` است — هیچ کلید مخفی/HMAC در کار نیست؛ پس هر کسی می‌تواند پس از تائید روز، مبلغ را عوض و sig را بازسازد. status سند (قطعی/قفل) هم فیلدی در همان JSON است و با ویرایش localStorage (وکتور اثبات‌شده در T-R10-01) قابل تغییر است. برای یک سیستم مالی، زنجیرهٔ «مبلغ + امضا + وضعیت» باید با کلیدی بیرون‌از-دسترس مهاجم محافظت شود. |
| ۵ محل وقوع | `lib/rules.ts:1900-1903` (sig)، `lib/store.ts:84` (dayConfirms درون persist)، `lib/store.ts:551` |
| ۶ مراحل بازتولید | ۱) تائید یک روز در ماژول سند تجمیعی؛ ۲) در localStorage مقدار یک invoice.amount را تغییر دهید و sig متناظر در dayConfirms را با الگوی `docId:newAmount` بازسازید؛ ۳) UI انحراف را نشان نمی‌دهد |
| ۷ شواهد | کد واقعی `consolOriginSig`؛ وکتور دستکاری localStorage اثبات‌شده داینامیک در T-R10-01 (همان کلید persist)؛ تست کامل این سناریو: **آزمایش‌نشده** |
| ۸ اثر | مالی: جعل سکوت بهایی/تائید روز؛ حقوقی: فقدان انکارناپذیری در اختلافات |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | HMAC با کلید ذخیره‌شده در main process (safeStorage) یا زنجیرهٔ هش (هر تائید شامل hash تائید قبلی) |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/rules.ts — امضای HMAC با کلید بیرونی (از preload)\nexport async function consolOriginSigHmac(origins: ConsolOrigin[], secretHex: string): Promise<string> {\n  const enc = new TextEncoder();\n  const key = await crypto.subtle.importKey('raw', enc.encode(secretHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);\n  const msg = enc.encode(origins.map(o => `${o.docId}:${o.amount}`).sort().join('|'));\n  const sig = await crypto.subtle.sign('HMAC', key, msg);\n  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');\n}\n``` |
| ۱۲ تست تأیید اصلاح | دستکاری مبلغ با sig بازساختهٔ متنی باید باعث «عدم تطابق امضا» در UI شود — **آزمایش‌نشده** |

### T-R11-04 — مسیر `setData` بدون اعتبارسنجی اسکیم و بدون `fillMissing` (ریسک خرابی داده)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R11-04 |
| ۲ نام کارشناس | agent-11 |
| ۳ حوزه | صحت پایگاه داده |
| ۴ شرح دقیق | `fillMissing` (سازگارسازی نسخه‌ها) فقط در `migrate` و `onRehydrateStorage` اجرا می‌شود؛ اما بازگردانی JSON از Settings مستقیماً `setData(j.data)` می‌زند — یعنی یک بکاپ قدیمی/دستکاری‌شده بدون مهاجرت و بدون اعتبارسنجی آرایه‌ها داخل استور می‌نشیند و روابط (accountId/warehouseId/catId) می‌توانند ناسازگار شوند؛ گزارش‌ها بی‌سروصدا عدد غلط می‌دهند. |
| ۵ محل وقوع | `modules/Settings.tsx:68-80` (importJson)؛ `lib/store.ts:326-380` (fillMissing فقط در rehydrate) |
| ۶ مراحل بازتولید | ۱) از نسخهٔ قدیمی/دستی، فایلی با `{"data":{"sanads":[…]}}` بدون `warehouses` بسازید؛ ۲) «بازگردانی از فایل»؛ ۳) ماژول انبار/سند → مراجع شکسته |
| ۷ شواهد | ```ts\nconst j = JSON.parse(String(r.result));\nif (j.settings) setSetting(j.settings);\nif (j.data) setData(j.data);\n``` (Settings.tsx:73-75 — بدون هیچ چک اسکیم) |
| ۸ اثر | عملیاتی/مالی: خرابی خاموش داده، گزارش‌های ناسازگار؛ بازیابی سخت |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | عبور اجباری import از `fillMissing` + اعتبارسنجی آرایه‌های کلیدی + هشدار نسخه |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst REQUIRED: (keyof Data)[] = ['accounts','sanads','items','partners','counters'];\nconst importJson = (f: File | undefined) => {\n  if (!f) return;\n  const r = new FileReader();\n  r.onload = () => {\n    try {\n      const j = JSON.parse(String(r.result)) as { settings?: Partial<Settings>; data?: Partial<Data> };\n      if (j.data && REQUIRED.every(k => j.data![k] != null)) {\n        setData(fillMissing(j.data)); // نیاز به export شدن fillMissing از store\n        showToast('داده‌ها با سازگارسازی بازگردانی شد');\n      } else throw new Error('schema');\n    } catch { showToast('فایل نامعتبر است', 'bad'); }\n  };\n  r.readAsText(f);\n};\n``` |
| ۱۲ تست تأیید اصلاح | import یک بکاپ v4 → خروجی باید با آرایه‌های پیش‌فرض کامل شود؛ `npx tsc --noEmit` exit 0 |

### T-R11-05 — بدون مدیریت کوتا/خطای ذخیره‌سازی: شکست خاموش persist

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R11-05 |
| ۲ نام کارشناس | agent-11 |
| ۳ حوزه | ظرفیت/پایداری استور |
| ۴ شرح دقیق | persist از storage همگام پیش‌فرض استفاده می‌کند و هیچ هندلی برای QuotaExceededError یا JSON خراب ندارد؛ در رشد بلندمدت دادهٔ مالی (هزاران سند)، شکست نوشتن می‌تواند بی‌سروصدا آخرین تغییرات را از بین ببرد. فقط `components/DataList.tsx:117,120` برای کلیدهای صفحه‌بندی try/catch دارد. خرابی JSON خام localStorage نیز در تست این محیط اجرا نشد. |
| ۵ محل وقوع | `lib/store.ts:486-575` (persist بدون storage سفارشی/هندل خطا) |
| ۶ مراحل بازتولید | سناریو: پر کردن کوتا (~۵MB) سپس ثبت سند → رفتار: **آزمایش‌نشده**؛ تحلیل ایستا: هیچ catch در مسیر persist |
| ۷ شواهد | کد persist بالا؛ تنها try/catch موجود در DataList |
| ۸ اثر | عملیاتی: از دست رفتن خاموش تراکنش‌ها؛ اعتماد کاربر |
| ۹ شدت و اولویت | **کم‌اهمیت** — P3 |
| ۱۰ راهکار پیشنهادی | استورج سفارشی با try/catch + اندازه‌سنج + هشدار UI «فضا پر است — بکاپ بگیرید» |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst safeLocalStorage: StateStorage = {\n  getItem: (n) => { try { return localStorage.getItem(n); } catch { return null; } },\n  setItem: (n, v) => {\n    try { localStorage.setItem(n, v); }\n    catch { useStore.getState().showToast('ذخیره‌سازی ناموفق — فضا پر است؛ خروجی JSON بگیرید', 'bad'); throw new Error('quota'); }\n  },\n  removeItem: (n) => { try { localStorage.removeItem(n); } catch {} },\n};\n``` |
| ۱۲ تست تأیید اصلاح | شبیه‌سازی کوتا (نوشتن ۶MB) → toast هشدار و عدم پرتاب خطا — **آزمایش‌نشده** |

### T-R11-06 — فقدان مکانیزم نسخه‌بندی/بازیابی نقطه‌ای در سطح «پایگاه داده»

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R11-06 |
| ۲ نام کارشناس | agent-11 |
| ۳ حوزه | قابلیت‌های DB پایه |
| ۴ شرح دقیق | هیچ نسخهٔ زمانی (snapshot روزانه درون‌برنامه‌ای)، هیچ WAL/تاریخچهٔ تغییر، و هیچ مکانیزم خنثی‌سازی خرابی وجود ندارد؛ تنها «پایگاه دادهٔ» برنامه یک JSON تک‌کلیدی است. برای ERP مالی حداقل یک snapshot خودکار چرخشی (۳ نسخهٔ آخر) لازم است. جزئیات در گزارش نقش ۱۴ (T-R14-03) توسعه یافته است. |
| ۵ محل وقوع | کل مخزن (غیاب)؛ `lib/store.ts:554-556` |
| ۶ مراحل بازتولید | جستجوی "snapshot|backup" در lib/ → فقط exportJson دستی در Settings |
| ۷ شواهد | `rg -n "snapshot|wal|backup" lib electron` → بدون نتیجهٔ معنادار |
| ۸ اثر | عملیاتی: RPO نامحدود (هر لحظهٔ آخر از دست می‌رود، همه‌چیز) |
| ۹ شدت و اولویت | **پیشنهاد توسعه** |
| ۱۰ راهکار پیشنهادی | snapshot چرخشی روزانه در persist دوم (`tarazman-er-snapshot`) |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst SNAPSHOT_KEY = 'tarazman-er-snapshot';\nexport function takeDailySnapshot(): void {\n  const cur = localStorage.getItem('tarazman-er-v1');\n  if (!cur) return;\n  const today = todayStr();\n  const snaps = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || '[]') as { date: string; body: string }[];\n  if (snaps[0]?.date === today) return;\n  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify([{ date: today, body: cur }, ...snaps].slice(0, 3)));\n}\n``` |
| ۱۲ تست تأیید اصلاح | دو روز تست → دو snapshot؛ بازگردانی دستی از snapshot → دیتا سالم |

---

## جمع‌بندی نقش ۱۱

از منظر «پایگاه داده»، این پروژه یک JSON متنی در localStorage است: بدون رمزنگاری در rest (بحرانی برای دادهٔ مالی)، بدون جداسازی چندکاربرهٔ واقعی، با «امضا»ی جعل‌پذیر و وضعیت سندِ قابل ویرایش، و بدون هندل خطای استور. سه یافتهٔ بحرانی/بسیارمهم با هم یک پیام دارند: حفاظت‌های فعلی در لایهٔ UI هستند نه در لایهٔ داده. توصیهٔ کلیدی: انتقال نگهداشت به استورج رمزشدهٔ مبتنی بر `safeStorage`/master-password، HMAC روی تائید روز، و snapshot چرخشی. هماهنگ با یافته‌های agent-09 (T-R09-01)، agent-10 (T-R10-01) و agent-14 (T-R14-01/02/03).
