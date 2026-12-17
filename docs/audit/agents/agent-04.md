# گزارش ممیزی — نقش ۴: متخصص پایگاه داده (localStorage به‌مثابه پایگاه داده)

| مورد | مقدار |
|---|---|
| گروه ممیزی | گروه ۱ — معماری و مهندسی |
| نقش | ۴ — متخصص پایگاه داده |
| نسخه ممیزی‌شده | 5.9.0 / کامیت f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ |
| روش | تحلیل ایستا؛ منابع وب برای محدودیت‌های localStorage و الگوی persist |

---

## الف) ممیزی بیرونی

منابع وب (تاریخ دسترسی: ۱۴۰۵/۰۹/۲۶):

1. **MDN — Web Storage API** — `https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API` (عنوان: «Web Storage API - Web APIs | MDN»، دسترسی موفق): سقف معمولی ذخیره‌سازی ~۵MB به‌ازای origin؛ رشته‌های UTF-16؛ دسترسی همگام و بلاک‌کننده؛ شکست `setItem` با استثنا — یعنی «پایگاه داده» بدون قید، ایندکس، تراکنش بلوکی، یا کنترل هم‌روندی.
2. **Zustand — Persisting store data** — `https://zustand.docs.pmnd.rs/integrations/persisting-store-data` (دسترسی موفق): persist پیش‌فرض کل state را serialize می‌کند؛ `partialize` برای محدودسازی و `storage` سفارشی برای آداپتر وجود دارد — این پروژه از هیچ‌کدام استفاده نکرده (`lib/store.ts:552-575`).
3. **سپیدار** — `https://www.sepidarsystem.ir/` (دسترسی موفق): در سیستم‌های مرجع ایرانی، داده حسابداری روی RDBMS با ایندکس/قیود/دسترسی هم‌زمان چندکاربره است؛ در ترازمان معادل همه این‌ها باید با کد نرم‌افزاری جبران شود.

**جمع‌بندی مقایسه:** انتخاب localStorage برای اپ دسکتاپ آفلاین قابل‌دفاع است (پایداری origin در پروتکل سفارشی `app://` — `electron/main.cjs:14-17,63-66`)، اما «schema» این پروژه عملاً یک JSON Blob تک‌کلیدی است؛ قیود و یکپارچگی به کد اپلیکیشن منتقل شده‌اند (بازرس داخلی `integrationAudit` — جایگزین FK) و این جابجایی تا امروز با انضباط حفظ شده است.

## ب) ممیزی درونی

فایل‌ها و رفتار واقعی (schema و مهاجرت):

- **Schema (بدون سند جداگانه):** `lib/store.ts:56-91` — `Data` با ۳۰+ آرایه موازی: `accounts, sanads, treasuries, items, partners, invoices, checks, petty, employees, payrolls, proformas, invCounts, moadian, reminders, smsLog, floatGroups, floats, verifiers, roles, users, warehouses, wareMoves, currencies, guarantees, checkbooks, productions, itemGroups, itemSubs, itemCats, dayConfirms, counters`. روابط با شناسه: `sanadId`، `fromInvoiceId`، `linkedInvoiceId`، `wareMoveIds`، `partnerId`، `catId` (`lib/rules.ts:105-168,1590-1607`).
- **ذخیره‌سازی:** `lib/store.ts:552-575` — `persist` با `name: 'tarazman-er-v1'`، `version: 5`، `migrate`، `onRehydrateStorage`. بدون `partialize` → کل state شامل `windows` (x/y/z پنجره‌ها)، `toast`، `zTop`، `ready` هم در همان کلید ذخیره می‌شود.
- **مهاجرت:** `lib/store.ts:417-458` (`fillMissing`) + `lib/store.ts:461-482` (`ensureDefaultAccounts`). دو نقطه اجرا: `lib/store.ts:557-560` (`migrate`) و `lib/store.ts:562-570` (`onRehydrateStorage` دوباره `fillMissing` می‌زند) — یعنی هر راه‌اندازی، دو بار پیمایش/کپی کامل داده (`JSON.parse(JSON.stringify(emptyData))` در خط ۴۱۹).
- **نرمال‌سازی:** داده ترجیحاً «مبدأ-محور» است (قاعده ماده ۴ قانون یکپارچگی: فاکتور مبدأ شمرده می‌شود، حواله نمایشی با فلگ‌های `fromInvoiceId/linkedInvoiceId` در `lib/rules.ts:1624-1679`) — تصمیم درست ضد دوبارشماری، اما معنی‌اش این است که موجودی هیچ‌وقت ذخیره نمی‌شود و همیشه با پیمایش O(n) محاسبه می‌گردد (`bookStock`, `warehouseStock`, `weightedAvgCost` — `lib/rules.ts:1624-1697`). «ایندکس» فقط Mapهای useMemo در ماژول‌هاست (`modules/Invoices.tsx:22-24`).
- **قیود:** قیود دامنه (تراز سند: `Sanad.tsx:83`؛ وضعیت صیاد: `SAYAD_TRANSITIONS` در `lib/rules.ts:427-437`) و قیود ارجاعی در بازرس `integrationAudit` (`lib/rules.ts:1774-1866`) — همگی runtime-level، نه storage-level.
- **شکاف قید ارجاعی واقعی:** `modules/Partners.tsx:53-60` — حذف طرف‌حساب فقط `invoices` و `checks` را چک می‌کند؛ در حالی که `GuaranteeDoc.partnerId` (`lib/rules.ts:486-502`) و `Proforma` هم طرف‌حساب دارند (`lib/rules.ts:1300-1318`) → حذفِ ممکن با orphan partnerId.
- **پشتیبان‌گیری:** `modules/Settings.tsx:60-73` — خروجی/ورودی JSON کامل `{ settings, data }`؛ خوب، اما دستی و بدون سرنخ نسخه schema داخل فایل پشتیبان.
- **حجم/سقف:** هیچ سنجش حجم کلیدی (`key.length`)، هیچ هشدار سقف، هیچ فشرده‌سازی؛ متن فارسی در UTF-16 دو بایت/کاراکتر است.

## یافته‌ها

### T-R04-01

1. **شناسه:** T-R04-01
2. **نام کارشناس:** متخصص پایگاه داده
3. **حوزه تخصصی:** ظرفیت ذخیره‌سازی و دوام داده
4. **شرح دقیق:** کل عمر مالی کسب‌وکار (همه اسناد، فاکتورها، حواله‌ها، لاگ پیامک، تاریخچه صیاد) در **یک** کلید JSON در localStorage با سقف ~۵MB (منبع الف-۱) زندگی می‌کند. رشد داده در ERP خطی و بی‌پایان است؛ با سقف فعلی، یک کسب‌وکار فعال چند ساله با خروجی‌های PDF/چاپ مکرر به مرز می‌رسد. برنامه هیچ سنجه‌ای از حجم ندارد، هشدار نمی‌دهد، و روی شکست `setItem` بی‌صدا می‌ماند (پوشش نقش ۲ — T-R02-03). نتیجه نهایی سناریو: توقف خاموش ثبت داده یا از دست رفتن رکورد.
5. **محل وقوع:** `lib/store.ts:555` (کلید واحد)، `modules/Settings.tsx:60-66` (تنها مسیر تخلیه = پشتیبان دستی)
6. **مراحل بازتولید:** شبیه‌سازی: اندازه فعلی localStorage با `JSON.stringify(useStore.getState()).length` در کنسول؛ رشد با ورود روزانه ~۵۰ سند → تخمین مرز ۵MB (دقیق در ممیزی اجرا نشد — **آزمایش‌نشده**).
7. **شواهد:** کد `lib/store.ts:552-575`؛ مستند MDN (الف-۱)؛ PROGRESS.md نشان می‌دهد حتی داده آزمایشی یک روز کاری شامل ۹ سند + ۸ حواله شده (نسخه ۵.۸) — شیب رشد واقعی.
8. **اثر:** مالی — توقف/از دست رفتن ثبت مالی؛ عملیاتی — از کار افتادن کامل اپ در نقطه سقف.
9. **شدت و اولویت:** بحرانی — اولویت ۱ (تقسیم‌بندی ذخیره‌سازی الزامی پیش از وعده «حسابداری چندساله»).
10. **راهکار پیشنهادی:** کوتاه‌مدت: سنجش حجم + هشدار در ۷۰٪ سقف + هشدار پشتیبان؛ میان‌مدت: انتقال `data` به IndexedDB (سقف بسیار بزرگ‌تر، async) با آداپتر (پیوند با T-R01-04)، نگه داشتن settings در localStorage؛ لاگ پیامک و تاریخچه‌های صوتی صیاد را با سیاست برش (retention) محدود کن.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/storage-health.ts — سنجش و هشدار سقف (کوتاه‌مدت، بدون تغییر ذخیره‌ساز)
export function storageUsage(): { bytes: number; warn: boolean } {
  const raw = localStorage.getItem('tarazman-er-v1') || '';
  const bytes = raw.length * 2; // UTF-16
  const QUOTA = 5 * 1024 * 1024;
  return { bytes, warn: bytes > QUOTA * 0.7 };
}
// Desktop.tsx: در onRehydrateStorage بعد از ready:
// const u = storageUsage();
// if (u.warn) showToast(`حجم داده نزدیک سقف localStorage است (${Math.round(u.bytes / 1048576)}MB از ~5MB) — پشتیبان بگیرید`, 'bad');
```

12. **تست تأیید اصلاح:** در یک build توسعه، درج دستی `localStorage.setItem('tarazman-er-v1', bigJson)` تا ۷۰٪ سقف → هشدار در startup؛ سپس پشتیبان JSON از Settings و بازخوانی موفق (قابلیت موجود `Settings.tsx:60-73`).

### T-R04-02

1. **شناسه:** T-R04-02
2. **نام کارشناس:** متخصص پایگاه داده
3. **حوزه تخصصی:** تفکیک داده پایدار از وضعیت گذرا (schema hygiene)
4. **شرح دقیق:** در همان کلید پایدارِ حسابداری، وضعیت‌های کاملاً گذرای UI هم ذخیره می‌شوند: `windows` (مختصات x/y/w/h/z همه پنجره‌های باز)، `toast`، `zTop`، `single`، `ready` (`lib/store.ts:75-92` تعریف؛ بدون partialize در `lib/store.ts:552-575`). پیامدها: (۱) حجم کلید بی‌مورد بزرگ می‌شود؛ (۲) هر drag پنجره کل JSON حسابداری را بازنویسی می‌کند (پیوند با T-R08-01)؛ (۳) در crash وسط کار، بازیابی از وضعیت پنجره‌های نیمه‌باز آغاز می‌شود که می‌تواند UI را در وضعیت غیرمنتظره بگذارد؛ (۴) نسخه‌گذاری schema داده (version 5) در گره‌ای می‌آید که بخشی از payload آن UI است.
5. **محل وقوع:** `lib/store.ts:552-575` (persist بدون partialize)؛ تعریف `windows/toast/zTop` در `lib/store.ts:75-98`
6. **مراحل بازتولید:** در کنسول: `JSON.parse(localStorage.getItem('tarazman-er-v1')).state.windows` → مختصات پنجره‌ها در دیسک؛ drag پنجره → طول رشته کلید تغییر می‌کند.
7. **شواهد:** کد؛ مستند Zustand persist (الف-۲) که partialize را برای دقیقاً همین سناریو فراهم کرده؛ **آزمایش‌نشده اجرایی** (تحلیل ایستا قطعی است).
8. **اثر:** عملیاتی — I/O بی‌مورد سنگین و بازیابی آشفته پس از crash.
9. **شدت و اولویت:** متوسط — اولویت ۲.
10. **راهکار پیشنهادی:** `partialize` به `{ settings, data }` + پذیرش از دست رفتن چیدمان پنجره‌ها بین نشست‌ها (رفتار مطلوب‌تر برای پایگاه مالی) یا نگهداری پنجره‌ها در کلید جداگانه کم‌اهمیت.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/store.ts — داخل پیکربندی persist
persist(
  /* create ... */ ,
  {
    name: 'tarazman-er-v1',
    version: 5,
    partialize: (s) => ({ settings: s.settings, data: s.data }) as unknown as Store,
    migrate: (persisted: any) => { if (persisted?.data) persisted.data = fillMissing(persisted.data); return persisted as any; },
    onRehydrateStorage: () => (state) => { /* عیناً فعلی — فقط windows دیگر hydrate نمی‌شود */ },
  }
)
```

12. **تست تأیید اصلاح:** رفرش بعد از drag پنجره → پنجره‌ها با چیدمان پیش‌فرض باز شوند (رفتار جدید پذیرفته)؛ داده کامل بماند؛ `tsc` صفر؛ رگرسیون PROGRESS.md ۵.۸.

### T-R04-03

1. **شناسه:** T-R04-03
2. **نام کارشناس:** متخصص پایگاه داده
3. **حوزه تخصصی:** یکپارچگی ارجاعی (معادل FK) در سطح داده
4. **شرح دقیق:** چون localStorage قید ارجاعی ندارد، حفاظت‌ها باید در هر مسیر حذف تکرار شوند — و این ناقص است. نمونه مستند: حذف طرف‌حساب (`modules/Partners.tsx:53-60`) فقط `invoices` و `checks` را چک می‌کند اما `guarantees` (`GuaranteeDoc.partnerId` — `lib/rules.ts:486-502`) و `proformas` را چک نمی‌کند؛ پس حذف ممکن است و در فرم ضمانت‌نامه، طرف‌حساب به «؟» تبدیل می‌شود (`modules/Kardex.tsx:33` الگوی نمایش `partnerById.get(...)?.title || '؟'`). بازرس `integrationAudit` هم فقط سند/حواله/تولید را می‌پوشاند و ضمانت‌نامه‌ها خارج از دامنه‌اش هستند (`lib/rules.ts:1774-1780` امضا فقط invoices/wareMoves/sanads/productions).
5. **محل وقوع:** `modules/Partners.tsx:53-60`؛ `lib/rules.ts:1774-1780` (دامنه بازرس)؛ `lib/rules.ts:494` (partnerId تضمین)
6. **مراحل بازتولید:** ثبت سند تضمینی برای طرف «الف» → حذف «الف» در طرف‌حساب‌ها (پیام خطا نمی‌آید چون فاکتور/چکی ندارد) → در لیست ضمانت‌نامه‌ها عنوان طرف خالی/؟ می‌ماند.
7. **شواهد:** کد نقل‌شده؛ `rg -n "partnerId === p.id"` فقط invoices/checks؛ **آزمایش‌نشده اجرایی**.
8. **اثر:** مالی — سند انتظامی بدون طرف حساب قابل‌شناسایی؛ گزارش تضمین‌ها ناقص.
9. **شدت و اولویت:** متوسط — اولویت ۲.
10. **راهکار پیشنهادی:** گسترش گارد حذف partner به guarantees/proformas/payrolls؛ و افزودن بروزرسانی `integrationAudit` برای orphan partnerId در همه جداول طرف‌حساب‌دار.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// modules/Partners.tsx — گارد کامل (با تیپ‌های موجود در Data)
const del = (p: Partner) => {
  const used =
    data.invoices.some(i => i.partnerId === p.id) ||
    data.checks.some(c => c.partnerId === p.id) ||
    data.guarantees.some(g => g.partnerId === p.id) ||
    data.proformas.some(f => f.partnerId === p.id);
  if (used) { showToast('این طرف‌حساب در فاکتور/چک/تضمینی/پیش‌فاکتور استفاده شده و قابل حذف نیست', 'bad'); return; }
  /* ...بقیه بدون تغییر... */
};
```

12. **تست تأیید اصلاح:** تضمینی برای طرف بدون فاکتور → حذف طرف رد می‌شود با پیام کامل؛ بازرسی یکپارچگی همچنان صفر خرابی (شاهد مبنا: PROGRESS.md ۵.۹).

### T-R04-04

1. **شناسه:** T-R04-04
2. **نام کارشناس:** متخصص پایگاه داده
3. **حوزه تخصصی:** مهاجرت schema و نسخه‌گذاری
4. **شرح دقیق:** مهاجرت‌ها در `fillMissing` (`lib/store.ts:417-458`) و `ensureDefaultAccounts` (`lib/store.ts:461-482`) با «تشخیص با پیشوند کد» انجام می‌شود: `has('5102') = out.some(a => a.code === code || a.code.startsWith(code))`. اگر کاربری حساب سفارشی‌ای با کد آغازین مشترک داشته باشد (مثلاً `51021` بدون وجود `5102` واقعی)، مهاجرت حساب پیش‌فرض به‌اشتباه رد می‌شود و اسناد خودکارِ وابسته به کد (مثلاً COGS با `DEFAULT_CODES.cogs='5102'`) با پیام «حساب‌های پیش‌فرض در کدینگ یافت نشد» می‌شکنند (`modules/Invoices.tsx:100`). ضمناً هر راه‌اندازی `fillMissing` را دو بار اجرا می‌کند (migrate + onRehydrateStorage — `lib/store.ts:557-570`) که برای داده بزرگ هزینه پیمایش مضاعف است و ریسک دو مهاجرت موازی هم دارد.
5. **محل وقوع:** `lib/store.ts:437` (`has = ...startsWith`)؛ `lib/store.ts:557-570` (اجرای دوباره fillMissing)
6. **مراحل بازتولید:** داده قدیمی بدون حساب ۵۱۰۲ + یک حساب سفارشی با کد `51029x` → ورود به برنامه → حساب ۵۱۰۲ ساخته نمی‌شود → ثبت فاکتور فروش با انبار دائمی → پیام «حساب‌های پیش‌فرض در کدینگ یافت نشد».
7. **شواهد:** کد `ensureDefaultAccounts` (نقل در ب)؛ سناریوی DB مبتنی بر تحلیل ایستا؛ **آزمایش‌نشده اجرایی**.
8. **اثر:** مالی — توقف صدور اسناد خودکار پس از آپدیت نسخه برای کاربران خاص؛ عملیاتی — شکست مهاجرت.
9. **شدت و اولویت:** متوسط — اولویت ۲.
10. **راهکار پیشنهادی:** تشخیص دقیق سطح کد (تساوی کد معین ۴رقمی یا leaf ۶رقمی با پیشوند دقیق) + اجرای fillMissing فقط یک بار (در migrate؛ در onRehydrateStorage فقط seed-first-run) + لاگ نسخه مهاجرت در data برای عیب‌یابی پشتیبان‌ها.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/store.ts — تشخیص دقیق به‌جای startsWith خام
const has = (code: string) =>
  out.some(a => a.code === code || (a.isLeaf && a.code.startsWith(code) && a.code.length === code.length + 2));
// و در persist:
migrate: (p: any) => { if (p?.data) p.data = fillMissing(p.data); return p; },
onRehydrateStorage: () => (state) => {
  if (!state) return;
  // fillMissing در migrate اجرا شده؛ اینجا فقط seed اولین اجرا و تنظیم کاربر:
  if (!state.data.accounts.length) state.data = seedData();
  if (!state.settings.currentUserId && state.data.users.length) state.settings.currentUserId = state.data.users[0].id;
  state.ready = true;
},
```

12. **تست تأیید اصلاح:** بازخوانی سه پشتیبان JSON واقعی از نسخه‌های قدیمی (در صورت وجود) یا داده‌ای که دستاوری به نسخه قبل شبیه‌سازی شده: پس از مهاجرت، همه DEFAULT_CODES باید پیدا شوند (`accMap(...)` بدون مقدار خالی) و `tsc`/رگرسیون عددی PROGRESS.md پایدار بماند.

## جمع‌بندی نقش

به‌عنوان «پایگاه داده»، localStorage اینجا با انضباط قابل‌توجهی اداره می‌شود: مهاجرت نسخه‌دار، حفاظت مبدأ-محور ضد دوبارشماری، و بازرس قیود درون‌برنامه‌ای. اما سه مسیر ریسک واقعی دارد: سقف حجم بی‌سنجش (T-R04-01 — بحرانی در افق چندساله)، نشت وضعیت UI به payload پایدار (T-R04-02)، و خلأهای گارد ارجاعی/مهاجرتی (T-R04-03، T-R04-04). اولویت مطلق: زیرساخت سنجش و هشدار حجم + مسیر مهاجرت به IndexedDB برای داده مالی، با حفظ همین schema منطقی.
