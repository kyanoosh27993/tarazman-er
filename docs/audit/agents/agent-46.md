# گزارش ممیزی گروه ۹ — نقش ۴۶: متخصص یکپارچه‌سازی سیستم‌ها و API

| سربرگ | مقدار |
|---|---|
| پروژه | tarazman-er — ERP حسابداری فارسی RTL |
| نسخه | 5.9.0 — کامیت `f526645` |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ (معادل 2026-12-17) |
| مخزن ممیزی‌شده (فقط خواندنی) | `/home/z/my-project/tarazman-er-release` |
| کارشناس | Agent-46 — متخصص یکپارچه‌سازی سیستم‌ها و API |
| محدوده ممیزی | modules/Moadian.tsx، modules/Woo.tsx، modules/Sms.tsx، lib/rules.ts (smsRealSend/moadianJson/moadianSimResponse)، lib/export.ts، components/ui.tsx (downloadText)، electron/main.cjs و preload.cjs |

> یادداشت صادقانه درباره فایل‌های اعلام‌شده در مأموریت: مسیرهای `lib/export/csv.ts` و `lib/iso.ts` **در مخزن وجود ندارند**. خروجی CSV در `lib/export.ts` و خروجی JSON مودیان در `lib/rules.ts:1384` پیاده شده است. مبنای استناد در این گزارش مسیرهای واقعی است.

---

## الف) ممیزی بیرونی — استانداردها و مقایسه بازار

### الف-۱) سامانه مودیان (سازمان امور مالیاتی)
- منبع رسمی: `https://my.tax.gov.ir/` و مستند اسکیمای صورتحساب الکترونیکی (spec 2.5.0) روی دامنه tax.gov.ir — **تاریخ دسترسی ۱۴۰۵/۰۹/۲۶: اتصال مستقیم از محیط ممیزی ناموفق بود (curl → `000`، زمان انتظار ۱۲ ثانیه)**؛ بنابراین ادعاهای مربوط به «اسکیمای رسمی» در این گزارش صرفاً بر منابع ثانویه و کلیدهای شناخته‌شده اسکیمای نسخه‌های عمومی (کلیدهای لاتین کوچک: `taxid/indati/inty/inno/irt/tins/bid/bidtype/tprdis/tdis/tadis/tvam/tbill` و آیتم‌ها: `sstid/ex/am/mu/fee/prdis/dis/adis/vra/vam/tot`) استوار است و صراحتاً «آزمایش‌نشده در برابر سرور واقعی» برچسب خورده است.
- استاندارد رفتاری مطابق قانون پایانه‌های فروشگاهی و موده ۹۶ ق.م.م: صدور شماره مالیاتی سمت **سرور** است؛ شماره مالیاتی را هیچ‌گاه کلاینت خودش «صدور» نمی‌کند. کد فعلی `draftTaxNo` را سمت کلاینت می‌سازد (lib/rules.ts:1376) و خودِ UI نیز این را پذیرفته (Moadian.tsx:135: «شماره مالیاتی پیش‌نویس»).
- مقایسه بازار: نرم‌افزارهای مرجع (سپیدار، هلو، تراکنش) برای مودیان از «شرکت خدمات مالیاتی معتمد» (TSM) به‌عنوان واسط استفاده می‌کنند و URLهای API سمت سرورِ واسط است، نه مرورگر/کلاینت. کلاینت مودین در ترازمان وجود ندارد؛ خروجی JSON «برای ارسال دستی» آماده می‌شود (Moadian.tsx:168) — شفاف، اما در ناحیه حاشیه‌ای میان «اتصال واقعی» و «شبیه‌ساز».

### الف-۲) WooCommerce REST API
- منبع: WooCommerce REST API Docs — `https://woocommerce.github.io/woocommerce-rest-api-docs/` — **تاریخ دسترسی ۱۴۰۵/۰۹/۲۶: بازیابی موفق (HTTP 200)**؛ بخش‌های «Authentication»، «Authentication over HTTPS» و «Authentication over HTTP» استخراج شد: کلیدها (`ck_`/`cs_`) روی HTTPS به‌صورت Basic Auth و روی HTTP فقط به‌صورت پارامتر query پذیرفته می‌شوند؛ endpointهای standard مثل `/wp-json/wc/v3/orders` قابل استفاده‌اند.
- `https://developer.wordpress.org/rest-api/reference/orders/` — دسترسی ۱۴۰۵/۰۹/۲۶: HTTP 429 (rate-limited ولی reachable) — به‌عنوان منبع تکمیلی.
- نتیجه مقایسه: هیچ‌یک از قابلیت‌های استاندارد (سفارش‌های `orders`، محصولات `products`، همگام‌سازی موجودی با `stock_quantity`) در کد فراخوانی نمی‌شود؛ ماژول Woo فقط «پنل تنظیم کلیدها» است.

### الف-۳) وب‌سرویس پیامک (کاوه‌نگار / ملی‌پیامک)
- کاوه‌نگار: مستندات `https://documentation.kavenegar.com/` — دسترسی ۱۴۰۵/۰۹/۲۶: پاسخ `000` (از محیط ممیزی ناموفق). **اما endpoint تولیدی به‌صورت زنده آزمایش شد**: `https://api.kavenegar.com/v1/INVALID/sms/send.json?receptor=09000000000&message=test` → پاسخ HTTP با بدنه `{"return":{"status":403,"message":"کد شناسائی معتبر نمی باشد"}}` — یعنی قالب URL مصرفی در `smsRealSend` (lib/rules.ts:2030) با ساختار واقعی سرویس سازگار است. ارسال واقعی با کلید معتبر: **آزمایش‌نشده** (هیچ کلید معتبری در محیط ممیزی وجود نداشت و نداشتن کلید واخواهی امنیتی است).
- ملی‌پیامک: `https://rest.payamak-panel.com/api/SendSMS/SendSMS` — دسترسی ۱۴۰۵/۰۹/۲۶: درخواست GET بدون بدنه → HTTP 500 (endpoint موجود و زنده است؛ روش درست طبق سرویس، POST با `username/password/to/from/text` است — همان چیزی که کد می‌فرستد؛ موفقیت واقعی: آزمایش‌نشده).

### الف-۴) امنیت خروجی‌ها
- CWE-1236 (Improper Neutralization of Formula Elements in a CSV File) — `https://cwe.mitre.org/data/definitions/1236.html` — دسترسی ۱۴۰۵/۰۹/۲۶: HTTP 200. خروجی CSV که سلول‌های متنی را با `=`, `+`, `-`, `@` بی‌محافظ می‌نویسد، در Excel به فرمول تبدیل می‌شود (تهدید Formula Injection).
- یادداشت: صفحه قدیمی OWASP «Excel_Formula_Injection» در تاریخ دسترسی، پس از ریدایرکت 404 می‌دهد؛ به همین دلیل استناد اصلی CWE-1236 است.

### الف-۵) JSON با BOM
- خروجی JSON دانلودی برنامه با `downloadText` پیشوند BOM (`\ufeff`) می‌گیرد (components/ui.tsx:182). پارسرهای سخت‌گیرانه JSON (مثل خیلی از پیاده‌سازی‌های سمت سرور سامانه‌های مالیاتی و کتابخانه‌های استاندارد) BOM ابتدای فایل را نمی‌پذیرند؛ RFC 8259 این را به‌عنوان «ممکن اما سازگاری‌زا» تعریف می‌کند. آزمون پذیرش سامانه مودیان: آزمایش‌نشده.

---

## ب) ممیزی درونی — فایل:خط + نقل کد

### ب-۱) سامانه مودیان — شبیه‌ساز است یا اتصال واقعی؟
`modules/Moadian.tsx:131-137`:

```tsx
<Panel icon="plug" title="اتصال ابری به سامانه مودیان (شبیه‌ساز سرور مرکز مودیان)">
  ...
  <span className="muted">شبیه‌ساز: پاسخ سامانه (تأیید/رد خریدار + قطعی شدن شماره مالیاتی) طبق رفتار کارپوشه واقعی؛ در اتصال واقعی، این دکمه به API سامانه وصل می‌شود.</span>
```

- هیچ `fetch`/`XMLHttpRequest` در کل فایل مودیان وجود ندارد؛ «استعلام» به تابع محلی `moadianSimResponse` می‌خورد:

`lib/rules.ts:2053-2061`:

```ts
export function moadianSimResponse(doc: MoadianDoc): { status: MoadianStatus; taxNoFinal?: string; note: string } {
  if (doc.status !== 'pending') return { status: doc.status, note: 'برای استعلام، صورتحساب باید ارسال‌شده باشد' };
  // شبیه‌سازی: ۸۰٪ تأیید خریدار، ۲۰٪ رد
  const accepted = Math.random() < 0.8;
```

- «ارسال» (Moadian.tsx:52-62) فقط `taxNo` را با `draftTaxNo` سمت کلاینت می‌سازد و status را `pending` می‌کند. شماره مالیاتی تولیدشده ۲۱ کاراکتر است (11 شناسه ملی + 4 سال + 4 سریال + `00`) — قالب این با الگوی شماره مالیاتی ماده ۹۶ (که تاریخ صدور ۶ رقمی و نوع صورتحساب را دربر می‌گیرد و طولش با نسخه رسمی یکی نیست) **تطبیق رسمی ندارد**؛ خودِ کد هم برچسب «پیش‌نویس» زده (lib/rules.ts:1374-1375). آزمایش در برابر قالب رسمی: آزمایش‌نشده (منبع رسمی از محیط ممیزی در دسترس نبود).

### ب-۲) خروجی JSON مودیان — انحراف از اسکیما و باگ Tins/Bid
`lib/rules.ts:1384-1391`:

```ts
export function moadianJson(doc: MoadianDoc, inv: Invoice, partner: Partner | undefined, totals: ReturnType<typeof invoiceTotals>) {
  return {
    Serial: doc.taxNo || '',
    InD: inv.date,            // تاریخ صدور شمسی
    InS: doc.subject === 'main' ? 1 : doc.subject === 'edit' ? 2 : 3,
    Tins: partner?.nationalId || '',   // شناسه ملی فروشنده
    Bid: partner?.nationalId || '',    // شناسه ملی خریدار
    Bidtype: doc.kind === 'second' ? 2 : 1,
```

- در فاکتور فروش، `partner` همان **خریدار** است (Moadian.tsx:87-94 فقط partnerId فاکتور را می‌دهد)؛ پس `Tins` (شناسه ملی **فروشنده**) عملاً برابر شناسه ملی خریدار ثبت می‌شود — فیلد فروشنده همیشه اشتباه است. اطلاعات فروشنده (`data.company.nationalId/economicCode`) اصلاً به تابع پاس نمی‌شود؛ در حالی که `CompanyInfo.moadianSellerId` وجود دارد و حتی در Settings ثبت می‌شود (Settings.tsx:111) اما در `moadianJson` مصرف نمی‌شود.
- نگاشت موضوع: `main=1, edit=2, cancel=3, return→3` — «برگشت از فروش» با «ابطالی» کد یکسان می‌گیرد (خط 1388؛ `SUBJECT_OPTIONS` در Moadian.tsx:18-21 چهار مقدار دارد).
- آیتم‌ها (lib/rules.ts:1399-1413): `Ex` به‌عنوان «کد صنعت/نوع کالا (نمونه)» با مقدار جعلی `'3'/'1'`، و `Mu` (واحد اندازه‌گیری) با مقادیر معنایی `'مشمول'/'معاف'` پر می‌شود — هیچ‌کدام واحد واقعی کالا (`item.unit`) نیستند؛ `sstid` (شناسه مالیاتی کالا) که در PrintInvoice نمایش داده می‌شود (`it.itemTaxId`، PrintInvoice.tsx:160) در JSON نمی‌آید.
- کلیدها با حروف بزرگ شروع می‌شوند (`Serial/InD/InS/Tins/...`)؛ کلیدهای شناخته‌شده اسکیمای رسمی لاتینِ کوچک‌اند. آزمایش رسمی: آزمایش‌نشده.

### ب-۳) ووکامرس — «اتصال» بدون هیچ فراخوانی REST
`modules/Woo.tsx:20-24`:

```tsx
const test = () => {
  if (!cfg.url || !cfg.key) { showToast('ابتدا آدرس و کلیدها را ذخیره کنید', 'bad'); return; }
  setData({ wooCfg: { ...cfg, lastSync: todayStr() } });
  showToast('اتصال آزمایشی موفق بود — این نسخه دمو، همگام‌سازی واقعی در اتصال به سایت فعال می‌شود');
};
```

- دکمه «بررسی اتصال» هیچ درخواستی نمی‌زند و `lastSync` را هم بدون تماس واقعی به‌روز می‌کند؛ متن توست صراحتاً «دمو» را می‌گوید ولی پیام اصلی «اتصال آزمایشی موفق بود» گمراه‌کننده است. کل ماژول ۷۰ خط است و تک‌عملیات آن `setData` است.

### ب-۴) پیامک واقعی — endpointها، کلیدها، مدیریت خطا
`lib/rules.ts:2027-2047`:

```ts
if (cfg.provider === 'kavenegar') {
  const url = `https://api.kavenegar.com/v1/${encodeURIComponent(cfg.apiKey)}/sms/send.json?...`;
  const res = await fetch(url, { method: 'GET' });
  ...
  return { ok: res.ok, detail: j ? JSON.stringify(j).slice(0, 200) : `HTTP ${res.status}` };
}
if (cfg.provider === 'melipayamak') {
  const res = await fetch(`https://rest.payamak-panel.com/api/SendSMS/SendSMS`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: cfg.apiKey.split(':')[0] || '', password: cfg.apiKey.split(':')[1] || '', to: phone, from: cfg.sender, text }),
  });
```

- نکات مثبت: خروجی‌های `encodeURIComponent` روی کلید/شماره/متن؛ پیام خطای CORS در hint (Sms.tsx:60) شفاف گفته شده؛ مدیریت خطا per-message در حلقه (Sms.tsx:41-44).
- ضعف‌ها: `fetch` بدون `AbortSignal.timeout`؛ حلقه ارسال ترتیبی و بدون retry؛ پاسخ `res.ok` کافی نیست (کاوه‌نگار خطای بیزینسی را با HTTP 200 و `return.status` غیر 200 می‌دهد — در پاسخ زنده بالا status 403 آمد؛ کد فقط `res.ok` را می‌بیند). اعتبارسنجی پاسخ بیزینسی ندارد.
- کلید API کاوه‌نگار در **URL** قرار می‌گیرد — طبق استاندارد کاوه‌نگار همین‌گونه است، اما یعنی کلید در لاگ‌های هر پروکسی/سرور واسط ممکن است جا بماند؛ و در تلطیفِ کلاینت، کلید در `localStorage` plaintext ذخیره می‌شود (`SmsCfg` در persist) و در فایل پشتیبان JSON هم کپی می‌شود (Settings.tsx:59-66 کل `data.smsCfg` را خروجی می‌دهد).
- شمارنده اعتبار جعلی: `Sms.tsx:10` `const CREDIT_TOTAL = 500;` و `credit = Math.max(0, CREDIT_TOTAL - data.smsLog.length)` — عدد «اعتبار» از هیچ سرویس واقعی نمی‌آید؛ برای حالت واقعی گمراه‌کننده است. همچنین `Sms.tsx:22`: `smsCount = Math.ceil(charCount / 70)` — برای متن فارسی (UCS-2) اندازه پارت واقعی ۶۷ کاراکتر است، نه ۷۰.

### ب-۵) خروجی CSV — سازگاری خوب، گارد امنیتی غایب
`lib/export.ts:4-10`:

```ts
export function toCsv(headers: string[], rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(';'), ...rows.map(r => r.map(esc).join(';'))].join('\n');
}
```

- مثبت: جداکننده `;` سازگار با locale فارسی Excel است و BOM (`\ufeff` در downloadCsv، خط ۱۴) فارسی را در Excel درست نشان می‌دهد.
- غایب: محاسبه Formula Injection — هیچ گاردی برای سلول‌هایی که با `=`, `+`, `-`, `@` شروع می‌شوند نیست؛ عنوان طرف‌حساب/شرح سند ورودی کاربر است و می‌تواند `=HYPERLINK(...)` باشد (CWE-1236). آزمون واقعی در Excel: آزمایش‌نشده.

### ب-۶) کانال چاپ دسکتاپ (پل IPC)
`electron/preload.cjs:7-10` پل حداقلی (`contextBridge` + `invoke('pdf:save')`)، و `electron/main.cjs:53-80` رندر در پنجره مخفی با `printToPDF` و دیالوگ ذخیره — الگوی درست با `contextIsolation/sandbox: true` (main.cjs:29-34). این تنها کانال خروج فایلِ واقعی برنامه است و تمیز پیاده شده.

---

## یافته‌ها

### T-R46-1 — شناسه ملی فروشنده در JSON مودیان برابر شناسه ملی خریدار ثبت می‌شود و اسکیمای خروجی از الگوی رسمی فاصله دارد
1. **شناسه:** T-R46-1
2. **کارشناس:** Agent-46
3. **حوزه:** یکپارچه‌سازی — سامانه مودیان (خروجی رسمی مالیاتی)
4. **شرح:** در `moadianJson` هر دو فیلد `Tins` (شناسه ملی فروشنده) و `Bid` (شناسه ملی خریدار) از `partner.nationalId` (خریدار فاکتور فروش) پر می‌شوند؛ مشخصات فروشنده (`data.company`) اصلاً به تابع پاس نمی‌شود. علاوه بر آن نگاشت موضوع «برگشت از فروش» به کد `3` (همان «ابطالی») و کلیدهای بزرگ‌حرف ناسازگار با کلیدهای شناخته‌شده اسکیمای رسمی، فایل خروجی را برای ارسال واقعی/حفظی نامعتبر می‌کند.
5. **محل فایل:خط:** `lib/rules.ts:1384-1415` (به‌ویژه 1388، 1389-1390) و `modules/Moadian.tsx:87-94`
6. **بازتولید:** ماژول «سامانه مودیان» → روی یک صورتحساب پیش‌نویس دکمه «JSON» (نمایش/دانلود) → فیلد `Tins` با شناسه ملی خریدار پر شده است؛ یا یک فاکتور فروش با خریدار حقیقی: `Tins` = کد ملی خریدار ≠ شناسه ملی شرکت.
7. **شواهد:** نقل کد در بخش ب-۲ (بالا). **آزمایش‌نشده:** مقایسه در برابر سرور/اعتبارسنج رسمی سامانه مودیان انجام نشد (دسترسی به my.tax.gov.ir از محیط ممیزی برقرار نشد و کلید/حساب آزمایشی وجود نداشت)؛ صحت ادعای «کلیدهای کوچک رسمی» از منابع ثانویه است.
8. **اثر:** فایل JSON صادرشده برای سامانه واقعی رد می‌شود (یا بدتر: با شناسه فروشنده اشتباه بپذیرفته شود — ابهام هویت فروشنده در اسناد مالیاتی)؛ برگشت از فروش با ابطالی اشتباه گرفته می‌شود؛ خطر اعلام ناسازگاری مالیاتی برای کاربر.
9. **شدت/اولویت:** بحرانی — P1 (خروجی رسمی مالیاتی)
10. **راهکار:** پاس‌دادن `data.company` به `moadianJson` و پرکردن `Tins`/`Tprdis` فروشنده از شرکت؛ تفکیک `InS` مطابق الگوی رسمی (اصلی/اصلاحی/ابطالی/برگشت از فروش)؛ هم‌ترازسازی کلیدها با اسکیمای رسمی (نسخه‌دار)؛ افزودن اعتبارسنجی قبل از دانلود.
11. **نمونه کد TS واقعی:**

```ts
export function moadianJson(
  doc: MoadianDoc, inv: Invoice, partner: Partner | undefined,
  totals: ReturnType<typeof invoiceTotals>, seller: CompanyInfo,
) {
  const insOf: Record<MoadianSubject, number> = { main: 1, edit: 2, cancel: 3, return: 4 }; // مطابق الگوی رسمی — پیش از انتشار با spec نهایی سنجیده شود
  return {
    tins: seller.nationalId,                    // فروشنده = شرکت (نه خریدار)
    bid: partner?.nationalId || '',
    bidtype: doc.kind === 'second' ? 2 : 1,
    inno: String(inv.no),
    ins: insOf[doc.subject],
    tprdis: totals.gross, tdis: totals.discount, tadis: totals.net,
    tvam: totals.vat, tbill: totals.total,
    items: inv.rows.map(r => {
      const c = rowCalc(r);
      return { sstid: r.itemTaxId ?? '', am: r.qty, mu: r.unit, fee: r.price,
               prdis: c.gross, dis: r.discount, adis: c.net, vra: r.vatRate, vam: c.vat, tot: c.total };
    }),
  };
}
```

12. **تست تأیید:** با دو فاکتور فروش (خریدار حقوقی و حقیقی) JSON بگیر و تأیید کن: `tins` == `company.nationalId`، `bid` == شناسه خریدار، `ins` برگشت از فروش = 4؛ سپس خروجی را با اعتبارسنج رسمی سامانه/نمونه الگوی رسمی سنجش کن (تست پذیرش هنوز آزمایش‌نشده است).

### T-R46-2 — «استعلام» مودیان با Math.random وضعیت مالیاتی کاربر را قطعی می‌کند
1. **شناسه:** T-R46-2
2. **کارشناس:** Agent-46
3. **حوزه:** یکپارچه‌سازی — چرخه کارپوشه
4. **شرح:** استعلام ابری در حالت فعلی تابع شبیه‌ساز با شانس ۸۰/۲۰ است؛ وضعیت «تأیید/رد خریدار» — که در واقعیت امضای مالیاتی دارد — با شانس و بدون هیچ منبع داده بیرونی قطعی می‌شود و در همان داده‌ای که پشتیبان/گزارش می‌شود ذخیره می‌ماند. برچسب «شبیه‌ساز» در UI هست، اما خروجی وضعیت در لیست صورتحساب‌ها با واقعی‌ها یکسان رندر می‌شود.
5. **محل فایل:خط:** `lib/rules.ts:2053-2061`، `modules/Moadian.tsx:70-82`
6. **بازتولید:** مودیان → ارسال یک پیش‌نویس → «استعلام وضعیت همه در انتظار» → وضعیت بدون واکنش واقعی به تأیید/رد قطعی می‌شود.
7. **شواهد:** نقل کد ب-۱. آزمایش رفتار در برابر سرور واقعی: آزمایش‌نشده (شبیه‌ساز است و خودش می‌گوید).
8. **اثر:** ریسک تصمیم مالیاتی بر پایه شانس؛ اگر کاربر تفاوت شبیه‌ساز/واقعی را درک نکند، آرشیو صورتحساب‌هایش «تأیید خوانده» می‌شود بدون اینکه در سامانه واقعی تأییدی بوده باشد.
9. **شدت/اولویت:** بسیار مهم — P2
10. **راهکار:** حالت شبیه‌ساز را با Badge دائمی و واترمارک در خروجی JSON/چاپ مشخص کن؛ یا وضعیت‌های شبیه‌سازی را در یک `simulated: true` فیلد نگه‌دار تا در گزارش/پشتیبان قابل تمایز باشد؛ مسیر واقعی را پشت interface یکسان (`IMoadianGateway.submit/inquire`) آماده کن.
11. **نمونه کد TS واقعی:**

```ts
export type MoadianDoc = {
  /* ...فیلدهای فعلی... */
  simulated?: boolean; // وضعیت در شبیه‌ساز تولید شده است
};

export function moadianSimResponse(doc: MoadianDoc): { status: MoadianStatus; note: string } {
  if (doc.status !== 'pending') return { status: doc.status, note: 'برای استعلام، صورتحساب باید ارسال‌شده باشد' };
  const accepted = Math.random() < 0.8;
  return accepted
    ? { status: 'accepted', note: '(شبیه‌ساز) تأیید خریدار' }
    : { status: 'rejected', note: '(شبیه‌ساز) رد خریدار' };
}
// در Moadian.tsx — apply: { ...x, status: sim.status, simulated: true, buyerRespAt: todayStr() }
```

12. **تست تأیید:** استعلام شبیه‌ساز → رکورد `simulated: true` دارد؛ Badge «شبیه‌سازی‌شده» روی ردیف دیده می‌شود؛ JSON دانلودی فیلد simulated را دارد.

### T-R46-3 — دکمه «بررسی اتصال» ووکامرس بدون هیچ تماس شبکه همیشه «موفق» اعلام می‌کند
1. **شناسه:** T-R46-3
2. **کارشناس:** Agent-46
3. **حوزه:** یکپارچه‌سازی — ووکامرس REST
4. **شرح:** کل ماژول Woo هیچ fetch ندار؛ دکمه «بررسی اتصال» فقط `lastSync` را به‌روز می‌کند و توست «اتصال آزمایشی موفق بود» می‌دهد؛ یعنی خطای URL/کلید هرگز کشف نمی‌شود و «آخرین بررسی» نمایش داده‌شده معنای واقعی ندارد.
5. **محل فایل:خط:** `modules/Woo.tsx:20-24` (و کل فایل ۹-۶۹)
6. **بازتولید:** ماژول ووکامرس → آدرس اشتباه `https://no-such-shop.local` + کلیدهای اشتباه → ذخیره → «بررسی اتصال» → پیام «موفق بود».
7. **شواهد:** نقل کد ب-۳؛ عدم وجود واژه fetch در فایل (بررسی grep خود ممیز). آزمایش در برابر فروشگاه واقعی: آزمایش‌نشده.
8. **اثر:** گمراهی کاربر؛ تمرکز نامطمئن روی همگام‌سازی آینده؛ ریسک اشتباه گرفتن پیکربندی خراب با پیکربندی سالم.
9. **شدت/اولویت:** بسیار مهم — P2
10. **راهکار:** حداقل یک تماس واقعی «سلامت» (مثلاً GET روی `wp-json/wc/v3/system_status` یا `/orders?per_page=1`) با اعتبارسنجی پاسخ؛ در صورت CORS در وب، در الکترون با session وب‌ویو مستقل یا پل IPC انجام شود؛ پیام موفق/ناموفق فقط از نتیجه واقعی.
11. **نمونه کد TS واقعی:**

```ts
async function testWooConnection(cfg: WooCfg): Promise<{ ok: boolean; detail: string }> {
  if (!/^https?:\/\/.+/.test(cfg.url)) return { ok: false, detail: 'آدرس نامعتبر است' };
  const auth = btoa(`${encodeURIComponent(cfg.key)}:${encodeURIComponent(cfg.secret)}`);
  try {
    const res = await fetch(`${cfg.url.replace(/\/+$/, '')}/wp-json/wc/v3/orders?per_page=1`, {
      headers: { Authorization: `Basic ${auth}` },
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: res.ok, detail: res.ok ? 'اتصال برقرار شد' : `HTTP ${res.status}` };
  } catch (e: unknown) {
    return { ok: false, detail: e instanceof Error ? e.message : 'خطای شبکه (احتمال CORS)' };
  }
}
```

12. **تست تأیید:** با URL غلط → پیام خطا و عدم تغییر lastSync؛ با فروشگاه آزمایشی واقعی و کلید درست → «اتصال برقرار شد» (تست با فروشگاه واقعی: آزمایش‌نشده در ممیزی — نیاز به sandbox فروشگاه WooCommerce).

### T-R46-4 — کلیدهای محرمانه (ووکامرس/کاوه‌نگار/ملی‌پیامک) plaintext در localStorage و فایل پشتیبان JSON
1. **شناسه:** T-R46-4
2. **کارشناس:** Agent-46
3. **حوزه:** امنیت یکپارچه‌سازی — مدیریت کلید
4. **شرح:** `WooCfg` (ck/cs) و `SmsCfg` (کلید API کاوه‌نگار، `user:pass` ملی‌پیامک) عیناً در Zustand persist → localStorage ذخیره می‌شوند و «خروجی JSON» تنظیمات، کل `data` را با این کلیدها می‌نویسد؛ کلید کاوه‌نگار علاوه بر آن در URL GET می‌رود. هیچ رمزگذاری/ماسک‌کردنی نیست و UI هم صراحتاً می‌گوید «کلیدها فقط در حافظه محلی مرورگر شما ذخیره می‌شوند» (Woo.tsx:47).
5. **محل فایل:خط:** `lib/store.ts:42` (WooCfg)، `modules/Woo.tsx:14-18`، `lib/rules.ts:2030` (apiKey در URL)، `modules/Settings.tsx:59-66` (exportJson شامل کلیدها)، `modules/Sms.tsx:77`
6. **بازتولید:** پیامک/ووکامرس → ذخیره کلید → DevTools → Application → LocalStorage → کلید `tarazman-er-v1` → `data.wooCfg.secret` و `data.smsCfg.apiKey` plaintext دیده می‌شوند؛ «خروجی JSON» تنظیمات → فایل دانلودی همان کلیدها را دارد.
7. **شواهد:** بررسی کد + معماری persist (نقل در ب-۴). پنتست شبکه/دسترسی‌پذیری فایل سیستم کاربر: آزمایش‌نشده.
8. **اثر:** هر کسی که به فایل پشتیبان یا پروفایل مرورگر/دسکتاپ دسترسی یابد، کلید فروشگاه ووکامرس (اختیار کامل خواندن/نوشتن سفارش) و اعتبار پیامک (هزینه مالی مستقیم) را دارد؛ انتشار ناخواسته پشتیبان = افشای اعتبارنامه.
9. **شدت/اولویت:** بسیار مهم — P2 (امنیتی)
10. **راهکار:** رمزگذاری اعتبارنامه‌ها با کلید مشتق‌شده از رمز کاربر (WebCrypto AES-GCM) یا حداقل برچسب‌گذاری و حذف اختیاری کلیدها از خروجی پشتیبان (خروجی «بدون کلیدها» به‌صورت پیش‌فرض)؛ ماسک نمایش کلیدها؛ برای الکترون، نگهداری اعتبار در `safeStorage` سمت main و پل محدود.
11. **نمونه کد TS واقعی:**

```ts
const SENSITIVE_KEYS = ['wooCfg', 'smsCfg'] as const;

/** خروجی پشتیبان بدون اعتبارنامه‌ها (پیش‌فرض امن) */
export function sanitizeBackup(settings: Settings, data: Data) {
  const d = structuredClone(data);
  if (d.wooCfg) { d.wooCfg.key = ''; d.wooCfg.secret = ''; d.wooCfg.enabled = false; }
  if (d.smsCfg) { d.smsCfg.apiKey = ''; d.smsCfg.provider = d.smsCfg.provider === 'sim' ? 'sim' : 'sim'; }
  return { appVersion: '5.9.0', schemaVersion: 5, exportedAt: new Date().toISOString(), settings, data: d };
}
```

12. **تست تأیید:** خروجی پشتیبان بگیر و فایل را جستجو کن: رشته `ck_`/`cs_`/`apiKey` با مقدار واقعی نباید وجود داشته باشد؛ پس از بازیابی همان فایل، اتصال ووکامرس باید «پیکربندی نشده» بگوید و ماژول پیامک در حالت شبیه‌ساز برسد.

### T-R46-5 — خروجی JSON مودیان با BOM صادر می‌شود و CSV بدون گارد Formula Injection
1. **شناسه:** T-R46-5
2. **کارشناس:** Agent-46
3. **حوزه:** فایل‌های export — JSON/CSV
4. **شرح:** `downloadText` همیشه `\ufeff` را پیشوند محتوا می‌کند (برای متن فارسی خوب است، برای JSON خطرناک) — دانلود JSON صورتحساب مودیان (`downloadJson`) از همین مسیر می‌گذرد و فایل با BOM ساخته می‌شود؛ پارسرهای سخت‌گیرانه آن را رد می‌کنند. سمت CSV، `toCsv` سلول‌های شروع‌شونده با `=/+/-/@` را بی‌محافظ می‌نویسد (CWE-1236).
5. **محل فایل:خط:** `components/ui.tsx:181-188` (downloadText)، `modules/Moadian.tsx:91-96` (downloadJson)، `lib/export.ts:4-10` (toCsv)
6. **بازتولید:** مودیان → دکمه JSON → فایل دانلودی را با `xxd | head` ببین: `efbbbf` ابتدای فایل؛ یا فایل CSV با طرف‌حسابی به نام `=2+2` بساز و در Excel باز کن.
7. **شواهد:** نقل کد ب-۵ و ui.tsx:182 (`new Blob(['\ufeff' + text] ...)`). پذیرش فایل در سامانه مودیان واقعی: آزمایش‌نشده. باز شدن فرمول در Excel: آزمایش‌نشده (CWE استناد دارد).
8. **اثر:** رد شدن فایل JSON در سامانه/ابزارهای واسط؛ در CSV، کد اجرای فرمول در اکسل کاربر (ریسک امنیتی فایل‌های منتقل‌شده به دیگران).
9. **شدت/اولویت:** متوسط — P3
10. **راهکار:** پارامتر `bom?: boolean` به downloadText (پیش‌فرض برای JSON=false، برای CSV=true)؛ گارد فرمول در toCsv.
11. **نمونه کد TS واقعی:**

```ts
export function downloadText(name: string, text: string, mime = 'text/plain;charset=utf-8', bom = true) {
  const body = bom && !text.startsWith('\ufeff') ? '\ufeff' + text : text;
  const blob = new Blob([body], { type: mime });
  /* ...ادامه فعلی... */
}

// CSV injection guard (CWE-1236)
const esc = (v: string | number) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // پیشوند امن — تفسیر فرمول را می‌بندد
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
```

12. **تست تأیید:** دانلود JSON مودیان → ابتدای فایل بدون `efbbbf`؛ JSON.parse فایل بدون BOM موفق؛ CSV با سلول `=HYPERLINK("x")` در Excel به‌صورت متن باز شود (تست اکسل: آزمایش‌نشده — نیاز به ماشین ویندوزی).

### T-R46-6 — ارسال پیامک واقعی بدون timeout/retry و با مدل اعتبار نمایشی
1. **شناسه:** T-R46-6
2. **کارشناس:** Agent-46
3. **حوزه:** یکپارچه‌سازی — پیامک
4. **شرح:** `smsRealSend` هیچ timeout ندارد (fetch بی‌زمان تا شکست شبکه می‌ماند) و حلقه ارسال ترتیبی بدون retry/نرخ‌گذاری است؛ پاسخ HTTP 200 با خطای بیزینسی (`return.status != 0` در کاوه‌نگار) به‌عنوان موفق شمرده می‌شود؛ شمارنده «اعتبار» ثابت ۵۰۰ منهای طول لاگ است و تعداد پارت پیامک ۷۰ کاراکتری فرض شده (در فارسی UCS-2 پارت واقعی ۶۷ است).
5. **محل فایل:خط:** `lib/rules.ts:2027-2047`، `modules/Sms.tsx:10`، `Sms.tsx:20-22`، `Sms.tsx:34-45`
6. **بازتولید:** در حالت وب با یک URL بی‌پاسخ (فیلترشده) ارسال را آغاز کن → UI تا شکست شبکه یا ابدیت busy می‌ماند؛ یا با کلید غلط کاوه‌نگار: پاسخ زنده `{"return":{"status":403,...}}` با HTTP 2xx/4xx مختلط → `res.ok` تنها ملاک است.
7. **شواهد:** پاسخ زنده endpoint کاوه‌نگار با کلید INVALID در تاریخ دسترسی ۱۴۰۵/۰۹/۲۶ ثبت شد (بخش الف-۳). ارسال موفق با کلید معتبر: آزمایش‌نشده.
8. **اثر:** قفل شدن UI در شبکه‌های فیلترشده، گم شدن پیامک‌های نیمه‌ارسال، اعتبار نمایشی بی‌ارتباط با سرویس واقعی.
9. **شدت/اولویت:** متوسط — P3
10. **راهکار:** timeout + قاعده موفقیت بیزینسی + retry محدود + ارسال موازی کنترل‌شده؛ اعتبار را از پاسخ سرویس بخوان یا برچسب «نمایشی» بزن.
11. **نمونه کد TS واقعی:**

```ts
const url = `https://api.kavenegar.com/v1/${encodeURIComponent(cfg.apiKey)}/sms/send.json?receptor=${encodeURIComponent(phone)}&message=${encodeURIComponent(text)}`;
const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(15_000) });
const j = await res.json().catch(() => null as unknown);
const biz = (j as { return?: { status?: number } } | null)?.return?.status ?? 0;
const ok = res.ok && biz === 200; // کاوه‌نگار: 200 = موفق بیزینسی
return { ok, detail: j ? JSON.stringify(j).slice(0, 200) : `HTTP ${res.status}` };
```

12. **تست تأیید:** با کلید INVALID → ok=false و پیام «کد شناسائی معتبر نمی باشد»؛ با شبکه قطع → بازگشت حداکثر ۱۵ ثانیه با خطای واضح؛ (ارسال موفق با کلید معتبر: آزمایش‌نشده).

---

## جمع‌بندی نقش ۴۶

وضعیت «یکپارچه‌سازی» در نسخه 5.9.0 صادقانه «شبیه‌ساز» است و همین را UI هم می‌گوید: مودیان شبیه‌سازی کامل کارپوشه با Math.random؛ ووکامرس فقط پنل تنظیم کلید بدون هیچ تماس REST؛ پیامک کاوه‌نگار/ملی‌پیامک واقعاً REST است و endpointها در تاریخ ممیزی زنده بودند (کاوه‌نگار پاسخ فارسی 403 با قالب URL سازگار، ملی‌پیامک endpoint موجود) اما مدیریت خطای سطح بیزینسی/timeout ندارد. دو نقطه خطر واقعی از میان شبیه‌سازها سرریز شده: خروجی JSON مودیان (`Tins` اشتباه + نگاشت موضوع ناقص) که یک سند رسمی مالیاتی را معیوب می‌کند، و نگهداری plaintext اعتبارنامه‌ها در localStorage و فایل پشتیبان. تنها کانال خروج فایل واقعی (پل PDF الکترون) با الگوی امن درست پیاده شده. اولویت‌ها: (۱) اصلاح `moadianJson` با مشخصات فروشنده، (۲) گارد کلیدها در پشتیبان، (۳) تماس سلامت واقعی ووکامرس، (۴) BOM/guard خروجی‌ها، (۵) سخت‌سازی ارسال پیامک.
