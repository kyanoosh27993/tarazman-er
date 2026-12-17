# گزارش ممیزی — نقش ۱۲: متخصص امنیت IAM (هویت و مدیریت دسترسی)

| سربرگ | مقدار |
|---|---|
| گروه | گروه ۲ (نقش‌های ۹ تا ۱۴) — امنیت و زیرساخت |
| پروژه | tarazman-er — ERP حسابداری فارسی RTL (Electron دسکتاپ + وب Next.js) |
| نسخه / کامیت | 5.9.0 / f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| دامنه نقش | احراز هویت واقعی؟ اعمال (enforce) نقش‌ها/مجوزها در UsersRoles؟ تفکیک وظایف |
| روش | ایستا + تست داینامیک محلی (چرخهٔ هویت و گیتینگ)؛ کد تغییر نکرد |

---

## الف) ممیزی بیرونی — استانداردهای مرجع (تحقیق وب)

| مرجع | نکته مرتبط | لینک | تاریخ دسترسی | نتیجه دسترسی |
|---|---|---|---|---|
| OWASP Top 10 (2021) | A07 Identification and Authentication Failures؛ A01 Broken Access Control | https://owasp.org/Top10/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP ASVS | V2.1 (رمز عبور امن)، V2.4 (مدیریت نشست)، V4.1 (Generic Access Control)، V4.2 (تغییرپذیری سطح دسترسی باید سمت قابل‌اعتماد اعمال شود) | https://owasp.org/www-project-application-security-verification-standard/ | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Cheat Sheet — Authentication | الزام‌های حداقلی احراز هویت (رمز، مدیریت نشست، قفل حساب) | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| OWASP Cheat Sheet — Authorization | «Deny by default»؛ اعمال دسترسی در لایهٔ قابل‌اعتماد؛ فاصلهٔ UI-gating تا enforce واقعی | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |
| CIS Benchmarks (CIS Controls v8) | کنترل ۵ (Account Management)، کنترل ۶ (Access Control Management) — مدیریت حساب/دسترسی در سیستم‌های محلی | https://www.cisecurity.org/cis-benchmarks | ۱۴۰۵/۰۹/۲۶ | HTTP 403 برای fetch خودکار (محدودیت ربات) — نقل مستقیم ادعا نمی‌شود |
| MDN Web Storage | در دسترس بودن وضعیت نشستِ ذخیره‌شده برای دستکاری | https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API | ۱۴۰۵/۰۹/۲۶ | HTTP 200 |

---

## ب) ممیزی درونی — شواهد کد

1. **مدل کاربر بدون هیچ احراز هویتی:** `lib/rules.ts:1519-1520`
   ```ts
   export type Role = { id: string; title: string; perms: string[] };
   export type User = { id: string; username: string; fullName: string; roleId: string; active: boolean };
   ```
   — فیلد رمز/نشست/توکن وجود ندارد.
2. **تعویض هویت با یک کلیک:** `modules/UsersRoles.tsx:79-82`
   ```ts
   const switchTo = (userId: string) => {
     setSetting({ currentUserId: userId });
     showToast('کاربر فعال تغییر کرد — پرمیشن‌های نقش جدید اعمال شد');
   };
   ```
   و دکمهٔ آن برای همهٔ کاربران: `UsersRoles.tsx:137` — `<MetalButton size="sm" onClick={() => switchTo(u.id)}>ورود با این کاربر</MetalButton>`؛ همچنین سوئیچ از `modules/Settings.tsx:89-93`.
3. **کاربر پیش‌فرض = مدیر:** `lib/store.ts:566-569` — `if (!state.settings.currentUserId && state.data.users.length) { state.settings.currentUserId = state.data.users[0].id; }` (اولین کاربر seed = admin با `*.*`، `store.ts:277-279`).
4. **موتور hasPerm فقط UI-gate است:** `lib/rules.ts:1535-1548`؛ مصرف‌کننده‌ها فقط دکمه‌ها را می‌بندند (مثال `modules/Sanad.tsx:21-26`).
5. **اذعان خود برنامه به نمایشی بودن:** `modules/UsersRoles.tsx:147` — «برنامه تک‌کاربره روی مرورگر است؛ مدل نقش‌ها مطابق مدل مرجع شبیه‌سازی شده».
6. **گیتینگ ناقص داخل همان ماژول IAM:** `UsersRoles.tsx:167-171`
   ```tsx
   <div className="toolbar" style={{ gap: 5 }}>
     <MetalButton size="icon" icon="edit" onClick={() => setRoleModal({ ...r })} />
     {isAdmin && <MetalButton size="icon" icon="trash" variant="danger" onClick={() => delRole(r)} />}
   </div>
   ```
   — ویرایش نقش بدون شرط isAdmin؛ `saveRole` (52-63) هم چک نمی‌کند.
7. **منو بدون فیلتر پرمیشن:** `modules/registry.tsx:143` (آیتم «کاربران و نقش‌ها») و `components/Desktop.tsx:81-97` (رندر MENU بدون چک perms).

---

## یافته‌ها

### T-R12-01 — IAM بدون Identification: هویت = یک انتخابگر UI (بدون رمز، بدون نشست)

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R12-01 |
| ۲ نام کارشناس | متخصص IAM (agent-12) |
| ۳ حوزه | احراز هویت (A07، ASVS V2/V4) |
| ۴ شرح دقیق | «ورود» در این ERP در واقع «انتخاب از لیست» است: هر کسی هر کاربری را برمی‌گزیند (همراه با هشدار خودش: «پرمیشن‌های نقش جدید اعمال شد») و هیچ چیزی اثبات نمی‌شود. کاربر پیش‌فرض هم مدیر است و اگر id نامعتبر باشد fallback به مدیر کامل می‌رود. در تست داینامیک، تعویض هویت بدون هیچ اعتبارنامه‌ای انجام شد و با دستکاری localStorage هم ارتقای کامل به دست آمد. |
| ۵ محل وقوع | `lib/rules.ts:1520`؛ `modules/UsersRoles.tsx:79-82,137`؛ `modules/Settings.tsx:89-93`؛ `lib/store.ts:566-569,623` |
| ۶ مراحل بازتولید | ۱) اجرای اپ؛ ۲) ماژول «کاربران و نقش‌ها» (منو برای همه باز است)؛ ۳) کلیک «ورود با این کاربر» → هویت عوض شد بدون رمز؛ ۴) وکتور دوم: مقدار `currentUserId` را در localStorage به id ناموجود تغییر دهید → مدیر کامل |
| ۷ شواهد | **داینامیک انجام‌شده (محلی، ۱۴۰۵/۰۹/۲۶):** پس از `currentUserId='attacker-bogus-id'` + reload → `ADMIN_BUTTONS:["کاربر جدید","نقش جدید"] | NO_GATING_HINT`؛ کد واقعی switchTo بالا |
| ۸ اثر | امنیتی/مالی: پاسخ‌گویی صفر (همه می‌توانند «هسابدار» یا «مدیر» باشند)؛ در ممیزی مالی/مالیاتی، سوابق «کاربر فعال» بی‌اعتبار است |
| ۹ شدت و اولویت | **بحرانی** — P0 |
| ۱۰ راهکار پیشنهادی | رمز عبور hash‌شده برای هر کاربر + صفحهٔ قفل در شروع و پس از timeout + لاگ تلاش ورود |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/rules.ts + UI\nexport type User = { id: string; username: string; fullName: string; roleId: string; active: boolean; passwordHash?: string /* pbkdf2$iters$salt$hash */ };\nexport async function verifyPassword(u: User, password: string): Promise<boolean> {\n  if (!u.passwordHash) return false;\n  const [, iters, salt, hash] = u.passwordHash.split('$');\n  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);\n  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: Uint8Array.from({ length: 16 }, (_, i) => parseInt(salt.slice(i * 2, i * 2 + 2), 16)), iterations: Number(iters), hash: 'SHA-256' }, key, 256);\n  const hex = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');\n  return hex === hash;\n}\n``` |
| ۱۲ تست تأیید اصلاح | «ورود با این کاربر» بدون رمز ناموفق شود؛ ورود با رمز درست موفق؛ تکرار وکتور localStorage دیگر مدیر نمی‌دهد (چون currentPerms fallback ندارد) — پس از اصلاح بازتست داینامیک |

### T-R12-02 — Enforce کلاینت‌ساید: مدل پرمیشن «شبیه‌سازی‌شده» و دورزدنی

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R12-02 |
| ۲ نام کارشناس | agent-12 |
| ۳ حوزه | اعمال دسترسی (A01، ASVS V4.2، Authorization Cheat Sheet) |
| ۴ شرح دقیق | تمام کنترل دسترسی، انتخابگرهای `disabled` و چک‌های `hasPerm` در renderer است و لایه‌ای بین داده و UI نیست؛ OWASP صریحاً می‌گوید کنترل دسترسی باید در لایهٔ قابل‌اعتماد اعمال شود. در معماری بدون سرور، «قابل‌اعتماد» فقط می‌تواند main process باشد؛ اما main فقط pdf:save دارد و از دسترسی بی‌خبر است. خود برنامه هم در hint-box نوشته «شبیه‌سازی شده». نتیجه: هر نقطهٔ نوشتن (`setData` از هر ماژول، importJson، ویرایش localStorage) دور زدنِ کامل مدل است. |
| ۵ محل وقوع | `lib/rules.ts:1535-1548`؛ مصرف‌کننده‌ها: `modules/Sanad.tsx:21-26`، `modules/Invoices.tsx:19-20` و…؛ `lib/store.ts:551` (setData بی‌حفاظ) |
| ۶ مراحل بازتولید | با نقش «فقط مشاهده‌گر»: کنسول → دستکاری persist (بنگرید T-R10-01) یا import فایل JSON شامل رکورد سند → دادهٔ غیرمجاز ثبت شد |
| ۷ شواهد | کد بالا + اذعان `UsersRoles.tsx:147`؛ تست دستکاری persist انجام‌شده در agent-10 (همان وکتور)؛ تست import با نقش محدود: **آزمایش‌نشده** |
| ۸ اثر | امنیتی/مالی: اعتبار نقش‌ها در برابر کاربر آگاه = صفر؛ فقط مانع اشتباه سهوی است |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | انتقال «نوشتن حساس» (حذف/تغییر اسناد قطعی، مدیریت کاربران، import) به IPCهای محافظت‌شدهٔ main با چک نقش از سمت main |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// electron/main.cjs (TS) — دروازهٔ داده\nipcMain.handle('data:mutate', (_e, op: { kind: 'deleteSanad' | 'importJson'; payload: unknown }) => {\n  const actor = resolveActiveUser(); // از نگاشت امن نشست (نه از renderer)\n  if (!can(actor, op.kind)) return { ok: false, error: 'دسترسی رد شد' };\n  /* اعمال عملیات در main و بازگشت snapshot معتبر */\n  return { ok: true };\n});\n``` |
| ۱۲ تست تأیید اصلاح | از renderer با نقش مشاهده‌گر، فراخوانی مستقیم IPC حساس باید رد شود — **آزمایش‌نشده** |

### T-R12-03 — حفرهٔ درون خود ماژول IAM: ویرایش نقش برای غیرمدیر باز است

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R12-03 |
| ۲ نام کارشناس | agent-12 |
| ۳ حوزه | کنترل دسترسی مدیریت نقش (A01) |
| ۴ شرح دقیق | در جدول نقش‌ها، دکمهٔ ویرایش (`icon="edit"`) بدون شرط `isAdmin` رندر می‌شود و `saveRole` هم هیچ چک پرمیشنی ندارد؛ فقط «حذف» گیت شده است. بنابراین کاربر «فقط مشاهده‌گر» می‌تواند مودال ویرایش را باز کند، نقش خودش را به `*.*` ارتقا دهد و ذخیره کند — ارتقای ممیزه درون همان UI بدون هیچ دستکاری کنسول. |
| ۵ محل وقوع | `modules/UsersRoles.tsx:167-171` (دکمهٔ edit بدون شرط)؛ `UsersRoles.tsx:52-63` (saveRole بدون چک)؛ مقایسه با 153 و 170 (جایی که isAdmin رعایت شده) |
| ۶ مراحل بازتولید | ۱) با کاربر hesabdar/مشاهده‌گر وارد ماژول شوید؛ ۲) روی نقش «مدیر سیستم»/خودتان دکمهٔ مداد را بزنید؛ ۳) پرمیشن سریع «مدیر کامل» را بزنید و «ذخیره نقش»؛ ۴) toast «نقش ویرایش شد» |
| ۷ شواهد | کد واقعی بالا؛ تست UI این سناریو با مرورگر: **آزمایش‌نشده** (ساختار کد کافی و روشن است) |
| ۸ اثر | امنیتی/مالی: ارتقای خودمجاز؛ نقض اصل حداقل دسترسی |
| ۹ شدت و اولویت | **بسیار مهم** — P1 |
| ۱۰ راهکار پیشنهادی | گیت ویرایش با isAdmin + چک دوباره در saveRole |
| ۱۱ نمونه کد اصلاح TypeScript | ```tsx\n<MetalButton size="icon" icon="edit" disabled={!isAdmin} title={isAdmin ? 'ویرایش نقش' : 'بدون پرمیشن ویرایش نقش'} onClick={() => isAdmin && setRoleModal({ ...r })} />\n// و در saveRole:\nconst saveRole = () => {\n  if (!isAdmin) { showToast('پرمیشن ویرایش نقش را ندارید', 'bad'); return; }\n  /* ...ادامه بدون تغییر... */\n};\n``` |
| ۱۲ تست تأیید اصلاح | با مشاهده‌گر: دکمهٔ edit disable و saveRole پیام رد؛ با admin: بدون تغییر — بازتست UI |

### T-R12-04 — `canManageSettings` محاسبه ولی بی‌استفاده: پشتیبان‌گیری/پاک‌سازی بدون کنترل دسترسی

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R12-04 |
| ۲ نام کارشناس | agent-12 |
| ۳ حوزه | کنترل دسترسی تنظیمات (SoD) |
| ۴ شرح دقیق | متغیر `canManageSettings` با پرمیشن‌های settings ساخته می‌شود اما هیچ‌جای فایل استفاده نمی‌شود؛ دکمه‌های «خروجی JSON»، «بازگردانی از فایل»، «پاک‌سازی کامل» و «بازنشانی به نمونه» برای هر کاربرِ فعال باز است — حتی مشاهده‌گر می‌تواند کل پایگاه داده را پاک کند یا فایل نامعتبر بازیابی کند. |
| ۵ محل وقوع | `modules/Settings.tsx:82` (تعریف بی‌استفاده)، `Settings.tsx:222-231` (پنل بدون گیت) |
| ۶ مراحل بازتولید | جستجوی `canManageSettings` در Settings.tsx → فقط خط 82؛ با کاربر مشاهده‌گر: دکمهٔ «پاک‌سازی کامل» قابل کلیک است |
| ۷ شواهد | ```ts\nconst canManageSettings = me.perms.includes('*.*') || me.perms.some(p => p.startsWith('update.settings') || p.startsWith('create.settings'));\n``` (خط 82 — و هیچ ارجاع دیگر) |
| ۸ اثر | عملیاتی/مالی: تخریب یا خرابی داده توسط کاربر کم‌دسترسی؛ نقض تفکیک وظایف |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | گیت واقعی پنل پشتیبان‌گیری با همان متغیر |
| ۱۱ نمونه کد اصلاح TypeScript | ```tsx\n<Panel icon="save" title="پشتیبان‌گیری داده‌ها" actions={canManageSettings ? undefined : <Badge kind="dim">فقط‌خواندنی</Badge>}>\n  {canManageSettings ? (\n    <div className="toolbar">{/* دکمه‌های export/import/reset */}</div>\n  ) : (\n    <div className="hint-box">برای پشتیبان‌گیری و پاک‌سازی پرمیشن settings لازم است.</div>\n  )}\n</Panel>\n``` |
| ۱۲ تست تأیید اصلاح | با مشاهده‌گر: پنل فقط‌خواندنی؛ با admin: دکمه‌ها فعال — بازتست UI |

### T-R12-05 — پرچم `active:false` هیچ‌جا enforce نمی‌شود

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R12-05 |
| ۲ نام کارشناس | agent-12 |
| ۳ حوزه | چرخهٔ حیات حساب (A07، CIS کنترل ۵) |
| ۴ شرح دقیق | کاربر غیرفعال می‌سازید؟ نه `currentPerms` چک `active` دارد، نه `switchTo`، نه Select کاربر فعال در Settings (همهٔ کاربران را لیست می‌کند). پس «غیرفعال‌سازی» صرفاً نمایشی است؛ خروج کارمند از شرکت عملاً محافظتی ایجاد نمی‌کند. |
| ۵ محل وقوع | `lib/store.ts:620-626` (بدون چک active)؛ `modules/UsersRoles.tsx:79-82` (switchTo بدون چک)؛ `modules/Settings.tsx:90-92` (لیست همهٔ کاربران) |
| ۶ مراحل بازتولید | ۱) کاربر X را غیرفعال کنید؛ ۲) از Settings او را انتخاب کنید → فعال می‌شود با تمام پرمیشن‌های نقش |
| ۷ شواهد | کد `currentPerms`: `const u = s.data.users.find(x => x.id === uid2);` — بدون شرط active (store.ts:622) |
| ۸ اثر | امنیتی/مالی: حساب خروجی‌کرده همچنان دست کامل دارد |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | چک active در همهٔ مسیرهای انتخاب هویت |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\nconst switchTo = (userId: string) => {\n  const u = data.users.find(x => x.id === userId);\n  if (!u?.active) { showToast('کاربر غیرفعال — ورود مجاز نیست', 'bad'); return; }\n  setSetting({ currentUserId: userId });\n};\n// Settings.tsx — فقط کاربران فعال:\noptions={data.users.filter(u => u.active || u.id === settings.currentUserId).map(u => ({ value: u.id, label: `${u.fullName} (${u.username})` }))}\n``` |
| ۱۲ تست تأیید اصلاح | غیرفعال کردن کاربر → نامش از انتخابگر حذف شود و سوئیچ مستقیم رد شود |

### T-R12-06 — تفکیک وظایف ناقص: ثبت‌کننده = قطعی‌کننده؛ تأییدکنندگان فقط سرنام چاپ

| فیلد | محتوا |
|---|---|
| ۱ شناسه | T-R12-06 |
| ۲ نام کارشناس | agent-12 |
| ۳ حوزه | SoD / چرخهٔ تأیید (ASVS V4، اصول حسابداری) |
| ۴ شرح دقیق | نقش پیش‌فرض «حسابدار» هم `create.sanad` دارد هم `define.sanad` (`store.ts:274`) — یعنی همان فرد سند را ثبت و قطعی می‌کند؛ هیچ قاعده‌ای ثبت‌کننده را از قطعی‌کننده جدا نمی‌کند. «تأییدکنندگان خروجی» (`store.ts:285-290`) فقط فهرست متنی برای سربرگ چاپ است؛ هیچ جریان تأیید دو-مرحله‌ای واقعی با هویت مستقل وجود ندارد و `dayConfirms.by` هم فقط رشتهٔ آزاد است. |
| ۵ محل وقوع | `lib/store.ts:272-276` (seed نقش‌ها)، `store.ts:285-290` (verifiers)، `lib/store.ts:84` (dayConfirms)، `modules/DailyConsolidated.tsx:41` (`by: me.fullName`) |
| ۶ مراحل بازتولید | با حسابدار: سند بسازید و همان لحظه قطعی کنید — هیچ نقطهٔ ویرگول/غیریت وجود ندارد |
| ۷ شواهد | کد seed بالا؛ جستجوی شرط «registerer≠approver» در مخزن → غیاب |
| ۸ اثر | مالی/کنترلی: فرصت تقلب تک‌نفره (ساخت جعل و قطعی آن)؛ در ممیزی مالی نقص کنترلی مستند می‌شود |
| ۹ شدت و اولویت | **متوسط** — P2 |
| ۱۰ راهکار پیشنهادی | قاعدهٔ maker-checker: قطعی سند فقط با کاربری متفاوت از createdBy؛ الزام هویت مستقل برای تائید روز |
| ۱۱ نمونه کد اصلاح TypeScript | ```ts\n// lib/rules.ts — قاعدهٔ maker-checker\nexport function canFinalizeSanad(me: { userId: string; perms: string[] }, s: Sanad): { ok: boolean; msg: string } {\n  if (!hasPerm(me.perms, 'define', 'sanad')) return { ok: false, msg: 'پرمیشن قطعی را ندارید' };\n  if (s.createdBy && s.createdBy === me.userId) return { ok: false, msg: 'قطعی توسط ثبت‌کننده مجاز نیست — کاربر دوم لازم است' };\n  return { ok: true, msg: '' };\n}\n``` |
| ۱۲ تست تأیید اصلاح | با همان کاربرِ سازنده، دکمهٔ قطعی رد شود؛ با کاربر دوم موفق — بازتست UI |

---

## جمع‌بندی نقش ۱۲

پاسخ صریح به پرسش مأموریت: **خیر — احراز هویت واقعی وجود ندارد** و مدل UsersRoles در بهترین حالت یک UI-gate «شبیه‌سازی‌شده» است (خود برنامه هم اذعان کرده). سه لایهٔ شکست زنجیره‌ای دارند: هویت (انتخابگر بی‌رمز — T-R12-01)، enforce (فقط renderer — T-R12-02)، و حتی درون همان UI هم حفرهٔ ویرایش نقش برای غیرمدیر (T-R12-03) و متغیر بی‌استفادهٔ canManageSettings (T-R12-04). پرچم active و تفکیک وظایف هم نمایشی‌اند (T-R12-05/06). مسیر اصلاح: رمز + قفل نشست → دروازهٔ نوشتن در main process → رفع حفره‌های in-module → maker-checker. هماهنگ کامل با T-R09-01 و T-R10-01.
