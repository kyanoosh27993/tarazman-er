# گزارش ممیزی — نقش ۸: مهندس بهینه‌سازی عملکرد

| مورد | مقدار |
|---|---|
| گروه ممیزی | گروه ۱ — معماری و مهندسی |
| نقش | ۸ — مهندس بهینه‌سازی عملکرد |
| نسخه ممیزی‌شده | 5.9.0 / کامیت f526645 |
| تاریخ ممیزی | ۱۴۰۵/۰۹/۲۶ |
| روش | تحلیل ایستا + تحقیق وب بهترین‌شیوه‌ها؛ بدون build/profiling اجرایی |

---

## الف) ممیزی بیرونی

منابع وب (تاریخ دسترسی: ۱۴۰۵/۰۹/۲۶):

1. **Zustand — Persisting store data** — `https://zustand.docs.pmnd.rs/integrations/persisting-store-data` (عنوان: «Persisting store data - Zustand Docs»، دسترسی موفق): persist بعد از هر `set` کل state منتخب را serialize می‌کند؛ `partialize` برای محدودسازی دامنه serialize و `storage` سفارشی برای جایگزینی localStorage پیشنهاد رسمی است — مبنای مستقیم یافته T-R08-01.
2. **MDN — Web Storage API** — `https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API` (دسترسی موفق): دسترسی به storage همگام و بلاک‌کننده روی thread اصلی است؛ `setItem` روی داده چند-مگابایتی، فریم‌های UI را می‌سوزاند — مبنای کمیت‌سازی T-R08-01.
3. **Playwright/docs + الگوهای مرجع لیست‌های بزرگ** — `https://playwright.dev/docs/api/class-electron` (دسترسی موفق) و الگوی شناخته‌شده «صفحه‌بندی یا virtualization برای لیست‌های بزرگ»: DataList این پروژه صفحه‌بندی دارد (بند ۱۰ STANDARDS-LISTS) — مقایسه در ب.
4. **سپیدار** — `https://www.sepidarsystem.ir/` (دسترسی موفق): سیستم‌های مرجع، موجودی/کاردکس را به‌صورت مانده‌نگاری‌شده (snapshot/ledger جداگانه) نگه می‌دارند نه پیمایش کامل ژورنال در هر رندر — معیار ارزیابی T-R08-02.

**جمع‌بندی مقایسه:** در مقیاس داده کوچک (نسخه‌های امروز)، عملکرد فعلی کافی است و شواهد اجرایی PROGRESS.md کنسول صفر را نشان می‌دهند؛ اما الگوهای محاسبه (پیمایش کامل ژورنال در هر سلول جدول) و الگوی persist (نوشتن کل state در هر mousemove/toast) دقیقاً همان نقاطی‌اند که در سیستم‌های مرجع با مانده‌نگاری و ذخیره‌سازی دلتا حل شده‌اند.

## ب) ممیزی درونی

فایل‌ها و رفتار واقعی:

- **persist کل state بدون partialize:** `lib/store.ts:552-575` — persist با `name/version/migrate` ولی بدون `partialize`؛ بنابراین هر `set` (از هر Action) کل `data` (همه اسناد/فاکتورها/حواله‌ها…) + `windows` + `settings` را `JSON.stringify` و به localStorage می‌نویسد.
  - محرک‌های پرتکرارِ واقعی: `moveWindow` (`lib/store.ts:548`) که `components/WindowManager.tsx:33` آن را داخل handler `mousemove` صدا می‌زند؛ `showToast` (`lib/store.ts:498-501`) که دوبار set می‌زند (نمایش + پاک‌سازی با setTimeout در ۲۶۰۰ms)؛ `focusWindow/minimize/resizeWindow` (`lib/store.ts:549-553`).
- **الگوریتم‌های پیمایش کامل:**
  - `bookStock` (`lib/rules.ts:1624-1648`): برای هر کالا، کل `invoices` (۴ نوع) + کل `wareMoves` را پیمایش می‌کند — O(S×R + M).
  - `warehouseStock` (`lib/rules.ts:1650-1679`): همین الگو با شرط انبار.
  - `weightedAvgCost` (`lib/rules.ts:1681-1697`): پیمایش همه فاکتورهای خرید + رسیدهای انبار.
  - `dailyConsolidation` (`lib/rules.ts:1905-1988`): برای یک تاریخ، همه invoice/move/treasury/check/petty/production را فیلتر و سندها را تجمیع می‌کند — یک‌بار در رندر با useMemo (`modules/DailyConsolidated.tsx:27` — `useMemo(() => dailyConsolidation(data, date), [data, date])`؛ درست).
  - `trialBalance/trialBalanceMulti` (`lib/rules.ts:1113-1146,1026-1075`): پیمایش کامل اسناد در هر فراخوانی.
- **صدا زدن الگوریتم‌های پیمایش داخل رندر جدول‌ها:**
  - `modules/Items.tsx:218` — ستون «موجودی»: `render: i => ... bookStock(data, i.id) ... {faNum(bookStock(data, i.id))} ..., val: i => bookStock(data, i.id)` — یعنی **۳ بار bookStock به‌ازای هر ردیفِ نمایش‌داده‌شده در هر رندر** (render دوبار + val یک‌بار برای sort/جمع).
  - `modules/Items.tsx:221` — ستون «نقطه سفارش»: `reorderPoint(i, avgDailyUsage(data, i.id, 3))` — که خودش در `lib/rules.ts:188-210` کل فاکتورها+حواله‌ها را پیمایش می‌کند؛ در همین خط دوبار (render + val) فراخوانی می‌شود → **۲ پیمایش کامل به‌ازای هر ردیف**.
  - `modules/Dashboard.tsx:138-141` — IIFE داخل رندر: `data.items.filter(itemActive).map(i => ({ i, stock: bookStock(data, i.id), rp: reorderPoint(i, avgDailyUsage(data, i.id, 3)) }))...` سپس برای نتایج `itemMinOrderQty` و `itemTopSupplier` (که خودش پیمایش فاکتورهاست — `lib/rules.ts:853-865`)؛ **بدون useMemo** و با هر رندر داشبورد (که طبق نقش ۳ — T-R03-01 — با هر drag پنجره هم رندر می‌شود) تکرار می‌شود.
  - `modules/Warehouses.tsx:181-182` و `modules/Production.tsx:134,193` — همان الگو در جدول‌های کالا.
- **نکات مثبت:** `components/DataList.tsx` با صفحه‌بندی پیش‌فرض ۱۰ ردیف (بند ۱۰ — خطوط ۸-۱۱ و Props `defaultPaging`) از رندر ردیف‌های بی‌شمار جلوگیری می‌کند؛ `weightedAvgCost` در COGS فقط هنگام ذخیره فاکتور صدا زده می‌شود (`modules/Invoices.tsx:91-99`) نه در رندر.

## یافته‌ها

### T-R08-01

1. **شناسه:** T-R08-01
2. **نام کارشناس:** مهندس بهینه‌سازی عملکرد
3. **حوزه تخصصی:** I/O ذخیره‌سازی و حلقه رویداد
4. **شرح دقیق:** هر فراخوانی `set` در store، کل state (داده مالی کامل + پنجره‌ها) را در localStorage بازنویسی می‌کند، و این عملیات سینک و بلاک‌کننده روی thread اصلی است (منبع الف-۲). محرک‌های پرتکرار: حین drag پنجره، هر mousemove یک بازنویسی کامل (`WindowManager.tsx:33` → `moveWindow` — `store.ts:548`)؛ هر toast دو بازنویسی (`store.ts:498-501`). با رشد داده به چند مگابایت (بازه قانونی localStorage ~۵MB — منبع الف-۲)، drag پنجره به ازای هر رویداد mouse چند میلی‌ثانیه تا ده‌ها میلی‌ثانیه کار stringify اضافه می‌شود و رندر MDI لرزان (jank) می‌گردد. تحلیل ایستا: بدون partialize، دامنه serialize = کل state.
5. **محل وقوع:** `lib/store.ts:552-575` (persist بدون partialize)؛ `lib/store.ts:548` (moveWindow)؛ `components/WindowManager.tsx:33` (فراخوانی در mousemove)؛ `lib/store.ts:498-501` (showToast دوبار set)
6. **مراحل بازتولید:** در اجرای Electron با داده چند-MB: DevTools → Performance → drag پنجره → بلوک‌های مکرر `JSON.stringify`/localStorage setItem در هر فریم (در این ممیزی profiling اجرا نشد — **آزمایش‌نشده**؛ استدلال از ساختار کد + مستند MDN).
7. **شواهد:** کد نقل‌شده در ب؛ مستند Zustand persist (الف-۱): partialize دقیقاً برای همین سناریو؛ PROGRESS.md نشان می‌دهد داده آزمایشی یک روز کاری ۹ سند/۸ حواله تولید کرده (شیب رشد).
8. **اثر:** عملیاتی — افت روانی پاسخ UI در داده بزرگ؛ در ترکیب با T-R04-01، تسریع رسیدن به سقف ذخیره‌سازی نیست اما بازنویسی مکرر را گران می‌کند.
9. **شدت و اولویت:** بسیار مهم — اولویت ۱ (اصلاح ۵ خطی با اثر رشد-متکی).
10. **راهکار پیشنهادی:** (۱) `partialize` به `{ settings, data }` — پنجره‌ها/toast از دیسک خارج (هم‌سو با T-R04-02)؛ (۲) حین drag، موقعیت را در state محلی WindowManager نگه داشت و فقط در mouseup به store بنویس؛ (۳) اگر خواسته شد پنجره‌ها هم persist شوند، کلید/adapter جدا با throttle.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/store.ts — ۱) محدودسازی serialize:
persist(
  (set, get) => ({ /* بدون تغییر */ }),
  {
    name: 'tarazman-er-v1',
    version: 5,
    partialize: (s) => ({ settings: s.settings, data: s.data }) as unknown as Store,
    migrate: (p: any) => { if (p?.data) p.data = fillMissing(p.data); return p as any; },
    onRehydrateStorage: () => (state) => { /* بدون تغییر */ },
  }
)

// components/WindowManager.tsx — ۲) درگ محلی، commit فقط در mouseup:
const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
onMouseMove={(e) => setDragPos({ id: w.id, x: Math.max(6, e.clientX - dragRef.current.dx), y: Math.max(6, e.clientY - dragRef.current.dy) })}
onMouseUp={() => { if (dragPos) moveWindow(dragPos.id, dragPos.x, dragPos.y); setDragPos(null); }}
// رندر: مختصات نمایشی از dragPos ?? w استفاده کند؛ فقط mouseup یک set (یک persist) می‌زند.
```

12. **تست تأیید اصلاح:** Profiler قبل/بعد: در حین drag پنجره با داده بزرگ، بلوک‌های stringify حذف شوند (فقط در mouseup یکی)؛ `localStorage.getItem('tarazman-er-v1')` پس از drag دیگر تغییر نکند؛ رگرسیون عملکردی: ثبت فاکتور مرجع و persist صحیح (طبق PROGRESS.md).

### T-R08-02

1. **شناسه:** T-R08-02
2. **نام کارشناس:** مهندس بهینه‌سازی عملکرد
3. **حوزه تخصصی:** الگوریتم‌های موجودی/کاردکس و مصرف CPU رندر
4. **شرح دقیق:** موجودی هیچ‌جا «مانده‌نگاری» نشده و همه‌جا با پیمایش کامل ژورنال محاسبه می‌شود؛ بدتر اینکه این توابع سنگین داخل رندر جدول و بدون memoization صدا زده می‌شوند: ستون «موجودی» جدول کالا ۳ بار `bookStock` به‌ازای هر ردیف (`modules/Items.tsx:218`) و ستون «نقطه سفارش» ۲ بار `avgDailyUsage` (پیمایش کامل) به‌ازای هر ردیف (`Items.tsx:221`)؛ داشبورد در هر رندر برای همه کالاها `bookStock + avgDailyUsage + itemTopSupplier` را بدون useMemo اجرا می‌کند (`Dashboard.tsx:138-141`). با N کالا و S سند، رندر داشبورد = O(N×S) — در نگاه اول قابل قبول، اما چون با هر drag پنجره هم رندر می‌شود (T-R03-01)، ترکیب رشد داده با تعامل معمولی به دردسر تبدیل می‌شود.
5. **محل وقوع:** `lib/rules.ts:1624-1697` (توابع پیمایش)، `modules/Items.tsx:218,221`، `modules/Dashboard.tsx:138-141`، `modules/Warehouses.tsx:181-182`
6. **مراحل بازتولید:** تعریف ۱۰۰ کالا و ۵۰۰ سند (import پشتیبان یا seed توسعه) → باز کردن داشبورد → Performance: تابع bookStock صد‌ها بار در یک کامیت رندر؛ اسکرول جدول کالا با page-size=۱۰۰ → تأخیر محسوس در هر جستجوی DataList (هر keystroke رندر دوباره ستون‌ها با val).
7. **شواهد:** شمارش فراخوانی‌ها با rg (نقل در ب)؛ مقایسه الگویی با مانده‌نگاری سیستم‌های مرجع (الف-۴)؛ **آزمایش‌نشده اجرایی** (دستورالعمل: بدون build).
8. **اثر:** عملیاتی — تأخیر محسوس در داشبورد/کالا با رشد داده؛ مصرف باتری/CPU بی‌مورد.
9. **شدت و اولویت:** بسیار مهم — اولویت ۲ (در مقیاس فعلی هنوز محسوس نیست؛ رشد-متکی).
10. **راهکار پیشنهادی:** (۱) لایه ایندکس حافظه‌ای: یک `Map<itemId, {qty, moves[]}>` که با هر تغییر `data.invoices/wareMoves` بازساخته می‌شود (useModule-level یا selector) و bookStock/warehouseStock از آن می‌خوانند؛ (۲) در Dashboard، کل بلاک را `useMemo` بسته به `[data.items, data.invoices, data.wareMoves]`؛ (۳) ستون‌های DataList فقط یک فراخوانی val (render از همان استفاده کند).
11. **نمونه کد اصلاح TypeScript واقعی:**

```tsx
// lib/stock-index.ts — ایندکس مانده‌نگاری سبک (هماهنگ با bookStock فعلی rules.ts:1624)
import { useMemo } from 'react';
import { Invoice, WareMove } from '@/lib/rules';

export function useStockIndex(invoices: Invoice[], wareMoves: WareMove[]) {
  return useMemo(() => {
    const qty = new Map<string, number>();
    const add = (id: string, d: number) => qty.set(id, (qty.get(id) ?? 0) + d);
    for (const inv of invoices) {
      if (inv.fromMoveId) continue; // ماده ۴ — عین منطق bookStock
      const sign = inv.kind === 'buy' ? 1 : inv.kind === 'sell' ? -1 : inv.kind === 'buyReturn' ? -1 : inv.kind === 'sellReturn' ? 1 : 0;
      if (sign) for (const r of inv.rows) add(r.itemId, sign * r.qty);
    }
    for (const m of wareMoves) {
      if (m.fromInvoiceId && (m.kind === 'in' || m.kind === 'out')) continue;
      if (m.kind === 'in') add(m.itemId, m.qty);
      if (m.kind === 'out' || m.kind === 'consume' || m.kind === 'waste' || m.kind === 'carriage') add(m.itemId, -m.qty);
      if (m.kind === 'convert') { add(m.itemId, -m.qty); if (m.toItemId) add(m.toItemId, m.toQty || 0); }
    }
    return qty;
  }, [invoices, wareMoves]);
}
// Dashboard.tsx: const stock = useStockIndex(data.invoices, data.wareMoves); // یک بار به‌جای N×bookStock
```

12. **تست تأیید اصلاح:** مقایسه خروجی `stock` ایندکس با `bookStock(data, i.id)` برای همه کالاهای seed (باید یکسان — همان معادله ماده ۴)؛ Profiler: رندر داشبورد با ۱۰۰ کالا از صدها پیمایش به یک useMemo؛ رگرسیون اعداد مرجع PROGRESS ۵.۹ (موجودی روغن ۸ در سناریو — موج ۷).

### T-R08-03

1. **شناسه:** T-R08-03
2. **نام کارشناس:** مهندس بهینه‌سازی عملکرد
3. **حوزه تخصصی:** رندر و اشتراک state در UI سنگین
4. **شرح دقیق:** مسیرهای رندر پرهزینه با دو ضعف ترکیبی کار می‌کنند: (۱) اشتراک کل store در ۳۲ ماژول (نقش ۳ — T-R03-01) یعنی رندر همه پنجره‌های باز در هر تغییری؛ (۲) توابع val/render ستون‌های DataList هر بار به‌جای خواندن از ایندکس، محاسبه سنگین می‌کنند (T-R08-02). در نتیجه یک تعامل سبک (تغییر فیلتر جستجو در جدول کالا) = re-render کامل جدول + ۳×N پیمایش موجودی + یک persist کامل state (T-R08-01). هر سه ضلع مستقل‌اند و اصلاح هر کدام اثر ترکیبی دارد؛ این یافته، ترکیب را مستند می‌کند تا اولویت‌بندی نقشه راه عملکرد درست باشد.
5. **محل وقوع:** `components/DataList.tsx:90+` (نرمال‌سازی val و رندر)، `modules/Items.tsx:218-221`، `lib/store.ts:548-575`، الگوی `useStore()` در ۳۲ ماژول
6. **مراحل بازتولید:** در جدول کالا با page-size=۱۰۰ و داده بزرگ، تایپ حرف‌به‌حرف در سرچ → بین دو keystroke، رندر + پیمایش‌ها + stringify کامل قابل مشاهده در Performance panel (**آزمایش‌نشده** — تحلیل ایستا).
7. **شواهد:** ارجاع متقابل کد (ب)؛ مستند Zustand برای الگوی درست اشتراک (الف-۱).
8. **اثر:** عملیاتی — تجربه کاربری روزمره در مقیاس متوسط رو به افت می‌رود.
9. **شدت و اولویت:** متوسط — اولویت ۳ (پیامد ترکیبی؛ پس از T-R08-01/02 و T-R03-01 از بین می‌رود).
10. **راهکار پیشنهادی:** memoize کردن ردیف‌ها (`React.memo` روی کامپوننت ردیف DataList + تثبیت مراجع ستون‌ها)، debounce سرچ DataList (~۲۰۰ms)، و پذیرش سلکتورهای نقش ۳.
11. **نمونه کد اصلاح TypeScript واقعی:**

```tsx
// components/DataList.tsx — ردیف memoized + debounce سرچ (حداقل جراحت)
const Row = React.memo(function Row<T>({ row, cols }: { row: T; cols: DataCol<T>[] }) {
  return <tr>{cols.map(c => <td key={c.key}>{c.render ? c.render(row) : String(rawVal(c, row))}</td>)}</tr>;
});
// سرچ:
const [q, setQ] = useState(''); const [dq, setDq] = useState('');
useEffect(() => { const t = setTimeout(() => setDq(q), 200); return () => clearTimeout(t); }, [q]);
// فیلتر با dq نه q — keystrokeها رندر سنگین نمی‌زنند.
```

12. **تست تأیید اصلاح:** Profiler: تایپ ۱۰ حرف در سرچ جدول کالا → تعداد کامیت‌های رندر از ۱۰ به حداکثر ۲-۳ برسد؛ خروجی جدول (سطرها/جمع) با قبل یکسان.

### T-R08-04

1. **شناسه:** T-R08-04
2. **نام کارشناس:** مهندس بهینه‌سازی عملکرد
3. **حوزه تخصصی:** مسیر مقیاس ذخیره‌سازی (بلوک‌کردن آینده)
4. **شرح دقیق:** دو تصمیم امروز مسیر مقیاس را بلوک می‌کنند: (۱) داده مالی و settings/پنجره‌ها در یک کلید JSON سینک؛ (۲) تجمیع روزانه/تراز/کاردکس همه «compute-on-read» روی ژورنال کامل‌اند. برای افق چندساله، الگوی مرجع (الف-۴) «مانده‌نگاری + ذخیره async» است. این یافته به‌جای باگ، هشدار معماری عملکردی است و دو اصلاح قبلی (T-R08-01/02) پله‌های اول همین مسیرند؛ مابقی: مهاجرت data به IndexedDB با persist سفارشی و نگه داشتن snapshotهای ماهانه مانده‌ها برای گزارش‌های دوره‌ای.
5. **محل وقوع:** `lib/store.ts:552-575`؛ `lib/rules.ts:1113-1146` (تراز روی ژورنال کامل در هر فراخوانی — بدون snapshot دوره‌ای)
6. **مراحل بازتولید:** محاسبه ذهنی/ایستا: trialBalance برای هر گزارش دوره‌ای، کل اسناد تاریخ را از ابتدا پیمایش می‌کند؛ با ۱۰ سال داده (ده‌ها هزار سند) هر بار باز شدن Reports این هزینه تکرار می‌شود.
7. **شواهد:** کد `trialBalance` (پیمایش کامل sanads×rows)؛ **آزمایش‌نشده**؛ معیار مقایسه: مانده‌نگاری سیستم‌های مرجع (الف-۴).
8. **اثر:** عملیاتی — افق ۲-۳ ساله: گزارش‌گیری دوره‌ای کند؛ ذخیره‌سازی به سقف می‌خورد (پیوند T-R04-01).
9. **شدت و اولویت:** پیشنهاد توسعه — اولویت برنامه‌ای نسخه ۶.۰.
10. **راهکار پیشنهادی:** (۱) snapshot «مانده تا پایان ماه» در جداول جانبی (مثلاً `monthlyBalances`) که با هر مرتب‌سازی/تائید روز بروزرسانی شود؛ (۲) مهاجرت storage به IndexedDB async (T-R04-01/01-04)؛ (۳) paginate سمت داده برای لیست‌های تاریخچه‌ای.
11. **نمونه کد اصلاح TypeScript واقعی:**

```ts
// lib/store.ts — افزودن snapshot مانده ماهانه به Data (نرمال، مکمل ژورنال)
export type MonthlyBalance = { ym: string; accountId: string; bed: number; bes: number }; // ym = '1405/09'
// Data: + monthlyBalances: MonthlyBalance[]
// محاسبه یک‌باره پس از هر sortSanads/حذف سند قدیمی:
export function computeMonthlyBalances(sanads: Sanad[]): MonthlyBalance[] {
  const agg = new Map<string, { bed: number; bes: number }>();
  for (const s of sanads) for (const r of s.rows) {
    const ym = s.date.split('/').slice(0, 2).join('/');
    const k = `${ym}|${r.accountId}`;
    const cur = agg.get(k) ?? { bed: 0, bes: 0 };
    cur.bed += r.bed; cur.bes += r.bes; agg.set(k, cur);
  }
  return [...agg].map(([k, v]) => { const [ym, accountId] = k.split('|'); return { ym, accountId, ...v }; });
}
// trialBalance دوره‌ای: از مانده آخرین ماه قبلِ بازه شروع کن و فقط اسناد داخل بازه را پیمایش کن.
```

12. **تست تأیید اصلاح:** مقایسه تراز «از snapshot + اسناد بازه» با trialBalance کامل فعلی روی داده seed و داده PROGRESS ۵.۹ (تراز ۵,۰۳۵,۳۴۴,۰۰۰ هر دو طرف) — باید عدد‌به‌عدد یکسان شود.

## جمع‌بندی نقش

در مقیاس امروز (داده آزمایشی چند ده رکورد) عملکرد کافی است و شواهد اجرایی PROGRESS.md مشکلی نشان نمی‌دهند؛ اما سه الگو در مسیر رشد قرار دارند و باید زودتر از «مقیاس واقعی کاربر» رفع شوند: بازنویسی کامل state در هر تعامل UI (T-R08-01 — اصلاح فوری و ارزان)، محاسبه موجودی روی ژورنال کامل داخل رندر (T-R08-02 — با ایندکس حافظه‌ای)، و ترکیب رندر/serialize در تعاملات روزمره (T-R08-03). افق بلندمدت نیز روشن تعریف شد: مانده‌نگاری + storage async (T-R08-04). همه پیشنهادها بدون تغییر schema منطقی و بدون نقض قانون یکپارچگی (ماده ۴ — قاعده مبدأ) قابل پیاده‌سازی‌اند.
