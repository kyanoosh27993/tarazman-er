# گزارش ممیزی گروه ۹ — نقش ۴۷: متخصص مهاجرت و تبادل اطلاعات

| سربرگ | مقدار |
|---|---|
| پروژه | tarazman-er — ERP حسابداری فارسی RTL |
| نسخه | 5.9.0 — کامیت `f526645` |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| مخزن ممیزی‌شده (فقط خواندنی) | `/home/z/my-project/tarazman-er-release` |
| کارشناس | Agent-47 — متخصص مهاجرت و تبادل اطلاعات |
| محدوده ممیزی | modules/Settings.tsx (پشتیبان/بازیابی JSON)، lib/store.ts (persist/migrate/fillMissing)، lib/export.ts (CSV)، lib/pdf.ts، modules/YearEnd.tsx (مهاجرت سال)، components/ui.tsx (downloadText)، modules/Kardex.tsx |

> یادداشت صادقانه درباره مأموریت: مسیرهای `lib/export/csv.ts`، `lib/iso.ts` و `components/ShamsiDateField.tsx` **در مخزن وجود ندارند**؛ CSV در `lib/export.ts`، تقویم در `components/ui.tsx` (DateInput) و توابع ارقام در `lib/jalali.ts`/`lib/format.ts` پیاده شده‌اند. «ورود/خروج Excel» به‌صورت واقعی (xlsx) وجود ندارد — همه «Excel»های برنامه CSV با BOM هستند.

---

## الف) ممیزی بیرونی — استانداردها و مقایسه بازار

### الف-۱) مهاجرت حالت ذخیره‌شده (Zustand persist)
- منبع: مخزن رسمی Zustand — `https://github.com/pmndrs/zustand` — **تاریخ دسترسی ۱۴۰۵/۰۹/۲۶: HTTP 200**. الگوی رسمی middleware `persist` شامل فیلد `version` و تابع `migrate(persistedState, version)` است؛ سازوکار درستِ مهاجرت، تصمیم بر اساس **شماره نسخه ذخیره‌شده** است، نه فقط پرکردن فیلدهای خالی.
- ترازمان نسخه persist را `version: 5` اعلام کرده (lib/store.ts:556) اما `migrate` پارامتر نسخه را نادیده می‌گیرد و برای همه نسخه‌ها فقط `fillMissing` را اجرا می‌کند (lib/store.ts:557-561) — الگوی قابل قبول برای «افزودن فیلد» ولی ناکافی برای مهاجرت‌های معنایی (تغییر نوع/قالب داده).

### الف-۲) تبادل داده اکسل در بازار نرم‌افزارهای حسابداری ایران
- استاندارد عملی بازار (سپیدار/هلو/تراکنش): خروجی/ورودی Excel واقعی (XLSX) یا CSV با گزینه انتخاب جداکننده/کدگذاری، به‌همراه «قاب استاندارد» و اعتبارسنجی هنگام ورود. کتابخانه مرجع جهانی برای تولید/خواندن xlsx در JS: SheetJS — `https://docs.sheetjs.com/docs/getting-started/` — **تاریخ دسترسی ۱۴۰۵/۰۹/۲۶: HTTP 200**. ترازمان تنها CSV صادر می‌کند و **هیچ مسیر ورود داده از فایل خارجی (غیر از پشتیبان JSON خودش) ندارد** — انتقال اولیه از نرم‌افزار قبلی عملاً ناممکن است.
- ورودی CSV حتماً باید با اعتبارسنجی schema و پیش‌نمایش همراه باشد؛ هیچ‌کدام در کد وجود ندارد.

### الف-۳) بادوام بودن فایل پشتیبان
- شیوه استاندارد فایل پشتیبان: مهر نسخه (app version + schema version + تاریخ)، checksum/خطاهای خواندنی، و بازیابی با مسیر مهاجرت مشترک. MDN FileReader/JSON.parse — `https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API` (HTTP 200، دسترسی ۱۴۰۵/۰۹/۲۶) — رفتار پیش‌فرض Web Storage و حدود آن را مستند می‌کند (برای پیوند با یافته T-R50-2 در گزارش نقش ۵۰).
- الگوی مرجع: بازیابی باید idempotent و «هم‌مسیر با مهاجرت نسخه‌ها» باشد؛ در ترازمان مسیر import مستقیم `setData` است و از `fillMissing` عبور نمی‌کند.

### الف-۴) بستن سال مالی — مقایسه بازار
- در نرم‌افزارهای مرجع، بستن سال: (۱) قفل کامل اسناد سال قبل، (۲) آرشیو خودکار، (۳) سند بستن/افتتاحیه قطعی، (۴) کنترل ترتیب (بستن قبل از افتتاحیه). ترازمان مرحله ۱ و ۳ را دارد اما سند بستن «پیش‌نویس» ثبت می‌شود و متن UI خلافش را می‌گوید (مستند ب-۳)، آرشیو خودکار ندارد و کنترل ترتیب هیچ است.

---

## ب) ممیزی درونی — فایل:خط + نقل کد

### ب-۱) بازیابی JSON — بدون تأیید، بدون اعتبارسنجی، بدون مهاجرت
`modules/Settings.tsx:59-80`:

```tsx
const exportJson = () => {
  const blob = new Blob([JSON.stringify({ settings, data }, null, 2)], { type: 'application/json' });
  ...
};

const importJson = (f: File | undefined) => {
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(String(r.result));
      if (j.settings) setSetting(j.settings);
      if (j.data) setData(j.data);
      showToast('داده‌ها بازگردانی شد');
    } catch { showToast('فایل نامعتبر است', 'bad'); }
  };
  r.readAsText(f);
};
```

- سه ضعف ساختاری: (۱) **بدون تأیید کاربر** — کلیک بازیابی، بی‌هشدار همه داده جاری را می‌پوشاند (در همان فایل، «پاک‌سازی کامل» حتی `window.confirm` دارد، خط ۲۲۸!); (۲) **بدون اعتبارسنجی schema** — `j.data` از نوع هر چیزی که JSON اجازه دهد پذیرفته می‌شود؛ (۳) **بدون `fillMissing`** — `setData` فقط merge سطح یک است:

`lib/store.ts:551`:

```ts
setData: (d) => set(s => ({ data: { ...s.data, ...d } })),
```

پس بازیابی پشتیبانِ نسخه قدیمی، فیلدهای جدید را از state جاری نگه می‌دارد (ترکیب خوش‌شانس) اما داده‌های بی‌نقش/نامعتبر نسخه قدیم را هم بدون مهاجرت می‌نوشاند؛ و چون persist همیشه کل state را می‌نویسد، در بارگذاری بعدی فقط `fillMissing` بارگذاری اجرا می‌شود نه مهاجرت نسخه‌ای هوشمند. مسیر مهاجرت اصلی فقط برای rehydrate اولیه است:

`lib/store.ts:557-572`:

```ts
migrate: (persisted: any) => {
  // نسخه ۱: ... نسخه ۵: موج ۵ ...
  if (persisted?.data) persisted.data = fillMissing(persisted.data);
  return persisted as any;
},
onRehydrateStorage: () => (state) => {
  if (state) {
    state.data = fillMissing(state.data);
    if (!state.data.accounts.length) state.data = seedData();
    ...
```

### ب-۲) فایل پشتیبان بدون مهر نسخه
`modules/Settings.tsx:59-66` — نام فایل `tarazman-er-backup-${Date.now()}.json` و محتوای `{ settings, data }`؛ نه نسخه برنامه، نه نسخه schema، نه تاریخ شمسی، نه checksum. مقایسه با `package.json` (version: 5.9.0) و persist `version: 5` — این دو عدد در فایل پشتیبان ظاهر نمی‌شوند؛ پس «این پشتیبان از کدام نسخه است؟» غیرقابل تشخیص است.

### ب-۳) مهاجرت سال مالی — سند بستن پیش‌نویس است ولی متن UI می‌گوید قفل‌شده
`modules/YearEnd.tsx:49-51` و متن پنل در `YearEnd.tsx:97-100`:

```tsx
const auto = addSanadAuto(data, rows, closeDate, 'بستن حساب‌های موقت سال مالی — انتقال به سود و زیان انباشته', 'بستن سال مالی',
  { locked: false, createdBy: me.userId || undefined });
```
```html
سند به‌صورت خودکار «قفل‌شده» ثبت می‌شود. قبل از بستن، از داده‌ها با «خروجی JSON» پشتیبان بگیرید.
```

و رفتار واقعی `sanadFromDraft`:

`lib/rules.ts:702-711`:

```ts
export function sanadFromDraft(no, date, desc, drafts, auto, ref?, opts?: { locked?: boolean; ...; status?: SanadStatus }): Sanad {
  return {
    ...
    status: opts?.locked ? 'locked' : (opts?.status ?? 'draft'), auto, ref, aatf: opts?.aatf ?? 0,
```

با `locked: false` و بدون `status` → سند بستن با `status: 'draft'` ثبت می‌شود. پیامد زنجیره‌ای: `sanadRowsOpening` و `sanadRowsCloseYear` فقط اسناد `final/locked` را می‌بینند (lib/rules.ts:2091 و 2117) — اگر کاربر بستن را قطعی نکند و «افتتاحیه» بزند، افتتاحیه از مانده‌های قطعی حساب می‌شود ولی سند بستنِ پیش‌نویس در داده می‌ماند و بعداً با قطعی کردنش، دوره دوباره جابه‌جا می‌شود (سود دوبار منتقل نشود ولی ترتیب/قطعیت دفتر مخدوش می‌شود). هیچ کنترل ترتیب (افتتاحیه فقط پس از قطعیت بستن) و هیچ آرشیو خودکار پیش از بستن وجود ندارد؛ متن UI فقط «پشتیبان بگیرید» می‌گوید.

### ب-۴) مهاجرت داده‌های نسخه‌های قبل — نقاط قوت قابل استناد
`fillMissing` (lib/store.ts:326-380) مفصل و خوب است: پیش‌فرض‌های فاز ۳، حساب‌های پیش‌فرض (`ensureDefaultAccounts` خط ۳۸۴-۴۸۴)، مهاجرت عطف اسناد (`ensureAatf` خط ۳۵۲)، کدینگ سه‌سطحی کالا با کد legacy (`legacyCode` خط ۳۵۴-۳۷۰)، sourceRef تنخواه (خط ۳۷۱-۳۷۸)، رشد تدریجی شماره تفضیلی ضدتکرار (خط ۳۶۳-۳۶۹). این بخش با «مهاجرت بدون تخریب» سازگار است — اما همان‌طور که گفته شد فقط در مسیر بارگذاری اجرا می‌شود، نه مسیر import پشتیبان.

### ب-۵) خروجی/ورودی CSV و PDF — جهت تبادل
`lib/export.ts:4-21` — CSV با BOM و جداکننده `;` (سازگار fa-IR Excel)؛ مصرف‌کنندگان: Reports، Ledger، FloatReport، Kardex، YearEnd، Payroll و… فقط **خروجی**؛ هیچ تابع ورودی CSV/XLSX در مخزن وجود ندارد (grep: `xlsx` صفر مورد؛ import فقط JSON). خروجی PDF از `lib/pdf.ts` (پل الکترون) و پنجره چاپ وب.

---

## یافته‌ها

### T-R47-1 — بازیابی JSON بدون تأیید/اعتبارسنجی/مهاجرت، مسیر بالقوه تخریب داده
1. **شناسه:** T-R47-1
2. **کارشناس:** Agent-47
3. **حوزه:** مهاجرت و تبادل اطلاعات — بازیابی پشتیبان
4. **شرح:** `importJson` فایل را parse و بلافاصله `setData(j.data)` می‌کند؛ نه دیالوگ تأیید دارد، نه schema validation، نه فراخوانی `fillMissing`/مسیر مهاجرت. فایل دست‌ساز یا پشتیبان ناقص (مثلاً `data` به‌جای object آرایه باشد، یا counters/ساختار داخلی خراب) مستقیم در store و سپس localStorage می‌نشیند.
5. **محل فایل:خط:** `modules/Settings.tsx:68-80`، `lib/store.ts:551`
6. **بازتولید:** تنظیمات → «بازگردانی از فایل» → یک JSON دست‌ساز `{"data":{"accounts":[1,2,3]}}` → پیام «داده‌ها بازگردانی شد» بدون هیچ هشدار؛ UI از آن پس روی داده خراب اجرا می‌شود.
7. **شواهد:** نقل کد ب-۱. سناریوی تخریب در محیط واقعی با فایل خراب: آزمایش‌نشده (سنتز حذف داده‌های کاربر واقعی در محیط ممیزی انجام نشد؛ آزمون با داده نمونه مجاز است).
8. **اثر:** پوشش داده سالم با داده خراب/قدیمی در یک کلیک؛ احتمال crash در رندر (undefined access) و ناسازگاری نسخه‌ای؛ ریسک بالای از دست رفتن سال مالی کاربر.
9. **شدت/اولویت:** بحرانی — P1
10. **راهکار:** (۱) دیالوگ تأیید صریح با نمایش مشخصات فایل (نسخه/تاریخ/تعداد رکوردها)، (۲) اعتبارسنجی schema سبک‌وزن، (۳) عبور داده ورودی از همان `fillMissing` و تابع مهاجرت نسخه‌دار، (۴) نگهداری «پشتیبان ایمن خودکار از state جاری» قبل از پوشش.
11. **نمونه کد TS واقعی:**

```ts
type BackupFile = { appVersion?: string; schemaVersion?: number; exportedAt?: string;
  settings?: Partial<Settings>; data?: Partial<Data> };

function validateBackup(j: unknown): BackupFile {
  const b = j as BackupFile;
  if (!b || typeof b !== 'object' || typeof b.data !== 'object' || b.data === null || Array.isArray(b.data))
    throw new Error('فایل پشتیبان ساختار معتبر ندارد');
  if (b.data.accounts && !Array.isArray(b.data.accounts)) throw new Error('حساب‌ها معتبر نیستند');
  if (b.data.sanads && !Array.isArray(b.data.sanads)) throw new Error('اسناد معتبر نیستند');
  return b;
}

const importJson = (f?: File) => {
  if (!f) return;
  const r = new FileReader();
  r.onload = async () => {
    try {
      const b = validateBackup(JSON.parse(String(r.result)));
      const msg = `بازگردانی جایگزین همه داده‌های فعلی می‌شود.\nنسخه فایل: ${b.appVersion || 'نامشخص'} — ${
        b.data.sanads?.length ?? 0} سند — ادامه می‌دهید؟`;
      if (!window.confirm(msg)) return;
      // قبل از پوشش: پشتیبان ایمن از state جاری در همین دستگاه (sessionStorage یک‌بار مصرف)
      sessionStorage.setItem('tarazman-pre-restore', JSON.stringify({ settings, data }));
      const merged = fillMissing(b.data as Partial<Data>); // همان مسیر مهاجرت بارگذاری
      setData(merged);
      showToast('داده‌ها بازگردانی و مهاجرت‌ داده شد');
    } catch (e) { showToast(e instanceof Error ? e.message : 'فایل نامعتبر است', 'bad'); }
  };
  r.readAsText(f);
};
```

12. **تست تأیید:** بازیابی فایل خراب → پیام خطای دقیق و بی‌تغییر ماندن state؛ بازیابی فایل سالم → دیالوگ تأیید با آمار فایل؛ بازیابی پشتیبان نسخه قدیم → ساختار پس از بازیابی، خروجی `fillMissing` است (مثلاً `dayConfirms` آرایه است).

### T-R47-2 — فایل پشتیبان فاقد مهر نسخه برنامه/schema و تاریخ خوانا
1. **شناسه:** T-R47-2
2. **کارشناس:** Agent-47
3. **حوزه:** تبادل اطلاعات — قالب پشتیبان
4. **شرح:** خروجی پشتیبان فقط `{settings, data}` است؛ نسخه برنامه (5.9.0)، نسخه schema (persist version 5)، تاریخ صدور خوانا و checksum ندارد؛ در سال‌های آینده تشخیص «این فایل مال کدام نسخه است» ناممکن است و تصمیم مهاجرتِ بازیابی بدون این مهرها ممکن نیست.
5. **محل فایل:خط:** `modules/Settings.tsx:59-66`؛ مرجع نسخه‌ها: `package.json:3`، `lib/store.ts:555-556`
6. **بازتولید:** تنظیمات → «خروجی JSON» → فایل باز شود؛ هیچ کلید version/تاریخ خوانا نیست (فقط نام فایل timestamp یونیکسی).
7. **شواهد:** نقل کد ب-۱/ب-۲؛ نام فایل `tarazman-er-backup-${Date.now()}.json`.
8. **اثر:** ریسک مهاجرت کورکورانه در آینده؛ ردیابی پشتیبان درست هنگام پشتیبانی کاربر (سال مالی) دشوار؛ ابهام حقوقی در ممیزی (کدام داده در چه تاریخی).
9. **شدت/اولویت:** بسیار مهم — P2
10. **راهکار:** افزودن هدر پشتیبان و همان را در بازیابی نمایش/اعتبارسنجی کردن (بنگرید T-R47-1).
11. **نمونه کد TS واقعی:**

```ts
const SCHEMA_VERSION = 5; // = persist version در lib/store.ts

export function buildBackupFile(settings: Settings, data: Data) {
  return {
    app: 'tarazman-er',
    appVersion: '5.9.0',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    exportedAtJalali: todayStr(),
    recordCount: { sanads: data.sanads.length, invoices: data.invoices.length, partners: data.partners.length },
    settings, data,
  };
}
```

12. **تست تأیید:** خروجی جدید → فایل شامل `appVersion`/`schemaVersion`/`exportedAtJalali` است؛ بازیابی همان فایل در نسخه‌ای با schema بالاتر → پیام «فایل از نسخه X — مهاجرت انجام می‌شود».

### T-R47-3 — بستن سال مالی: سند پیش‌نویس با ادعای «قفل‌شده»، بدون کنترل ترتیب و بدون آرشیو خودکار
1. **شناسه:** T-R47-3
2. **کارشناس:** Agent-47
3. **حوزه:** مهاجرت سال مالی — قطعیت و ترتیب دفتر
4. **شرح:** متن پنل «بستن سال مالی» می‌گوید سند «قفل‌شده» ثبت می‌شود اما کد `locked: false` پاس می‌دهد و `sanadFromDraft` نتیجه را `draft` می‌کند؛ سند بستن/افتتاحیه هر دو پیش‌نویس می‌مانند مگر کاربر دستی قطعی کند. هیچ کنترلی «افتتاحیه فقط پس از قطعیت بستن» نیست و آرشیو خودکار پیش از بستن هم وجود ندارد؛ فقط راهنمای متنی «پشتیبان بگیرید».
5. **محل فایل:خط:** `modules/YearEnd.tsx:49-51` و `YearEnd.tsx:97-100` و `YearEnd.tsx:55-63`؛ `lib/rules.ts:702-711` و `lib/rules.ts:2087-2131`
6. **بازتولید:** بستن سال مالی → «ثبت سند بستن حساب‌های موقت» → پنجره سند باز شود: وضعیت = پیش‌نویس؛ سپس بدون قطعی کردن بستن، «ثبت سند افتتاحیه» را بزن → ثبت می‌شود (ترتیب رعایت نشده).
7. **شواهد:** نقل کد ب-۳؛ رفتار `sanadFromDraft` با opts.locked=false مطابق خط ۷۰۸. اجرای سناریوی دو مرحله‌ای در محیط ممیزی: آزمایش‌نشده (بدون ثبت داده نمونه در مخزن) — منطق از کد مستخرج است.
8. **اثر:** دور بن‌بست حسابداری: سود و زیان پنل (فقط final/locked) پس از بستنِ پیش‌نویس تغییری نمی‌کند و کاربر می‌پندارد بسته شده؛ دفتر قانونی با اسناد نیمه‌قطع گذر می‌کند؛ بازیابی/مهاجرت سال بعد بر پایه وضعیت‌های مختلط.
9. **شدت/اولویت:** بسیار مهم — P2
10. **راهکار:** ثبت بستن/افتتاحیه با `status:'locked'` (یا `final` + قفل)؛ گارد ترتیب؛ قبل از بستن، آرشیو JSON خودکار در حافظه/فایل.
11. **نمونه کد TS واقعی:**

```ts
// YearEnd.tsx — ثبت با قطعیت + گارد ترتیب
const closeSanadFinal = useMemo(() =>
  data.sanads.some(s => s.status !== 'draft' && s.ref === 'بستن سال مالی'), [data.sanads]);

const postClose = () => {
  /* ...اعتبارسنجی‌های فعلی... */
  const auto = addSanadAuto(data, rows, closeDate,
    'بستن حساب‌های موقت سال مالی — انتقال به سود و زیان انباشته', 'بستن سال مالی',
    { locked: true, createdBy: me.userId || undefined }); // قطعیت از بدو تولد
  setData({ sanads: auto.sanads, counters: auto.counters });
};

const postOpening = () => {
  if (!closeSanadFinal) { showToast('ابتدا سند بستن سال مالی را قطعی/قفل کنید', 'bad'); return; }
  /* ... */
};
```

12. **تست تأیید:** پس از بستن، وضعیت سند = «قفل» و غیرقابل ویرایش؛ کلیک افتتاحیه پیش از قطعیت بستن → پیام خطا؛ پس از بستن، PL پنل با حذف گردش موقت‌ها هم‌خوان می‌شود.

### T-R47-4 — مسیر مهاجرت نسخه‌دار منفعل است: پارامتر version در migrate نادیده گرفته می‌شود و import از آن بی‌بهره است
1. **شناسه:** T-R47-4
2. **کارشناس:** Agent-47
3. **حوزه:** مهاجرت نسخه‌ها — persist
4. **شرح:** `migrate: (persisted) => { ... fillMissing ... }` امضای نسخه‌دار middleware را دارد اما به `persisted.version` نگاه نمی‌کند؛ یعنی همه نسخه‌های ۱ تا ۵ یک مسیر دارند و مهاجرت‌های «معنایی» آینده (تغییر نوع فیلد، تجمیع رکورد) جایی برای نشستن ندارند. مسیر import پشتیبان (T-R47-1) هم اصلاً از این تابع عبور نمی‌کند.
5. **محل فایل:خط:** `lib/store.ts:555-561`
6. **بازتولید:** ذخیره state با `version: 4` دستی در localStorage → بارگذاری → migrate اجرا می‌شود ولی هیچ تفکیکی بین نسخه ۱ و ۴ انجام نمی‌شود (فقط fillMissing).
7. **شواهد:** نقل کد ب-۱؛ توصیه رسمی Zustand persist (بخش الف-۱). سناریوی upgrade واقعی از v1 واقعی: آزمایش‌نشده.
8. **اثر:** انجماد قابلیت مهاجرت؛ ریسک شکست خاموش در نسخه‌های بعدی هنگام تغییر نوع داده؛ دوگانگی مسیر بارگذاری/بازیابی.
9. **شدت/اولویت:** متوسط — P3
10. **راهکار:** migrate نسخه‌دار با سوئیچ صعودی + استفاده مشترک از آن در import.
11. **نمونه کد TS واقعی:**

```ts
const SCHEMA_VERSION = 5;

function migrateV1toV2(d: Data): Data { return d; } /* مثال‌های تاریخی */
type Migration = { to: number; fn: (d: Data) => Data };

const MIGRATIONS: Migration[] = [
  // { to: 2, fn: migrateV1toV2 }, ...
];

export function migrateData(persisted: { version?: number; data?: Partial<Data> }): Data {
  let ver = persisted.version ?? 1;
  let d = fillMissing(persisted.data);
  for (const m of MIGRATIONS) if (ver < m.to) { d = fillMissing(m.fn(d)); ver = m.to; }
  return d;
}

// در persist:
migrate: (persisted: any) => ({ ...persisted, data: migrateData(persisted) }),
```

12. **تست تأیید:** سه state نمونه با version 1/3/5 → پس از migrate همه به ساختار v5 و fillMissing ختم شوند؛ import پشتیبان old-style → مسیر یکسان.

### T-R47-5 — هیچ مسیر ورود از سیستم‌های قبلی و هیچ خروجی/ورودی Excel واقعی وجود ندارد
1. **شناسه:** T-R47-5
2. **کارشناس:** Agent-47
3. **حوزه:** تبادل اطلاعات — واردات از نرم‌افزارهای دیگر / قالب اکسل
4. **شرح:** تنها ورودی داده، فایل پشتیبان خودِ ترازمان است. خروجی «Excel» در همه ماژول‌ها CSV است (بدون قاب، بدون چند sheet، بدون فرمول/قالب)؛ ورودی CSV/XLSX اصلاً پیاده نشده؛ الگوی انتقال از سپیدار/هلو/تراکنش (سرفصل‌ها، طرف‌حساب‌ها، کالا، اسناد افتتاحیه) وجود ندارد. برای یک ERP تازه‌نصب، «سال صفر» یعنی ثبت دستی کامل.
5. **محل فایل:خط:** کل مخزن — تنها ورودی فایل: `modules/Settings.tsx:226` (accept="application/json")؛ خروجی‌ها: `lib/export.ts:13-21` (downloadCsv) مصرف‌شده در Reports/Ledger/FloatReport/Kardex/YearEnd/Payroll
6. **بازتولید:** در تنظیمات فقط دکمه «بازگردانی از فایل» با فیلتر JSON هست؛ هیچ ماژولی «ورود اکسل/CSV» ندارد (grep مخزن: بدون xlsx، بدون import csv).
7. **شواهد:** بررسی مخزن + SheetJS به‌عنوان استاندارد پیشنهادی (بخش الف-۲، HTTP 200). تست ورود واقعی xlsx: آزمایش‌نشده (قابلیت موجود نیست).
8. **اثر:** هزینه مهاجرت بالا برای مشتریان بالقوه؛ ریسک خطای انسانی در ثبت دستی؛ ضعف رقابتی واضح در بازار.
9. **شدت/اولویت:** پیشنهاد توسعه — P2 (ارزش بالای بازار)
10. **راهکار:** فاز ۱: قالب CSV ورودی با پیش‌نمایش/اعتبارسنجی (طرف‌حساب‌ها، کالا، مانده افتتاحیه)؛ فاز ۲: XLSX با SheetJS؛ فاز ۳: نقشه‌برداری کدینگ از سپیدار/هلو.
11. **نمونه کد TS واقعی:**

```ts
// lib/ingest/csv.ts — پیش‌نمایش مهاجرت با اعتبارسنجی
export type ImportPreview<T> = { rows: T[]; errors: { line: number; message: string }[] };

export function previewPartnersCsv(text: string): ImportPreview<Partner> {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/);
  const errs: { line: number; message: string }[] = [];
  const rows: Partner[] = [];
  lines.slice(1).forEach((l, i) => {
    const [code, title, nationalId, phone] = l.split(';');
    if (!title?.trim()) errs.push({ line: i + 2, message: 'عنوان خالی است' });
    else if (nationalId && !/^\d{11}$/.test(toEnDigits(nationalId).trim()))
      errs.push({ line: i + 2, message: 'شناسه ملی ۱۱ رقمی نیست' });
    else rows.push({ id: uid(), code: code ?? '', title, nationalId: toEnDigits(nationalId || ''), phone: toEnDigits(phone || ''), address: '', economicCode: '', personType: 'legal' });
  });
  return { rows, errors: errs };
}
```

12. **تست تأیید:** CSV نمونه با ۳ خط سالم و ۱ خط خراب → preview با ۳ ردیف و ۱ خطای خط‌شماره‌دار؛ تأیید کاربر → درج و نمایش در طرف‌حساب‌ها (پیاده‌سازی فعلاً وجود ندارد — این تست پس از توسعه اجرا شود).

---

## جمع‌بندی نقش ۴۷

موتور مهاجرت داخلی (`fillMissing`) واقعاً مفصل و با ملاحظات ضدتخریب (legacyCode، ensureAatf، رشد تدریجی شماره تفضیلی) نوشته شده و این نقطه قوت آشکار نسخه 5.9.0 است. اما دو لبه تیز همان دو دروازه اصلی تبادل داده‌اند: **بازیابی پشتیبان** که بدون تأیید/اعتبارسنجی/مهاجرت مستقیم روی داده می‌نشیند (T-R47-1 بحرانی) و **فایل پشتیبان بدون مهر نسخه** (T-R47-2). مهاجرت سال مالی در ظاهر کامل است اما سند بستن پیش‌نویس ثبت می‌شود و متن UI خلافش را می‌گوید (T-R47-3) — ناسازگاری مستند/رفتار که ممیز مالیاتی به آن گیر می‌دهد. مسیر مهاجرت نسخه‌دار منفعل است و واردات از سیستم‌های دیگر مطلقاً نیست؛ برای بازار ایران این آخرین حلقه گم‌شده مهاجرت است.
