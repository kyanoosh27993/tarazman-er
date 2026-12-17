# گزارش ممیزی — نقش ۲: برنامه‌نویس ارشد Backend (منطق تجاری به‌مثابه سرویس)

| مورد | مقدار |
|---|---|
| گروه ممیزی | گروه ۱ — معماری و مهندسی |
| نقش | ۲ — برنامه‌نویس ارشد Backend (سرویس‌های منطق تجاری در `lib/rules.ts`) |
| نسخه ممیزی‌شده | 5.9.0 / کامیت f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ |
| روش | تحلیل ایستا؛ شواهد اجرایی فقط از PROGRESS.md (بدون build/install) |

---

## الف) ممیزی بیرونی

منابع وب (تاریخ دسترسی: ۱۴۰۵/۰۹/۲۶):

1. **Odoo Documentation** — `https://docs.odoo.com/` (عنوان «Odoo»، دسترسی موفق). در Odoo هر تغییر یکپارچه (مثلاً فاکتور + ثبت انبار + ژورنال) در یک «تراکنش پایگاه‌داده» با rollback کامل انجام می‌شود و قیود (date order، balance) در لایه مدل اعمال می‌شوند، نه فقط در فرم UI.
2. **سپیدار** — `https://www.sepidarsystem.ir/` (دسترسی موفق). الگوی مرجع سپیدار که خود پروژه مأخذ گرفته است (`lib/rules.ts:627-633` نقل از `docs/CORRECTIONS-PLAN-01.md §۱-۲`): «سند جدید نباید داخل بازه مرتب‌شده قرار گیرد» — این قید باید در *تمام* مسیرهای صدور سند (دستی و خودکار) اعمال شود.
3. **MDN Web Storage API** — `https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API` (دسترسی موفق). `setItem` ممکن است با `QuotaExceededError` شکست بخورد؛ سرویس‌های این پروژه هیچ مدیریت شکست نوشتن ندارند.

**جمع‌بندی مقایسه:** سرویس‌های `lib/rules.ts` توابع خالص و قابل‌ترکیب‌اند (نکته قوت بی‌نظیر برای تست‌پذیری)، اما «سیاست‌های تراکنشی» (قید تاریخ کتاب اسناد، کنترل قانون‌مندی موجودی، مدیریت شکست ذخیره‌سازی) به‌جای مرکزیت در سرویس، به فرم‌های UI واگذار شده و ناهماهنگ اعمال شده‌اند — همان چیزی که Odoo در لایه مدل انجام می‌دهد.

## ب) ممیزی درونی

فایل‌ها و رفتار واقعی:

- `lib/store.ts:590-598` (`addSanadAuto`) — تنها سازنده سند خودکار: `const no = newSanadNo(data.sanads); const s = sanadFromDraft(no, date, ...)`؛ **هیچ فراخوانی `canCreateSanadOnDate` در اینجا نیست** در حالی که خود قید در `lib/rules.ts:676-683` تعریف و در `lib/rules.ts:670-674` مستند است («هیچ سند جدیدی داخل بازه مرتب‌شده قرار نمی‌گیرد»).
- `modules/Sanad.tsx:91-93` — تنها جایی که قید تاریخ چک می‌شود: `if (!editing?.id && !canCreateSanadOnDate(data.sanads, head.date)) { showToast(...); return; }`
- `modules/Invoices.tsx:78-136` (`save`) — فاکتور با `form.date` آزاد، بدون فراخوانی `canCreateSanadOnDate`، مستقیم `addSanadAuto` می‌زند؛ پس سند خودکار فاکتور می‌تواند با تاریخِ قبل از آخرین سند قطعی صادر شود.
- `modules/Warehouses.tsx:62-88` (`saveMove`) — اعتبارسنجی‌ها فقط: کالا/انبار/مقدار/حساب طرف. هیچ کنترل `bookStock`/`warehouseStock` برای انواع `out/consume/waste/carriage/convert`. مقایسه با `modules/Production.tsx:67-72`: آنجا محافظ موجودی هست — `const have = warehouseStock(data, srcWh, r.itemId); ...` و ثبت با پیام دقیق مسدود می‌شود (شاهد اجرایی PROGRESS.md نسخه ۵.۹: «حواله قانون‌مند نیست: موجودی ... کمتر از نیاز ...»).
- `modules/Invoices.tsx:139-153` (`delInv`) — حذف فاکتور: `sanad?.status === 'locked'` چک می‌شود؛ اما حذف سندِ قطعیِ (final، نه locked) فاکتورِ خودکار و حواله‌هایش بدون بازگشت به پیش‌نویس انجام می‌شود — در تضاد با قانون داخلی `modules/Sanad.tsx:174` برای سند دستی («سند قطعی/قفل حذف نمی‌شود — ابتدا unlock»).
- `modules/Checks.tsx:95-113` (`applySayad`) — الگوی اتمی خوب: سه مجموعه در یک `setData({ checks, sanads, counters })`؛ گذارهای وضعیت صیاد با `SAYAD_TRANSITIONS` (`lib/rules.ts:427`) کنترل می‌شود — نکته مثبت.
- مدیریت خطا: `rg -n "try \{" modules/*.tsx lib/*.ts` → فقط ۶ بلوک (CSV/PDF/JSON import در `modules/Settings.tsx:72`، `modules/Reports.tsx:188`، `modules/Kardex.tsx:131`، `modules/Ledger.tsx:79`، `modules/FloatReport.tsx:114`، `lib/rules.ts:2028`). مسیرهای ذخیره‌سازی فاکتور/حواله/سند بدون try/catch؛ شکست persist (سهمیه localStorage طبق منبع الف-۳) بی‌رسپانس است.
- شمارنده‌ها: `lib/store.ts:590` (`addSanadAuto`) از `newSanadNo(data.sanads)` (max+1) استفاده می‌کند اما در همان‌جا `counters.sanad = no+1` می‌نویسد؛ `modules/Sanad.tsx:100` هم `newSanadNo(data.sanads)` می‌گیرد. یعنی `counters.sanad` نوشته می‌شود ولی هیچ‌جا خوانده نمی‌شود (دو منبع حقیقت؛ یکی مرده).
- نکته مثبت اجرایی: `lib/rules.ts:1774-1866` (`integrationAudit`) شمار خرابی‌های ارجاع را می‌شمارد و در تب «بازرسی یکپارچگی» نمایش می‌یابد؛ PROGRESS.md (نسخه ۵.۸/۵.۹) صفر خرابی را با سناریوی عددی مستند کرده است.

## یافته‌ها

### T-R02-01

1. **شناسه:** T-R02-01
2. **نام کارشناس:** برنامه‌نویس ارشد Backend
3. **حوزه تخصصی:** قیود تراکنشی سرویس‌های سند
4. **شرح دقیق:** قید «ثبت سند با تاریخ قبل از آخرین سند قطعی ممنوع» (بند ۵ پلن، مأخذ الگوی سپیدار) فقط در مسیر سند دستی اعمال می‌شود؛ همه سرویس‌های صدور سند خودکار (فاکتور ۴ نوع، خزانه، چک، تنخواه، حقوق، حواله، تولید، انبارگردانی) با تاریخ آزاد کاربر سند می‌سازند و می‌توانند کتاب اسناد مرتب‌شده را از داخل بشکنند. نتیجه: پس از «مرتب‌سازی اسناد تا تاریخ X»، کاربر می‌تواند فاکتوری با تاریخ قبل از X ثبت کند و سند خودکارش داخل بازه قطعی‌ها بنشیند — تخلف از قانون خودِ پروژه و بی‌نظمی دفتر برای ممیز.
5. **محل وقوع:** `lib/store.ts:590-598` (addSanadAuto — بدون چک تاریخ)، `modules/Invoices.tsx:102-103`، `modules/Treasury.tsx`، `modules/Checks.tsx:101`، `modules/PettyCash.tsx`، `modules/Production.tsx`؛ قید تعریف‌شده: `lib/rules.ts:676-683`
6. **مراحل بازتولید:** سند ۱ با تاریخ ۱۴۰۵/۰۹/۲۵ قطعی (final) کن → در ماژول فاکتور، فاکتور فروش با تاریخ ۱۴۰۵/۰۹/۲۰ ثبت کن → سند خودکار با شماره بعدی و تاریخ ۱۴۰۵/۰۹/۲۰ صادر می‌شود و در فهرست اسناد، «داخل» بازه قطعی می‌نشیند؛ در حالی که همان تاریخ در ویرایشگر سند دستی با پیام «داخل بازه مرتب‌شده ...» رد می‌شود.
7. **شواهد:** کد `lib/store.ts:590-598` (نقل بالا) و `modules/Sanad.tsx:91-93` (نقل بالا)؛ اجرای UI در این ممیزی انجام نشد (**آزمایش‌نشده به‌صورت اجرایی**) اما ناسازگاری کد ایستا و قطعی است.
8. **اثر:** مالی — تخریب ترتیب دفتر روزنامه (اسناد عطفی مرتب)، اثر مستقیم بر ممیزی قانونی و گزارش تراز در بازه‌ها.
9. **شدت و اولویت:** بسیار مهم — اولویت ۱.
10. **راهکار پیشنهادی:** انتقال قید به تنها دروازه صدور سند خودکار (`addSanadAuto`) به‌جای تکرار در هر ماژول؛ شکست با خطای توصیفی.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/store.ts — قید بند ۵ در تنها دروازه اسناد خودکار
export function addSanadAuto(
  data: Data, drafts: RowDraft[], date: string, desc: string, ref: string,
  opts?: { locked?: boolean; createdBy?: string; sourceRef?: Sanad['sourceRef'] },
): { sanads: Sanad[]; counters: Data['counters']; sanad: Sanad } {
  if (!canCreateSanadOnDate(data.sanads, date)) {
    throw new Error(
      `ثبت سند خودکار با تاریخ ${date} ممنوع است — این تاریخ داخل بازه مرتب‌شده اسناد است ` +
      `(آخرین تاریخ قطعی: ${sortedUntilDate(data.sanads) ?? '—'} — بند ۵)`,
    );
  }
  const no = newSanadNo(data.sanads);
  /* ...بقیه عیناً بدون تغییر... */
}
// در ماژول‌ها save را با try/catch بپوشانید: catch (e) { showToast(String((e as Error).message), 'bad'); return; }
```

12. **تست تأیید اصلاح:** سناریوی دستی بالا تکرار شود: سند قطعی ۰۹/۲۵ → فاکتور با تاریخ ۰۹/۲۰ باید با پیام خطای بند ۵ رد شود؛ سپس رگرسیون مثبت: فاکتور با تاریخ ≥ آخرین قطعی ثبت و تراز شود (مقادیر مرجع PROGRESS.md: سند ۲ با ۲۳,۷۶۰,۰۰۰ متوازن).

### T-R02-02

1. **شناسه:** T-R02-02
2. **نام کارشناس:** برنامه‌نویس ارشد Backend
3. **حوزه تخصصی:** قیود موجودی و قانون‌مندی عملیات انبار
4. **شرح دقیق:** حواله خروج/مصرف/ضایعات/حمل/تبدیل مستقل در ماژول انبار بدون هیچ کنترل موجودی ثبت می‌شود — `saveMove` فقط فیلدهای الزامی را چک می‌کند و `bookStock`/`warehouseStock` در مسیر ذخیره فراخوانی نمی‌شوند. نتیجه: موجودی منفی و بهای تمام‌شده منحرف (میانگین موزون با qty منفی `weightedAvgCost` در `lib/rules.ts:1681-1697` فقط مقدارهای خرید را می‌شمارد اما گزارش‌های کاردکس/موجودی عدد منفی نشان می‌دهند). محافظ موجودی فقط در تولید (`modules/Production.tsx:67-72`) و فقط برای مواد ریسیپی هست.
5. **محل وقوع:** `modules/Warehouses.tsx:62-88` (validate بخش saveMove — بدون چک موجودی)؛ نمونه مثبت مقایسه‌ای: `modules/Production.tsx:67-72`
6. **مراحل بازتولید:** بدون هیچ خرید، از ماژول انبار «حواله مصرفی» با مقدار ۱۰۰ ثبت کن → ثبت می‌شود، سند خودکار صادر می‌شود و `bookStock` عدد ۱۰۰− می‌دهد؛ در داشبورد «خریدهای امروز» موجودی منفی با کلاس `diff-bad` نشان داده می‌شود اما مانع ثبت نبود.
7. **شواهد:** کد `modules/Warehouses.tsx:62-88` (بررسی ایستا)؛ اجرای UI انجام نشد (**آزمایش‌نشده**)؛ هشدار نمایشی منفی در `modules/Items.tsx:218` مستند است (`bookStock(data, i.id) < 0 ? 'diff-bad' : ''`) — یعنی برنامه منفی را «نشان می‌دهد» نه «جلوگیری می‌کند».
8. **اثر:** مالی — بهای تمام‌شده و موجودی پایان دوره نادرست؛ عملیاتی — سند مصرف بی‌پشتوانه از انبار صادر می‌شود.
9. **شدت و اولویت:** بسیار مهم — اولویت ۱.
10. **راهکار پیشنهادی:** کنترل قانون‌مندی با همان الگوی تولید: برای انواع کاهنده، موجودی انبار مبدأ ≥ مقدار حواله؛ برای `convert`، موجودی کالای مبدأ ≥ مقدار. اجازه ثبت با پرمیشن ویژه یا پیام صریح.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// modules/Warehouses.tsx — داخل saveMove پس از اعتبارسنجی‌های فعلی
if (['out', 'consume', 'waste', 'carriage', 'convert'].includes(mvForm.kind)) {
  const have = warehouseStock(data, mvForm.warehouseId, mvForm.itemId);
  const need = mvForm.qty;
  if (have < need) {
    const it = itemById.get(mvForm.itemId);
    showToast(`حواله قانون‌مند نیست: موجودی «${it?.title ?? ''}» در انبار مبدأ (${faNum(have)}) کمتر از مقدار حواله (${faNum(need)}) است`, 'bad');
    return;
  }
}
// itemById از Existing map: const itemById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
```

12. **تست تأیید اصلاح:** حواله مصرفی ۱۰۰ واحد بدون خرید → رد با پیام دقیق؛ سپس خرید ۱۰ و حواله ۱۵ → رد؛ حواله ۱۰ → ثبت موفق و `warehouseStock = 0` (هم‌تراز سناریوی محافظ تولید در PROGRESS.md نسخه ۵.۹).

### T-R02-03

1. **شناسه:** T-R02-03
2. **نام کارشناس:** برنامه‌نویس ارشد Backend
3. **حوزه تخصصی:** مدیریت شکست و استحکام ذخیره‌سازی
4. **شرح دقیق:** تمام مسیرهای ثبت مالی روی assumption «persist همیشه موفق» ساخته شده‌اند: zustand persist پس از هر `set`، کل state را با `JSON.stringify` به `localStorage` می‌نویسد (`lib/store.ts:552-575` — بدون `storage` سفارشی، بدون partialize). اگر `setItem` با `QuotaExceededError` یا خطای I/O شکست بخورد (منبع MDN الف-۳)، هیچ catch، هیچ toast خطا، و هیچ نشانه «ذخیره‌نشده» وجود ندارد؛ کاربر پیام «ثبت شد» می‌بیند (چون `showToast` پس از `setData` بی‌قید صدا می‌شود) ولی بعد از ری‌استارت داده غایب است. فقط ۶ بلوک try/catch در کل مخزن هست و هیچ‌کدام مسیرهای ثبت مالی را نمی‌پوشانند.
5. **محل وقوع:** `lib/store.ts:552-575`؛ نمونه‌های بی‌محافظ: `modules/Invoices.tsx:127-136`، `modules/Warehouses.tsx:113-126`، `modules/Checks.tsx:113`
6. **مراحل بازتولید:** پر کردن localStorage تا سقف (~۵MB — طبق MDN) سپس ثبت فاکتور → toast «ثبت شد»؛ رفرش → فاکتور نیست. (در این ممیزی اجرا نشد — **آزمایش‌نشده**؛ مبنای یافته: نبود هرگونه handler در کد و مستند MDN.)
7. **شواهد:** `rg -n "Quota|quota|catch" lib/store.ts modules/Invoices.tsx` → صفر نتیجه در store/Invoices؛ مستند MDN Web Storage (دسترسی ۱۴۰۵/۰۹/۲۶).
8. **اثر:** مالی — از دست رفتن خاموش رکورد مالی با توهم ثبت؛ عملیاتی — بی‌اعتمادی کاربر.
9. **شدت و اولویت:** متوسط — اولویت ۲ (به دلیل احتمال پایین در شروع عمر داده، اما اثر سنگین).
10. **راهکار پیشنهادی:** پیچاندن persist با storage adapter دارای try/catch و علامت‌گذاری خطا در state (`persistError`) + بررسی پس از هر ذخیره مهم و نمایش toast خطا/پیشنهاد پشتیبان JSON.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/storage.ts — آداپتر با گزارش شکست (هماهنگ با persist فعلی)
export class SafeLocalStorage implements StateStorage {
  getItem(name: string): string | null {
    try { return localStorage.getItem(name); } catch { return null; }
  }
  setItem(name: string, value: string): void {
    try { localStorage.setItem(name, value); }
    catch (e) {
      window.dispatchEvent(new CustomEvent('tarazman-persist-failed', { detail: String((e as Error)?.message || e) }));
    }
  }
  removeItem(name: string): void { try { localStorage.removeItem(name); } catch {} }
}
// Desktop.tsx: useEffect(() => { const h = (ev: Event) => showToast('ذخیره‌سازی ناموفق — داده فقط در حافظه است؛ فوراً پشتیبان JSON بگیرید', 'bad'); window.addEventListener('tarazman-persist-failed', h); return () => window.removeEventListener('tarazman-persist-failed', h); }, []);
// persist: { ..., storage: createJSONStorage(() => new SafeLocalStorage()) }
```

12. **تست تأیید اصلاح:** در DevTools پر کردن localStorage با `localStorage.setItem('fill','x'.repeat(...))` تا نزدیک سقف → ثبت فاکتور → باید toast «ذخیره‌سازی ناموفق» ظاهر شود (به‌جای toast موفقیت خاموش).

### T-R02-04

1. **شناسه:** T-R02-04
2. **نام کارشناس:** برنامه‌نویس ارشد Backend
3. **حوزه تخصصی:** دروازه‌های واحد و منبع حقیقت شمارنده‌ها
4. **شرح دقیق:** دو منبع حقیقت برای شماره سند وجود دارد: `counters.sanad` (نوشته می‌شود در `addSanadAuto` و `Sanad.tsx:104`) و `newSanadNo(data.sanads)` (max+1 — خوانده می‌شود در هر دو مسیر صدور). هیچ مسیری `counters.sanad` را نمی‌خواند؛ در مقابل فاکتور/حواله شماره را واقعاً از `counters` می‌خوانند (`Invoices.tsx:84`). این عدم تقارن امروز بی‌ضرر است اما اولین جایی که کسی `counters.sanad` را «دروغین» کند (مثلاً مهاجرت یا import پشتیبان)، شماره سند تکراری تولید می‌شود چون هیچ چک یکتایی روی مسیر خودکار نیست (چک تکراری فقط در سند دستی است: `Sanad.tsx:102`).
5. **محل وقوع:** `lib/store.ts:590-598`، `lib/store.ts:605-609` (accMap…)، `lib/store.ts:604` (`counters` در return)، `modules/Sanad.tsx:100-104`
6. **مراحل بازتولید:** `rg -n "counters.sanad" lib modules` → فقط نوشتن؛ `rg -n "newSanadNo" lib modules` → خواندن از max. 
7. **شواهد:** تحلیل ایستا با rg (نقل بالا)؛ آزمایش اجرایی لازم ندارد (صورت کد).
8. **اثر:** عملیاتی — ریسک شماره تکراری سند هنگام مهاجرت/بازیابی؛ مالی — دوبارشماری سند.
9. **شدت و اولویت:** کم‌اهمیت — اولویت ۳.
10. **راهکار پیشنهادی:** حذف `counters.sanad` یا یکتا کردن منبع: همیشه `newSanadNo` + چک یکتایی در `addSanadAuto`.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/store.ts — دفاع دوم در دروازه سند خودکار
export function addSanadAuto(/* ... */) {
  const no = newSanadNo(data.sanads);
  if (data.sanads.some(s => s.no === no)) {
    throw new Error(`تعارض شماره سند ${no} — کتاب اسناد ناسازگار است`);
  }
  /* ...بقیه بدون تغییر؛ return counters بدون counters.sanad یا با همان مقدار برای سازگاری... */
}
```

12. **تست تأیید اصلاح:** تست واحد (قابل اجرا با vitest — نقش ۷): دو بار فراخوانی `addSanadAuto` روی داده نمونه seed → شماره‌های ۲ و ۳ یکتا؛ حذف سند ۳ → صدور بعدی دوباره ۳ بدون تعارض.

## جمع‌بندی نقش

لایه سرویس (`lib/rules.ts`) از نظر خلوص تابعی و تفکیک از UI نمونه‌خوب است و موتور بازرسی یکپارچگی (`integrationAudit`) یک دارایی نادر در این مقیاس پروژه است. اما سیاست‌های کلیدی تراکنشی در جای درست قرار نگرفته‌اند: قید تاریخ کتاب اسناد (T-R02-01) و قانون‌مندی موجودی (T-R02-02) باید به دروازه‌های واحد (`addSanadAuto` و `saveMove`) منتقل شوند، و شکست ذخیره‌سازی باید از «خاموشی» خارج شود (T-R02-03). همه اصلاحات پیشنهادی با حداقل جراحت و درون همان الگوی فعلی setData اتمی قابل پیاده‌سازی‌اند.
