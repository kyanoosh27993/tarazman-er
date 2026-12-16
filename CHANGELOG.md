# تاریخچه نسخه‌های ترازمان_ERP (CHANGELOG)

<p dir="rtl">تمام تغییرات هر نسخه، مو به مو — به‌همراه فایل‌های ساخته‌شده/تغییریافته و نقطه ادامه کار.</p>

---

## نسخه ۴.۱.۰ — موج ۱ اصلاحات ۲۳گانه (۱۴۰۵/۰۹/۲۵)

### اجرا شده (بند به بند طبق docs/CORRECTIONS-PLAN-01.md)

| بند | قابلیت | شرح |
|---|---|---|
| ۱ | shrink-to-fit | `components/FitText.tsx` — کاهش خودکار اندازه فونت ۰ تا ۱۰۰ تا جا شدن کامل متن در کادر (ResizeObserver + resize) + تزریق کلاس سراسری `.fit` / `.fit-cell` |
| ۲ | لیست کشویی با جستجو | `components/SearchableSelect.tsx` — همان ابعاد و کلاس `.select` عادی (طراحی فرم‌ها به هم نمی‌ریزد)؛ جستجوی زیررشته‌ای از هر جای label + فیلدهای فرعی `keywords`؛ کیبورد ↑↓/Enter/Esc؛ اولین کاربرد: «نوع» در فرم طرف حساب |
| ۱۰ | قانون لیست‌ها | `components/DataList.tsx` — ۱) بازه شماره/تاریخ + دکمه تایید (پیش‌فرض کل داده‌ها) ۲) دکمه جستجوی سراسری ۳) صفحه‌بندی روشن/خاموش، پیش‌فرض ۱۰ ردیف، تغییرپذیر و ذخیره پیش‌فرض کاربر در localStorage ۴) سورت هر ستون a2z/z2a ۵) سرچ هر ستون زیر هدر ۶) چک‌مارک هر ردیف + انتخاب همه نتایج فیلترشده ۷) ردیف جمع: انتخاب‌شده‌ها وگرنه جمع بازه ۸) همه سلول‌ها FitText |
| ۱۰/۱۱ | اولین کاربرد | لیست طرف‌حساب‌ها به DataList استاندارد تبدیل شد — الگوی مهاجرت بقیه لیست‌ها |
| ۱۶/۲۳ | نام‌ها | «ترازمان_ERP» در package.json (توضیحات + شورتکات نصب NSIS)، عنوان پنجره Electron، قالب پیامک، تیتر مستندات؛ حذف کامل نام پیشین از همه متن‌ها و کامنت‌های مخزن (جستجوی نهایی: صفر نتیجه) |

### فایل‌های جدید
- `components/FitText.tsx` · `components/SearchableSelect.tsx` · `components/DataList.tsx`

### فایل‌های تغییر یافته
`modules/Partners.tsx` (DataList + SearchableSelect) · `modules/ComingSoon.tsx` · `modules/Verifiers.tsx` · `modules/PettyCash.tsx` · `modules/YearEnd.tsx` · `modules/ChartOfAccounts.tsx` · `modules/Sms.tsx` · `modules/Settings.tsx` · `modules/Sanad.tsx` · `modules/Proforma.tsx` · `modules/UsersRoles.tsx` · `modules/Warehouses.tsx` · `modules/Invoices.tsx` · `modules/Reports.tsx` · `lib/rules.ts` · `lib/store.ts` · `package.json` (4.1.0) · `electron/main.cjs` · `README.md` · `ROADMAP.md` · `PROGRESS.md` · `DESKTOP-WINDOWS.md` · `docs/` (نام پیشین)

### تکمیل بند ۱۶ در همین موج (بازنویسی بی‌طرف همه باقی‌مانده‌ها)
- متن‌های قابل‌مشاهده: `Settings.tsx` (۳ مورد)، `Sanad.tsx` (۲ توست)، `Proforma.tsx` (۱ توست)، `UsersRoles.tsx` (۱ راهنما)
- کامنت‌های داخلی: `lib/rules.ts`، `lib/store.ts`، `Warehouses.tsx`، `Invoices.tsx`، `Reports.tsx` + سه سند `docs/`
- جستجوی نهایی کل مخزن: صفر نتیجه ✅

### تست موج ۱
- `tsc --noEmit` صفر خطا + `next build` موفق (خروجی استاتیک) + تست مرورگر (ذیل ثبت شده)

---

## نسخه ۲.۱ — فاز ۳: عمق حسابداری (۱۴۰۵/۱۰/۰۴)

### ماژول‌ها و قابلیت‌های جدید

| # | قابلیت | مأخذ | شرح |
|---|---|---|---|
| ۳-۱ | حسابداری ۸ سطحی واقعی | `EIGHT_LEVEL_ACCOUNTING` بسته ۴ — docs/04 §FloatAccount، docs/07 §تفصیلی دوگانه | دو گروه شناور مستقل (مثلاً «مرکز هزینه» و «پروژه/شعبه») با هر تعداد تفصیلی شناور؛ هر ردیف سند می‌تواند دو بعد شناور داشته باشد؛ گروه اول می‌تواند مرکز هزینه باشد؛ گزارش «تراز تفصیلی دوگانه» به تفکیک هر بعد |
| ۳-۲ | قفل اسناد خودکار | `LOCK_SANADS` بسته ۴ — docs/15 §8 | با فعال‌سازی در تنظیمات، اسناد خودکار مستقیماً «قفل‌شده» صادر می‌شوند؛ سند قفل‌شده هیچ ویرایش/حذفی ندارد؛ دکمه قفل روی اسناد قطعی |
| ۳-۳ | تأییدکنندگان خروجی | `FORM_VERIFIERS` بسته ۴ — صفحه `/panel/exportVerifiers` | ماژول جدید با جدول «فرم | نام | سمت»؛ پایین خروجی چاپی فاکتور، محل امضای هر تأییدکننده چاپ می‌شود |
| ۳-۴ | نقش‌ها و پرمیشن‌ها | `ROLES` بسته ۲ + کاتالوگ ۱۱۳۵ پرمیشن — docs/15 §5و§9 | ماژول «کاربران و نقش‌ها»: نقش‌ها با پرمیشن‌های codename دار (get/create/update/delete/define/lock/verify/convert + پسوند Own × مدل یا *)؛ موتور hasPerm مطابق مدل مرجع (نسخه Own بدون رکورد هم پاس می‌شود، با رکورد محدود به createdBy)؛ کنترل واقعی دکمه‌ها در سند/فاکتور/پیش‌فاکتور؛ انتخاب کاربر فعال از تنظیمات |
| ۳-۵ | پیش‌فاکتور خرید | docs/19 §19.9 | نکته تحقیقی: نرم‌افزار مبنا ماژول «دستور خرید» مستقل ندارد؛ جریان خرید با پیش‌فاکتور خرید است — ماژول پیش‌فاکتور به دو حالت فروش/خرید تبدیل شد و تبدیل به فاکتور خرید با سند خرید |
| ۳-۶ | خروجی رسمی فاکتور | docs/14 + ماده ۹۶ ق.م.م | ماژول PrintInvoice: سربرگ شرکت (نام/شناسه ملی/کد اقتصادی/آدرس/تلفن از تنظیمات)، شماره مالیاتی پیش‌نویس (الگوی ۷.۹)، مبلغ به حروف (lib/words.ts)، جدول کالا با مالیات، محل امضا فروشنده + تأییدکنندگان + صادرکننده؛ چاپ با `window.print` و استایل `@media print` (A4) |
| ۳-۷ | حسابداری معکوس فاکتور فروش | سیستم انبار دائمی — docs/28 | در حالت «سیستم انبار دائمی» هنگام صدور فاکتور فروش، ردیف‌های COGS خودکار: بدهکار «بهای تمام‌شده کالای فروش‌رفته (5102)» / بستانکار «موجودی کالا» به بهای خرید |
| — | شخصی‌سازی اکسنت و واحد پول | — | ۵ رنگ اکسنت + انتخاب ریال/تومان (در مبلغ به حروف هم اثر دارد) |
| — | مهاجرت حساب‌های پیش‌فرض | — | داده‌های نسخه‌های قبلی هنگام باز شدن، حساب 5102 (COGS) را به‌صورت خودکار به کدینگ اضافه می‌کنند |

### فایل‌های جدید

- `modules/Verifiers.tsx` — تأییدکنندگان خروجی
- `modules/UsersRoles.tsx` — کاربران و نقش‌ها + ادیتور پرمیشن چیپی
- `modules/PrintInvoice.tsx` — خروجی رسمی چاپی فاکتور
- `lib/words.ts` — تبدیل عدد به حروف فارسی (تا هزار میلیارد)

### فایل‌های تغییر یافته

| فایل | تغییر |
|---|---|
| `lib/rules.ts` | +FloatGroup/FloatAccount، +Verifier/VERIFIER_FORMS، +Role/User/CompanyInfo، +hasPerm (مدل مرجع)، +sanadRowsCogs، +invoiceTaxNo، SanadRow با float1Id/float2Id، RowDraft با شناور، sanadFromDraft با opts {locked, createdBy}، createdBy روی Sanad/Invoice/Proforma، DEFAULT_CODES.cogs=5102 |
| `lib/store.ts` | Data v3 (floatGroups/floats/verifiers/roles/users/company)، Settings +{lockSanads, perpetual, currentUserId, accent, currency}، seed کامل (۲ گروه شناور، ۵ شناور، ۳ نقش، ۲ کاربر، ۴ تأییدکننده، شرکت نمونه)، fillMissing + ensureDefaultAccounts (مهاجرت 5102)، addSanadAuto با opts، currentPerms، version=3 |
| `modules/Sanad.tsx` | ستون‌های تفصیلی دوگانه در ویرایشگر و نمایش، قفل خودکار خودکارها، gating پرمیشنی روی همه دکمه‌ها، باز شدن از پارامتر viewSanadId |
| `modules/Invoices.tsx` | دکمه خروجی رسمی، COGS خودکار در حالت دائمی، createdBy، gating پرمیشنی، مودال PrintInvoice |
| `modules/Proforma.tsx` | kind sell/buy (پیش‌فاکتور خرید)، تبدیل به فاکتور خرید، createdBy، gating |
| `modules/Settings.tsx` | پنل شرکت (سربرگ)، سوییچ‌های قفل/دائمی/۸ سطحی، انتخاب کاربر فعال و نقش، رنگ اکسنت، واحد پول |
| `modules/Reports.tsx` | تب جدید «تراز تفصیلی دوگانه» |
| `modules/registry.tsx` | ماژول‌های verifiers/users + منو: پیش‌فاکتور خرید، تراز تفصیلی دوگانه، تأییدکنندگان خروجی، کاربران و نقش‌ها |
| `components/Icon.tsx` | +stamp، +print، +coins، +warehouse، +exchange |
| `components/Desktop.tsx` | اعمال رنگ اکسنت روی CSS var |
| `app/globals.css` | استایل خروجی چاپی کامل + `@media print` + perm-chip |

### باگ‌های کشف‌شده و رفع‌شده در تست

1. **hasPerm با `*.*` جواب نمی‌داد** — codename `*.*` در موتور اولیه فقط action دقیق را می‌پذیرفت؛ رفع: پذیرش `*` برای action و model هر دو (مطابق نقش «مدیر سیستم» مدل مرجع که ۹۲۷ پرمیشن صریح دارد؛ در نسخه ساده ما `*.*` = مدیر کامل)
2. **حساب COGS در داده‌های قدیمی موجود نبود** → صدور فاکتور شکست می‌خورد؛ رفع: `ensureDefaultAccounts` در migrate
3. **کش HTML سرور Next** — بعد از rebuild باید `next start` کاملاً kill و دوباره اجرا شود وگرنه HTML و chunk های قدیمی سرو می‌شوند (`x-nextjs-cache: HIT` با s-maxage یک‌ساله)؛ این بار با kill PID انجام شد

### تست اجرایی (مرورگر واقعی)

| تست | نتیجه |
|---|---|
| صدور فاکتور فروش با انبار دائمی + LOCK_SANADS | ✅ «فاکتور فروش شماره ۱ ثبت شد — سند ۲ صادر شد (قفل‌شده) + COGS ۱,۸۰۰,۰۰۰» |
| سند ۲: ۵ ردیف (دریافتنی/فروش/مالیات/COGS/موجودی) تراز ۴,۱۱۰,۰۰۰ | ✅ فقط دکمه مشاهده (بدون ویرایش/حذف) |
| خروجی رسمی: سربرگ + شماره مالیاتی ۱۴۰۰۵۵۵۶۶۷۷۱۴۰۵۰۰۰۱۰۰ + مبلغ به حروف «دو میلیون و سیصد و ده هزار ریال» + امضاها | ✅ |
| سند دستی با تفصیلی دوگانه (مرکز هزینه + شعبه مرکزی) | ✅ «سند شماره ۳ ثبت شد» |
| سوئیچ کاربر به «حسابدار» → مخفی شدن دکمه‌های غیرمجاز | ✅ |

---

## نسخه ۲.۰ — ماژول‌های سطح قدرتمند (۱۴۰۵/۱۰/۰۲)

- `modules/Payroll.tsx` — حقوق و دستمزد ۱۴۰۵ کامل (کارکرد/اضافه‌کاری/شب‌کاری/نوبت‌کاری/بیمه سقف‌دار/مالیات پله‌ای/فیش/لیست بیمه CSV/wp-wh/سند خودکار)
- `modules/Proforma.tsx` — پیش‌فاکتور با اعتبار شمسی و تبدیل به فاکتور
- `modules/InventoryCount.tsx` — انبارگردانی و مغایرت
- `modules/Moadian.tsx` — سامانه مودیان (نوع ۱/۲/۳، اصلی/اصلاحی/ابطالی/برگشت، شماره مالیاتی پیش‌نویس، کارپوشه، JSON)
- `modules/Reminders.tsx` — یادآوری خودکار مهلت‌های قانونی
- `modules/Sms.tsx` — پیامک گروهی
- `modules/Woo.tsx` — پنل ووکامرس
- `lib/rules.ts` — Employee/PayrollLine/calcPayrollLine/payrollTotals/sanadRowsPayroll، Proforma، InvCount، MoadianDoc + draftTaxNo + moadianJson، Reminder + autoReminders + vatDeadline
- `lib/store.ts` — Data v2 + fillMissing + version=2

## نسخه ۱.۰ — زیرساخت + ماژول‌های پایه (۱۴۰۵/۱۰/۰۲)

- تم گلس‌مورفیسم کامل + MetalButton فلزی + WindowManager اکسپلوره‌ای + Taskbar + دیت‌پیکر شمسی + RTL + اعداد فارسی
- ماژول‌ها: داشبورد، کدینگ، سند دستی، دریافت/پرداخت، چک، تنخواه، کالا، طرف‌حساب، فاکتور، گزارش‌ها، تنظیمات
- `lib/jalali.ts`، `lib/format.ts`، `lib/rules.ts`، `lib/store.ts`

---

## نسخه ۳.۰ — فاز ۴: انبار و پیشرفته (۱۴۰۵/۱۰/۰۴)

| # | قابلیت | مأخذ | شرح |
|---|---|---|---|
| ۴-۱ | انبارهای متعدد + حواله انبار | docs/19 (رسید/حواله مصرفی/انتقال) | انبار مرکزی + انبارهای دلخواه؛ رسید انبار و حواله مصرفی با سند خودکار؛ انتقال انبار بدون سند؛ موجودی به تفکیک انبار |
| ۴-۲ | میانگین موزون بهای تمام‌شده | FIRST_IN_FIRST_OUT_PRICING جایگزین | weightedAvgCost از خریدها/رسیدها؛ روش COGS قابل انتخاب (میانگین/آخرین خرید) در تنظیمات |
| ۴-۳ | ارز و ثبات ارزی | — | نرخ ارزها + تبدیلگر؛ دریافت/پرداخت ارزی با نرخ لحظه سند و حفظ نرخ روی سند |
| ۴-۴ | اتصال ابری مودیان (شبیه‌ساز سرور) | چرخه کارپوشه واقعی | استعلام وضعیت: تأیید/رد خریدار + قطعی شدن شماره مالیاتی — آماده اتصال API واقعی |
| ۴-۵ | wp/wh واقعی سامانه مالیات حقوق | my.tax.gov.ir | خروجی جدولی semicolon با عنوان ستون‌ها — قابل Excel |
| ۴-۶ | پیامک واقعی (وب‌سرویس) | — | کاوه‌نگار REST v1 + ملی‌پیامک REST با کلید API/خط ارسال؛ ارسال async + لاگ خطا |

**فایل‌های جدید:** `modules/Warehouses.tsx` · `modules/Currencies.tsx`
**فایل‌های تغییر یافته:** `lib/rules.ts` · `lib/store.ts` (v4) · `Treasury.tsx` · `Moadian.tsx` · `Sms.tsx` · `Items.tsx` · `Payroll.tsx` · `registry.tsx`

---

## نسخه ۳.۱ — فاز ۵: صیقل نهایی (۱۴۰۵/۱۰/۰۴) — نسخه پایانی نقشه راه

| # | قابلیت | شرح |
|---|---|---|
| ۵-۱ | صادرات Excel/PDF گزارش‌ها | lib/export.ts — CSV با BOM برای Excel فارسی + چاپ A4؛ در هر ۴ تب گزارش‌ها + سود و زیان |
| ۵-۲ | بستن سال مالی | سود و زیان دوره + سند بستن حساب‌های موقت → 3102 + سند افتتاحیه سال جدید؛ حساب «سود و زیان انباشته» به کدینگ + مهاجرت |
| ۵-۳ | پس‌انداز/بازیابی JSON | از نسخه ۱ موجود — تأیید نهایی |
| ۵-۴ | تم‌های بیشتر | +بنفش شاهانه، +غروب مسی (۵ تم) + اکسنت دلخواه |

**باگ رفع‌شده:** علامت سود در سند بستن سال (سهم سود = −(bed−bes) برای هر دو گروه) — تست مرورگر: 310201 بستانکار ۳۰۰,۰۰۰ ✓

**فایل‌های جدید:** `modules/YearEnd.tsx` · `lib/export.ts`
**فایل‌های تغییر یافته:** `lib/rules.ts` (netProfit/sanadRowsCloseYear/sanadRowsOpening) · `lib/store.ts` (3102 + تم‌ها) · `modules/Reports.tsx` (دکمه‌های خروجی) · `modules/Settings.tsx` (تم‌ها) · `app/globals.css` (CSS تم‌ها) · `registry.tsx` (بستن سال مالی)

## نسخه ۳.۲ — نسخه دسکتاپ ویندوز: EXE نصبی + پرتابل (۱۴۰۵/۱۰/۰۴)

### شرح

سورس برنامه هیچ تغییری نکرد؛ **پکیجینگ دسکتاپ** اضافه شد تا ترازمان_ERP به دو فایل EXE ویندوز با اجرای کاملاً مستقل و آفلاین تبدیل شود. آخرین نسخه مستقیماً از گیت‌هاب (کامیت v3.1) کلون و بسته‌بندی شد.

| # | آیتم | شرح |
|---|---|---|
| ۳.۲-۱ | Electron 45.7 + electron-builder 26.18 | پنجره دسکتاپ واقعی؛ منوی پیش‌فرض حذف؛ لینک بیرونی در مرورگر سیستم باز می‌شود |
| ۳.۲-۲ | export ایستا | `next.config.mjs`: `output: "export"` + `images.unoptimized` — خروجی ~۱.۹MB در `out/` |
| ۳.۲-۳ | پروتکل `app://local` | سرو فایل‌های `out/` در Electron تا مسیرهای مطلق `/_next/...` و localStorage (کلید `tarazman-er-v1`) روی origin پایدار کار کنند |
| ۳.۲-۴ | نصب‌کننده NSIS | `Tarazman-ER-Setup-3.2.0.exe` (~۱۱۶MB) — نصب assisted فارسی (LCID 1065)، انتخاب مسیر، شورتکات دسکتاپ/استارت‌منو «ترازمان_ERP»، آن‌اینستالر |
| ۳.۲-۵ | نسخه پرتابل | `Tarazman-ER-Portable-3.2.0.exe` (~۱۰۵MB) — بدون نصب، اجرای مستقل |
| ۳.۲-۶ | آیکون اختصاصی | `build/icon.ico` — حرف «ت» روی گرادیان بنفش شیشه‌ای با فونت وزیرمتن Bold |
| ۳.۲-۷ | بدون node_modules در asar | اپ کاملاً ایستاست؛ حذف node_modules حجم Setup را از ~۱۸۱MB به ~۱۱۶MB رساند |

### فایل‌های جدید / تغییر یافته

| فایل | تغییر |
|---|---|
| `electron/main.cjs` | جدید — پنجره Electron + هندلر پروتکل app:// |
| `build/icon.ico` | جدید — آیکون ویندوز |
| `DESKTOP-WINDOWS.md` | جدید — راهنمای مو‌به‌مو ساخت EXE (ویندوز/Actions/لینوکس بدون wine) |
| `next.config.mjs` | output: export |
| `package.json` | version → 3.2.0، main، script `dist:win`، کانفیگ `build` (electron-builder) |
| `.gitignore` | + `release/` |
| `README.md` · `CHANGELOG.md` · `PROGRESS.md` | بخش نسخه ویندوز + تاریخچه |

### نکته فنی بازتولید

- روی ویندوز / GitHub Actions (windows-latest): `npm install && npm run dist:win` — بدون پچ.
- روی لینوکس: بعد از `npm install`، پچ `scripts/patch_electron_builder.py` (جایگزینی WineVm با `UninstallerReader` خالص-JS — همان مسیر macOS Catalina). `makensis` نیتیو لینوکسی خود بسته NSIS الکترون‌بیلدر استفاده می‌شود.

### ریلیز

تگ `v3.2` — هر دو EXE کنار ریلیزهای قبلی: `https://github.com/kyanoosh27993/tarazman-er/releases/tag/v3.2`
