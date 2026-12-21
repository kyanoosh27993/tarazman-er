import { todayStr, todayJ, parseJ, fmtJ, fmtJDate, gToJ, jToG, monthLength, MONTHS, JDate, cmpDate, toEnDigits, toFaDigits } from './jalali';
import { faNum, faNumOpt } from './format';
import {
  validateInventoryOperation, formatInsufficientStockMessage,
  type StockPolicy, type StockBalance, type StockDelta,
} from './stockPolicy';
/* ممیزی v7.5.0 — ماژول‌های UI سیاست را از لایهٔ دامنه می‌گیرند (تک‌منبع) */
export type { StockPolicy } from './stockPolicy';

/* ============================================================
   قوانین مالی و مالیاتی ۱۴۰۵ — با استناد رسمی (موج ۱ — DEC-12/13، رفع T-R28-1 و T-R33-1)
   استنادهای ثابت‌ها (راستی‌آزمایی وب در ۱۴۰۵/۰۹/۲۶):
   - حداقل مزد ماهانه/روزانه و پایه سنوات: مصوبه شورای عالی کار ۱۴۰۵ (افزایش ۶۰٪):
     bimeh.com/mag/work-laws، fardadgroup.com (مزد روزانه ۵٬۵۴۱٬۸۵۰ — ماهانه ۱۶۶٬۲۵۵٬۵۰۰ ریال)،
     پایه سنوات روزانه ۱۶۶٬۶۶۷ ریال (ماه ۳۰ روزه = ۵٬۰۰۰٬۰۰۰ ریال): sepidarsystem.com/blog/calculate-the-years، blog.finto.ir/399
     (تفاوت گردکردن ۱۶۶٬۶۶۶/۷ بین منابع ثبت شد؛ رقم ماهانه ۵٬۰۰۰٬۰۰۰ مبنای مشترک منابع است)
   - حق مسکن: مصوبه هیئت وزیران جلسه ۱۴۰۵/۰۲/۰۶ به استناد ماده ۲ اصلاحی قانون طبقه‌بندی مشاغل مصوب ۱۳۷۰:
     «از ابتدای فروردین ۱۴۰۵ ماهانه ۳۰٬۰۰۰٬۰۰۰ ریال» (kartaban.com/blog/salary/workers-housing-and-food-allowance)
   - بن کارگری: بخشنامه حقوق و دستمزد ۱۴۰۵ = ۲۲٬۰۰۰٬۰۰۰ ریال (bidbarg.net/blog/worker-coupon، iranestekhdam.ir)؛
     مصوبه شورای عالی کار ۱۸ آذر ۱۴۰۵: از ۱ دی ۱۴۰۵ به ۵۲٬۰۰۰٬۰۰۰ ریال افزایش یافت (digikala.com/mag، bidbarg.net)
     → از طریق basketOfMonth(yearMonth) اعمال می‌شود
   - حق تاهل ۵٬۰۰۰٬۰۰۰ و حق اولاد ۱۰٪ حداقل مزد = ۱۶٬۶۲۵٬۵۵۰: جدول iranestekhdam.ir
   - پله‌های مالیات حقوق: قانون بودجه ۱۴۰۵ / ماده ۸۴ ق.م.م — معاف ماهانه ۴۰۰٬۰۰۰٬۰۰۰ ریال
     (جدول رسمی: sepidarsystem.com/blog/salary-tax؛ systemgroup.net؛ tadbirtp.ir)
   - معافیت حق مسکن و بن از مبنای مالیات: ماده ۹۲ ق.م.م (رفع T-R28-2 در calcPayrollLine)
   ============================================================ */

export const RATES_1405 = {
  /** نرخ عمومی مالیات و عوارض ارزش افزوده ۱۴۰۵ = ۱۰٪ */
  vat: 10,
  /** بیمه تامین اجتماعی — ماده ۲۸ قانون تامین اجتماعی (کارگر ۷٪، کارفرما ۲۰٪، بیکاری ۳٪، سقف ماده ۳۶ = ۷× حداقل مزد) */
  insurance: { worker: 7, employer: 20, unemployment: 3, capMultiplier: 7 },
  /** حداقل مزد روزانه ۱۴۰۵ (ریال) — مصوبه شورای عالی کار ۱۴۰۵ */
  minDayWage: 5541850,
  /** حداقل مزد ماهانه ۱۴۰۵ (ریال — ماه ۳۰ روزه) — مصوبه شورای عالی کار ۱۴۰۵ */
  minMonthWage: 166255500,
  /** پایه سنوات روزانه ۱۴۰۵ (ریال) — مصوبه شورای عالی کار ۱۴۰۵: ۱۶۶٬۶۶۷ (ماه ۳۰ روزه = ۵٬۰۰۰٬۰۰۰) */
  baseSeniors: 166667,
  /** حق مسکن ماهانه ۱۴۰۵ (ریال) — مصوبه هیئت وزیران جلسه ۱۴۰۵/۰۲/۰۶ */
  housing: 30000000,
  /** بن کارگری ماهانه ۱۴۰۵ (ریال) — بخشنامه حقوق و دستمزد ۱۴۰۵ (فروردین تا آذر) */
  basket: 22000000,
  /** بن کارگری از ۱ دی ۱۴۰۵ (ریال) — مصوبه شورای عالی کار جلسه ۱۸ آذر ۱۴۰۵ */
  basketFromDey: 52000000,
  /** حق تاهل ماهانه ۱۴۰۵ (ریال) */
  marriage: 5000000,
  /** حق اولاد هر فرزند ۱۴۰۵ (ریال) = ۱۰٪ حداقل مزد ماهانه — سقف ۲ فرزند */
  child: 16625550,
} as const;

/** بن کارگری هر ماه بر اساس مصوبه افزایش از ۱ دی ۱۴۰۵ (DEC-13 — بدون حدس؛ مصوبه ۱۸ آذر ۱۴۰۵)
 *  yearMonth قالب '1405-09' لاتین؛ سال‌های بعد از ۱۴۰۵ هم از رقم جدید استفاده می‌کنند تا
 *  تا اعلام مصوبه سال بعد، آخرین رقم رسمی مبنای محاسبه باشد (با برچسب در گزارش موج) */
export function basketOfMonth(yearMonth?: string): number {
  if (yearMonth && yearMonth >= '1405-10') return RATES_1405.basketFromDey;
  return RATES_1405.basket;
}

/** پله‌های مالیات حقوق ۱۴۰۵ — ماهانه، ریال (ماده ۸۴ + قانون بودجه ۱۴۰۵)
 *  استناد جدول رسمی: sepidarsystem.com/blog/salary-tax (معاف تا ۴۰م تومان ماهانه؛ مازاد
 *  ۴۰-۸۰م → ۱۰٪؛ ۸۰-۱۰۰م → ۱۵٪؛ ۱۰۰-۱۲۰م → ۲۰٪؛ ۱۲۰-۱۴۰م → ۲۵٪؛ مازاد ۱۴۰م تومان → ۳۰٪) */
export const SALARY_TAX_BRACKETS_1405 = [
  { from: 0, to: 400_000_000, rate: 0, label: 'معاف' },
  { from: 400_000_000, to: 800_000_000, rate: 10 },
  { from: 800_000_000, to: 1_000_000_000, rate: 15 },
  { from: 1_000_000_000, to: 1_200_000_000, rate: 20 },
  { from: 1_200_000_000, to: 1_400_000_000, rate: 25 },
  { from: 1_400_000_001, to: Infinity, rate: 30 },
];

/** سقف معافیت مالیات حقوق ماهانه — مشتق از پله اول (رفع T-R28-3: منبع یگانه) */
export const SALARY_EXEMPT_MONTHLY = SALARY_TAX_BRACKETS_1405[0].to;

export function calcSalaryTax(monthlyIncome: number): number {
  let tax = 0;
  for (const b of SALARY_TAX_BRACKETS_1405) {
    if (monthlyIncome > b.from) {
      const upper = Math.min(monthlyIncome, b.to);
      tax += (upper - b.from) * (b.rate / 100);
    }
    if (monthlyIncome <= b.to) break;
  }
  return Math.round(tax);
}

/* ---------------- حساب‌ها ---------------- */

export type Account = {
  id: string;
  code: string;
  title: string;
  level: number; // 1 گروه، 2 کل، 3 معین، 4 تفصیلی، 5 تفصیلی دوگانه (حسابداری ۸ سطحی)
  parentId: string | null;
  kind: 'debtor' | 'creditor' | 'both';
  /** memo = حساب انتظامی (گروه ۸) — کنترلی/یادداشت، بدون اثر بر سود و زیان و صورت وضعیت (بند ۱۸) */
  group: 'asset' | 'liability' | 'equity' | 'income' | 'expense' | 'memo';
  isLeaf: boolean;
};

export type SanadRow = {
  id: string;
  accountId: string;
  desc: string;
  bed: number; // بدهکار
  bes: number; // بستانکار
  /** تفصیلی دوگانه — حسابداری ۸ سطحی: دو بعد مستقل شناور روی هر ردیف
   *  مأخذ: docs/07-logic-rules.md §تفصیلی دوگانه، docs/04-data-model.md §FloatAccount */
  float1Id?: string;
  float2Id?: string;
};

export type SanadStatus = 'draft' | 'final' | 'locked';
export type Sanad = {
  id: string; no: number; date: string; desc: string;
  rows: SanadRow[]; status: SanadStatus; auto: boolean; ref?: string;
  /** شماره عطف — اختصاص سیستمی با صدور سند؛ کاربر اجازه تغییر ندارد؛ با حذف سند حذف می‌شود؛
   *  مبنای ترتیب اسناد در دفتر روزنامه (بعد از تاریخ ثبت) — مأخذ: docs/CORRECTIONS-PLAN-01.md §۱-۲ */
  aatf: number;
  /** ارجاع مستقیم به رکورد مبدأ (موج ۶ — بند ۲۰): از پنجره سند می‌توان رکورد مبدأ را
   *  برای ویرایش/حذف باز کرد؛ حذف سند خودکار فقط با حذف رکورد مبدأ ممکن است */
  sourceRef?: { module: string; docId: string; label: string };
  createdBy?: string; // صادرکننده سند (برای پرمیشن‌های Own)
};

export type TreasuryDoc = {
  id: string; no: number; date: string;
  type: 'receive' | 'pay';
  method: 'cash' | 'bank' | 'pos' | 'petty';
  treasuryAccId: string; // حساب خزانه (صندوق/بانک/تنخواه)
  counterAccId: string;  // طرف حساب
  amount: number; desc: string; sanadId?: string;
  currencyCode?: string; // ارز سند (ثبات ارزی — فاز ۴)
  rate?: number;         // نرخ ارز لحظه سند — مبلغ به معادل ریالی ذخیره می‌شود
  /** موج ۶ (DEC-24): تخصیص دریافت/پرداخت به فاکتورها */
  allocations?: { invoiceId: string; amount: number }[];
};

export type Item = {
  id: string; code: string; title: string; unit: string;
  buyPrice: number; sellPrice: number; vatable: boolean;
  /** موج ۷ — بند ۲۲ (نظر کارشناسان): بارکد برای اسکن ورود/خروج */
  barcode?: string;
  /** واحد شمارش دوم + ضریب تبدیل به واحد پایه (مثلاً کارتن=۱۲ عدد) */
  unit2?: string;
  unit2Coef?: number;
  /** نرخ مالیات ارزش افزوده این کالا — پیش‌فرض ۰ و دستی (الزام مالیاتی — نظر کارشناسان بند ۲۲) */
  vatRate?: number;
  /* ---- موج ۹ — بند ۲۲ بخش دوم (طراحی نهایی EXPERT-PANEL-22.md) ---- */
  /** ریسیپی تولید: مواد تشکیل‌دهنده محصول با مقدار و درصد ضایعات مجاز (عادی، داخل بهای تمام‌شده) */
  recipe?: { itemId: string; qty: number; wastePct: number }[];
  /** سربار تولید — درصدی از بهای مواد (نظر کارشناسان: ساده، شفاف، قابل ممیزی) */
  overheadPct?: number;
  /** حاشیه سود هدف (درصد) — مبنای قیمت‌گذاری اتوماتیک از ریسیپی */
  targetMargin?: number;
  /** زمان تدارک (روز) — در فرمول نقطه سفارش */
  leadDays?: number;
  /** موجودی احتیاطی — جزء ثابت نقطه سفارش */
  safetyQty?: number;
  /* ---- موج ۲ پلن ۰۲ — کدینگ سه‌سطحی کالا و خدمات (بندهای ۲–۵) ---- */
  /** گروه ← زیرگروه ← دسته (ساختار مثل کدینگ حسابداری) */
  groupId?: string;
  subId?: string;
  catId?: string;
  /** حذف‌ناپذیری — فقط غیرفعال‌سازی (بند ۶) */
  active?: boolean;
  /** کد قبلی پیش از مهاجرت به کد ساختاری */
  legacyCode?: string;
  /* ---- موج ۳ پلن ۰۲ — فیلدهای کامل کالا (بند ۶) ---- */
  /** واحد شمارش سوم + ضریب تبدیل به واحد پایه (ضرایب ۱→۲ و ۱→۳ ذخیره، ۲→۳ محاسبه‌ای) */
  unit3?: string;
  unit3Coef?: number;
  /** تاریخ مصرف کالا (شمسی) */
  expiryDate?: string;
  /** شماره قفسه و ردیف انبار */
  shelf?: string;
  rowNo?: string;
  /** کالای انتقالی: تبدیل این کالا به کالای دیگر با ضریب (بند ۶) */
  transferItemId?: string;
  transferCoef?: number;
  /** شناسه مالیاتی کالا — سامانه مودیان */
  itemTaxId?: string;
  /** سایر توضیحات و مشخصات */
  notes?: string;
  /** تاریخ ثبت — برای بازه از تاریخ تا تاریخ قانون لیست‌ها (بند ۱) */
  createdAt?: string;
};

/* ---- موج ۲ پلن ۰۲ — کدینگ سه‌سطحی کالا و خدمات ----
   گروه کالا و خدمات (مثل حساب کل) ← زیرگروه (مثل کل) ← دسته (مثل معین) ← کالا (مثل تفضیلی)
   هیچ سطحی حذف نمی‌شود؛ فقط غیرفعال‌سازی آبشاری و فعال‌سازی آبشاری (بندهای ۴ و ۵)
   سرفصل‌های مالی هر دسته (خرید/موجودی/فروش) منبع اسناد اتوماتیک است (بند ۵) */
export type ItemGroup = { id: string; code: string; title: string; active: boolean; /** لینک گروه به انبار مربوطه (بند ۳) */ warehouseId?: string };
export type ItemSub = { id: string; code: string; title: string; groupId: string; active: boolean };
export type ItemCat = {
  id: string; code: string; title: string; subId: string; active: boolean;
  /** سرفصل‌های مالی عملیات این دسته — اسناد اتوماتیک از اینجا خوانده می‌شود (بند ۵) */
  purchAccId?: string; invAccId?: string; salesAccId?: string;
};

/** بهای تمام‌شده یک واحد محصول از روی ریسیپی (موج ۹ — بند ۲۲):
 *  مواد = Σ(مقدار ماده × بهای میانگین ماده × (۱ + درصد ضایعات))؛ سربار = درصدی از بهای مواد */
export function recipeCost(
  product: Item, items: Item[],
  avgCost: (itemId: string, fallback: number) => number,
): { materialCost: number; overhead: number; unitCost: number; rows: { item: Item; qty: number; wastePct: number; cost: number }[]; complete: boolean } {
  const byId = new Map(items.map(i => [i.id, i]));
  const rows: { item: Item; qty: number; wastePct: number; cost: number }[] = [];
  let materialCost = 0, complete = (product.recipe || []).length > 0;
  for (const r of product.recipe || []) {
    const m = byId.get(r.itemId);
    if (!m) { complete = false; continue; }
    const cost = r.qty * avgCost(r.itemId, m.buyPrice) * (1 + (r.wastePct || 0) / 100);
    materialCost += cost;
    rows.push({ item: m, qty: r.qty, wastePct: r.wastePct || 0, cost: Math.round(cost) });
  }
  const overhead = Math.round(materialCost * (product.overheadPct || 0) / 100);
  return { materialCost: Math.round(materialCost), overhead, unitCost: Math.round(materialCost) + overhead, rows, complete };
}

/** مصرف میانگین روزانه یک کالا از خروجی‌های انبار و فروش (موج ۹ — نقطه سفارش، نظر کارشناسان) */
export function avgDailyUsage(data: { invoices: Invoice[]; wareMoves: WareMove[] }, itemId: string, months = 3): number {
  const t = todayJ();
  const cutoffMonthsAgo = (() => {
    let m = t.jm - months, y = t.jy;
    while (m <= 0) { m += 12; y -= 1; }
    return fmtJ(y, m, 1);
  })();
  let out = 0;
  for (const i of data.invoices) {
    /* مصرف = فقط خروجی واقعی: فاکتور فروش (خرید مصرف نیست — باگ کشف‌شده در تست موج ۳) */
    if (i.kind !== 'sell') continue;
    if (cmpDate(i.date, cutoffMonthsAgo) < 0) continue;
    for (const r of i.rows) if (r.itemId === itemId) out += r.qty;
  }
  for (const m of data.wareMoves) {
    if (m.kind !== 'consume' && m.kind !== 'waste') continue;
    if (cmpDate(m.date, cutoffMonthsAgo) < 0) continue;
    if (m.itemId === itemId) out += m.qty;
  }
  return Math.round((out / (months * 30)) * 1000) / 1000;
}

/** نقطه سفارش فرمولی (نظر کارشناسان): مصرف میانگین روزانه × leadDays + موجودی احتیاطی */
export function reorderPoint(item: Item, usage: number): number {
  return Math.round(usage * (item.leadDays || 0) + (item.safetyQty || 0));
}

/** قیمت پیشنهادی از ریسیپی + حاشیه هدف (موج ۹ — قیمت‌گذاری اتوماتیک) */
export function suggestedPrice(unitCost: number, targetMargin?: number): number {
  return Math.round(unitCost * (1 + (targetMargin || 0) / 100));
}

/** نرخ VAT پیش‌فرض ردیف فاکتور از کالا (پیش‌فرض ۰) — موج ۷ بند ۲۲ */
export function itemVatRate(item?: Item): number {
  return item?.vatRate ?? 0;
}

/** تبدیل مقدار واحد دوم به واحد پایه با ضریب تبدیل (موج ۷ — بند ۲۲) */
export function unit2ToBase(qty2: number, coef?: number): number {
  if (!coef || coef <= 0) return qty2;
  return Math.round(qty2 * coef * 1000) / 1000;
}

/* ---------------- داشبورد مالی (موج ۸ — بند ۲۱) ----------------
   مأخذ: docs/CORRECTIONS-PLAN-01.md بخش ۲ بند ۲۱:
   «صورت جریان وجوه نقد + موجودی نقد و بانک به تفکیک صندوق/بانک/تنخواه +
   بدهکاران با سن بدهی و مقایسه ماه قبل (نقطه‌ای و دوره‌ای)» */

/** مانده حساب فقط با اسنادِ تا تاریخ معین (برای مقایسه نقطه‌ای پایان ماه قبل) */
export function balanceUntil(sanads: Sanad[], accountId: string, untilDate?: string): number {
  let bed = 0, bes = 0;
  for (const s of sanads) {
    if (untilDate && cmpDate(s.date, untilDate) > 0) continue;
    for (const r of s.rows) if (r.accountId === accountId) { bed += r.bed; bes += r.bes; }
  }
  return bed - bes;
}

export type CashFlowCat = 'operating' | 'investing' | 'financing';
export type CashFlowRow = { cat: CashFlowCat; label: string; amount: number };

/** صورت جریان وجوه نقد (موج ۸ — بند ۲۱):
 *  ردیف‌های غیرخزانه‌ای هر سند، جریان نقدی (بستانکار − بدهکار) تولید می‌کنند و
 *  بر اساس گروه/کد حساب طرف حساب دسته‌بندی می‌شوند:
 *  درآمد/هزینه/سرمایه در جریان (دریافتنی، پرداختنی، موجودی، چک، مالیات) → عملیاتی
 *  دارایی ثابت (کد 12x به‌جز 1201 موجودی کالا) → سرمایه‌گذاری
 *  سرمایه/تسهیلات (کد 22x) → تأمین مالی
 *  نقل‌وانتقال درون‌خزانه‌ای (صندوق↔بانک↔تنخواه) از جریان حذف می‌شود. */
export function cashFlowStatement(
  sanads: Sanad[], accounts: Account[], treasuryIds: string[],
  fromDate?: string, toDate?: string,
): { opening: number; rows: CashFlowRow[]; netFlow: number; closing: number; intra: number } {
  const accById = new Map(accounts.map(a => [a.id, a]));
  const isTreasury = new Set(treasuryIds);
  const catOf = (acc?: Account): CashFlowCat | null => {
    if (!acc) return null;
    if (acc.group === 'income' || acc.group === 'expense') return 'operating';
    if (acc.group === 'equity') return 'financing';
    if (acc.group === 'liability') return acc.code.startsWith('22') ? 'financing' : 'operating';
    if (acc.group === 'asset') return (acc.code.startsWith('12') && acc.code !== '1201') ? 'investing' : 'operating';
    return null; // انتظامی (memo) — بدون جریان وجوه نقد
  };
  const agg = new Map<string, CashFlowRow>();
  let intra = 0;
  for (const s of sanads) {
    if (fromDate && cmpDate(s.date, fromDate) < 0) continue;
    if (toDate && cmpDate(s.date, toDate) > 0) continue;
    const trRows = s.rows.filter(r => isTreasury.has(r.accountId));
    if (!trRows.length) continue;
    const others = s.rows.filter(r => !isTreasury.has(r.accountId));
    if (!others.length) { intra += trRows.reduce((x, r) => x + r.bed - r.bes, 0); continue; }
    for (const r of others) {
      const flow = r.bes - r.bed;      // مثبت = ورود نقد، منفی = خروج نقد
      if (!flow) continue;
      const acc = accById.get(r.accountId);
      /* دسته‌بندی؛ انتظامی (memo) هم باعث جابه‌جایی نقد می‌شود — عملیاتی ثبت می‌شود تا
         تراز «ابتدای دوره + جریان = پایان دوره» همیشه برقرار بماند */
      const cat: CashFlowCat = catOf(acc) || 'operating';
      const label = acc?.title || 'سایر';
      const key = cat + '|' + label;
      const prev = agg.get(key) || { cat, label, amount: 0 };
      prev.amount += flow;
      agg.set(key, prev);
    }
  }
  const rows = [...agg.values()].sort((a, b) => b.amount - a.amount);
  const opening = fromDate
    ? treasuryIds.reduce((x, id) => x + balanceUntil(sanads, id, jalaliPrev(fromDate)), 0)
    : 0;
  const netFlow = rows.reduce((x, r) => x + r.amount, 0);
  const closing = treasuryIds.reduce((x, id) => x + balanceUntil(sanads, id, toDate), 0);
  return { opening, rows, netFlow, closing, intra };
}

/** روز قبل از تاریخ شمسی داده‌شده (برای محاسبه مانده ابتدای دوره) */
function jalaliPrev(date: string): string {
  const p = parseJ(date);
  if (!p) return date;
  if (p.jd > 1) return fmtJ(p.jy, p.jm, p.jd - 1);
  const pm = p.jm === 1 ? 12 : p.jm - 1;
  const py = p.jm === 1 ? p.jy - 1 : p.jy;
  return fmtJ(py, pm, monthLength(py, pm));
}

export type AgingBucket = { label: string; amount: number };
export type AgingRow = { partnerId: string; partnerTitle: string; open: number; oldestDate: string; days: number };

/** سن بدهی بدهکاران (موج ۸ — بند ۲۱):
 *  مانده دریافتنی از دفتر (اسناد) به‌صورت FIFO روی قدیمی‌ترین فاکتورهای فروش تخصیص می‌شود
 *  (فرض استاندارد تسویه قدیم‌به‌جدید؛ جمع مانده تخصیص‌یافته دقیقاً برابر مانده دفتر است). */
export function arAging(
  sanads: Sanad[], invoices: Invoice[], partners: Partner[], arAccId: string, today: string,
): { totalAr: number; rows: AgingRow[]; buckets: AgingBucket[]; unallocated: number; creditBalance: number } {
  const rawAr = accountBalance(sanads, arAccId);        // حساب دریافتنی بدهکار-طبیعت است: مثبت = بدهی مشتری
  const creditBalance = Math.max(0, -rawAr);            // مانده بستانکار = پیش‌دریافت مشتری (بدهی نیست)
  const totalAr = Math.max(0, rawAr);
  const custIds = new Set(partners.filter(p => p.type === 'customer' || p.type === 'both').map(p => p.id));
  const t = parseJ(today);
  const tG = t ? jToG(t.jy, t.jm, t.jd) : new Date();
  const sells = invoices.filter(i => i.kind === 'sell' && custIds.has(i.partnerId))
    .map(i => ({ inv: i, total: invoiceTotals(i).total }))
    .filter(x => x.total > 0)
    .sort((a, b) => cmpDate(a.inv.date, b.inv.date) || a.inv.no - b.inv.no);
  let remaining = totalAr;
  const perPartner = new Map<string, { open: number; oldest: string; days: number }>();
  let unallocated = 0;
  for (const { inv, total } of sells) {
    if (remaining <= 0.5) break;
    const open = Math.min(total, remaining);
    remaining -= open;
    const p = parseJ(inv.date);
    const days = p ? Math.max(0, Math.floor((tG.getTime() - jToG(p.jy, p.jm, p.jd).getTime()) / 86400000)) : 0;
    const prev = perPartner.get(inv.partnerId);
    if (prev) prev.open += open;
    else perPartner.set(inv.partnerId, { open, oldest: inv.date, days });
  }
  unallocated = Math.max(0, remaining);
  const rows: AgingRow[] = [...perPartner.entries()]
    .map(([partnerId, v]) => ({ partnerId, partnerTitle: partners.find(p => p.id === partnerId)?.title || '—', open: v.open, oldestDate: v.oldest, days: v.days }))
    .sort((a, b) => b.open - a.open);
  const bucketOf = (d: number) => d <= 30 ? '۰ تا ۳۰ روز' : d <= 60 ? '۳۱ تا ۶۰ روز' : d <= 90 ? '۶۱ تا ۹۰ روز' : 'بیش از ۹۰ روز';
  const bAgg = new Map<string, number>();
  for (const r of rows) bAgg.set(bucketOf(r.days), (bAgg.get(bucketOf(r.days)) || 0) + r.open);
  const order = ['۰ تا ۳۰ روز', '۳۱ تا ۶۰ روز', '۶۱ تا ۹۰ روز', 'بیش از ۹۰ روز'];
  const buckets: AgingBucket[] = order.map(label => ({ label, amount: bAgg.get(label) || 0 }));
  if (unallocated > 0.5) buckets.push({ label: 'مانده بدون فاکتور باز', amount: unallocated });
  return { totalAr, rows, buckets, unallocated, creditBalance };
}

export type Partner = {
  id: string; code: string; title: string;
  type: 'customer' | 'supplier' | 'both';
  phone: string; nationalId: string;
  /* موج ۵ پلن ۰۲ — بند ۹: فیلدهای الزامی صورتحساب رسمی اداره دارایی */
  personType?: 'real' | 'legal';   // نوع شخص: حقیقی / حقوقی
  economicCode?: string;           // کد اقتصادی خریدار/فروشنده
  address?: string;                // نشانی کامل
  postalCode?: string;             // کدپستی
};

export type InvoiceRow = {
  id: string; itemId: string; qty: number; price: number;
  discount: number; vatRate: number; vatable: boolean;
};

export type Invoice = {
  id: string; no: number; date: string;
  /** موج ۶ پلن ۰۲ — برگشت از فروش/خرید (قانون یکپارچگی ماده ۱) */
  kind: 'sell' | 'buy' | 'sellReturn' | 'buyReturn';
  partnerId: string; rows: InvoiceRow[]; desc: string; sanadId?: string;
  taxNo?: string;     // شماره مالیاتی صدورشده روی خروجی رسمی
  createdBy?: string;
  /* ---- قانون یکپارچگی — ماده ۴ (قاعده مبدأ) ---- */
  /** حواله متناظر (از فاکتور ساخته شده) — موجودی این فاکتور شمرده می‌شود و حواله نمایشی است */
  wareMoveIds?: string[];
  /** رسید انبار مبدأ (از رسید ساخته شده) — این فاکتور نمایشی است و موجودی از حواله شمرده می‌شود */
  fromMoveId?: string;
  /** فاکتور مبدأ برای برگشت‌ها (اختیاری) */
  refInvoiceId?: string;
  /** موج ۱ — انبار تعلق فاکتور (رفع T-R38-5): انبار گروه کالا هنگام ثبت؛ پیش‌فرض انبار مرکزی */
  destWarehouseId?: string;
};

export type CheckStatus = 'flow' | 'collected' | 'bounced' | 'spent' | 'canceled';

/* ============================================================
   موج ۵ — بندهای ۱۷/۱۸/۱۹ (صیاد، انتظامی تضمینی، دسته‌چک و چرخه چک)
   مأخذ: docs/CORRECTIONS-PLAN-01.md §۱-۴ و §۱-۵
   - شناسه صیادی ۱۶ رقم (چاپ بالای برگ چک)
   - وضعیت‌های صیاد ۸گانه + تاریخچه هر تغییر
   - چرخه مالی چک: هر تغییر وضعیت مالی → سند خودکار «پیش‌نویس» با ارجاع به مبدأ (بند ۱۹)
   ============================================================ */

/** وضعیت‌های سامانه صیاد (بند ۱۷ — §۱-۴) */
export type SayadStatus = 'registered' | 'confirmed' | 'rejected' | 'returned' | 'transferred' | 'collected' | 'bounced' | 'canceled';

export const SAYAD_STATUS_LABEL: Record<SayadStatus, string> = {
  registered: 'ثبت‌شده',
  confirmed: 'تأییدشده',
  rejected: 'ردشده',
  returned: 'عودت‌داده‌شده',
  transferred: 'انتقال‌شده',
  collected: 'وصول‌شده',
  bounced: 'برگشتی',
  canceled: 'ابطال‌شده',
};

export const SAYAD_STATUS_KIND: Record<SayadStatus, 'info' | 'ok' | 'bad' | 'warn' | 'dim'> = {
  registered: 'info',
  confirmed: 'ok',
  rejected: 'bad',
  returned: 'warn',
  transferred: 'warn',
  collected: 'ok',
  bounced: 'bad',
  canceled: 'dim',
};

/** روند مجاز صیاد: ثبت → تأیید/رد → (تأییدشده) انتقال/وصول/برگشت/ابطال/عودت —
 *  برای عمل‌پذیری، هر گذار به‌صورت دستی ثبت و در تاریخچه محفوظ می‌شود؛
 *  فقط گذارهای مالی سند صادر می‌کنند (sayadFinancialEffect) */
export const SAYAD_TRANSITIONS: Record<SayadStatus, SayadStatus[]> = {
  registered: ['confirmed', 'rejected', 'canceled'],
  confirmed: ['transferred', 'collected', 'bounced', 'returned', 'canceled'],
  rejected: [],
  returned: [],
  transferred: [],
  collected: [],
  bounced: ['collected'], // برگشتی پس از رفع مغایرت می‌تواند وصول شود
  canceled: [],
};

/** رویداد تاریخچه صیاد — هر تغییر وضعیت یک رکورد (بند ۱۷) */
export type SayadEvent = {
  id: string;
  date: string;      // تاریخ شمسی رخداد
  status: SayadStatus;
  note: string;
  byUser?: string;   // ثبت‌کننده
};

/** اثر مالی وضعیت صیاد روی چرخه مالی چک (بند ۱۹):
 *  مقدار = وضعیت مالی جدید چک + نوع سند؛ null = بدون اثر مالی */
export function sayadFinancialEffect(kind: 'incoming' | 'outgoing', st: SayadStatus): { fin: CheckStatus; action: 'collect' | 'bounce' | 'transfer' | 'cancel' } | null {
  if (kind === 'incoming') {
    if (st === 'collected') return { fin: 'collected', action: 'collect' };
    if (st === 'bounced') return { fin: 'bounced', action: 'bounce' };
    if (st === 'transferred') return { fin: 'spent', action: 'transfer' }; // خرج چک دریافتی به غیر
    if (st === 'rejected' || st === 'returned' || st === 'canceled') return { fin: 'canceled', action: 'cancel' };
    return null; // ثبت‌شده/تأییدشده — بدون اثر مالی
  }
  // چک پرداختی (ما صادرکننده‌ایم)
  if (st === 'collected') return { fin: 'spent', action: 'collect' };   // پرداخت چک از بانک
  if (st === 'bounced') return { fin: 'bounced', action: 'bounce' };
  if (st === 'rejected' || st === 'returned' || st === 'canceled') return { fin: 'canceled', action: 'cancel' };
  return null;
}

/** اعتبارسنجی شناسه صیادی: دقیقاً ۱۶ رقم عددی
 *  موج ۲ (باگ کشف‌شده توسط تست واحد): تبدیل ارقام فارسی ۰-۹ با «اندیس کاراکتر» درست
 *  انجام نمی‌شد (indexOf روی رشتهٔ ASCII همیشه -۱ می‌داد) — اکنون با اختلاف کد یونیکد */
export function validSayadId(s: string): boolean {
  const en = (s || '').replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0));
  return /^\d{16}$/.test(en);
}

export type CheckDoc = {
  id: string; no: number; checkNo: string; date: string; dueDate: string;
  kind: 'incoming' | 'outgoing'; bank: string; amount: number;
  partnerId: string; desc: string; status: CheckStatus; sanadId?: string;
  /** موج ۱ — رفع T-R23-04: حساب طرف سند چک (اختیاری؛ پیش‌فرض ۱۱۰۴ دریافتنی / ۲۱۰۱ پرداختنی تجاری) */
  counterAccId?: string;
  /* بند ۱۷ — صیاد */
  sayadId?: string;          // شناسه صیادی ۱۶ رقمی
  sayadStatus?: SayadStatus; // وضعیت صیاد فعلی
  sayadHistory?: SayadEvent[]; // تاریخچه کامل تغییر وضعیت‌ها
};

/* ---------------- بند ۱۸ — اسناد تضمینی در حساب‌های انتظامی ----------------
   مأخذ §۱-۵: اسناد تضمینی (چک/سفته/ضمانت‌نامه) در حساب‌های انتظامی ثبت می‌شوند —
   حساب کنترلی/یادداشت بدون اثر بر سود و زیان؛ گروه ۸:
   8101 اسناد تضمینی دریافتی (دیگران نزد ما — بدهکار) / 8102 اسناد تضمینی پرداختی
   (ما نزد دیگران — بستانکار) / 8103 طرف حساب انتظامی تضمین‌ها؛
   آزادسازی/برگشت تضمین = سند معکوس */

export type GuaranteeDoc = {
  id: string; no: number; date: string;
  type: 'received' | 'issued';              // دریافتی از دیگران / پرداختی به دیگران
  kind: 'cheque' | 'promissory' | 'letter'; // چک / سفته / ضمانت‌نامه
  refNo: string;          // شماره سند تضمینی
  bank: string;           // بانک/صادرکننده ضمانت‌نامه
  partnerId: string;      // طرف حساب (طرف تضمین)
  amount: number;
  dueDate?: string;       // سررسید (در صورت داشتن)
  desc: string;
  status: 'held' | 'released'; // نزد ما / آزادشده
  sanadId?: string;         // سند ثبت انتظامی
  releaseSanadId?: string;  // سند معکوس آزادسازی
  releaseDate?: string;
  releaseNote?: string;
};

export const GUAR_KIND_LABEL: Record<GuaranteeDoc['kind'], string> = {
  cheque: 'چک تضمینی',
  promissory: 'سفته',
  letter: 'ضمانت‌نامه بانکی',
};

/** سند ثبت تضمین در حساب‌های انتظامی (بند ۱۸) — دریافتی: بدهکار 8101 / بستانکار 8103؛
 *  پرداختی: بدهکار 8103 / بستانکار 8102 (مانده بستانکار = تعهد ما) */
export function sanadRowsGuarantee(g: GuaranteeDoc, acc: AccMap): RowDraft[] {
  const kindTitle = GUAR_KIND_LABEL[g.kind];
  if (g.type === 'received') {
    return [
      { accountId: acc.guarRecv, desc: `${kindTitle} دریافتی شماره ${g.refNo}`, bed: g.amount },
      { accountId: acc.guarCounter, desc: `طرف حساب انتظامی — ${kindTitle} ${g.refNo}`, bes: g.amount },
    ];
  }
  return [
    { accountId: acc.guarCounter, desc: `طرف حساب انتظامی — ${kindTitle} پرداختی ${g.refNo}`, bed: g.amount },
    { accountId: acc.guarIssued, desc: `${kindTitle} پرداختی شماره ${g.refNo}`, bes: g.amount },
  ];
}

/** سند معکوس آزادسازی/برگشت تضمین (بند ۱۸ — §۱-۵) */
export function sanadRowsGuaranteeRelease(g: GuaranteeDoc, acc: AccMap): RowDraft[] {
  return sanadRowsGuarantee(g, acc).map(r => ({
    accountId: r.accountId,
    desc: `آزادسازی — ${r.desc}`,
    bed: r.bes,
    bes: r.bed,
  }));
}

/* ---------------- بند ۱۹ — دسته‌چک و وضعیت برگ‌ها ---------------- */

export type CheckbookLeafStatus = 'unused' | 'used' | 'void';
export type CheckbookLeaf = { no: string; status: CheckbookLeafStatus };

export type CheckbookDoc = {
  id: string; no: number; date: string;
  bankAccId: string; // حساب بانک (تفصیلی 1102*)
  bankName: string;
  series: string;    // سری دسته‌چک
  fromNo: string;    // از شماره
  toNo: string;      // تا شماره
  leaves: CheckbookLeaf[]; // وضعیت هر برگ
  desc: string;
};

/** تعداد برگ از بازه از-تا (عددی) */
export function checkbookLeafCount(fromNo: string, toNo: string): number {
  const f = parseInt(fromNo, 10), t = parseInt(toNo, 10);
  if (!Number.isFinite(f) || !Number.isFinite(t) || t < f) return 0;
  return t - f + 1;
}

/** ساخت برگ‌های دسته‌چک از بازه — با حفظ ارقام پیش‌صفر */
export function makeCheckbookLeaves(fromNo: string, toNo: string): CheckbookLeaf[] {
  const f = parseInt(fromNo, 10), t = parseInt(toNo, 10);
  if (!Number.isFinite(f) || !Number.isFinite(t) || t < f || t - f > 4999) return [];
  const pad = fromNo.length;
  const out: CheckbookLeaf[] = [];
  for (let n = f; n <= t; n++) out.push({ no: String(n).padStart(pad, '0'), status: 'unused' });
  return out;
}

/** علامت‌گذاری برگ «استفاده‌شده» هنگام ثبت چک با شماره داخل بازه (بستن خودکار) */
export function markLeafUsed(checkbooks: CheckbookDoc[], checkNo: string): CheckbookDoc[] {
  const n = parseInt(checkNo, 10);
  if (!Number.isFinite(n)) return checkbooks;
  let hit = false;
  const out = checkbooks.map(cb => {
    const f = parseInt(cb.fromNo, 10), t = parseInt(cb.toNo, 10);
    if (!Number.isFinite(f) || !Number.isFinite(t) || n < f || n > t) return cb;
    const leaves = cb.leaves.map(l => (l.no === checkNo && l.status === 'unused' ? (hit = true, { ...l, status: 'used' as CheckbookLeafStatus }) : l));
    return hit ? { ...cb, leaves } : cb;
  });
  return hit ? out : checkbooks;
}

/** خلاصه وضعیت برگ‌های یک دسته‌چک */
export function leafSummary(cb: CheckbookDoc): { unused: number; used: number; void: number } {
  const s = { unused: 0, used: 0, void: 0 };
  for (const l of cb.leaves) s[l.status]++;
  return s;
}

/** حساب‌های بانک (تفصیلی زیرمجموعه 1102) برای انتخاب در دسته‌چک (بند ۱۹) */
export function bankAccountsOf(accounts: Account[]): Account[] {
  const bankMoein = accounts.find(a => a.code === '1102');
  if (!bankMoein) return accounts.filter(a => a.isLeaf && a.code.startsWith('1102'));
  return accounts.filter(a => a.isLeaf && a.parentId === bankMoein.id);
}

export type PettyDoc = {
  id: string; no: number; date: string;
  type: 'allocate' | 'spend' | 'settle';
  accountId: string; // حساب مبدأ/مقصد (هزینه برای spend)
  amount: number; desc: string; sanadId?: string;
};

/* ---------------- محاسبات فاکتور ---------------- */

export function rowCalc(r: InvoiceRow) {
  const gross = r.qty * r.price;
  const net = gross - r.discount;
  const vat = r.vatable ? Math.round(net * r.vatRate / 100) : 0;
  return { gross, net, vat, total: net + vat };
}

export function invoiceTotals(inv: { rows: InvoiceRow[] }) {
  let gross = 0, discount = 0, net = 0, vat = 0;
  for (const r of inv.rows) {
    const c = rowCalc(r);
    gross += c.gross; discount += r.discount; net += c.net; vat += c.vat;
  }
  return { gross, discount, net, vat, total: net + vat };
}

/* ---------------- توليد سند خودکار ---------------- */

export function newSanadNo(sanads: Sanad[]): number {
  return sanads.reduce((m, s) => Math.max(m, s.no), 0) + 1;
}

/* ---------------- موتور شماره عطف و چرخه سند (موج ۲ — بندهای ۴ تا ۹) ----------------
   مأخذ: docs/CORRECTIONS-PLAN-01.md §۱-۲ (الگوی سپیدار) و §بخش ۲
   - عطف: سیستمی، غیرقابل تغییر، حذف با سند، مبنای ترتیب در (تاریخ، عطف)
   - مرتب‌سازی: شماره‌گذاری مجدد فقط اسناد پیش‌نویس، فقط در شماره‌های آزاد؛
     اسناد قطعی/قفل نقطه ثابت هستند و شماره‌شان نمی‌ماند
   - بازه مرتب‌شده: ثبت سند با تاریخ قبل از آخرین سند قطعی ممنوع است
     (ترتیب دفتر حفظ می‌ماند)؛ باز شدن با پرمیشن unlock.sanad */

/** عطف بعدی — اختصاص سیستمی (بند ۴ و ۷) */
export function newAatf(sanads: Sanad[]): number {
  return sanads.reduce((m, s) => Math.max(m, s.aatf || 0), 0) + 1;
}

/** مقایسه ترتیب کتاب اسناد: اول تاریخ ثبت، بعد عطف (بند ۶) */
export function cmpSanadBook(a: Sanad, b: Sanad): number {
  return cmpDate(a.date, b.date) || (a.aatf || 0) - (b.aatf || 0);
}

/** مهاجرت: عطف نداشتن اسناد نسخه‌های قبل — تخصیص قطعی بر اساس (تاریخ، شماره) */
export function ensureAatf(sanads: Sanad[]): Sanad[] {
  if (!sanads.some(s => !s.aatf)) return sanads;
  let k = 0;
  const ordered = [...sanads].map((s, i) => ({ s, i }))
    .sort((x, y) => cmpDate(x.s.date, y.s.date) || x.s.no - y.s.no || x.i - y.i);
  const aatfById = new Map<string, number>();
  for (const { s } of ordered) aatfById.set(s.id, ++k);
  return sanads.map(s => ({ ...s, aatf: s.aatf || aatfById.get(s.id) || 0 }));
}

/** شماره‌های جاافتاده از ۱ تا بزرگ‌ترین شماره (بند ۸) */
export function freeSanadNos(sanads: Sanad[]): number[] {
  const used = new Set(sanads.map(s => s.no));
  const max = sanads.reduce((m, s) => Math.max(m, s.no), 0);
  const out: number[] = [];
  for (let n = 1; n <= max; n++) if (!used.has(n)) out.push(n);
  return out;
}

/** آخرین تاریخِ اسناد قطعی/قفل = انتهای بازه مرتب‌شده (زنده از داده محاسبه می‌شود تا هیچ ناهماهنگی حالت رخ ندهد) */
export function sortedUntilDate(sanads: Sanad[]): string | null {
  let last: string | null = null;
  for (const s of sanads) {
    if (s.status === 'draft') continue;
    if (!last || cmpDate(s.date, last) > 0) last = s.date;
  }
  return last;
}

/** آیا ثبت سند با این تاریخ مجاز است؟ (بند ۵ — هیچ سند جدیدی داخل بازه مرتب‌شده قرار نمی‌گیرد) */
export function canCreateSanadOnDate(sanads: Sanad[], date: string): boolean {
  const last = sortedUntilDate(sanads);
  if (!last) return true;
  return cmpDate(date, last) >= 0;
}

/** عملیات مرتب‌سازی (بند ۵ و ۶): تا تاریخ X یا تا شماره Y —
 *  اسناد پیش‌نویسِ بازه بر اساس (تاریخ، عطف) در «شماره‌های آزاد» شماره‌گذاری مجدد و قطعی می‌شوند؛
 *  اسناد قطعی/قفل نقطه ثابت‌اند و شماره‌شان حفظ می‌شود */
export function sortSanads(sanads: Sanad[], range: { untilDate?: string; untilNo?: number }): { sanads: Sanad[]; count: number } {
  const inRange = sanads.filter(s => range.untilDate ? cmpDate(s.date, range.untilDate) <= 0 : (range.untilNo !== undefined && s.no <= range.untilNo));
  const toSort = inRange.filter(s => s.status === 'draft').sort(cmpSanadBook);
  if (!toSort.length) return { sanads, count: 0 };
  // شماره‌های اشغال‌شده توسط همه اسنادِ غیر از پیش‌نویس‌های بازه (کل کتاب)
  const toSortIds = new Set(toSort.map(s => s.id));
  const occupied = new Set(sanads.filter(s => !toSortIds.has(s.id)).map(s => s.no));
  let n = 0;
  const nextFree = () => { do { n++; } while (occupied.has(n)); occupied.add(n); return n; };
  const noMap = new Map<string, number>();
  for (const s of toSort) noMap.set(s.id, nextFree());
  const out = sanads.map(s => toSortIds.has(s.id) ? { ...s, no: noMap.get(s.id)!, status: 'final' as SanadStatus } : s);
  return { sanads: out, count: toSort.length };
}

export type RowDraft = { accountId: string; desc: string; bed?: number; bes?: number; float1Id?: string; float2Id?: string };

export function sanadFromDraft(no: number, date: string, desc: string, drafts: RowDraft[], auto: boolean, ref?: string, opts?: { locked?: boolean; createdBy?: string; aatf?: number; status?: SanadStatus; sourceRef?: Sanad['sourceRef'] }): Sanad {
  return {
    id: uid(), no, date, desc,
    rows: drafts.filter(d => d.bed || d.bes).map(d => ({ id: uid(), accountId: d.accountId, desc: d.desc, bed: d.bed || 0, bes: d.bes || 0, float1Id: d.float1Id, float2Id: d.float2Id })),
    /* بخش ۴ پلن: همه اسناد خودکار از این نسخه «پیش‌نویس» صادر می‌شوند و در چرخه
       مرتب‌سازی/تائید قرار می‌گیرند؛ LOCK_SANADS همچنان می‌تواند قفل کند (بندهای ۱۹/۲۰) */
    status: opts?.locked ? 'locked' : (opts?.status ?? 'draft'), auto, ref, aatf: opts?.aatf ?? 0,
    sourceRef: opts?.sourceRef, createdBy: opts?.createdBy,
  };
}

/** سند فاکتور فروش: بدهکار دریافتنی (کل) / بستانکار فروش (خالص) + مالیات فروش */
export function sanadRowsInvoiceSell(inv: Invoice, acc: AccMap, ctx?: CatAccCtx): RowDraft[] {
  const t = invoiceTotals(inv);
  /* سرفصل درست فروش از دسته کالا (بند ۵ پلن ۰۲) — تجمیع خالص هر ردیف در حساب فروش دسته خودش */
  const netBy = new Map<string, number>();
  for (const r of inv.rows) {
    const h = ctx?.accOf?.(r.itemId);
    const key = h?.salesAccId || acc.sales;
    netBy.set(key, (netBy.get(key) || 0) + (r.qty * r.price - r.discount));
  }
  /* موج ۶ — برگشت از فروش: معکوس فاکتور فروش (قانون یکپارچگی ماده ۱) */
  if (inv.kind === 'sellReturn') {
    const rows: RowDraft[] = [
      ...[...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `برگشت از فروش — فاکتور برگشت شماره ${inv.no}`, bed: sum })),
      ...(t.vat ? [{ accountId: acc.vatOut, desc: `مالیات برگشت از فروش ${inv.no}`, bed: t.vat }] : []),
      { accountId: acc.ar, desc: `برگشت از فروش شماره ${inv.no}`, bes: t.total },
    ] as RowDraft[];
    return rows;
  }
  const rows: RowDraft[] = [
    { accountId: acc.ar, desc: `فاکتور فروش شماره ${inv.no}`, bed: t.total },
    ...[...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `فروش فاکتور شماره ${inv.no}`, bes: sum })),
    ...(t.vat ? [{ accountId: acc.vatOut, desc: `مالیات ارزش افزوده فروش فاکتور ${inv.no}`, bes: t.vat }] : []),
  ] as RowDraft[];
  return rows;
}

/* ---- موج ۲ پلن ۰۲ — زمینه سرفصل دسته کالا برای اسناد اتوماتیک ---- */
export type CatAccCtx = { accOf?: (itemId: string) => { purchAccId?: string; invAccId?: string; salesAccId?: string } | undefined };

/** ساخت resolver سرفصل هر کالا از روی دسته آن — منبع یگانه اسناد اتوماتیک (بند ۵ پلن ۰۲) */
export function catAccResolver(data: { items: Item[]; itemCats?: ItemCat[] }): CatAccCtx['accOf'] {
  const catById = new Map((data.itemCats || []).map(c => [c.id, c]));
  return (itemId: string) => {
    const it = data.items.find(i => i.id === itemId);
    if (!it?.catId) return undefined;
    const cat = catById.get(it.catId);
    if (!cat) return undefined;
    return { purchAccId: cat.purchAccId, invAccId: cat.invAccId, salesAccId: cat.salesAccId };
  };
}

/* ---- کدهای خودکار کدینگ سه‌سطحی کالا (بندهای ۳ و ۶) ---- */
/** کد گروه: کوچک‌ترین عدد دو رقمی آزاد از ۰۱ */
export function nextGroupCode(groups: ItemGroup[]): string {
  const used = new Set(groups.map(g => g.code));
  for (let i = 1; i <= 99; i++) {
    const c = String(i).padStart(2, '0');
    if (!used.has(c)) return c;
  }
  return String(groups.length + 1).padStart(3, '0');
}
/** کد زیرگروه: دو رقمی درون گروه */
export function nextSubCode(subs: ItemSub[], groupId: string): string {
  const used = new Set(subs.filter(s => s.groupId === groupId).map(s => s.code));
  for (let i = 1; i <= 99; i++) {
    const c = String(i).padStart(2, '0');
    if (!used.has(c)) return c;
  }
  return String(subs.length + 1).padStart(3, '0');
}
/** کد دسته: دو رقمی درون زیرگروه */
export function nextCatCode(cats: ItemCat[], subId: string): string {
  const used = new Set(cats.filter(c => c.subId === subId).map(c => c.code));
  for (let i = 1; i <= 99; i++) {
    const c = String(i).padStart(2, '0');
    if (!used.has(c)) return c;
  }
  return String(cats.length + 1).padStart(3, '0');
}
/** کد کالا = GGSSCC-NNN بر اساس گروه/زیرگروه/دسته و شماره تفضیلی (بند ۶) */
export function nextItemCode(data: { items: Item[]; itemGroups?: ItemGroup[]; itemSubs?: ItemSub[]; itemCats?: ItemCat[] }, catId: string): string {
  const cat = (data.itemCats || []).find(c => c.id === catId);
  const sub = cat ? (data.itemSubs || []).find(s => s.id === cat.subId) : undefined;
  const group = sub ? (data.itemGroups || []).find(g => g.id === sub.groupId) : undefined;
  const gg = group?.code || '00', ss = sub?.code || '00', cc = cat?.code || '00';
  const prefix = `${gg}${ss}${cc}`;
  const used = new Set(data.items.filter(i => (i.code || '').startsWith(prefix)).map(i => i.code));
  for (let i = 1; i <= 999; i++) {
    const code = `${prefix}-${String(i).padStart(3, '0')}`;
    if (!used.has(code)) return code;
  }
  return `${prefix}-${String(data.items.length + 1).padStart(4, '0')}`;
}
/** زنجیره ساختاری کالا */
export function itemChain(data: { itemGroups?: ItemGroup[]; itemSubs?: ItemSub[]; itemCats?: ItemCat[] }, item: Item): { group?: ItemGroup; sub?: ItemSub; cat?: ItemCat } {
  const cat = item.catId ? (data.itemCats || []).find(c => c.id === item.catId) : undefined;
  const sub = cat ? (data.itemSubs || []).find(s => s.id === cat.subId) : undefined;
  const group = sub ? (data.itemGroups || []).find(g => g.id === sub.groupId) : undefined;
  return { group, sub, cat };
}
/** فعال بودن کامل کالا: خودش + کل زنجیره بالادست (غیرفعال‌سازی آبشاری — بندهای ۴/۵) */
export function itemActive(data: { itemGroups?: ItemGroup[]; itemSubs?: ItemSub[]; itemCats?: ItemCat[] }, item: Item): boolean {
  if (item.active === false) return false;
  const { group, sub, cat } = itemChain(data, item);
  if (cat?.active === false || sub?.active === false || group?.active === false) return false;
  return true;
}
/** فقط کالاهای فعال — برای همه انتخاب‌کننده‌های ماژول‌های دیگر */
export function activeItems(data: { items: Item[]; itemGroups?: ItemGroup[]; itemSubs?: ItemSub[]; itemCats?: ItemCat[] }): Item[] {
  return data.items.filter(i => itemActive(data, i));
}

/* ---- موج ۳ پلن ۰۲ — محاسبات هوشمند کالا (بند ۶) ---- */
/** مصرف یک ماه اخیر کالا (خروجی‌ها: فروش + حواله مصرف/ضایعات) */
export function itemMonthlyUsage(data: { invoices: Invoice[]; wareMoves: WareMove[] }, itemId: string): number {
  return Math.round(avgDailyUsage(data, itemId, 1) * 30 * 1000) / 1000;
}
/** مصرف سالانه کالا (۱۲ ماه اخیر) */
export function itemAnnualUsage(data: { invoices: Invoice[]; wareMoves: WareMove[] }, itemId: string): number {
  return Math.round(avgDailyUsage(data, itemId, 12) * 365 * 1000) / 1000;
}
/** حداقل سفارش خرید هوشمند: پوشش ۳۰ روز مصرف + احتیاطی − موجودی دفتری؛ گرد به مضرب واحد دوم (در صورت تعریف) */
export function itemMinOrderQty(data: { invoices: Invoice[]; wareMoves: WareMove[]; items: Item[] }, item: Item): number {
  const usage = avgDailyUsage(data, item.id, 3);
  const need = Math.max(0, Math.ceil(usage * 30 + (item.safetyQty || 0) - bookStock(data, item.id)));
  if (item.unit2Coef && item.unit2Coef > 1) return Math.ceil(need / item.unit2Coef) * item.unit2Coef;
  return need;
}
/** تاریخچه بهای خرید کالا از فاکتورهای خرید (قدیم به جدید) با طرف حساب */
export function itemBuyPriceHistory(data: { invoices: Invoice[]; partners: Partner[] }, itemId: string): { price: number; qty: number; date: string; partnerId: string; partnerTitle: string; no: number }[] {
  const pById = new Map(data.partners.map(p => [p.id, p]));
  const rows: { price: number; qty: number; date: string; partnerId: string; partnerTitle: string; no: number }[] = [];
  for (const inv of data.invoices) {
    if (inv.kind !== 'buy') continue;
    for (const r of inv.rows) {
      if (r.itemId !== itemId) continue;
      rows.push({ price: r.price, qty: r.qty, date: inv.date, partnerId: inv.partnerId, partnerTitle: pById.get(inv.partnerId)?.title || '؟', no: inv.no });
    }
  }
  return rows.sort((a, b) => cmpDate(a.date, b.date));
}
/** آخرین و قبل‌آخرین بهای خرید + درصد تغییر آخرین خرید نسبت به قبلی (بند ۶) */
export function itemBuyPriceStats(data: { invoices: Invoice[]; partners: Partner[] }, itemId: string): { last?: { price: number; partnerTitle: string; date: string; no: number }; prev?: { price: number; partnerTitle: string; date: string; no: number }; changePct: number } {
  const h = itemBuyPriceHistory(data, itemId);
  const last = h[h.length - 1], prev = h[h.length - 2];
  const changePct = last && prev && prev.price > 0 ? Math.round(((last.price - prev.price) / prev.price) * 1000) / 10 : 0;
  return { last, prev, changePct };
}
/** فروشنده برتر کالا: بیشترین مقدار خرید ثبت‌شده (بند ۶) */
export function itemTopSupplier(data: { invoices: Invoice[]; partners: Partner[] }, itemId: string): { partnerId: string; title: string; qty: number } | null {
  const agg = new Map<string, number>();
  for (const inv of data.invoices) {
    if (inv.kind !== 'buy') continue;
    for (const r of inv.rows) {
      if (r.itemId !== itemId) continue;
      agg.set(inv.partnerId, (agg.get(inv.partnerId) || 0) + r.qty);
    }
  }
  if (!agg.size) return null;
  const [partnerId, qty] = [...agg.entries()].sort((a, b) => b[1] - a[1])[0];
  return { partnerId, qty, title: data.partners.find(p => p.id === partnerId)?.title || '؟' };
}
/** ضریب تبدیل واحد دوم به سوم (۲→۳) — محاسبه‌ای از دو ضریب پایه */
export function unit2ToUnit3Coef(item: Item): number | null {
  if (!item.unit2Coef || !item.unit3Coef) return null;
  return Math.round((item.unit3Coef / item.unit2Coef) * 1000) / 1000;
}

/** سند فاکتور خرید: بدهکار خرید (خالص) + مالیات خرید / بستانکار پرداختنی (کل) */
export function sanadRowsInvoiceBuy(inv: Invoice, acc: AccMap, ctx?: CatAccCtx): RowDraft[] {
  const t = invoiceTotals(inv);
  /* سرفصل درست هر ردیف از دسته کالای آن ردیف (بند ۵ پلن ۰۲) — بدون دسته، حساب خرید پیش‌فرض کدینگ */
  const netBy = new Map<string, number>();
  for (const r of inv.rows) {
    const h = ctx?.accOf?.(r.itemId);
    const key = h?.purchAccId || acc.purchases;
    netBy.set(key, (netBy.get(key) || 0) + (r.qty * r.price - r.discount));
  }
  /* موج ۶ — برگشت از خرید: معکوس فاکتور خرید (قانون یکپارچگی ماده ۱) */
  if (inv.kind === 'buyReturn') {
    const rows: RowDraft[] = [
      { accountId: acc.ap, desc: `برگشت از خرید شماره ${inv.no}`, bed: t.total },
      ...[...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `برگشت خرید — فاکتور برگشت شماره ${inv.no}`, bes: sum })),
      ...(t.vat ? [{ accountId: acc.vatIn, desc: `مالیات برگشت از خرید ${inv.no}`, bes: t.vat }] : []),
    ] as RowDraft[];
    return rows;
  }
  const rows: RowDraft[] = [...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `خرید فاکتور شماره ${inv.no}`, bed: sum }));
  if (t.vat) rows.push({ accountId: acc.vatIn, desc: `مالیات ارزش افزوده خرید فاکتور ${inv.no}`, bed: t.vat });
  rows.push({ accountId: acc.ap, desc: `فاکتور خرید شماره ${inv.no}`, bes: t.total });
  return rows;
}

/** سند دریافت/پرداخت خزانه‌داری */
export function sanadRowsTreasury(t: TreasuryDoc): RowDraft[] {
  if (t.type === 'receive') {
    return [
      { accountId: t.treasuryAccId, desc: `دریافت شماره ${t.no}`, bed: t.amount },
      { accountId: t.counterAccId, desc: t.desc || `طرف حساب دریافت ${t.no}`, bes: t.amount },
    ];
  }
  return [
    { accountId: t.counterAccId, desc: t.desc || `طرف حساب پرداخت ${t.no}`, bed: t.amount },
    { accountId: t.treasuryAccId, desc: `پرداخت شماره ${t.no}`, bes: t.amount },
  ];
}

/** سند چک در چرخه مالی (بند ۱۹): issue ثبت، collect وصول/پرداخت، bounce برگشت،
 *  transfer خرج چک دریافتی به غیر، cancel ابطال/رد/عودت (معکوس ثبت — طلب/بدهی به حالت اول) */
/* موج ۱ — رفع T-R23-04 (DEC-02): حساب طرف سند چک به‌جای همیشه ۱۱۰۴/۲۱۰۱؛
   حساب واقعی طرف (سایر دریافتنی‌ها، شرکا...) از c.counterAccId خوانده می‌شود */
export function sanadRowsCheck(c: CheckDoc, kind: 'issue' | 'collect' | 'bounce' | 'transfer' | 'cancel', acc: AccMap): RowDraft[] {
  const party = c.counterAccId || (c.kind === 'incoming' ? acc.ar : acc.ap);
  if (c.kind === 'incoming') {
    if (kind === 'issue') return [
      { accountId: acc.checksIn, desc: `چک دریافتی شماره ${c.checkNo}`, bed: c.amount },
      { accountId: party, desc: `طرف حساب چک دریافتی`, bes: c.amount },
    ];
    if (kind === 'collect') return [
      { accountId: acc.bank, desc: `وصول چک شماره ${c.checkNo}`, bed: c.amount },
      { accountId: acc.checksIn, desc: `چک دریافتی وصول شد`, bes: c.amount },
    ];
    if (kind === 'transfer') return [ // خرج چک دریافتی به غیر (انتقال به تأمین‌کننده)
      { accountId: acc.ap, desc: `خرج چک دریافتی شماره ${c.checkNo} به غیر`, bed: c.amount },
      { accountId: acc.checksIn, desc: `چک دریافتی خرج شد`, bes: c.amount },
    ];
    return [ // bounce و cancel: طلب به حالت اول برمی‌گردد
      { accountId: party, desc: `${kind === 'cancel' ? 'ابطال/عودت' : 'برگشت'} چک شماره ${c.checkNo}`, bed: c.amount },
      { accountId: acc.checksIn, desc: `چک دریافتی از جریان خارج شد`, bes: c.amount },
    ];
  }
  // outgoing
  if (kind === 'issue') return [
    { accountId: party, desc: `طرف حساب چک پرداختی`, bed: c.amount },
    { accountId: acc.checksOut, desc: `چک پرداختی شماره ${c.checkNo}`, bes: c.amount },
  ];
  if (kind === 'collect') return [ // پرداخت چک (خرج/وصول از بانک)
    { accountId: acc.checksOut, desc: `پرداخت چک شماره ${c.checkNo}`, bed: c.amount },
    { accountId: acc.bank, desc: `چک پرداختی از بانک خارج شد`, bes: c.amount },
  ];
  if (kind === 'transfer') return []; // انتقال برای چک پرداختی موضوع ندارد
  return [ // bounce و cancel: چک به جریان برمی‌گردد و بدهی احیا می‌شود
    { accountId: acc.checksOut, desc: `${kind === 'cancel' ? 'ابطال' : 'برگشت'} چک پرداختی شماره ${c.checkNo}`, bed: c.amount },
    { accountId: party, desc: `${kind === 'cancel' ? 'ابطال' : 'برگشت'} چک پرداختی`, bes: c.amount },
  ];
}

/** سند تنخواه */
export function sanadRowsPetty(p: PettyDoc, acc: AccMap): RowDraft[] {
  if (p.type === 'allocate') return [
    { accountId: acc.petty, desc: `تخصیص تنخواه شماره ${p.no}`, bed: p.amount },
    { accountId: acc.cash, desc: `پرداخت تنخواه از صندوق`, bes: p.amount },
  ];
  if (p.type === 'spend') return [
    { accountId: p.accountId, desc: `هزینه تنخواه شماره ${p.no}`, bed: p.amount },
    { accountId: acc.petty, desc: `هزینه تنخواه`, bes: p.amount },
  ];
  return [ // تسویه/برگشت مابقی
    { accountId: acc.cash, desc: `برگشت مابقی تنخواه`, bed: p.amount },
    { accountId: acc.petty, desc: `تسویه تنخواه شماره ${p.no}`, bes: p.amount },
  ];
}

/* ---------------- لیست گردش قانون‌مند تنخواه (موج ۶ — بند ۲۰) ----------------
   مأخذ: docs/CORRECTIONS-PLAN-01.md بخش ۲ بند ۲۰ و روال استاندارد تنخواه‌گردان:
   تخصیص از صندوق → هزینه از تنخواه → تسویه/برگشت مابقی به صندوق.
   - ترتیب قانونی گردش = (تاریخ ثبت سند مبدأ، شماره عطف) — مطابق بند ۶
   - هزینه یا تسویه بیش از مانده تنخواه در لحظه ثبت = «خلاف روال» (مانده هرگز
     نباید منفی شود؛ ردیف خلاف روال با نشان و علت مشخص می‌شود) */
export type PettyLedgerRow = {
  doc: PettyDoc;
  sanad?: Sanad;
  run: number;          // مانده تنخواه بعد از این ردیف
  lawful: boolean;      // قانون‌مند بودن ردیف
  reason?: string;      // علت خلاف‌روالی
};

export function pettyLedger(docs: PettyDoc[], sanads: Sanad[]): PettyLedgerRow[] {
  const bySanadId = new Map(sanads.map(s => [s.id, s]));
  const ordered = [...docs].sort((a, b) => {
    const sa = a.sanadId ? bySanadId.get(a.sanadId) : undefined;
    const sb = b.sanadId ? bySanadId.get(b.sanadId) : undefined;
    return cmpDate(sa?.date || a.date, sb?.date || b.date)
      || (sa?.aatf || 0) - (sb?.aatf || 0)
      || a.no - b.no;
  });
  let run = 0;
  return ordered.map(doc => {
    const sanad = doc.sanadId ? bySanadId.get(doc.sanadId) : undefined;
    let lawful = true, reason: string | undefined;
    if (doc.type !== 'allocate' && doc.amount > run) {
      lawful = false;
      reason = doc.type === 'spend'
        ? 'خلاف روال: هزینه از تنخواه بیش از مانده در لحظه ثبت'
        : 'خلاف روال: برگشت/تسویه بیش از مانده تنخواه';
    }
    run += doc.type === 'allocate' ? doc.amount : -doc.amount;
    return { doc, sanad, run, lawful, reason };
  });
}

/* ---------------- تراز آزمایشی ---------------- */

export type BalRow = { accountId: string; code: string; title: string; bed: number; bes: number; balBed: number; balBes: number };

/* ============================================================
   موج ۴ پلن ۰۲ — بند ۱۰: تراز آزمایشی چندستونه استاندارد
   قالب‌ها (مطابق منابع استاندارد حسابداری ایران — sepیدar/ماهک/چورتکه):
   - ۴ ستونه: گردش دوره (بد/بس) + مانده (بد/بس)
   - ۶ ستونه با افتتاحیه: مانده افتتاحیه (بد/بس) + گردش دوره + مانده
   - ۶ ستونه دوره‌ای: گردش از ابتدا تا ابتدای دوره (بد/بس) + گردش دوره + مانده
   - ۸ ستونه با افتتاحیه: مانده افتتاحیه + گردش تا ابتدای دوره + گردش دوره + مانده
   - ۸ ستونه دوره‌ای: گردش تا ابتدای دوره + گردش دوره + مانده + زیان/سود
   - ۱۰ ستونه با افتتاحیه: مانده افتتاحیه + گردش تا ابتدای دوره + گردش دوره + مانده + زیان/سود
   ============================================================ */
export type TBFormat = '4col' | '6open' | '6period' | '8open' | '8period' | '10open';
export type MultiBalRow = {
  accountId: string; code: string; title: string;
  openBed: number; openBes: number;      // مانده افتتاحیه (خالص پیش از دوره)
  preBed: number; preBes: number;        // گردش از ابتدا تا ابتدای دوره (ناخالص)
  bed: number; bes: number;              // گردش دوره
  balBed: number; balBes: number;        // مانده پایان دوره
  loss: number; profit: number;          // زیان (حساب هزینه، مانده بدهکار) / سود (حساب درآمد، مانده بستانکار)
};

export function trialBalanceMulti(
  sanads: Sanad[], accounts: Account[], level: 3 | 4 | 5, fromDate: string, toDate: string, onlyFinal = false
): MultiBalRow[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  type AggRow = { openBed: number; openBes: number; preBed: number; preBes: number; bed: number; bes: number };
  const agg = new Map<string, AggRow>();
  const bump = (id: string, k: keyof AggRow, amt: number) => {
    const cur = agg.get(id) || { openBed: 0, openBes: 0, preBed: 0, preBes: 0, bed: 0, bes: 0 };
    (cur as any)[k] += amt;
    agg.set(id, cur);
  };
  const rollup = (accountId: string): string => {
    let a = byId.get(accountId);
    if (!a) return '';
    while (a && a.level > level) {
      const parent = byId.get(a.parentId || '');
      if (!parent) break;
      a = parent;
    }
    return a ? a.id : '';
  };
  for (const s of sanads) {
    if (onlyFinal && s.status !== 'final' && s.status !== 'locked') continue;
    for (const r of s.rows) {
      const id = rollup(r.accountId);
      if (!id) continue;
      const before = fromDate && cmpDate(s.date, fromDate) < 0;
      const inPeriod = (!fromDate || cmpDate(s.date, fromDate) >= 0) && (!toDate || cmpDate(s.date, toDate) <= 0);
      if (before) { bump(id, 'preBed', r.bed); bump(id, 'preBes', r.bes); }
      else if (inPeriod) { bump(id, 'bed', r.bed); bump(id, 'bes', r.bes); }
      /* اسناد بعد از toDate به هیچ ستونی نمی‌روند */
    }
  }
  const out: MultiBalRow[] = [];
  for (const [id, v] of agg) {
    const a = byId.get(id)!;
    /* مانده افتتاحیه = خالص گردش پیش از دوره */
    const openNet = v.preBed - v.preBes;
    const openBed = openNet > 0 ? openNet : 0, openBes = openNet < 0 ? -openNet : 0;
    const net = openNet + v.bed - v.bes;
    const balBed = net > 0 ? net : 0, balBes = net < 0 ? -net : 0;
    /* سود و زیان از طبیعت حساب‌های اعتباری/بدهکاری */
    const loss = a.group === 'expense' ? balBed : 0;
    const profit = a.group === 'income' ? balBes : 0;
    out.push({ accountId: id, code: a.code, title: a.title, openBed, openBes, preBed: v.preBed, preBes: v.preBes, bed: v.bed, bes: v.bes, balBed, balBes, loss, profit });
  }
  out.sort((x, y) => x.code.localeCompare(y.code));
  return out;
}

/** ستون‌های هر قالب تراز آزمایشی — برای DataList و PDF/Excel */
export const TB_FORMATS: Record<TBFormat, { label: string; cols: { key: keyof MultiBalRow; label: string }[] }> = {
  '4col': { label: '۴ ستونه', cols: [
    { key: 'bed', label: 'گردش بدهکار' }, { key: 'bes', label: 'گردش بستانکار' },
    { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
  ] },
  '6open': { label: '۶ ستونه با سند افتتاحیه', cols: [
    { key: 'openBed', label: 'افتتاحیه بدهکار' }, { key: 'openBes', label: 'افتتاحیه بستانکار' },
    { key: 'bed', label: 'گردش بدهکار' }, { key: 'bes', label: 'گردش بستانکار' },
    { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
  ] },
  '6period': { label: '۶ ستونه دوره‌ای', cols: [
    { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
    { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
    { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
  ] },
  '8open': { label: '۸ ستونه با سند افتتاحیه', cols: [
    { key: 'openBed', label: 'افتتاحیه بدهکار' }, { key: 'openBes', label: 'افتتاحیه بستانکار' },
    { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
    { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
    { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
  ] },
  '8period': { label: '۸ ستونه دوره‌ای', cols: [
    { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
    { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
    { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
    { key: 'loss', label: 'زیان' }, { key: 'profit', label: 'سود' },
  ] },
  '10open': { label: '۱۰ ستونه با سند افتتاحیه', cols: [
    { key: 'openBed', label: 'افتتاحیه بدهکار' }, { key: 'openBes', label: 'افتتاحیه بستانکار' },
    { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
    { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
    { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
    { key: 'loss', label: 'زیان' }, { key: 'profit', label: 'سود' },
  ] },
};

export function trialBalance(sanads: Sanad[], accounts: Account[], level: 3 | 4 | 5 = 4, onlyFinal = false): BalRow[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  // roll-up: aggregate at chosen level
  const agg = new Map<string, { bed: number; bes: number }>();
  for (const s of sanads) {
    if (onlyFinal && s.status !== 'final' && s.status !== 'locked') continue;
    for (const r of s.rows) {
      let a = byId.get(r.accountId);
      if (!a) continue;
      while (a && a.level > level) {
        const parent = byId.get(a.parentId || '');
        if (!parent) break;
        a = parent;
      }
      if (!a) continue;
      const cur = agg.get(a.id) || { bed: 0, bes: 0 };
      cur.bed += r.bed; cur.bes += r.bes;
      agg.set(a.id, cur);
    }
  }
  const out: BalRow[] = [];
  for (const [id, v] of agg) {
    const a = byId.get(id)!;
    const bal = v.bed - v.bes;
    out.push({
      accountId: id, code: a.code, title: a.title,
      bed: v.bed, bes: v.bes,
      balBed: bal > 0 ? bal : 0, balBes: bal < 0 ? -bal : 0,
    });
  }
  out.sort((x, y) => x.code.localeCompare(y.code));
  return out;
}

export function accountBalance(sanads: Sanad[], accountId: string): number {
  let bed = 0, bes = 0;
  for (const s of sanads) for (const r of s.rows) {
    if (r.accountId === accountId) { bed += r.bed; bes += r.bes; }
  }
  return bed - bes;
}

/* ---------------- utility ---------------- */

export function uid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export type AccMap = {
  cash: string; bank: string; petty: string; ar: string; ap: string;
  sales: string; purchases: string; vatIn: string; vatOut: string;
  checksIn: string; checksOut: string;
  inventory: string; salaryExp: string; insEmpExp: string; adminExp: string;
  salaryTaxPay: string; insPayable: string; cogs: string;
  guarRecv: string; guarIssued: string; guarCounter: string; // انتظامی تضمینی (بند ۱۸)
  wasteExp: string; carriageExp: string; ovhAbsorbed: string; // موج ۹ — بند ۲۲: ضایعات/حمل/سربار جذب‌شده
  transIn: string; transOut: string; convertDiff: string; // موج ۶ — انتقال انتظامی + اختلاف تبدیل
  otherDedPay: string; // سایر کسورات پرداختنی (۲۱۰۷) — موج ۱
  posTransit: string; posFee: string; // موج ۴ (DEC-19): حساب واسط کارت‌خوان (۸۱۰۶) + کارمزد (۵۲۰۷)
};

/** پیدا کردن حساب پیش‌فرض بر اساس کد معین (ساختار کدینگ استاندارد)
 *  کد معین ۴ رقمی (مثل ۵۲۰۱) به اولین حساب تفصیلی ۶ رقمی زیرمجموعه (مثل ۵۲۰۱۰۱) نگاشت می‌شود */
export function findAccByCode(accounts: Account[], code: string): string {
  const exact = accounts.find(x => x.code === code && x.isLeaf);
  if (exact) return exact.id;
  const leaf = accounts.find(x => x.isLeaf && x.code.startsWith(code));
  return leaf ? leaf.id : '';
}

export const DEFAULT_CODES = {
  cash: '1101', bank: '1102', petty: '1103',
  ar: '1104', checksIn: '1105', ap: '2101', checksOut: '2102',
  vatIn: '2103', vatOut: '2104',
  sales: '4101', purchases: '5101',
  inventory: '1201', salaryExp: '5201', insEmpExp: '5202', adminExp: '5203',
  salaryTaxPay: '2105', insPayable: '2106', cogs: '5102',
  wasteExp: '5204', carriageExp: '5205', ovhAbsorbed: '5103', // موج ۹ — بند ۲۲: ضایعات/حمل/سربار جذب‌شده
  transIn: '8105', transOut: '8104', convertDiff: '5206', // موج ۶ — انتقال انتظامی + اختلاف بهای تبدیل
  guarRecv: '8101', guarIssued: '8102', guarCounter: '8103', // انتظامی تضمینی (بند ۱۸)
  otherDedPay: '2107', // سایر کسورات پرداختنی (مساعده/وام کارکنان) — موج ۱: رفع T-R34-01
  posTransit: '8106', posFee: '5207', // موج ۴ (DEC-19): واسط POS انتظامی + کارمزد پوز
} as const;

/* ============================================================
   حقوق و دستمزد — سال ۱۴۰۵ (سطح قدرتمند)
   مبنا: قانون تامین اجتماعی، ماده ۸۴ ق.م.م + بودجه ۱۴۰۵، شورای عالی کار
   ============================================================ */

export type Employee = {
  id: string; code: string; title: string; // نام و نام خانوادگی
  nationalId: string; // کد ملی ۱۰ رقمی
  personnelNo: string;
  baseSalary: number; // مزد پایه ماهانه (ریال)
  kids: number; married: boolean;
  shiftType: 'none' | 'me' | 'mn' | 'three'; // بدون نوبت‌کاری / صبح‌عصر / صبح‌شب / سه‌نوبت
  accountNo: string;
  active: boolean;
  /* موج ۵ (DEC-33 — رفع T-R35-001/002): لایه HR — پرونده پرسنلی و چرخه استخدام/قرارداد */
  hireDate?: string;       // تاریخ استخدام
  insuranceNo?: string;    // شماره بیمه تأمین اجتماعی
  contractNo?: string;     // شماره قرارداد
  contractEnd?: string;    // پایان قرارداد
  terminatedAt?: string;   // تاریخ خروج (تسویه)
};

export type PayrollLineInput = {
  empId: string;
  days: number;           // روز کارکرد
  overtimeHours: number;  // ساعت اضافه‌کاری
  nightHours: number;     // ساعت شب‌کاری (۲۲ تا ۶)
  fixedAllow: number;     // مزایای مستمر مشمول
  bonus: number;          // مزایای غیرمستمر
  otherDed: number;       // کسورات دیگر (مساعده، وام...)
};

export type PayrollLineResult = PayrollLineInput & {
  title: string; nationalId: string;
  base: number;        // مزد پایه به نسبت کارکرد
  overtime: number;    // اضافه‌کاری ×۱.۴
  nightAdd: number;    // شب‌کاری ۳۵٪ مضاف
  shiftAdd: number;    // نوبت‌کاری
  seniors: number;     // پایه سنوات
  housing: number;     // حق مسکن
  basket: number;      // بن کارگری
  marriage: number;    // حق تاهل
  child: number;       // حق اولاد
  insBase: number;     // حقوق مشمول بیمه (سقف ۷× حداقل مزد)
  insWorker: number;   // بیمه سهم کارگر ۷٪
  taxBase: number;     // درآمد مشمول مالیات (پس از معافیت ماده ۹۲ — رفع T-R28-2)
  tax: number;         // مالیات حقوق (پله‌های ۱۴۰۵)
  capped: boolean;     // سقف بیمه ماده ۳۶ اعمال شد (رفع T-R33-2)
  gross: number;       // کل مزایا
  net: number;         // خالص پرداختی
};

export type PayrollRun = {
  id: string; yearMonth: string; date: string; // yearMonth = '۱۴۰۵-۰۹' به صورت لاتین 1405-09
  lines: PayrollLineResult[]; desc: string; sanadId?: string;
};

/** ساعت عادی ماهانه = ۲۲۰ ساعت (۳۰ روز × ۷:۲۰) — مبنا: قانون کار */
export function calcPayrollLine(emp: Employee, inp: PayrollLineInput, R = RATES_1405, yearMonth?: string): PayrollLineResult {
  const days = Math.max(0, Math.min(30, inp.days));
  const hourly = emp.baseSalary / 220;
  const base = Math.round(emp.baseSalary / 30 * days);
  const overtime = Math.round(hourly * 1.4 * inp.overtimeHours);
  const nightAdd = Math.round(hourly * 0.35 * inp.nightHours);
  const shiftRate = emp.shiftType === 'me' ? 0.10 : emp.shiftType === 'mn' ? 0.225 : emp.shiftType === 'three' ? 0.15 : 0;
  const shiftAdd = Math.round(emp.baseSalary * shiftRate * (days / 30));
  const seniors = Math.round(R.baseSeniors * days);
  /* مصوبه افزایش بن کارگری از ۱ دی ۱۴۰۵ (شورای عالی کار ۱۸ آذر ۱۴۰۵) — DEC-13 */
  const basketRate = basketOfMonth(yearMonth);
  const housing = days >= 20 ? R.housing : Math.round(R.housing * days / 30);
  const basket = days >= 20 ? basketRate : Math.round(basketRate * days / 30);
  const marriage = emp.married && days >= 20 ? R.marriage : 0;
  const child = R.child * Math.min(emp.kids, 2) * (days >= 20 ? 1 : days / 30);
  // عائله‌مندی (تاهل/اولاد) مشمول بیمه و مالیات نیست
  const insBaseRaw = base + overtime + nightAdd + shiftAdd + seniors + inp.fixedAllow + housing + basket + inp.bonus;
  const cap = R.minMonthWage * R.insurance.capMultiplier;
  const capped = insBaseRaw > cap; // پرچم اعمال سقف ماده ۳۶ (رفع T-R33-2)
  const insBase = Math.min(insBaseRaw, cap);
  const insWorker = Math.round(insBase * R.insurance.worker / 100);
  /* ماده ۹۲ ق.م.م (رفع بحرانی T-R28-2): حق مسکن و خواربار (بن) مشمول مالیات حقوق نیست؛
     مبنای مالیات = مزایای مشمول منهای مسکن/بن، سپس کسر بیمه سهم کارگر */
  const taxFree92 = housing + basket;
  const taxBase = Math.max(0, insBaseRaw - taxFree92 - insWorker);
  const tax = calcSalaryTax(taxBase);
  const gross = insBaseRaw + marriage + child;
  const net = gross - insWorker - tax - inp.otherDed;
  return { ...inp, title: emp.title, nationalId: emp.nationalId,
    base, overtime, nightAdd, shiftAdd, seniors, housing, basket, marriage, child,
    insBase, insWorker, taxBase, tax, gross, net, capped };
}

export function payrollTotals(run: PayrollRun) {
  let gross = 0, net = 0, insWorker = 0, tax = 0, otherDed = 0;
  for (const l of run.lines) {
    gross += l.gross; net += l.net; insWorker += l.insWorker; tax += l.tax; otherDed += l.otherDed;
  }
  const insEmp = Math.round(run.lines.reduce((s, l) => s + l.insBase, 0) * RATES_1405.insurance.employer / 100)
    + Math.round(run.lines.reduce((s, l) => s + l.insBase, 0) * RATES_1405.insurance.unemployment / 100);
  return { gross, net, insWorker, tax, otherDed, insEmp, insTotal: insWorker + insEmp };
}

/** سند لیست حقوق: بدهکار هزینه حقوق + بیمه کارفرما / بستانکار بیمه + مالیات حقوق + بانک + سایر کسورات
 *  رفع بحرانی T-R34-01/T-R23-01 (DEC-02/03): بستانکار «سایر کسورات پرداختنی» (مساعده/وام — حساب ۲۱۰۷)
 *  به مبلغ ΣotherDed اضافه شد؛ بدون آن سند به همان اندازه ناتراز بود. Assert تراز در addSanadAuto. */
export function sanadRowsPayroll(run: PayrollRun, codes: { salary: string; insEmp: string; insPay: string; taxSal: string; bank: string; otherDedPay?: string }): RowDraft[] {
  const t = payrollTotals(run);
  const rows: RowDraft[] = [
    { accountId: codes.salary, desc: `هزینه حقوق و دستمزد ${run.yearMonth}`, bed: t.gross },
    { accountId: codes.insEmp, desc: `بیمه سهم کارفرما ${run.yearMonth}`, bed: t.insEmp },
    { accountId: codes.insPay, desc: `بیمه پرداختنی ${run.yearMonth}`, bes: t.insTotal },
    { accountId: codes.taxSal, desc: `مالیات حقوق پرداختنی ${run.yearMonth}`, bes: t.tax },
    { accountId: codes.bank, desc: `خالص پرداخت حقوق ${run.yearMonth}`, bes: t.net },
  ];
  if (t.otherDed > 0 && codes.otherDedPay) {
    rows.push({ accountId: codes.otherDedPay, desc: `سایر کسورات پرداختنی (مساعده/وام کارکنان) ${run.yearMonth}`, bes: t.otherDed });
  }
  return rows;
}

/* ============================================================
   پیش‌فاکتور (Proforma)
   ============================================================ */

export type ProformaStatus = 'pending' | 'accepted' | 'canceled' | 'expired' | 'converted';
export type Proforma = {
  id: string; no: number; date: string; validUntil: string;
  kind: 'sell' | 'buy'; // پیش‌فاکتور فروش/خرید — در مدل مرجع type=buy&is_pre_factor=true
  partnerId: string; rows: InvoiceRow[]; desc: string;
  status: ProformaStatus; convertedInvoiceId?: string;
  createdBy?: string;
};

/** وضعیت اعتبار پیش‌فاکتور بر اساس تقویم شمسی */
export function proformaExpired(p: Proforma): boolean {
  if (p.status !== 'pending') return false;
  const today = todayStr();
  return p.validUntil < today;
}

/* ============================================================
   انبارگردانی — مغایرت شمارش با موجودی دفتر
   ============================================================ */

export type InvCountRow = { id: string; itemId: string; sysQty: number; countedQty: number; unitPrice: number };
export type InvCount = {
  id: string; no: number; date: string; title: string;
  rows: InvCountRow[]; sanadId?: string;
};

export function invCountTotals(rows: InvCountRow[]) {
  let shortage = 0, surplus = 0;
  for (const r of rows) {
    const diff = r.countedQty - r.sysQty;
    const val = Math.abs(diff) * r.unitPrice;
    if (diff < 0) shortage += val; else if (diff > 0) surplus += val;
  }
  return { shortage, surplus };
}

/** سند اصلاحیه انبارگردانی */
export function sanadRowsInvCount(ic: InvCount, codes: { inventory: string; adminExp: string }): RowDraft[] {
  const t = invCountTotals(ic.rows);
  const rows: RowDraft[] = [];
  if (t.surplus) rows.push({ accountId: codes.inventory, desc: `افزایش موجودی انبارگردانی ${ic.no}`, bed: t.surplus });
  if (t.surplus) rows.push({ accountId: codes.adminExp, desc: `اصلاح هزینه انبارگردانی ${ic.no}`, bes: t.surplus });
  if (t.shortage) rows.push({ accountId: codes.adminExp, desc: `کاهش موجودی انبارگردانی ${ic.no}`, bed: t.shortage });
  if (t.shortage) rows.push({ accountId: codes.inventory, desc: `کاهش موجودی انبارگردانی ${ic.no}`, bes: t.shortage });
  return rows;
}

/* ============================================================
   سامانه مودیان — صورتحساب الکترونیکی
   ============================================================ */

export type MoadianKind = 'first' | 'second' | 'third'; // نوع اول: فروش به مصرف‌کننده بی‌حد و حصر (حقیقی)، دوم: بنگاه به بنگاه، سوم: بنگاه به مصرف‌کننده
export type MoadianSubject = 'main' | 'edit' | 'cancel' | 'return'; // اصلی / اصلاحی / ابطالی / برگشت از فروش
export type MoadianStatus = 'draft' | 'sent' | 'pending' | 'accepted' | 'rejected' | 'canceled';

export type MoadianDoc = {
  id: string; no: number; invoiceId: string;
  kind: MoadianKind; subject: MoadianSubject; linkedDocId?: string;
  date: string; status: MoadianStatus;
  taxNo?: string;      // شماره مالیاتی (پیش‌نویس در این نسخه)
  sentAt?: string; buyerRespAt?: string;
  note?: string;
  /** موج ۱ — رفع T-R46-2: وضعیت/واکنشِ ثبت‌شده در شبیه‌ساز، از واقعی تمیز داده می‌شود */
  simulated?: boolean;
};

const MOADIAN_KIND_LABEL: Record<MoadianKind, string> = {
  first: 'نوع اول — مصرف‌کننده بی‌حد و حصر (شخص حقیقی)',
  second: 'نوع دوم — بنگاه به بنگاه (شخص حقوقی)',
  third: 'نوع سوم — بنگاه به مصرف‌کننده',
};
export const MOADIAN_LABELS = {
  kind: MOADIAN_KIND_LABEL,
  subject: { main: 'اصلی', edit: 'اصلاحی', cancel: 'ابطالی', return: 'برگشت از فروش' } as Record<MoadianSubject, string>,
  status: { draft: 'پیش‌نویس', sent: 'ارسال‌شده', pending: 'در انتظار واکنش خریدار', accepted: 'تأیید خریدار', rejected: 'رد خریدار', canceled: 'ابطال‌شده' } as Record<MoadianStatus, string>,
};

/** شماره مالیاتی پیش‌نویس — الگوی ۷.۹ ماده ۹۶: شناسه یکتا + سال + سریال
 *  در اتصال واقعی به سامانه مودیان، شماره نهایی از سرور اخذ می‌شود. */
export function draftTaxNo(nationalId: string, jy: number, serial: number): string {
  const nid = (nationalId || '0000000000').padStart(11, '0');
  const year = String(jy);
  const ser = String(serial).padStart(4, '0');
  return `${nid}${year}${ser}00`;
}

/** خروجی JSON صورتحساب الکترونیکی (زیرمجموعه اسکیمای سامانه مودیان)
 *  موج ۱ — رفع بحرانی T-R46-1 (DEC-11):
 *  - tins (شناسه ملی فروشنده) از مشخصات شرکت پر می‌شود نه خریدار — پیش‌تر هر دو فیلد
 *    از partner.nationalId پر می‌شد و فایل برای سامانه واقعی معتبر نبود
 *  - ins مطابق موضوع سند: اصلی=۱، اصلاحی=۲، ابطالی=۳، برگشت از فروش=۴ (پیش‌تر برگشت=۳ ابطالی می‌شد)
 *  - کلیدها با ساختار مستند الگو هم‌نام شده‌اند (bid/bidtype)؛ خروجی دارای برچسب شبیه‌ساز */
export function moadianJson(doc: MoadianDoc, inv: Invoice, partner: Partner | undefined, totals: ReturnType<typeof invoiceTotals>, seller: CompanyInfo, items?: Item[]) {
  const insOf: Record<MoadianSubject, number> = { main: 1, edit: 2, cancel: 3, return: 4 };
  return {
    serial: doc.taxNo || '',
    ind: inv.date,                 // تاریخ صدور شمسی
    ins: insOf[doc.subject],       // نوع سند: اصلی/اصلاحی/ابطالی/برگشت از فروش
    tins: seller.nationalId || '', // شناسه ملی فروشنده = شرکت
    bid: partner?.nationalId || '',// شناسه ملی خریدار
    bidtype: doc.kind === 'second' ? 2 : 1,
    inno: String(inv.no),
    tprdis: totals.gross,          // مبلغ کل قبل از تخفیف
    tdis: totals.discount,         // جمع تخفیف
    tadis: totals.net,             // مبلغ کل پس از تخفیف
    tvam: totals.vat,              // جمع مالیات و عوارض
    tbill: totals.total,           // مبلغ کل صورتحساب
    sbc: '',
    simulated: true,               // خروجی در حالت شبیه‌ساز است (اتصال واقعی DEC-31 نیازمند توکن)
    items: inv.rows.map(r => {
      const c = rowCalc(r);
      return {
        sstid: items?.find(i => i.id === r.itemId)?.itemTaxId || '', // شناسه مالیاتی کالا
        am: r.qty,
        mu: r.vatable ? 'مشمول' : 'معاف',
        fee: r.price,
        prdis: c.gross,
        dis: r.discount,
        adis: c.net,
        vra: r.vatRate,
        vam: c.vat,
        tot: c.total,
      };
    }),
  };
}

/* ============================================================
   یادآوری — مهلت‌های قانونی و چک‌ها
   ============================================================ */

export type Reminder = { id: string; title: string; date: string; note: string; source: 'auto' | 'custom'; done: boolean; refModule?: string };

/** مهلت اظهارنامه ارزش افزوده: تا ۱۵ روز پس از پایان فصل */
export function vatDeadline(jy: number, jm: number): { label: string; date: string } {
  // فصلها: فروردین-خرداد، تیر-شهریور، مهر-آذر، دی-اسفند
  const q = Math.ceil(jm / 3); // فصل جاری
  const endMonth = q * 3;
  const next = { jy, jm: endMonth + 1 };
  if (next.jm > 12) { next.jm = 1; next.jy += 1; }
  const days = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29]; // طول ماه‌های شمسی
  const dl = fmtJ(next.jy, next.jm, 15);
  return { label: `مهلت اظهارنامه ارزش افزوده فصل ${faNum(q)} (${MONTHS[endMonth - 1]})`, date: dl };
}

/** لیست یادآوری خودکار از داده‌های فعلی */
export function autoReminders(data: {
  checks: CheckDoc[]; proformas: Proforma[]; payrolls: PayrollRun[]; moadian?: MoadianDoc[];
}, t: JDate): Reminder[] {
  const out: Reminder[] = [];
  const today = fmtJ(t.jy, t.jm, t.jd);
  const addDays = (d: string, n: number) => {
    const p = parseJ(d); if (!p) return d;
    const g = jToG(p.jy, p.jm, p.jd); g.setDate(g.getDate() + n);
    return fmtJDate(gToJ(g));
  };
  for (const c of data.checks) {
    if (c.status !== 'flow') continue;
    const late = c.dueDate < today;
    const soon = c.dueDate >= today && c.dueDate <= addDays(today, 10);
    if (late || soon) out.push({
      id: 'chk-' + c.id, date: c.dueDate,
      title: `${late ? 'سررسید گذشته — چک' : 'سررسید نزدیک — چک'} شماره ${c.checkNo} (${c.kind === 'incoming' ? 'دریافتی' : 'پرداختی'})`,
      note: `مبلغ: ${faNum(c.amount)} ریال — بانک ${c.bank}`,
      source: 'auto', done: false, refModule: 'checks',
    });
  }
  for (const p of data.proformas) {
    if (p.status !== 'pending') continue;
    const expired = p.validUntil < today;
    const soon = p.validUntil >= today && p.validUntil <= addDays(today, 7);
    if (expired || soon) out.push({
      id: 'prof-' + p.id, date: p.validUntil,
      title: `${expired ? 'اعتبار گذشته — پیش‌فاکتور' : 'انقضای نزدیک — پیش‌فاکتور'} شماره ${p.no}`,
      note: 'در صورت تمایل مشتری، آن را به فاکتور فروش تبدیل کنید',
      source: 'auto', done: false, refModule: 'invoice',
    });
  }
  const { label, date } = vatDeadline(t.jy, t.jm);
  out.push({ id: 'vat-' + t.jy + '-' + t.jm, title: label, date, note: 'ارسال اظهارنامه و پرداخت مالیات ارزش افزوده از طریق سامانه efarakesh', source: 'auto', done: false, refModule: 'reports' });
  out.push({ id: 'sal-' + t.jy + '-' + t.jm, title: 'مهلت پرداخت مالیات حقوق ماه قبل', date: fmtJ(t.jy, t.jm, monthLength(t.jy, t.jm)), note: 'مالیات حقوق تا پایان ماه بعد (ماده ۸۶ ق.م.م)', source: 'auto', done: false, refModule: 'payroll' });
  out.push({ id: 'ins-' + t.jy + '-' + t.jm, title: 'مهلت ارسال لیست بیمه و پرداخت حق بیمه ماه قبل', date: fmtJ(t.jy, t.jm, monthLength(t.jy, t.jm)), note: 'سامانه Tamin.ir — تا پایان ماه بعد', source: 'auto', done: false, refModule: 'payroll' });
  /* موج ۵ (رفع T-R27-1/T-R31-1): یادآور اظهارنامه عملکرد «همیشه» هست — نه فقط تیر؛
     تا پایان تیر سال جاری برای سال قبل، و پس از آن با برچسب جریمه برای سال بعد */
  {
    const opY = (t.jm <= 4) ? t.jy - 1 : t.jy;
    const dl = fmtJ(t.jy, 4, 31);
    const late = t.jm > 4 || (t.jm === 4 && t.jd > 31);
    out.push({
      id: 'dz-' + opY, date: dl,
      title: (late ? 'جریمه ۳۰/۴۰٪ در جریان — اظهارنامه عملکرد سال ' : 'مهلت اظهارنامه عملکرد سال ') + faNum(opY),
      note: 'طبق ماده ۱۱۰ ق.م.م — سه ماه پس از پایان سال مالی؛ جریمه عدم تسلیم طبق ماده ۱۹۲ (۴۰٪ حقوقی / ۳۰٪ حقیقی — غیرقابل بخشودگی)',
      source: 'auto', done: false, refModule: 'tax',
    });
  }
  /* موج ۵ (رفع T-R31-2): پیگیری کارپوشه مودیان — صورتحساب ارسال‌شده بدون واکنش خریدار */
  for (const d of (data.moadian || [])) {
    if (d.status === 'sent' || d.status === 'pending') {
      out.push({
        id: 'mdn-' + d.id, date: todayStr(),
        title: 'کارپوشه مودیان: صورتحساب شماره ' + faNum(d.no) + ' منتظر واکنش/تأیید خریدار',
        note: 'مهلت واکنش خریدار ۳۰ روز است (سامانه مودیان) — وضعیت را در ماژول مودیان پیگیری کنید',
        source: 'auto', done: false, refModule: 'moadian',
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* ============================================================
   فاز ۳ — نسخه ۲.۱: عمق حسابداری (مدل مرجع)
   - حسابداری ۸ سطحی واقعی: تفصیلی دوگانه = دو بعد شناور مستقل
     (docs/04 §FloatAccount، docs/07 §تفصیلی دوگانه) — یکی از
     گروه‌ها می‌تواند «مرکز هزینه» باشد
   - قفل اسناد خودکار (LOCK_SANADS بسته ۴ — docs/15 §8)
   - تأییدکنندگان خروجی (FORM_VERIFIERS بسته ۴ — docs/15 §8)
   - نقش‌ها و پرمیشن‌ها (ROLES بسته ۲ + مدل ۱۱۳۵ پرمیشن — docs/15 §5,9)
   - حسابداری معکوس فاکتور فروش (بهای تمام‌شده فروش‌رفته — docs/28)
   ============================================================ */

/* ---------------- تفصیلی دوگانه (حسابداری ۸ سطحی) ---------------- */

export type FloatGroup = { id: string; title: string; isCostCenter: boolean };
export type FloatAccount = { id: string; groupId: string; code: string; title: string };

/* ---------------- تأییدکنندگان خروجی ---------------- */

export type VerifierForm = 'sanad' | 'invoiceSell' | 'invoiceBuy' | 'proformaSell' | 'proformaBuy' | 'treasury' | 'payroll' | 'invCount' | 'report';

export const VERIFIER_FORMS: Record<VerifierForm, string> = {
  sanad: 'سند حسابداری',
  invoiceSell: 'فاکتور فروش',
  invoiceBuy: 'فاکتور خرید',
  proformaSell: 'پیش‌فاکتور فروش',
  proformaBuy: 'پیش‌فاکتور خرید',
  treasury: 'دریافت/پرداخت',
  payroll: 'لیست حقوق',
  invCount: 'انبارگردانی',
  report: 'گزارش‌ها',
};

export type Verifier = { id: string; form: VerifierForm; name: string; position: string };

/** تأییدکنندگان یک فرم به ترتیب ثبت */
export function verifiersOf(verifiers: Verifier[], form: VerifierForm): Verifier[] {
  return verifiers.filter(v => v.form === form);
}

/* ---------------- نقش‌ها و پرمیشن‌ها ---------------- */

export type PermAction = 'get' | 'create' | 'update' | 'delete' | 'define' | 'lock' | 'verify' | 'convert' | 'unlock';

export type Role = { id: string; title: string; perms: string[] };
export type User = { id: string; username: string; fullName: string; roleId: string; active: boolean;
  /** موج ۱ (DEC-01): هش رمز قفل برنامه — فرمت pbkdf2$iters$salt$hash؛ رشته خالی = باید در قفل اول رمز بسازد */
  passwordHash?: string };
export type CompanyInfo = {
  title: string; nationalId: string; economicCode: string;
  address: string; phone: string; moadianSellerId: string;
  /* موج ۵ پلن ۰۲ — بند ۹ */
  postalCode?: string;      // کدپستی فروشنده
  taxMemoryId?: string;     // شناسه یکتای حافظه مالیاتی (۶ کاراکتر)
  /* ممیزی v7.5.0 فاز ۳ (GAP-02): لوگوی رسمی شرکت — data-URL تصویر (PNG/JPEG/WebP)
     در سربرگ چاپ فاکتور/سند استفاده می‌شود؛ با persist/پشتیبان/بازیابی و Restart پایدار است */
  logo?: string;
};

/* ============================================================
   ممیزی v7.5.0 — فاز ۳ (GAP-01): مدیریت سال مالی
   فرم ثبت سال‌های مالی (عنوان/شروع/پایان شمسی/وضعیت باز یا بسته/سال فعال)
   + گارد مرکزی ثبت سند در سال مالی باز (بند ۴.۱ فرمان)
   ============================================================ */
export type FiscalYear = {
  id: string;
  title: string;
  start: string; // 1405/01/01 (شمسی)
  end: string;   // 1405/12/29 یا 30 (شمسی — تاریخ پایان واقعی سال)
  status: 'open' | 'closed';
  closedAt?: string;
};

/** اعتبارسنجی سال مالی جدید/ویرایش‌شده در برابر فهرست موجود — خالص:
 *  شروع<پایان معتبر + بدون هم‌پوشانی غیرمجاز با سال‌های دیگر (بند ۴.۱ فرمان) */
export function validateFiscalYearsForCreate(
  list: FiscalYear[],
  start: string,
  end: string,
  excludeId?: string,
): { ok: boolean; error?: string } {
  if (!start || !end) return { ok: false, error: 'تاریخ شروع و پایان سال مالی الزامی است' };
  if (cmpDate(start, end) > 0) return { ok: false, error: 'تاریخ شروع باید قبل از تاریخ پایان باشد' };
  for (const fy of list) {
    if (fy.id === excludeId) continue;
    /* هم‌پوشانی بازه [start,end] با [fy.start,fy.end] */
    if (cmpDate(start, fy.end) <= 0 && cmpDate(fy.start, end) <= 0) {
      return { ok: false, error: `هم‌پوشانی با سال مالی «${fy.title}» (${fy.start} تا ${fy.end}) مجاز نیست` };
    }
  }
  return { ok: true };
}

/** سال مالیِ بازِ شامل تاریخ — اگر هیچ سال مالی تعریف نشده باشد کنترل بی‌اثر است (سازگاری داده‌های قدیمی) */
export function openFiscalYearOfDate(fys: FiscalYear[] | undefined, dateStr: string): FiscalYear | null {
  if (!fys || !fys.length) return null; /* بدون تعریف سال مالی → هیچ گاردی فعال نیست */
  for (const fy of fys) {
    if (fy.status !== 'open') continue;
    if (cmpDate(dateStr, fy.start) >= 0 && cmpDate(dateStr, fy.end) <= 0) return fy;
  }
  return null;
}

/** شمارش اسناد هر سال مالی برای گزارش پنل (اسناد/فاکتورها/گردش انبار در بازه) */
export function fiscalDocCounts(
  data: { sanads: Sanad[]; invoices: Invoice[]; wareMoves: WareMove[] },
  fy: FiscalYear,
): { sanads: number; invoices: number; moves: number } {
  const inRange = (d: string) => cmpDate(d, fy.start) >= 0 && cmpDate(d, fy.end) <= 0;
  return {
    sanads: data.sanads.filter(s => inRange(s.date)).length,
    invoices: data.invoices.filter(i => inRange(i.date)).length,
    moves: data.wareMoves.filter(m => inRange(m.date)).length,
  };
}

/* ممیزی v7.5.0 — فاز ۳ (GAP-02): اعتبارسنجی لوگو — خالص (فرمت/سقف حجم)؛
   ابعاد در UI با Image کنترل می‌شود (سقف ۲۰۰۰px هر ضلع) */
export const LOGO_MAX_BYTES = 400 * 1024;
export function validateCompanyLogo(dataUrl: string, maxBytes = LOGO_MAX_BYTES): { ok: boolean; error?: string } {
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return { ok: false, error: 'فرمت لوگو مجاز نیست — فقط PNG/JPEG/WebP به‌صورت data-URL' };
  const bytes = Math.floor((m[2].length * 3) / 4);
  if (bytes > maxBytes) return { ok: false, error: `حجم لوگو بیش از سقف مجاز است (${Math.floor(maxBytes / 1024)}KB)` };
  return { ok: true };
}

/** موتور hasPerm — مطابق مدل مرجع پرمیشن (docs/15 §9):
 *  codename = action.model  یا  actionOwn.model  یا  action.* (همه‌چیز) یا *.*
 *  قوانین مدل مرجع:
 *  ۱) codename بدون Own → همیشه پاس
 *  ۲) actionOwn هم در چک hasPerm(action, model) بدون رکورد پاس می‌شود؛
 *     محدودیت فقط وقتی رکورد پاس داده شود اعمال می‌گردد (محدود به createdBy خود کاربر) */
export function hasPerm(perms: string[], action: PermAction, model: string, userId?: string, item?: { createdBy?: string }): boolean {
  for (const cn of perms || []) {
    const dot = cn.indexOf('.');
    if (dot < 0) continue;
    const a = cn.slice(0, dot), m = cn.slice(dot + 1);
    if (m !== model && m !== '*') continue;
    if (a === '*') return true; // مثلا *.* — همه اقدامات روی همه مدل‌ها
    if (a === action) return true; // پرمیشن کامل
    if (a === action + 'Own') { // نسخه Own — طبق نکته ۲ مدل مرجع
      if (!item) return true;
      if (!userId || item.createdBy === userId) return true;
    }
  }
  return false;
}

/** نقش پیش‌فرض مدیریتی — همه‌چیز */
export const ADMIN_PERMS = ['*.*'];

/* ---------------- حسابداری معکوس (COGS) فاکتور فروش ---------------- */

/** سند بهای تمام‌شده فروش‌رفته — سیستم انبار دائمی (perpetual inventory):
 *  بدهکار «بهای تمام شده کالای فروش رفته و خدمات ارائه شده» / بستانکار «موجودی کالا»
 *  مبنا: بهای خرید کالا (میانگین در نسخه‌های بعد) */
export function sanadRowsCogs(inv: Invoice, items: Item[], codes: { cogs: string; inventory: string }, costOf?: (itemId: string) => number): RowDraft[] {
  const itemById = new Map(items.map(i => [i.id, i]));
  let cost = 0;
  for (const r of inv.rows) {
    const c = costOf ? costOf(r.itemId) : (itemById.get(r.itemId)?.buyPrice || 0);
    cost += c * r.qty;
  }
  if (!cost) return [];
  return [
    { accountId: codes.cogs, desc: `بهای تمام‌شده کالای فروش‌رفته فاکتور ${inv.no}`, bed: cost },
    { accountId: codes.inventory, desc: `کاهش موجودی کالا فاکتور ${inv.no}`, bes: cost },
  ];
}

/** شماره مالیاتی خروجی رسمی — ماده ۹۶ الگوی ۷.۹ (پیش‌نویس تا اتصال واقعی) */
export function invoiceTaxNo(company: CompanyInfo, inv: Invoice): string {
  const jy = parseJ(inv.date)?.jy ?? todayJ().jy;
  return draftTaxNo(company.nationalId, jy, inv.no);
}

/* ============================================================
   فاز ۴ — نسخه ۳.۰: انبار و پیشرفته
   - انبارهای متعدد + رسید/حواله مصرفی/انتقال انبار (docs/19)
   - میانگین موزون بهای تمام‌شده (FIRST_IN_FIRST_OUT_PRICING جایگزین)
   - ثبات ارزی: نرخ ارز لحظه سند + معادل ریالی
   ============================================================ */

/* ---------------- انبارها ---------------- */

export type Warehouse = { id: string; code: string; title: string; keeper: string };
export type WareMoveKind = 'in' | 'out' | 'consume' | 'transfer' | 'waste' | 'carriage' | 'convert';
export type WareMove = {
  id: string; no: number; date: string; kind: WareMoveKind;
  warehouseId: string; toWarehouseId?: string;
  itemId: string; qty: number; unitPrice: number;
  desc: string; sanadId?: string; createdBy?: string;
  /** ارجاع دستور تولید مبدأ (موج ۹) */
  productionId?: string;
  /* ---- قانون یکپارچگی — ماده ۴ (قاعده مبدأ) ---- */
  /** فاکتور مبدأ (حواله از فاکتور ساخته شده) — موجودی از فاکتور شمرده می‌شود */
  fromInvoiceId?: string;
  /** فاکتور متناظر ساخته‌شده از این رسید (رسید مبدأ است) — موجودی از حواله شمرده می‌شود */
  linkedInvoiceId?: string;
  /** تبدیل کالا به کالا (بند قانون یکپارچگی — ماده ۱): خروج itemId و ورود toItemId با toQty */
  toItemId?: string;
  toQty?: number;
  toUnitPrice?: number; // بهای واحد کالای مقصد در تبدیل
};

/** دستور تولید (موج ۹ — بند ۲۲): حواله مواد + رسید محصول با بهای محاسبه‌شده از ریسیپی + سند خودکار پیش‌نویس */
export type ProductionDoc = {
  id: string; no: number; date: string;
  productItemId: string; qty: number;
  overheadPct: number;        // سربار واقعی این دستور (درصد از بهای مواد) — قابل ویرایش در فرم (نظر کارشناسان)
  unitCost: number;           // بهای تمام‌شده هر واحد در لحظه تولید
  desc: string; sanadId?: string;
  materialMoveIds?: string[]; // حواله‌های مصرف مواد
  productMoveId?: string;     // رسید انبار محصول
  /** موج ۷ پلن ۰۲ — انبار مبدأ مصرف مواد و انبار مقصد رسید محصول (یکپارچگی + دریل دوسویه) */
  srcWarehouseId?: string;
  dstWarehouseId?: string;
  createdBy?: string;
  /** موج ۴ (DEC-20 — T-R25-01): مرکز هزینه دستور تولید — روی سطرهای سند خودکار می‌نشیند */
  costCenterId?: string;
};

/** موجودی دفتری هر کالا در همه انبارها: خرید (+) فروش (−) رسید (+) مصرف (−) */
export function bookStock(data: { invoices: Invoice[]; wareMoves: WareMove[] }, itemId: string): number {
  let q = 0;
  for (const inv of data.invoices) {
    /* قانون یکپارچگی ماده ۴: فاکتور مبدأ شمرده می‌شود؛ فاکتور ساخته‌شده از رسید، نمایشی است (حواله شمرده می‌شود) */
    if (inv.fromMoveId) continue;
    if (inv.kind === 'buy') for (const r of inv.rows) if (r.itemId === itemId) q += r.qty;
    if (inv.kind === 'sell') for (const r of inv.rows) if (r.itemId === itemId) q -= r.qty;
    if (inv.kind === 'buyReturn') for (const r of inv.rows) if (r.itemId === itemId) q -= r.qty;   // برگشت به فروشنده
    if (inv.kind === 'sellReturn') for (const r of inv.rows) if (r.itemId === itemId) q += r.qty;  // برگشت از مشتری
  }
  for (const m of data.wareMoves) {
    /* حواله ساخته‌شده از فاکتور، نمایشی است (فاکتور مبدأ شمرده می‌شود) */
    if (m.fromInvoiceId && (m.kind === 'in' || m.kind === 'out')) continue;
    if (m.itemId === itemId) {
      if (m.kind === 'in') q += m.qty;
      if (m.kind === 'out' || m.kind === 'consume' || m.kind === 'waste' || m.kind === 'carriage') q -= m.qty;
      if (m.kind === 'transfer') { q += 0; } // انتقال، موجودی کل را عوض نمی‌کند
      if (m.kind === 'convert') q -= m.qty;  // تبدیل: خروج کالای مبدأ
    }
    /* تبدیل کالا: ورود کالای مقصد با ضریب */
    if (m.kind === 'convert' && m.toItemId === itemId) q += (m.toQty || 0);
  }
  return q;
}

/** موجودی کالا در یک انبار مشخص: فاکتورها به انبار اول (مرکزی) می‌روند + جابجایی‌ها */
export function warehouseStock(data: { warehouses: Warehouse[]; invoices: Invoice[]; wareMoves: WareMove[] }, whId: string, itemId: string): number {
  const mainWh = data.warehouses[0];
  let q = 0;
  /* موج ۱ — رفع T-R38-5: تعلق فاکتور به «انبار تعلق» (انبار گروه کالا هنگام ثبت در destWarehouseId)
     و در نبود آن انبار مرکزی — پیش‌تر فاکتورها همیشه به مرکزی تعلق داشتند و انبار گروه صفر می‌ماند */
  const isMain = whId === mainWh?.id;
  for (const inv of data.invoices) {
    if (inv.fromMoveId) continue; // قانون یکپارچگی ماده ۴
    const home = inv.destWarehouseId || mainWh?.id;
    if (whId !== home) continue;
    if (inv.kind === 'buy') for (const r of inv.rows) if (r.itemId === itemId) q += r.qty;
    if (inv.kind === 'sell') for (const r of inv.rows) if (r.itemId === itemId) q -= r.qty;
    if (inv.kind === 'buyReturn') for (const r of inv.rows) if (r.itemId === itemId) q -= r.qty;
    if (inv.kind === 'sellReturn') for (const r of inv.rows) if (r.itemId === itemId) q += r.qty;
  }
  for (const m of data.wareMoves) {
    if (m.fromInvoiceId && (m.kind === 'in' || m.kind === 'out')) continue;
    if (m.itemId === itemId) {
      if (m.kind === 'in' && m.warehouseId === whId) q += m.qty;
      if ((m.kind === 'out' || m.kind === 'consume' || m.kind === 'waste' || m.kind === 'carriage') && m.warehouseId === whId) q -= m.qty;
      /* موج ۱ — رفع بحرانی T-R38-1 (DEC-05): شرط سوم Legacy «خروج از مرکزی» حذف شد —
         با شرط اول هم‌پوشانی داشت و وقتی مبدأِ انتقال خودِ مرکزی بود، موجودی مرکزی
         دو برابر مقدار انتقال کم می‌شد (اثبات اجرایی ممیزی: رسید ۱۰ + انتقال ۳ → مرکزی ۴ به‌جای ۷) */
      if (m.kind === 'transfer') {
        if (m.warehouseId === whId) q -= m.qty;
        if (m.toWarehouseId === whId) q += m.qty;
      }
      if (m.kind === 'convert' && m.warehouseId === whId) q -= m.qty;
    }
    if (m.kind === 'convert' && m.toItemId === itemId && m.warehouseId === whId) q += (m.toQty || 0);
  }
  return q;
}

/** میانگین موزون بهای تمام‌شده — مبنا: خریدها و رسیدهای انبار (Σqty×price ÷ Σqty) */
export function weightedAvgCost(data: { invoices: Invoice[]; wareMoves: WareMove[] }, itemId: string, fallback = 0): number {
  let qty = 0, val = 0;
  for (const inv of data.invoices) {
    if (inv.kind !== 'buy') continue;
    /* موج ۱ — رفع T-R38-2 (DEC-07): فاکتور نمایشیِ رسید مبدأ رد می‌شود — قاعده مبدأ ماده ۴؛
       بدون این فیلتر، وزن خریدِ زوج «رسید مبدأ + فاکتور نمایشی» دوبار شمرده می‌شد
       (اثبات اجرایی ممیزی: ۱۳۳ به‌جای ۱۵۰) */
    if (inv.fromMoveId) continue;
    for (const r of inv.rows) {
      if (r.itemId !== itemId) continue;
      qty += r.qty; val += r.qty * r.price;
    }
  }
  for (const m of data.wareMoves) {
    if (m.itemId !== itemId || m.kind !== 'in') continue;
    if (m.fromInvoiceId) continue; // رسید نمایشی فاکتور — بهای خرید از فاکتور مبدأ شمرده می‌شود
    qty += m.qty; val += m.qty * m.unitPrice;
  }
  return qty > 0 ? Math.round(val / qty) : fallback;
}

/** ممیزی v7.1.0 (C-02) — نسخه یک‌پاسِ میانگین موزون برای همه کالاها:
 *  همان نتیجه دقیق weightedAvgCost برای هر کالا، اما با یک عبور روی فاکتورها/رسیدها
 *  (O(n+m) به‌جای O(کالا × (n+m))) — برای جدول‌های بزرگ Items/Warehouses/Production.
 *  اثبات هم‌ارزی در تست financial-v71 (روی همان داده خروجی دو تابع یکی است). */
export function weightedAvgCostAll(data: { invoices: Invoice[]; wareMoves: WareMove[] }): Map<string, number> {
  const qty = new Map<string, number>();
  const val = new Map<string, number>();
  const bump = (id: string, q: number, v: number) => {
    qty.set(id, (qty.get(id) || 0) + q);
    val.set(id, (val.get(id) || 0) + v);
  };
  for (const inv of data.invoices) {
    if (inv.kind !== 'buy') continue;
    if (inv.fromMoveId) continue; // فاکتور نمایشی رسید مبدأ — قاعده ماده ۴
    for (const r of inv.rows) bump(r.itemId, r.qty, r.qty * r.price);
  }
  for (const m of data.wareMoves) {
    if (m.kind !== 'in' || !m.itemId) continue;
    if (m.fromInvoiceId) continue; // رسید نمایشی فاکتور
    bump(m.itemId, m.qty, m.qty * (m.unitPrice || 0));
  }
  const out = new Map<string, number>();
  for (const [id, q] of qty) out.set(id, q > 0 ? Math.round((val.get(id) || 0) / q) : 0);
  return out;
}

/** ممیزی v7.1.0 (C-02) — یک‌پاس موجودی کتابی همه کالاها (هم‌ارز دقیق bookStock) */
export function bookStockAll(data: { invoices: Invoice[]; wareMoves: WareMove[] }): Map<string, number> {
  const m = new Map<string, number>();
  const bump = (id: string, q: number) => { if (id) m.set(id, (m.get(id) || 0) + q); };
  for (const inv of data.invoices) {
    if (inv.fromMoveId) continue;
    for (const r of inv.rows) {
      if (inv.kind === 'buy') bump(r.itemId, r.qty);
      else if (inv.kind === 'sell') bump(r.itemId, -r.qty);
      else if (inv.kind === 'buyReturn') bump(r.itemId, -r.qty);
      else if (inv.kind === 'sellReturn') bump(r.itemId, r.qty);
    }
  }
  for (const mv of data.wareMoves) {
    if (mv.fromInvoiceId && (mv.kind === 'in' || mv.kind === 'out')) continue;
    if (mv.itemId) {
      if (mv.kind === 'in') bump(mv.itemId, mv.qty);
      else if (mv.kind === 'out' || mv.kind === 'consume' || mv.kind === 'waste' || mv.kind === 'carriage') bump(mv.itemId, -mv.qty);
      else if (mv.kind === 'convert') bump(mv.itemId, -mv.qty);
    }
    if (mv.kind === 'convert' && mv.toItemId) bump(mv.toItemId, mv.toQty || 0);
  }
  return m;
}

/** ممیزی v7.1.0 (C-02) — یک‌پاس موجودی یک انبار مشخص برای همه کالاها (هم‌ارز دقیق warehouseStock) */
export function warehouseStockAll(data: { warehouses: Warehouse[]; invoices: Invoice[]; wareMoves: WareMove[] }, whId: string): Map<string, number> {
  const mainWh = data.warehouses[0];
  const m = new Map<string, number>();
  const bump = (id: string, q: number) => { if (id) m.set(id, (m.get(id) || 0) + q); };
  for (const inv of data.invoices) {
    if (inv.fromMoveId) continue;
    const home = inv.destWarehouseId || mainWh?.id;
    if (whId !== home) continue;
    for (const r of inv.rows) {
      if (inv.kind === 'buy') bump(r.itemId, r.qty);
      else if (inv.kind === 'sell') bump(r.itemId, -r.qty);
      else if (inv.kind === 'buyReturn') bump(r.itemId, -r.qty);
      else if (inv.kind === 'sellReturn') bump(r.itemId, r.qty);
    }
  }
  for (const mv of data.wareMoves) {
    if (mv.fromInvoiceId && (mv.kind === 'in' || mv.kind === 'out')) continue;
    if (mv.itemId) {
      if (mv.kind === 'in' && mv.warehouseId === whId) bump(mv.itemId, mv.qty);
      if ((mv.kind === 'out' || mv.kind === 'consume' || mv.kind === 'waste' || mv.kind === 'carriage') && mv.warehouseId === whId) bump(mv.itemId, -mv.qty);
      if (mv.kind === 'transfer') {
        if (mv.warehouseId === whId) bump(mv.itemId, -mv.qty);
        if (mv.toWarehouseId === whId) bump(mv.itemId, mv.qty);
      }
      if (mv.kind === 'convert' && mv.warehouseId === whId) bump(mv.itemId, -mv.qty);
    }
    if (mv.kind === 'convert' && mv.toItemId && mv.warehouseId === whId) bump(mv.toItemId, mv.toQty || 0);
  }
  return m;
}
export function sanadRowsWareMove(m: WareMove, acc: AccMap, counterAccId: string): RowDraft[] {
  /* موج ۶ — انتقال بین انبارها: سند انتظامی ۸۱۰۴/۸۱۰۵ (بدون اثر بر سود و زیان — قانون یکپارچگی ماده ۱) */
  if (m.kind === 'transfer') {
    return [
      { accountId: acc.transIn, desc: `انتقال به انبار مقصد — حواله ${m.no}`, bed: m.qty * m.unitPrice },
      { accountId: acc.transOut, desc: `انتقال از انبار مبدأ — حواله ${m.no}`, bes: m.qty * m.unitPrice },
    ];
  }
  /* موج ۶ — تبدیل کالا به کالا: بدهکار موجودی مقصد / بستانکار موجودی مبدأ + اختلاف به ۵۲۰۶ */
  if (m.kind === 'convert') {
    const outVal = m.qty * m.unitPrice;
    const inVal = (m.toQty || 0) * (m.toUnitPrice || 0);
    const diff = inVal - outVal; // مثبت = بهای ورود بیشتر → بستانکار اختلاف؛ منفی = هزینه اختلاف
    const rows: RowDraft[] = [
      { accountId: acc.inventory, desc: `ورود کالای تبدیل‌شده — حواله تبدیل ${m.no}`, bed: inVal },
      { accountId: acc.inventory, desc: `خروج کالای مبدأ — حواله تبدیل ${m.no}`, bes: outVal },
    ];
    /* باگ کشف‌شده در تست واقعی موج ۶: جهت اختلاف معکوس بود و سند متوازن نمی‌شد */
    if (diff > 0) rows.push({ accountId: acc.convertDiff, desc: `اختلاف بهای تبدیل کالا — حواله ${m.no}`, bes: diff });
    if (diff < 0) rows.push({ accountId: acc.convertDiff, desc: `اختلاف بهای تبدیل کالا — حواله ${m.no}`, bed: -diff });
    return rows;
  }
  if (m.kind === 'in') {
    return [
      { accountId: acc.inventory, desc: `رسید انبار شماره ${m.no}`, bed: m.qty * m.unitPrice },
      { accountId: counterAccId, desc: m.desc || `طرف حساب رسید انبار ${m.no}`, bes: m.qty * m.unitPrice },
    ];
  }
  /* موج ۷ پلن ۰۲ — حواله خروج مستقل (بدون فاکتور فروش متناظر):
     خروج غیرفروشی با حساب طرف‌حساب (مثل مصرف)؛ حواله‌ای که از فاکتور فروش ساخته شده
     یا فاکتور فروش متناظر دارد، سند فاکتور را دارد و وارد این شاخه نمی‌شود (ماده ۴) */
  if (m.kind === 'out') {
    return [
      { accountId: counterAccId || acc.adminExp, desc: `حواله خروج شماره ${m.no}`, bed: m.qty * m.unitPrice },
      { accountId: acc.inventory, desc: `کاهش موجودی حواله خروج ${m.no}`, bes: m.qty * m.unitPrice },
    ];
  }
  if (m.kind === 'consume') {
    return [
      { accountId: counterAccId || acc.adminExp, desc: `حواله مصرفی شماره ${m.no}`, bed: m.qty * m.unitPrice },
      { accountId: acc.inventory, desc: `کاهش موجودی حواله مصرفی ${m.no}`, bes: m.qty * m.unitPrice },
    ];
  }
  /* موج ۹ — بند ۲۲ (نظر کارشناسان): حواله ضایعات غیرعادی → حساب جدا ۵۲۰۴؛ حواله حمل → ۵۲۰۵ */
  if (m.kind === 'waste') {
    return [
      { accountId: acc.wasteExp, desc: `حواله ضایعات شماره ${m.no}`, bed: m.qty * m.unitPrice },
      { accountId: acc.inventory, desc: `کاهش موجودی حواله ضایعات ${m.no}`, bes: m.qty * m.unitPrice },
    ];
  }
  if (m.kind === 'carriage') {
    return [
      { accountId: acc.carriageExp, desc: `حواله حمل و نقل شماره ${m.no}`, bed: m.qty * m.unitPrice },
      { accountId: acc.inventory, desc: `کاهش موجودی حواله حمل ${m.no}`, bes: m.qty * m.unitPrice },
    ];
  }
  return []; // انتقال بین انبارها سند حسابداری ندارد (فقط جابجایی انباری — مطابق رویه مرجع)
}

/* ---------------- موج ۷ پلن ۰۲ — بازرسی کامل یکپارچگی (ماده ۷ و ۸ قانون) ----------------
   برای هر ردیف جدول ماده ۱ بررسی می‌کند: ثبت متناظر ساخته شده، سند مالی در جای درست هست،
   ارجاع دوسویه سالم است و هیچ دوبارشماری/ارجاع شکسته‌ای وجود ندارد.
   هر خروجی این تابع = «خرابی یکپارچگی» به تعریف ماده ۸ و انتشار نسخه را مسدود می‌کند. */
export type IntegrationIssue = {
  severity: 'block' | 'warn';
  scope: string;    // دامنه: فاکتور / انبار / تولید
  docLabel: string; // شناسه رکورد برای نمایش
  message: string;  // شرح خرابی به فارسی
};

const WM_AUDIT_LABEL: Record<WareMoveKind, string> = {
  in: 'رسید انبار', out: 'حواله خروج', consume: 'حواله مصرفی',
  transfer: 'انتقال انبار', waste: 'حواله ضایعات', carriage: 'حواله حمل', convert: 'تبدیل کالا',
};

export function integrationAudit(data: {
  invoices: Invoice[]; wareMoves: WareMove[]; sanads: Sanad[]; productions: ProductionDoc[];
}): IntegrationIssue[] {
  const issues: IntegrationIssue[] = [];
  const sanadIds = new Set(data.sanads.map(s => s.id));
  const invById = new Map(data.invoices.map(i => [i.id, i]));
  const moveById = new Map(data.wareMoves.map(m => [m.id, m]));
  const prodById = new Map(data.productions.map(p => [p.id, p]));
  const invLabel = (inv: Invoice) =>
    `فاکتور ${inv.no} (${inv.kind === 'sell' ? 'فروش' : inv.kind === 'buy' ? 'خرید' : inv.kind === 'sellReturn' ? 'برگشت از فروش' : 'برگشت از خرید'})`;
  const moveLabel = (m: WareMove) => `${WM_AUDIT_LABEL[m.kind]} شماره ${m.no}`;

  /* ---- فاکتورها: سند مالی + حواله‌های متناظر ماده ۱ ---- */
  for (const inv of data.invoices) {
    if (!inv.sanadId || !sanadIds.has(inv.sanadId)) {
      issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'سند مالی فاکتور یافت نشد یا ارجاع شکسته است (ماده ۸)' });
    }
    if (inv.fromMoveId) {
      /* فاکتورِ ساخته‌شده از حواله مبدأ — نمایشی؛ حواله متناظر جداگانه ندارد */
      const m = moveById.get(inv.fromMoveId);
      if (!m) issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'حواله/رسید مبدأ یافت نشد (ارجاع شکسته — ماده ۸)' });
      else if (m.linkedInvoiceId !== inv.id) issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'ارجاع دوسویه با مبدأ ناهمسان است' });
      continue;
    }
    const linked = (inv.wareMoveIds || []).map(id => moveById.get(id)).filter(Boolean) as WareMove[];
    if (!linked.length) {
      issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'حواله/رسید متناظر انبار ساخته نشده است (ماده ۱)' });
    }
    for (const m of linked) {
      if (m.fromInvoiceId !== inv.id) issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'ارجاع حواله به فاکتور مبدأ ناهمسان است' });
      if (m.sanadId !== inv.sanadId) issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'حواله به سند فاکتور مبدأ ارجاع نمی‌گیرد — خطر دوبار صدور سند (ماده ۴)' });
    }
  }

  /* ---- حواله‌ها: مبدأ سالم + سند درست ---- */
  for (const m of data.wareMoves) {
    if (m.sanadId && !sanadIds.has(m.sanadId)) {
      issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'سند ارجاع‌شده حواله یافت نشد (ارجاع شکسته — ماده ۸)' });
    }
    if (m.fromInvoiceId && m.linkedInvoiceId) {
      issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'هم‌زمان «ناشی از فاکتور» و «دارای فاکتور متناظر» است — دوبارشماری (ماده ۸)' });
    }
    if (m.fromInvoiceId && !invById.get(m.fromInvoiceId)) {
      issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'فاکتور مبدأ یافت نشد (ارجاع شکسته — ماده ۸)' });
    }
    if (m.linkedInvoiceId) {
      const inv = invById.get(m.linkedInvoiceId);
      if (!inv) issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'فاکتور متناظر یافت نشد (ارجاع شکسته — ماده ۸)' });
      else if (inv.fromMoveId !== m.id) issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'فاکتور متناظر به این حواله ارجاع نمی‌گیرد (ارجاع دوسویه ناقص)' });
    } else if (m.productionId) {
      const p = prodById.get(m.productionId);
      if (!p) issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'دستور تولید مبدأ یافت نشد (ارجاع شکسته — ماده ۸)' });
      else if (!p.sanadId || !sanadIds.has(p.sanadId)) issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'سند مالی دستور تولید یافت نشد (ماده ۱)' });
    } else {
      /* حواله مستقل: باید سند مالی خودش را داشته باشد (ماده ۱) — انتقال هم سند انتظامی ۸۱۰۴/۸۱۰۵ دارد */
      if (!m.sanadId || !sanadIds.has(m.sanadId)) {
        issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: m.kind === 'transfer' ? 'انتقال بین انبارها بدون سند انتظامی ۸۱۰۴/۸۱۰۵ (ماده ۱)' : 'حواله مستقل بدون سند مالی خود (ماده ۱)' });
      }
    }
  }

  /* ---- تولید: سند + حواله مواد + رسید محصول با ارجاع دوسویه ---- */
  for (const p of data.productions) {
    if (!p.sanadId || !sanadIds.has(p.sanadId)) {
      issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'سند مالی دستور تولید یافت نشد (ماده ۱)' });
    }
    const mats = (p.materialMoveIds || []).map(id => moveById.get(id)).filter(Boolean) as WareMove[];
    if (!mats.length) {
      issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'حواله مصرف مواد ساخته نشده است (ماده ۱)' });
    }
    for (const m of mats) {
      if (m.productionId !== p.id) issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'حواله ماده به دستور تولید ارجاع ندارد' });
    }
    if (!p.productMoveId || !moveById.get(p.productMoveId)) {
      issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'رسید محصول در انبار مقصد ساخته نشده است (ماده ۱)' });
    }
  }

  /* ---- اسناد خودکار با sourceRef: مبدأ باید زنده باشد (ماده ۴ — حذف مبدأ = حذف سند) ---- */
  const prodIds = new Set(data.productions.map(p => p.id));
  for (const s of data.sanads) {
    if (!s.auto || !s.sourceRef) continue;
    if (s.sourceRef.module === 'production' && !prodIds.has(s.sourceRef.docId)) {
      issues.push({ severity: 'block', scope: 'سند', docLabel: `سند ${s.no}`, message: 'سند خودکار تولید، مبدأ زنده ندارد (ماده ۴)' });
    }
  }
  return issues;
}

/* ---------------- موج ۸ پلن ۰۲ — سند تجمیعی روزانه لحظه‌ای ----------------
   خواسته کارفرما: در پایان هر روز فقط یک سند تجمیعی برای هر نوع (خرید/فروش/برگشتی‌ها/
   انبار/خزانه/چک/تنخواه/تولید)؛ ثبت لحظه‌ای (محاسبه زنده از مبدأها)، شرح هر سطر با
   شماره اسناد مبدأ، دریل دومرحله‌ای (سطر ← لیست مبدأها ← پنجره خود مبدأ) و تائید روز.
   مبنای تجمیع = تاریخ «سند مالی» هر مبدأ (طبق ماده ۵ قانون — بازتاب لحظه‌ای، بدون همگام‌سازی) */
export type ConsolKind = 'buy' | 'sell' | 'sellReturn' | 'buyReturn' | 'warehouse' | 'treasury' | 'checks' | 'petty' | 'production';

export const CONSOL_KIND_LABEL: Record<ConsolKind, string> = {
  buy: 'خرید', sell: 'فروش', sellReturn: 'برگشت از فروش', buyReturn: 'برگشت از خرید',
  warehouse: 'انبار (رسید/حواله مستقل)', treasury: 'خزانه‌داری', checks: 'چک‌ها', petty: 'تنخواه', production: 'تولید',
};

export type ConsolOrigin = {
  module: string;     // ماژول باز کردن (دریل مرحله ۲)
  docId: string;
  no: number;         // شماره سند مبدأ (فاکتور/حواله/...)
  label: string;      // شرح کامل برای نمایش
  sanadId?: string;   // سند مالی خود مبدأ
  amount: number;     // جمع بدهکار سند مبدأ (مبنای نمایش)
};

export type ConsolRow = {
  accountId: string;
  code: string; title: string;
  bed: number; bes: number;
  origins: ConsolOrigin[];  // مبدأهای این سطر (دریل مرحله ۱)
};

export type ConsolGroup = {
  kind: ConsolKind;
  label: string;
  origins: ConsolOrigin[];
  rows: ConsolRow[];
  bedTotal: number; besTotal: number;
  balanced: boolean;
};

/** امضای گروه تجمیعی برای تشخیص تغییر مبدأها پس از تائید روز */
export function consolOriginSig(origins: ConsolOrigin[]): string {
  return origins.map(o => `${o.docId}:${o.amount}`).sort().join('|');
}

export function dailyConsolidation(data: {
  invoices: Invoice[]; wareMoves: WareMove[]; treasuries: TreasuryDoc[]; checks: CheckDoc[];
  petty: PettyDoc[]; productions: ProductionDoc[]; sanads: Sanad[]; accounts: Account[];
}, date: string): ConsolGroup[] {
  const sanadById = new Map(data.sanads.map(s => [s.id, s]));
  const accById = new Map(data.accounts.map(a => [a.id, a]));
  const invKindLabel: Record<Invoice['kind'], string> = { sell: 'فاکتور فروش', buy: 'فاکتور خرید', sellReturn: 'برگشت از فروش', buyReturn: 'برگشت از خرید' };
  const wmLabel: Record<WareMoveKind, string> = { in: 'رسید انبار', out: 'حواله خروج', consume: 'حواله مصرفی', transfer: 'انتقال انبار', waste: 'حواله ضایعات', carriage: 'حواله حمل', convert: 'تبدیل کالا' };

  /* جمع‌بندی سطرهای سندهای یک گروه به تفکیک حساب با نگه‌داشتن مبدأها */
  const build = (kind: ConsolKind, origins: ConsolOrigin[]): ConsolGroup => {
    const byAcc = new Map<string, ConsolRow>();
    for (const o of origins) {
      const s = o.sanadId ? sanadById.get(o.sanadId) : undefined;
      if (!s) continue;
      for (const r of s.rows) {
        const acc = accById.get(r.accountId);
        const row = byAcc.get(r.accountId) || {
          accountId: r.accountId, code: acc?.code || '—', title: acc?.title || '—',
          bed: 0, bes: 0, origins: [],
        };
        row.bed += r.bed; row.bes += r.bes;
        if (!row.origins.some(x => x.docId === o.docId)) row.origins.push(o);
        byAcc.set(r.accountId, row);
      }
    }
    const rows = [...byAcc.values()].sort((a, b) => a.code.localeCompare(b.code, 'en'));
    const bedTotal = rows.reduce((t, r) => t + r.bed, 0);
    const besTotal = rows.reduce((t, r) => t + r.bes, 0);
    return { kind, label: CONSOL_KIND_LABEL[kind], origins, rows, bedTotal, besTotal, balanced: bedTotal === besTotal };
  };

  /* مبدأهای هر نوع: رکوردهایی که سند مالی خودکارشان در این تاریخ است (ثبت لحظه‌ای — ماده ۵) */
  const invOrigins = (kinds: Invoice['kind'][]): ConsolOrigin[] =>
    data.invoices.filter(i => kinds.includes(i.kind) && i.sanadId && sanadById.get(i.sanadId)?.date === date)
      .map(i => ({ module: 'invoice', docId: i.id, no: i.no, label: `${invKindLabel[i.kind]} شماره ${i.no}`, sanadId: i.sanadId, amount: sanadById.get(i.sanadId!)!.rows.reduce((t, r) => t + r.bed, 0) }));

  const groups: ConsolGroup[] = [];
  const gBuy = build('buy', invOrigins(['buy']));
  if (gBuy.origins.length) groups.push(gBuy);
  const gSell = build('sell', invOrigins(['sell']));
  if (gSell.origins.length) groups.push(gSell);
  const gSR = build('sellReturn', invOrigins(['sellReturn']));
  if (gSR.origins.length) groups.push(gSR);
  const gBR = build('buyReturn', invOrigins(['buyReturn']));
  if (gBR.origins.length) groups.push(gBR);

  /* انبار: فقط حواله‌های مستقل (حواله نمایشی فاکتور و حواله‌های تولید سند مشترک دارند و در گروه خودشان تجمیع می‌شوند — ضد دوبارشماری ماده ۴) */
  const wmOrigins: ConsolOrigin[] = data.wareMoves
    .filter(m => !m.fromInvoiceId && !m.linkedInvoiceId && !m.productionId && m.sanadId && sanadById.get(m.sanadId)?.date === date)
    .map(m => ({ module: 'warehouses', docId: m.id, no: m.no, label: `${wmLabel[m.kind]} شماره ${m.no}`, sanadId: m.sanadId, amount: sanadById.get(m.sanadId!)!.rows.reduce((t, r) => t + r.bed, 0) }));
  const gWh = build('warehouse', wmOrigins);
  if (gWh.origins.length) groups.push(gWh);

  const trOrigins: ConsolOrigin[] = data.treasuries
    .filter(t => t.sanadId && sanadById.get(t.sanadId)?.date === date)
    .map(t => ({ module: 'treasury', docId: t.id, no: t.no, label: `${t.type === 'receive' ? 'دریافت' : 'پرداخت'} شماره ${t.no}`, sanadId: t.sanadId, amount: t.amount }));
  const gTr = build('treasury', trOrigins);
  if (gTr.origins.length) groups.push(gTr);

  const chOrigins: ConsolOrigin[] = data.checks
    .filter(c => c.sanadId && sanadById.get(c.sanadId)?.date === date)
    .map(c => ({ module: 'checks', docId: c.id, no: c.no, label: `چک ${c.kind === 'incoming' ? 'دریافتی' : 'پرداختی'} شماره ${c.checkNo}`, sanadId: c.sanadId, amount: c.amount }));
  const gCh = build('checks', chOrigins);
  if (gCh.origins.length) groups.push(gCh);

  const ptOrigins: ConsolOrigin[] = data.petty
    .filter(p => p.sanadId && sanadById.get(p.sanadId)?.date === date)
    .map(p => ({ module: 'petty', docId: p.id, no: p.no, label: `تنخواه شماره ${p.no}`, sanadId: p.sanadId, amount: p.amount }));
  const gPt = build('petty', ptOrigins);
  if (gPt.origins.length) groups.push(gPt);

  const prOrigins: ConsolOrigin[] = data.productions
    .filter(p => p.sanadId && sanadById.get(p.sanadId)?.date === date)
    .map(p => ({ module: 'production', docId: p.id, no: p.no, label: `دستور تولید شماره ${p.no}`, sanadId: p.sanadId, amount: sanadById.get(p.sanadId!)!.rows.reduce((t, r) => t + r.bed, 0) }));
  const gPr = build('production', prOrigins);
  if (gPr.origins.length) groups.push(gPr);

  return groups;
}

/* ---------------- تولید و ریسیپی (موج ۹ — بند ۲۲ بخش دوم) ----------------
   سند دستور تولید: بدهکار موجودی محصول (بهای محاسبه‌شده) / بستانکار موجودی هر ماده
   (به بهای میانگین × (۱+ضایعات)) + بستانکار سربار تولید جذب‌شده (۵۱۰۳).
   مأخذ: EXPERT-PANEL-22.md — سند خودکار پیش‌نویس (موجودی 1201 ← مواد/سربار) */
export function sanadRowsProduction(
  p: ProductionDoc, acc: AccMap,
  materialRows: { itemId: string; qty: number; unitCost: number; desc: string }[],
): RowDraft[] {
  const total = p.qty * p.unitCost;
  const materialTotal = materialRows.reduce((s, m) => s + m.qty * m.unitCost, 0);
  const overhead = Math.round(materialTotal * p.overheadPct / 100);
  /* موج ۴ (DEC-20 — T-R25-01): مرکز هزینه (شناور) روی همه سطرهای سند تولید */
  const cc = p.costCenterId ? { float1Id: p.costCenterId } : {};
  const rows: RowDraft[] = [
    { accountId: acc.inventory, desc: `رسید محصول دستور تولید شماره ${p.no} (${p.qty} واحد)`, bed: total, ...cc },
  ];
  for (const m of materialRows) {
    rows.push({ accountId: acc.inventory, desc: m.desc, bes: Math.round(m.qty * m.unitCost), ...cc });
  }
  if (overhead > 0) rows.push({ accountId: acc.ovhAbsorbed, desc: `سربار تولید دستور شماره ${p.no} (${p.overheadPct}٪ از بهای مواد)`, bes: overhead, ...cc });
  return rows;
}

/* ============================================================
   موج ۴ (v6.4.0) — DEC-18..21: audit trail، COGS برگشتی، POS تسویه، صورت‌های مالی
   ============================================================ */

/** DEC-18 (رفع بحرانی T-R21-01 + K12: T-R36-1/2): ورودی دفتر رخدادها — کی/چه‌زمانی/چه کرد */
export type AuditAction = 'create' | 'edit' | 'delete' | 'status';
export type AuditEntry = {
  id: string; at: string; userId: string;
  action: AuditAction; entity: string; entityId: string; detail?: string;
};

/** الحاق خالص به دفتر رخدادها — سقف ۲۰۰۰ رکورد اخیر (گارد حجم — T-R50-3) */
export function logAudit(log: AuditEntry[] | undefined, e: Omit<AuditEntry, 'id' | 'at'>, at?: string): AuditEntry[] {
  const out = [...(log || []), { ...e, id: uid(), at: at || new Date().toISOString() }];
  return out.length > 2000 ? out.slice(out.length - 2000) : out;
}

/** DEC-19 (رفع T-R24-02): معکوس COGS برای برگشت از فروش در انبار دائمی —
 *  بدهکار موجودی / بستانکار بهای فروش‌رفته به بهای میانگین لحظه برگشت؛ هر ردیف جفت متوازن */
export function sanadRowsCogsReturn(inv: Invoice, items: Item[], codes: { cogs: string; inventory: string }, costOf?: (itemId: string) => number): RowDraft[] {
  const byId = new Map(items.map(i => [i.id, i]));
  const rows: RowDraft[] = [];
  for (const r of inv.rows) {
    const it = byId.get(r.itemId);
    const cost = costOf ? costOf(r.itemId) : (it?.buyPrice || 0);
    if (cost > 0 && r.qty > 0) {
      rows.push({ accountId: codes.inventory, desc: `برگشت کالا به انبار — ${it?.title || ''}`, bed: Math.round(cost * r.qty) });
      rows.push({ accountId: codes.cogs, desc: `کسر بهاء برگشت از فروش — ${it?.title || ''}`, bes: Math.round(cost * r.qty) });
    }
  }
  return rows;
}

/** DEC-19 (رفع T-R25-03/T-R36-3): تسویه دوره کارت‌خوان — حساب واسط POS (۸۱۰۶) به بانک پس از کسر کارمزد (۵۲۰۷) */
export function sanadRowsPosSettle(p: { amount: number; fee: number; posAcc: string; bankAcc: string; feeAcc: string; from?: string; to?: string }): RowDraft[] {
  const fee = Math.max(0, Math.round(p.fee));
  const net = Math.max(0, p.amount - fee);
  return [
    { accountId: p.bankAcc, desc: `واریز تسویه POS${p.from ? ` از ${p.from}` : ''}${p.to ? ` تا ${p.to}` : ''}`, bed: net },
    { accountId: p.feeAcc, desc: 'کارمزد کارت‌خوان (POS)', bed: fee },
    { accountId: p.posAcc, desc: 'تسویه حساب واسط کارت‌خوان', bes: p.amount },
  ];
}

export type FinRow = { code: string; title: string; amount: number };
export type BalanceSheet = {
  assets: FinRow[]; liabilities: FinRow[]; equity: FinRow[];
  netIncome: number; totalAssets: number; totalLiabEquity: number; balanced: boolean;
};

/** والد نمایشی برای تجمیع: تا سطح معین (۳) بالا می‌رود */
function finParent(byId: Map<string, Account>, a: Account | undefined): Account | undefined {
  let cur = a;
  while (cur && cur.level > 3) cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  return cur;
}

/** DEC-21 (رفع T-R26-01 بخش ترازنامه + T-R26-04): ترازنامه مستقل از کدینگ انتخابی —
 *  ملاک ساختاری `group` حساب است نه کد؛ سود دوره (درآمد−هزینه تا تاریخ) در حقوق صاحبان سرمایه */
export function balanceSheet(sanads: Sanad[], accounts: Account[], untilDate?: string): BalanceSheet {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const bal = new Map<string, number>(); // parentId(سطح ۳) → مانده بدهکارانه
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    if (untilDate && cmpDate(s.date, untilDate) > 0) continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a || a.group === 'memo') continue; // انتظامی یادداشت است نه صورت مالی
      const p = finParent(byId, a);
      if (!p) continue;
      bal.set(p.id, (bal.get(p.id) || 0) + r.bed - r.bes);
    }
  }
  const assets: FinRow[] = [], liabilities: FinRow[] = [], equity: FinRow[] = [];
  let net = 0;
  for (const [accId, b] of bal) {
    const a = byId.get(accId)!;
    if (a.group === 'asset') { if (b !== 0) assets.push({ code: a.code, title: a.title, amount: b }); }
    else if (a.group === 'liability') { if (b !== 0) liabilities.push({ code: a.code, title: a.title, amount: -b }); }
    else if (a.group === 'equity') { if (b !== 0) equity.push({ code: a.code, title: a.title, amount: -b }); }
    else if (a.group === 'income') net += -b;   // مانده بستانکار درآمد = +سود
    else if (a.group === 'expense') net -= b;   // مانده بدهکار هزینه = −سود (رفع باگ کشف‌شده با تست موج ۴)
  }
  const tot = (l: FinRow[]) => l.reduce((t, r) => t + r.amount, 0);
  const totalAssets = tot(assets);
  const totalLiabEquity = tot(liabilities) + tot(equity) + net;
  equity.push({ code: '—', title: `سود (زیان) دوره مالی تا ${untilDate || 'امروز'}`, amount: net });
  return { assets, liabilities, equity, netIncome: net, totalAssets, totalLiabEquity, balanced: Math.abs(totalAssets - totalLiabEquity) < 2 };
}

export type IncomeStatement = { revenues: FinRow[]; expenses: FinRow[]; totalRevenues: number; totalExpenses: number; net: number };

/** DEC-21 (رفع T-R26-04): صورت سود و زیان دوره‌ای مستقل از کدینگ — سطرها به والد معین تجمیع می‌شوند */
export function incomeStatement(sanads: Sanad[], accounts: Account[], fromDate?: string, toDate?: string): IncomeStatement {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const bal = new Map<string, number>();
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    if (fromDate && cmpDate(s.date, fromDate) < 0) continue;
    if (toDate && cmpDate(s.date, toDate) > 0) continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a || (a.group !== 'income' && a.group !== 'expense')) continue;
      const p = finParent(byId, a);
      if (!p) continue;
      bal.set(p.id, (bal.get(p.id) || 0) + r.bed - r.bes);
    }
  }
  const revenues: FinRow[] = [], expenses: FinRow[] = [];
  for (const [accId, b] of bal) {
    const a = byId.get(accId)!;
    if (a.group === 'income' && -b !== 0) revenues.push({ code: a.code, title: a.title, amount: -b });
    if (a.group === 'expense' && b !== 0) expenses.push({ code: a.code, title: a.title, amount: b });
  }
  const tot = (l: FinRow[]) => l.reduce((t, r) => t + r.amount, 0);
  return { revenues, expenses, totalRevenues: tot(revenues), totalExpenses: tot(expenses), net: tot(revenues) - tot(expenses) };
}

/** DEC-20 (رفع T-R24-05): گزارش انحراف جذب سربار — جذب‌شده (۵۱۰۳) در برابر واقعی (۵۲۰۱..۵۲۰۳ و ۵۲۰۴/۵۲۰۵) */
export function overheadVariance(sanads: Sanad[], accounts: Account[]): { absorbed: number; actual: number; variance: number } {
  const byId = new Map(accounts.map(a => [a.id, a]));
  let absorbed = 0, actual = 0;
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a) continue;
      const code = (a.code || '').slice(0, 4);
      if (code === '5103') absorbed += r.bes - r.bed;
      else if (a.group === 'expense' && ['5201', '5202', '5203', '5204', '5205'].includes(code)) actual += r.bed - r.bes;
    }
  }
  return { absorbed, actual, variance: absorbed - actual };
}

/* ---------------- ارز (ثبات ارزی) ---------------- */

export type CurrencyRate = { id: string; code: string; title: string; rate: number; date: string };

/** معادل ریالی مبلغ ارزی با نرخ لحظه سند */
export function toRial(amount: number, rate: number): number {
  return Math.round(amount * rate);
}

/* ---------------- پیامک واقعی ---------------- */

export type SmsProvider = 'kavenegar' | 'melipayamak' | 'sim';
export type SmsCfg = { provider: SmsProvider; apiKey: string; sender: string; origin: string };
export const SMS_PROVIDER_LABEL: Record<SmsProvider, string> = {
  kavenegar: 'کاوه‌نگار (REST v1)',
  melipayamak: 'ملی‌پیامک (REST)',
  sim: 'شبیه‌ساز داخلی',
};

/** ارسال واقعی با وب‌سرویس — در محیط مرورگر ممکن است CORS مسدود کند؛ خطا لاگ می‌شود */
export async function smsRealSend(cfg: SmsCfg, phone: string, text: string): Promise<{ ok: boolean; detail: string }> {
  try {
    if (cfg.provider === 'kavenegar') {
      const url = `https://api.kavenegar.com/v1/${encodeURIComponent(cfg.apiKey)}/sms/send.json?receptor=${encodeURIComponent(phone)}&message=${encodeURIComponent(text)}${cfg.sender ? `&sender=${encodeURIComponent(cfg.sender)}` : ''}`;
      const res = await fetch(url, { method: 'GET' });
      const j = await res.json().catch(() => null);
      return { ok: res.ok, detail: j ? JSON.stringify(j).slice(0, 200) : `HTTP ${res.status}` };
    }
    if (cfg.provider === 'melipayamak') {
      const res = await fetch(`https://rest.payamak-panel.com/api/SendSMS/SendSMS`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cfg.apiKey.split(':')[0] || '', password: cfg.apiKey.split(':')[1] || '', to: phone, from: cfg.sender, text }),
      });
      const j = await res.json().catch(() => null);
      return { ok: res.ok, detail: j ? JSON.stringify(j).slice(0, 200) : `HTTP ${res.status}` };
    }
    return { ok: true, detail: 'شبیه‌ساز داخلی' };
  } catch (e: any) {
    return { ok: false, detail: e?.message || 'خطای شبکه (احتمال CORS در مرورگر)' };
  }
}

/* ---------------- شبیه‌ساز ابری سامانه مودیان ---------------- */

/** پاسخ استعلام کارپوشه — موج ۱ (رفع T-R46-2، DEC-11):
 *  استعلام با Math.random وضعیت مالیاتی کاربر را «قطعی» می‌کرد — حذف شد.
 *  بدون شبکه واقعی (توکن سامانه مودیان — DEC-31)، پیام صریح برمی‌گردد و وضعیت تغییر نمی‌کند.
 *  تعیین دستی وضعیت واکنش خریدار در ماژول با برچسب «شبیه‌ساز» باقی است (آزمون گردش کار). */
export function moadianSimResponse(doc: MoadianDoc): { status: MoadianStatus; taxNoFinal?: string; note: string } {
  if (doc.status !== 'pending') return { status: doc.status, note: 'برای استعلام، صورتحساب باید ارسال‌شده باشد' };
  return {
    status: doc.status,
    note: 'استعلام واقعی نیازمند اتصال به سامانه مودیان است (توکن/گواهی — تصمیم DEC-31). در حالت شبیه‌ساز، وضعیت با دکمه «ثبت واکنش خریدار (شبیه‌ساز)» به‌صورت دستی و با برچسب شبیه‌سازی ثبت می‌شود.',
  };
}

/* ============================================================
   فاز ۵ — نسخه ۳.۱: بستن سال مالی (عملیات close.financialYear مدل مرجع)
   - حساب سود و زیان انباشته: کد 3102 (زیرمجموعه سرمایه)
   - بستن حساب‌های موقت: درآمد/هزینه → سود و زیان انباشته
   - سند افتتاحیه سال جدید: مانده حساب‌های ترازنامه پس از بستن
   ============================================================ */

/** سود (مثبت) یا زیان (منفی) تا پایان دوره از اسناد قطعی */
export function netProfit(sanads: Sanad[], accounts: Account[]): number {
  const byId = new Map(accounts.map(a => [a.id, a]));
  let income = 0, expense = 0;
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a) continue;
      if (a.group === 'income') income += r.bes - r.bed;
      if (a.group === 'expense') expense += r.bed - r.bes;
    }
  }
  return income - expense;
}

/** سند بستن حساب‌های موقت: بستن درآمدها (بدهکار) و هزینه‌ها (بستانکار) در برابر 3102 */
export function sanadRowsCloseYear(sanads: Sanad[], accounts: Account[], closeAccId: string, untilDate?: string): RowDraft[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const bal = new Map<string, number>();
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    /* موج ۴ (رفع T-R26-03): مرز دوره بستن — فقط درآمد/هزینه تا این تاریخ بسته می‌شود */
    if (untilDate && cmpDate(s.date, untilDate) > 0) continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a || (a.group !== 'income' && a.group !== 'expense')) continue;
      bal.set(r.accountId, (bal.get(r.accountId) || 0) + r.bed - r.bes);
    }
  }
  const rows: RowDraft[] = [];
  let net = 0;
  for (const [accId, b] of bal) {
    const a = byId.get(accId)!;
    if (a.group === 'income' && b < 0) rows.push({ accountId: accId, desc: `بستن حساب درآمد — ${a.title}`, bed: -b });
    if (a.group === 'expense' && b > 0) rows.push({ accountId: accId, desc: `بستن حساب هزینه — ${a.title}`, bes: b });
    net += -b; // مثبت = سود: سهم سود هر حساب = بستانکار − بدهکار = −(bed−bes)
  }
  if (!rows.length) return rows;
  if (net >= 0) rows.push({ accountId: closeAccId, desc: 'سود دوره مالی — انتقال به سود و زیان انباشته', bes: net });
  else rows.push({ accountId: closeAccId, desc: 'زیان دوره مالی — انتقال به سود و زیان انباشته', bed: -net });
  return rows;
}

/** سند افتتاحیه سال جدید: مانده حساب‌های ترازنامه (دارایی/بدهی/سرمایه — بدون حساب‌های موقت) */
export function sanadRowsOpening(sanads: Sanad[], accounts: Account[]): RowDraft[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const bal = new Map<string, number>();
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a || a.group === 'income' || a.group === 'expense') continue;
      bal.set(r.accountId, (bal.get(r.accountId) || 0) + r.bed - r.bes);
    }
  }
  const rows: RowDraft[] = [];
  for (const [accId, b] of bal) {
    const a = byId.get(accId)!;
    if (b > 0) rows.push({ accountId: accId, desc: `مانده بدهکار ${a.title}`, bed: b });
    else if (b < 0) rows.push({ accountId: accId, desc: `مانده بستانکار ${a.title}`, bes: -b });
  }
  return rows;
}

/* ============================================================
   مأموریت سال مالی v8.2.0 — زنجیرهٔ سخت‌گیرانهٔ پایان سال (پرامپت مالک ۲۰۲۶-۱۲-۲۱):
   ۱) بستن حساب‌های موقت → صدور سند سود و زیان سال قبل (sanadRowsCloseYear — موجود)
   ۲) بستن حساب‌های دائم → صدور سند اختتامیه سال قبل (sanadRowsClosingPermanent — جدید)
   ۳) صدور سند افتتاحیه سال جدید فقط بر اساس سند اختتامیه سال قبل
      (sanadRowsOpeningFromClosing — آینهٔ دقیق اختتامیه)
   ترتیب با fiscalWorkflowState کنترل می‌شود؛ هیچ گامی قابل پرش نیست.
   ============================================================ */

/** مرجع سندهای چرخهٔ پایان سال — کلید یافتن سندهای زنجیره در دفتر */
export const FY_REF_PL = 'بستن سال مالی';          // سند سود و زیان (بستن حساب‌های موقت) — مرجع تاریخی حفظ شد
export const FY_REF_CLOSING = 'اختتامیه سال مالی'; // سند اختتامیه (بستن حساب‌های دائم)
export const FY_REF_OPENING = 'افتتاحیه سال جدید'; // سند افتتاحیه — مرجع تاریخی حفظ شد

/** سند اختتامیه — بستن حساب‌های دائم (دارایی/بدهی/سرمایه): مانده هر حساب ترازنامه صفر و
 *  خالص آن در برابر حساب اختتامیه (سود و زیان انباشته 3102) تسویه می‌شود.
 *  حساب‌های موقت (درآمد/هزینه) و انتظامی (memo) بسته نمی‌شوند — موقت‌ها در سند سود و زیان بسته شده‌اند.
 *  سند متوازن است (گارد assertSanadBalanced در addSanadAuto نیز پشتیبان است)؛
 *  پس از ثبت، همهٔ حساب‌های دائم شامل خود 3102 صفر می‌شوند و دفتر سال قابل اختتام است. */
export function sanadRowsClosingPermanent(sanads: Sanad[], accounts: Account[], closeAccId: string, untilDate?: string): RowDraft[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const bal = new Map<string, number>();
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    /* مرز دوره بستن — هم‌راستا با sanadRowsCloseYear (رفع T-R26-03) */
    if (untilDate && cmpDate(s.date, untilDate) > 0) continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a) continue;
      if (a.group === 'income' || a.group === 'expense' || a.group === 'memo') continue; /* فقط حساب‌های دائم */
      if (r.accountId === closeAccId) continue; /* خود حساب اختتامیه به‌عنوان طرف بسته‌شده نمی‌آید */
      bal.set(r.accountId, (bal.get(r.accountId) || 0) + r.bed - r.bes);
    }
  }
  const rows: RowDraft[] = [];
  let netBed = 0, netBes = 0; /* جمع مانده‌های بدهکار/بستانکار حساب‌های دائم */
  for (const [accId, b] of bal) {
    const a = byId.get(accId)!;
    if (b > 0) { /* مانده بدهکار → بستانکار می‌شود؛ طرف: حساب اختتامیه (بدهکار) */
      rows.push({ accountId: accId, desc: `بستن حساب دائم (مانده بدهکار) — ${a.title}`, bes: b });
      netBed += b;
    } else if (b < 0) { /* مانده بستانکار → بدهکار می‌شود؛ طرف: حساب اختتامیه (بستانکار) */
      rows.push({ accountId: accId, desc: `بستن حساب دائم (مانده بستانکار) — ${a.title}`, bed: -b });
      netBes += -b;
    }
  }
  if (!rows.length) return rows;
  /* ردیف خالص طرف اختتامیه — صفرکردن ماندهٔ حساب اختتامیه (سود/زیان انتقال‌یافته از سند سود و زیان) */
  if (netBed > netBes) rows.push({ accountId: closeAccId, desc: 'اختتامیه — بدهکار خالص در برابر حساب‌های دائم', bed: netBed - netBes });
  else if (netBes > netBed) rows.push({ accountId: closeAccId, desc: 'اختتامیه — بستانکار خالص در برابر حساب‌های دائم', bes: netBes - netBed });
  return rows;
}

/** سند افتتاحیه سال جدید بر اساس سند اختتامیه سال قبل — آینهٔ دقیق ردیف‌های اختتامیه
 *  (جابجایی بدهکار/بستانکار) — مطابق پرامپت مالک: افتتاحیه فقط از اختتامیهٔ سال قبل تولید می‌شود.
 *  شناسه‌های تفصیلی دوگانه (float1/float2) هر ردیف حفظ می‌شود. */
export function sanadRowsOpeningFromClosing(closing: Sanad): RowDraft[] {
  return (closing.rows || []).map(r => ({
    accountId: r.accountId,
    desc: `افتتاحیه — بازگشایی ${r.desc.replace(/^بستن حساب دائم\s*\(/, '(').replace(/^اختتامیه\s*—\s*/, '')}`,
    bed: r.bes, /* آینه: بستانکار اختتامیه → بدهکار افتتاحیه */
    bes: r.bed, /* آینه: بدهکار اختتامیه → بستانکار افتتاحیه */
    float1Id: r.float1Id,
    float2Id: r.float2Id,
  }));
}

/** سال مالی قبلِ سال داده‌شده — نزدیک‌ترین سالی که پایانش قبل از شروع سال جدید است؛ بدون آن زنجیره شروع نمی‌شود */
export function prevFiscalYearOf(fys: FiscalYear[], fy: FiscalYear): FiscalYear | null {
  const cands = (fys || []).filter(f => f.id !== fy.id && cmpDate(f.end, fy.start) < 0);
  if (!cands.length) return null;
  return cands.reduce((best, f) => (cmpDate(f.end, best.end) > 0 ? f : best));
}

/** سند قطعی/قفلِ یک مرجع مشخص در بازهٔ سال مالی (سند زنجیره باید قطعی/قفل باشد؛ پیش‌نویس شمرده نمی‌شود) */
export function finalVoucherOfRef(sanads: Sanad[], ref: string, fy: FiscalYear): Sanad | null {
  const hit = sanads.filter(s => s.ref === ref && (s.status === 'final' || s.status === 'locked')
    && cmpDate(s.date, fy.start) >= 0 && cmpDate(s.date, fy.end) <= 0);
  if (!hit.length) return null;
  return hit.reduce((best, s) => (cmpDate(s.date, best.date) >= 0 ? s : best));
}

/** سند پیش‌نویس یک مرجع در بازهٔ سال مالی — مانع ادامهٔ زنجیره تا قطعی/حذف */
export function draftVoucherOfRef(sanads: Sanad[], ref: string, fy: FiscalYear): Sanad | null {
  return sanads.find(s => s.ref === ref && s.status === 'draft'
    && cmpDate(s.date, fy.start) >= 0 && cmpDate(s.date, fy.end) <= 0) || null;
}

export type FiscalWorkflowState = {
  prevFy: FiscalYear | null;      /* سال مالی قبل — ثبت‌شدنش پیش‌نیاز زنجیره است */
  newFy: FiscalYear | null;       /* سال مالی جدید (که افتتاحیه برای آن صادر می‌شود) */
  plVoucher: Sanad | null;        /* سند سود و زیان سال قبل (بستن حساب‌های موقت) */
  closingVoucher: Sanad | null;   /* سند اختتامیه سال قبل (بستن حساب‌های دائم) */
  openingVoucher: Sanad | null;   /* سند افتتاحیه سال جدید */
  plDraft: Sanad | null;
  closingDraft: Sanad | null;
  canCloseTemp: boolean; canCloseTempReason?: string;
  canClosePermanent: boolean; canClosePermanentReason?: string;
  canPostOpening: boolean; canPostOpeningReason?: string;
};

/** وضعیت زنجیرهٔ پایان سال برای «سال مالی جدید» — قلب کنترل ترتیب گام‌ها:
 *  ثبت سال قبل ← بستن موقت‌ها + سند سود و زیان ← بستن دائم‌ها + سند اختتامیه ← افتتاحیه از اختتامیه */
export function fiscalWorkflowState(args: {
  sanads: Sanad[];
  fys: FiscalYear[];
  newFy: FiscalYear | null;
}): FiscalWorkflowState {
  const { sanads, fys, newFy } = args;
  const prevFy = newFy ? prevFiscalYearOf(fys, newFy) : null;
  const plVoucher = prevFy ? finalVoucherOfRef(sanads, FY_REF_PL, prevFy) : null;
  const closingVoucher = prevFy ? finalVoucherOfRef(sanads, FY_REF_CLOSING, prevFy) : null;
  const openingVoucher = newFy ? finalVoucherOfRef(sanads, FY_REF_OPENING, newFy) : null;
  const plDraft = prevFy ? draftVoucherOfRef(sanads, FY_REF_PL, prevFy) : null;
  const closingDraft = prevFy ? draftVoucherOfRef(sanads, FY_REF_CLOSING, prevFy) : null;

  /* گام ۲ — سند سود و زیان (بستن حساب‌های موقت): سال قبل باید ثبت و «باز» باشد (ثبت سند در سال بسته گارد دارد) */
  let canCloseTemp = false, canCloseTempReason: string | undefined;
  if (!prevFy) canCloseTempReason = 'سال مالی سال قبل در سیستم ثبت نشده است — زنجیرهٔ بستن از ثبت سال قبل شروع می‌شود';
  else if (prevFy.status !== 'open') canCloseTempReason = `سال مالی «${prevFy.title}» بسته است — بستن حساب‌ها باید پیش از بستن سال انجام شود`;
  else if (openingVoucher) canCloseTempReason = 'سند افتتاحیه سال جدید صادر شده — چرخهٔ این سال کامل است';
  else if (plVoucher) canCloseTempReason = 'سند سود و زیان قبلاً صادر شده — گام بعدی: سند اختتامیه';
  else if (plDraft) canCloseTempReason = 'سند پیش‌نویس بستن موجود است — ابتدا آن را قطعی یا حذف کنید';
  else canCloseTemp = true;

  /* گام ۳ — سند اختتامیه (بستن حساب‌های دائم): فقط پس از قطعی‌شدن سند سود و زیان */
  let canClosePermanent = false, canClosePermanentReason: string | undefined;
  if (!prevFy) canClosePermanentReason = 'سال مالی سال قبل در سیستم ثبت نشده است';
  else if (prevFy.status !== 'open') canClosePermanentReason = `سال مالی «${prevFy.title}» بسته است`;
  else if (openingVoucher) canClosePermanentReason = 'سند افتتاحیه سال جدید صادر شده — چرخهٔ این سال کامل است';
  else if (plDraft) canClosePermanentReason = 'ابتدا سند پیش‌نویس بستن حساب‌های موقت را قطعی/حذف کنید';
  else if (!plVoucher) canClosePermanentReason = 'ابتدا بستن حساب‌های موقت و صدور سند سود و زیان انجام شود';
  else if (closingVoucher) canClosePermanentReason = 'سند اختتامیه قبلاً صادر شده — گام بعدی: سند افتتاحیه سال جدید';
  else if (closingDraft) canClosePermanentReason = 'سند پیش‌نویس اختتامیه موجود است — ابتدا آن را قطعی یا حذف کنید';
  else canClosePermanent = true;

  /* گام ۴ — سند افتتاحیه: فقط پس از ثبت سال جدید + قطعی‌بودن هر دو سند سال قبل؛ از اختتامیه تولید می‌شود */
  let canPostOpening = false, canPostOpeningReason: string | undefined;
  if (!newFy) canPostOpeningReason = 'ابتدا سال مالی جدید را ثبت کنید';
  else if (!prevFy) canPostOpeningReason = 'سال مالی سال قبل در سیستم ثبت نشده است — صدور افتتاحیه ممکن نیست';
  else if (plDraft) canPostOpeningReason = 'ابتدا سند پیش‌نویس بستن حساب‌های موقت را قطعی/حذف کنید';
  else if (!plVoucher) canPostOpeningReason = 'بستن حساب‌های موقت و صدور سند سود و زیان سال قبل انجام نشده است';
  else if (closingDraft) canPostOpeningReason = 'ابتدا سند پیش‌نویس اختتامیه را قطعی/حذف کنید';
  else if (!closingVoucher) canPostOpeningReason = 'بستن حساب‌های دائم و صدور سند اختتامیه سال قبل انجام نشده است — افتتاحیه فقط بر اساس اختتامیه صادر می‌شود';
  else if (openingVoucher) canPostOpeningReason = 'سند افتتاحیه قبلاً صادر شده است';
  else canPostOpening = true;

  return { prevFy, newFy, plVoucher, closingVoucher, openingVoucher, plDraft, closingDraft, canCloseTemp, canCloseTempReason, canClosePermanent, canClosePermanentReason, canPostOpening, canPostOpeningReason };
}

/* ============================================================
   مأموریت سال مالی v8.2.0 — گزارش مقایسه‌ای بین سال‌های مالی
   (مالی و عملکردی — ماهانه/فصلی/نیم‌سالانه/سالانه/بازه دلخواه)
   ============================================================ */

export type CompareBasis = 'monthly' | 'quarterly' | 'half' | 'yearly' | 'custom';
export const COMPARE_BASIS_LABEL: Record<CompareBasis, string> = {
  monthly: 'ماهانه', quarterly: 'فصلی', half: 'نیم‌سالانه', yearly: 'سالانه', custom: 'بازه دلخواه',
};

export type ComparePeriod = { label: string; from: string; to: string };

/** انتقال تاریخ شمسی به سالی دیگر با حفظ ماه/روز — روز به طول ماه مقصد بریده می‌شود (اسفند ۲۹/۳۰).
 *  برای مقایسهٔ «بازه دلخواه» بین سال‌های مالی به‌صورت نسبی استفاده می‌شود. */
export function shiftJalaliYear(dateStr: string, dy: number): string {
  const p = parseJ(dateStr);
  if (!p || !dy) return dateStr;
  const jy = p.jy + dy;
  const jd = Math.min(p.jd, monthLength(jy, p.jm));
  return fmtJ(jy, p.jm, jd);
}

/** تفکیک دوره‌های مقایسه در بازهٔ شمسی [rangeStart, rangeEnd]:
 *  monthly=۱۲ ماه / quarterly=۴ فصل / half=۲ نیم‌سال / yearly=کل بازه / custom=بازه واحد.
 *  دوره‌ها روی تقویم کامل سال شمسیِ مبدأ ساخته و به بازهٔ داده بریده می‌شوند (clip) —
 *  طول ماه‌ها (از جمله اسفند ۲۹/۳۰) از monthLength می‌آید. */
export function comparePeriods(basis: CompareBasis, rangeStart: string, rangeEnd: string): ComparePeriod[] {
  if (basis === 'custom') return [{ label: 'بازه دلخواه', from: rangeStart, to: rangeEnd }];
  if (basis === 'yearly') return [{ label: 'کل دوره', from: rangeStart, to: rangeEnd }];
  const p = parseJ(rangeStart);
  if (!p) return [];
  const jy = p.jy;
  const clip = (f: string, t: string): ComparePeriod | null => {
    const from = cmpDate(f, rangeStart) > 0 ? f : rangeStart;
    const to = cmpDate(t, rangeEnd) < 0 ? t : rangeEnd;
    return cmpDate(from, to) <= 0 ? { label: '', from, to } : null;
  };
  const out: ComparePeriod[] = [];
  if (basis === 'monthly') {
    for (let jm = 1; jm <= 12; jm++) {
      const c = clip(fmtJ(jy, jm, 1), fmtJ(jy, jm, monthLength(jy, jm)));
      if (c) out.push({ ...c, label: MONTHS[jm - 1] });
    }
    return out;
  }
  const groups: { label: string; months: number[] }[] = basis === 'quarterly'
    ? [
      { label: 'بهار (۱-۳)', months: [1, 2, 3] },
      { label: 'تابستان (۴-۶)', months: [4, 5, 6] },
      { label: 'پاییز (۷-۹)', months: [7, 8, 9] },
      { label: 'زمستان (۱۰-۱۲)', months: [10, 11, 12] },
    ]
    : [
      { label: 'نیم‌سال اول (۱-۶)', months: [1, 2, 3, 4, 5, 6] },
      { label: 'نیم‌سال دوم (۷-۱۲)', months: [7, 8, 9, 10, 11, 12] },
    ];
  for (const g of groups) {
    const from = fmtJ(jy, g.months[0], 1);
    const to = fmtJ(jy, g.months[g.months.length - 1], monthLength(jy, g.months[g.months.length - 1]));
    const c = clip(from, to);
    if (c) out.push({ ...c, label: g.label });
  }
  return out;
}

export type CompareMetric =
  | 'sales' | 'purchases' | 'salesReturn' | 'buyReturn'
  | 'income' | 'expense' | 'netProfit'
  | 'treasuryIn' | 'treasuryOut'
  | 'sanadCount' | 'invoiceCount';

export const COMPARE_METRIC_LABEL: Record<CompareMetric, string> = {
  sales: 'فروش (خالص)', purchases: 'خرید (خالص)', salesReturn: 'برگشت از فروش', buyReturn: 'برگشت از خرید',
  income: 'درآمدها', expense: 'هزینه‌ها', netProfit: 'سود (زیان) خالص',
  treasuryIn: 'دریافت‌های خزانه', treasuryOut: 'پرداخت‌های خزانه',
  sanadCount: 'تعداد اسناد', invoiceCount: 'تعداد فاکتورها',
};

/** آیا سند «ماشین‌کاری بستن سال» است؟ اسناد زنجیرهٔ پایان سال در سنجه‌های عملیاتی
 *  (درآمد/هزینه/سود) وارد نمی‌شوند تا مانده‌های عملیاتی با بستن، صفر یا معکوس نشوند. */
function isFyMachineSanad(s: Sanad): boolean {
  return s.ref === FY_REF_PL || s.ref === FY_REF_CLOSING || s.ref === FY_REF_OPENING;
}

const inRange = (d: string, from: string, to: string) => cmpDate(d, from) >= 0 && cmpDate(d, to) <= 0;

/** مقدار یک سنجهٔ مقایسه در بازهٔ [from,to] — خالص و مستقل از UI (تست‌پذیر) */
export function comparisonMetricValue(
  metric: CompareMetric,
  data: { sanads: Sanad[]; invoices: Invoice[]; treasuries: TreasuryDoc[]; accounts: Account[] },
  from: string,
  to: string,
): number {
  const byId = new Map(data.accounts.map(a => [a.id, a]));
  switch (metric) {
    case 'sales':
      return data.invoices.filter(i => i.kind === 'sell' && inRange(i.date, from, to))
        .reduce((s, i) => s + invoiceTotals(i).net, 0);
    case 'purchases':
      return data.invoices.filter(i => i.kind === 'buy' && inRange(i.date, from, to))
        .reduce((s, i) => s + invoiceTotals(i).net, 0);
    case 'salesReturn':
      return data.invoices.filter(i => i.kind === 'sellReturn' && inRange(i.date, from, to))
        .reduce((s, i) => s + invoiceTotals(i).net, 0);
    case 'buyReturn':
      return data.invoices.filter(i => i.kind === 'buyReturn' && inRange(i.date, from, to))
        .reduce((s, i) => s + invoiceTotals(i).net, 0);
    case 'income':
    case 'expense':
    case 'netProfit': {
      let inc = 0, exp = 0;
      for (const s of data.sanads) {
        if (s.status !== 'final' && s.status !== 'locked') continue;
        if (isFyMachineSanad(s)) continue; /* اسناد بستن سال در سنجه‌های عملیاتی نیستند */
        if (!inRange(s.date, from, to)) continue;
        for (const r of s.rows) {
          const a = byId.get(r.accountId);
          if (!a) continue;
          if (a.group === 'income') inc += r.bes - r.bed;
          if (a.group === 'expense') exp += r.bed - r.bes;
        }
      }
      if (metric === 'income') return inc;
      if (metric === 'expense') return exp;
      return inc - exp;
    }
    case 'treasuryIn':
      return data.treasuries.filter(t => t.type === 'receive' && inRange(t.date, from, to))
        .reduce((s, t) => s + t.amount, 0);
    case 'treasuryOut':
      return data.treasuries.filter(t => t.type === 'pay' && inRange(t.date, from, to))
        .reduce((s, t) => s + t.amount, 0);
    case 'sanadCount':
      return data.sanads.filter(s => (s.status === 'final' || s.status === 'locked') && inRange(s.date, from, to) && !isFyMachineSanad(s)).length;
    case 'invoiceCount':
      return data.invoices.filter(i => inRange(i.date, from, to)).length;
  }
}

export type CompareSeries = { fyId: string; title: string; start: string; end: string; values: number[]; total: number };

/** ماتریس مقایسه: هر سنجه × هر سال مالی انتخابی × هر دوره.
 *  «شامل تمام سال‌های مالی» — UI همهٔ سال‌ها را می‌فرستد؛ دوره‌ها از تقویم سالِ شروعِ هر سال مالی
 *  جدا و به بازهٔ همان سال بریده می‌شوند؛ «بازه دلخواه» به‌صورت **نسبی** در هر سال اعمال می‌شود:
 *  بازهٔ انتخابی متعلق به سالِ خودش است و برای هر سال مالی به همان ماه/روز در سالِ آن سال جابجا می‌شود
 *  (مثلاً ۱۴۰۵/۰۳/۰۱–۰۸/۳۱ برای سال مالی ۱۴۰۴ یعنی ۱۴۰۴/۰۳/۰۱–۰۸/۳۱). */
export function comparisonMatrix(args: {
  data: { sanads: Sanad[]; invoices: Invoice[]; treasuries: TreasuryDoc[]; accounts: Account[] };
  fys: FiscalYear[];
  basis: CompareBasis;
  metrics: CompareMetric[];
  customRange?: { from: string; to: string };
}): { periods: ComparePeriod[]; seriesByMetric: Partial<Record<CompareMetric, CompareSeries[]>> } {
  const { data, fys, basis, metrics, customRange } = args;
  /* مرتب‌سازی سال‌ها بر اساس تاریخ شروع — مقایسهٔ ترتیبی طبیعی */
  const years = [...(fys || [])].sort((a, b) => cmpDate(a.start, b.start));
  const refYear = basis === 'custom' && customRange ? parseJ(customRange.from)?.jy : undefined;
  const rangeOf = (fy: FiscalYear) => {
    if (basis === 'custom' && customRange) {
      /* جابجایی نسبی بازه به سال مالی مربوطه */
      const fyYear = parseJ(fy.start)?.jy;
      const dy = fyYear && refYear ? fyYear - refYear : 0;
      return { from: shiftJalaliYear(customRange.from, dy), to: shiftJalaliYear(customRange.to, dy) };
    }
    return { from: fy.start, to: fy.end };
  };
  /* دوره‌ها از اولین سال الگو گرفته می‌شوند (برچسب‌ها یکسان می‌مانند)؛ هر سال دوره‌های خودش را دارد */
  const first = years[0];
  const periods = first
    ? comparePeriods(basis, rangeOf(first).from, rangeOf(first).to)
    : [];
  const seriesByMetric: Partial<Record<CompareMetric, CompareSeries[]>> = {};
  for (const m of metrics) {
    seriesByMetric[m] = years.map(fy => {
      const r = rangeOf(fy);
      const per = comparePeriods(basis, r.from, r.to);
      const values = periods.map((_, idx) => (per[idx] ? comparisonMetricValue(m, data, per[idx].from, per[idx].to) : 0));
      return { fyId: fy.id, title: fy.title, start: fy.start, end: fy.end, values, total: values.reduce((s, v) => s + v, 0) };
    });
  }
  return { periods, seriesByMetric };
}


/* ============================================================
   موج ۱ — گاردهای مرکزی (DEC-01/02، T-R22-01، T-R35-003، T-R04-01 گارد)
   ============================================================ */

/** گارد حذف مبدأ بر اساس وضعیت سند (رفع بحرانی T-R22-01 — قانون یکپارچگی ماده ۶):
 *  حذف مبدأ فقط وقتی مجاز است که سند آن پیش‌نویس باشد؛ قطعی → بازگشت به پیش‌نویس؛ قفل → بازگشایی با پرمیشن */
export function assertSanadRemovable(s: Sanad | undefined, canUnlock: boolean): { ok: boolean; msg?: string } {
  if (!s) return { ok: true };
  if (s.status === 'locked') return { ok: false, msg: canUnlock
    ? 'سند قفل است — ابتدا بازگشایی/بازگشت به پیش‌نویس انجام دهید'
    : 'سند قفل است — بازگشایی نیازمند پرمیشن unlock است' };
  if (s.status === 'final') return { ok: false, msg: 'سند قطعی حذف نمی‌شود (ماده ۶ قانون) — ابتدا بازگشت به پیش‌نویس در ماژول سند انجام دهید' };
  return { ok: true };
}

/** گارد تراز سند خودکار (رفع DEC-02): هر سند خودکار باید متوازن باشد؛ در غیر این صورت ثبت ممنوع */
export function assertSanadBalanced(drafts: RowDraft[]): { ok: boolean; bed: number; bes: number } {
  let bed = 0, bes = 0;
  for (const d of drafts) { bed += d.bed || 0; bes += d.bes || 0; }
  return { ok: bed === bes, bed, bes };
}

/* ---------------- قفل برنامه با رمز (DEC-01 — رفع T-R09-01/T-R10-01/T-R12-01) ----------------
 *  هش با PBKDF2-SHA256 (WebCrypto) — فرمت: pbkdf2$<iters>$<salt-hex>$<hash-hex>
 *  حفاظت پایه محلی است (رأی شورا D2): ادعای امنیت مطلق نمی‌شود — سرورمحور در فاز ابری (DEC-29) */
export type PasswordHash = string;

const PBKDF2_ITERS = 150_000;

function bufToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function randomSaltHex(): string {
  const b = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  return bufToHex(b.buffer);
}

async function pbkdf2(password: string, saltHex: string, iters: number): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from({ length: saltHex.length / 2 }, (_, i) => parseInt(saltHex.slice(i * 2, i * 2 + 2), 16));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' }, key, 256);
  return bufToHex(bits);
}

export async function hashPassword(password: string): Promise<PasswordHash> {
  const salt = randomSaltHex();
  const hash = await pbkdf2(password, salt, PBKDF2_ITERS);
  return `pbkdf2$${PBKDF2_ITERS}$${salt}$${hash}`;
}

export async function verifyPassword(password: string, stored: PasswordHash | undefined): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iters = Number(parts[1]);
  if (!Number.isFinite(iters) || iters < 1) return false;
  const hash = await pbkdf2(password, parts[2], iters);
  return hash === parts[3];
}

/** کاربر بدون رمز (داده‌های قبل از موج ۱): باید در قفل اول برنامه رمز بسازد — بدون رمز ورود ممکن نیست */
export function userNeedsPasswordSetup(u: { passwordHash?: string }): boolean {
  return !u?.passwordHash;
}

/* ---------------- حضور حداقلی (DEC-33 جزء — رفع T-R35-003 بحرانی) ----------------
 *  رکورد خلاصه ماهانه حضور هر کارمند؛ روز کارکرد لیست حقوق از آن اشتقاق می‌یابد */
export type AttDay = {
  id: string; empId: string; yearMonth: string; // '1405-09'
  present: number; leavePaid: number; leaveSick: number; leaveUnpaid: number; mission: number; absent: number;
};

/** روز کارکرد مزدبگیر از حضور: همه انواع جز مرخصی بدون حقوق و غیبت (مبنای ماده ۲۷ قانون کار) */
export function attendanceWorkdays(a: AttDay | undefined): number | undefined {
  if (!a) return undefined;
  return a.present + a.leavePaid + a.leaveSick + a.mission;
}

/* ---------------- گارد سقف حجم localStorage (رفع T-R04-01 بخش گارد — موج ۱) ----------------
   موج ۲ (DEC-10 — رفع T-R50-3): مرز هشدار صریح «سقف حجم» طبق مصوبه شورا = ۸۰٪ (قبلاً ۷۰٪) */
export const STORAGE_WARN_SHARE = 0.8;

/** تصمیم خالص هشدار سقف — قابل تست واحد (سهم > ۸۰٪ → هشدار صریح) */
export function capWarn(bytes: number, quota = 5 * 1024 * 1024): { warn: boolean; share: number } {
  return { warn: bytes > quota * STORAGE_WARN_SHARE, share: bytes / quota };
}

export function storageUsage(key = 'tarazman-er-v1'): { bytes: number; warn: boolean; share: number } {
  if (typeof localStorage === 'undefined') return { bytes: 0, warn: false, share: 0 };
  const raw = localStorage.getItem(key) || '';
  const bytes = raw.length * 2; // UTF-16
  return { bytes, ...capWarn(bytes) };
}

/* ---------------- حواله‌سازی مشترک فاکتور (رفع T-R40-1 — DEC-08) ----------------
 *  منطق حواله متناظر فاکتور یک‌بار تعریف می‌شود و مسیر مستقیم فاکتور و مسیر تبدیل
 *  پیش‌فاکتور هر دو از آن استفاده می‌کنند تا قانون یکپارچگی ماده ۱ در هر دو مسیر برقرار باشد */
/* ============================================================
   ممیزی v7.5.0 (فاز ۱ — رفع P0/QA-04) — گارد ممنوعیت موجودی منفی در لایهٔ دامنه
   همهٔ مسیرهای خروجی انبار (فاکتور فروش/برگشت خرید، حواله دستی، تولید، انبارگردانی)
   باید قبل از هر ثبت از این گاردها عبور کنند؛ هیچ فرمی نمی‌تواند آن را دور بزند
   چون کنترل در rules.ts (لایهٔ دامنه) است نه در کامپوننت UI (بند ۲.۲ فرمان).
   سیاست پیش‌فرض: allowNegativeStock=false؛ فعال‌کردن فقط با تنظیم صریح مدیر +
   ثبت Audit Log + هشدار (بند ۲.۳ فرمان). */

/** خطای تایپ‌دار موجودی مسدود — توسط فرم‌ها به showToast ترجمه می‌شود */
export class StockBlockedError extends Error {
  code: string;
  itemId?: string;
  warehouseId?: string;
  available: number;
  requested: number;
  constructor(code: string, message: string, opts: { itemId?: string; warehouseId?: string; available: number; requested: number }) {
    super(message);
    this.name = 'StockBlockedError';
    this.code = code;
    this.itemId = opts.itemId;
    this.warehouseId = opts.warehouseId;
    this.available = opts.available;
    this.requested = opts.requested;
  }
}

/** پایش پیش از ثبت: پای خروجی منفی از تراز فعلی (بند ۲.۴/۲.۵ فرمان — شبیه‌سازی چنددلتایی)
 *  policy اجازه ندهد → StockBlockedError پرتاب می‌شود (هیچ ثبتی رخ نداده).
 *  policy اجازه دهد → تعداد پای‌های منفی برمی‌گردد تا caller با audit ثبت کند.
 *  deltaها «اثر منفی» هستند: هر ردیف خروج از (کالا، انبار) با علامت منفی. */
export function assertStockDeltasAllowed(
  data: { items: Item[]; warehouses: Warehouse[]; invoices: Invoice[]; wareMoves: WareMove[] },
  deltas: { itemId: string; warehouseId: string; qty: number }[],
  policy: StockPolicy,
  opLabel?: string,
): { negativeLegs: number } {
  if (!deltas.length) return { negativeLegs: 0 };
  const itemById = new Map(data.items.map(i => [i.id, i]));
  const whById = new Map(data.warehouses.map(w => [w.id, w]));
  /* تراز هر جفت (کالا،انبار) فقط یک‌بار محاسبه می‌شود (هزینه O(deltas×data)) */
  const pairs = new Set(deltas.map(d => `${d.itemId}:${d.warehouseId}`));
  const balances: StockBalance[] = [];
  for (const key of pairs) {
    const [itemId, warehouseId] = key.split(':');
    const qty = warehouseStock(data, warehouseId, itemId);
    balances.push({ itemId, warehouseId, quantity: qty, valueMinor: 0 });
  }
  const changes: StockDelta[] = deltas.map(d => ({ itemId: d.itemId, warehouseId: d.warehouseId, quantityDelta: -(Math.abs(d.qty)), valueDeltaMinor: 0 }));
  const result = validateInventoryOperation(balances, { id: 'stock-gate', changes }, policy);
  if (result.ok) {
    return { negativeLegs: result.negativeLegs };
  }
  const bad = result as { code: string; message: string; itemId?: string; warehouseId?: string; availableQuantity: number; requestedQuantity: number };
  const it = bad.itemId ? itemById.get(bad.itemId) : undefined;
  const wh = bad.warehouseId ? whById.get(bad.warehouseId) : undefined;
  throw new StockBlockedError(bad.code, formatInsufficientStockMessage({
    itemName: it?.title || bad.itemId || '؟',
    warehouseName: wh?.title || bad.warehouseId || '؟',
    available: bad.availableQuantity,
    requested: bad.requestedQuantity,
    opLabel,
  }), { itemId: bad.itemId, warehouseId: bad.warehouseId, available: bad.availableQuantity, requested: bad.requestedQuantity });
}

/** اعتبارسنجی معکوس حذف/ابطال اسناد ورودی: حذف رسید خرید/برگشت فروش/رسید محصول
 *  موجودی را کم می‌کند و نباید تراز را منفی کند (بند ۲.۳ فرمان — اثر معکوس دقیق).
 *  removedMoves از داده فعلی حذف‌شدنی فرض می‌شوند و ترازِ بدون‌آن‌ها کنترل می‌شود. */
export function assertMovesRemovalAllowed(
  data: { warehouses: Warehouse[]; invoices: Invoice[]; wareMoves: WareMove[]; items: Item[] },
  removedMoves: WareMove[],
  policy: StockPolicy,
  opLabel?: string,
): { negativeLegs: number } {
  if (!removedMoves.length) return { negativeLegs: 0 };
  /* شبیه‌سازی روی دادهٔ «قبل از حذف»: تراز فعلی شامل همین اسناد است و دلتای منفیِ حذف
     باید از همان تراز کم شود (تراز پس از حذف = فعلی − سهم سند حذفی) */
  const deltas: { itemId: string; warehouseId: string; qty: number }[] = [];
  for (const m of removedMoves) {
    if (m.kind === 'in' && m.warehouseId) deltas.push({ itemId: m.itemId, warehouseId: m.warehouseId, qty: m.qty });
    if (m.kind === 'transfer' && m.toWarehouseId) deltas.push({ itemId: m.itemId, warehouseId: m.toWarehouseId, qty: m.qty });
    if (m.kind === 'convert' && m.toItemId && m.toQty) deltas.push({ itemId: m.toItemId, warehouseId: m.warehouseId, qty: m.toQty });
  }
  return assertStockDeltasAllowed(data, deltas, policy, opLabel);
}

/** اعتبارسنجی معکوس حذف/ابطال فاکتورهای ورودی (خرید/برگشت فروش): کالای برگشتی
 *  از موجودی کم می‌شود — اگر کالا فروخته شده باشد و حذف شود، موجودی منفی می‌شد → مسدود
 *  (بند ۲.۳ فرمان: برگشت از خرید/فروش باید به سند معتبر متصل باشد و اثر معکوس کنترل شود).
 *  انبار تعلق دقیقاً همان warehouseStock است: destWarehouseId || انبار مرکزی. */
export function assertInvoicesRemovalAllowed(
  data: { warehouses: Warehouse[]; invoices: Invoice[]; wareMoves: WareMove[]; items: Item[] },
  removedInvoices: Invoice[],
  policy: StockPolicy,
  opLabel?: string,
): { negativeLegs: number } {
  if (!removedInvoices.length) return { negativeLegs: 0 };
  const mainWh = data.warehouses[0]?.id;
  /* شبیه‌سازی روی دادهٔ «قبل از حذف» — همان استدلال assertMovesRemovalAllowed */
  const deltas: { itemId: string; warehouseId: string; qty: number }[] = [];
  for (const inv of removedInvoices) {
    if (inv.kind !== 'buy' && inv.kind !== 'sellReturn') continue; // حذف سند خروجی → موجودی زیاد می‌شود، بی‌خطر
    const home = inv.destWarehouseId || mainWh;
    if (!home) continue;
    for (const r of inv.rows) deltas.push({ itemId: r.itemId, warehouseId: home, qty: r.qty });
  }
  return assertStockDeltasAllowed(data, deltas, policy, opLabel);
}

export function movesForInvoiceRows(
  data: { items: Item[]; itemGroups?: ItemGroup[]; warehouses: Warehouse[]; invoices?: Invoice[]; wareMoves?: WareMove[] },
  rows: { itemId: string; qty: number; price: number }[],
  opts: { invKind: Invoice['kind']; invNo: number; invDate: string; invId: string; sanadId: string; destWarehouseId?: string; startNo: number; createdBy?: string; kindLabel: string; policy?: StockPolicy },
): { moves: WareMove[]; nextNo: number; negativeLegs: number } {
  const itemById = new Map(data.items.map(i => [i.id, i]));
  /* فاز ۱ (P0) — رفع QA-04: کنترل موجودی برای هر ردیف خروجی (فروش/برگشت خرید)
     قبل از ساخت هیچ حرکتی، با شبیه‌سازی چندردیفی (دو ردیف هم‌زمان از یک تراز)
     و بر اساس همان انبارِ تعلقی که حرکت واقعی به آن می‌رود (هم‌سانی مطلق).
     حواله‌سازی بدون data کامل (تست‌های سازه‌ای) → بدون invoices/wareMoves →
     تراز صفر؛ اما هر مسیر ثبت واقعی data کامل می‌دهد و کنترل فعال است. */
  const canCheck = Array.isArray(data.invoices) && Array.isArray(data.wareMoves) && data.warehouses.length > 0;
  const policy: StockPolicy = opts.policy || { allowNegativeStock: false };
  /* رزولوشن انبار هر ردیف — دقیقاً همان منطق حلقهٔ ساخت حرکت (تک‌منبع حقیقت) */
  const resolved: { r: { itemId: string; qty: number; price: number }; it: Item | undefined; whId: string | undefined; outKind: boolean }[] = [];
  for (const r of rows) {
    const it = itemById.get(r.itemId);
    if (!it) { resolved.push({ r, it: undefined, whId: undefined, outKind: false }); continue; }
    const chain = itemChain(data, it);
    const whId = opts.destWarehouseId
      || (chain.group?.warehouseId && data.warehouses.some(w => w.id === chain.group!.warehouseId) ? chain.group!.warehouseId : '')
      || data.warehouses[0]?.id;
    const finalKind: WareMove['kind'] = opts.invKind === 'buy' || opts.invKind === 'sellReturn' ? 'in' : 'out';
    resolved.push({ r, it, whId, outKind: finalKind === 'out' });
  }
  let negativeLegs = 0;
  if (canCheck) {
    const full = data as { items: Item[]; warehouses: Warehouse[]; invoices: Invoice[]; wareMoves: WareMove[] };
    const deltas = resolved.filter(x => x.outKind && x.it && x.whId).map(x => ({ itemId: x.r.itemId, warehouseId: x.whId!, qty: x.r.qty }));
    const gate = assertStockDeltasAllowed(full, deltas, policy, `${opts.kindLabel} شماره ${opts.invNo}`);
    negativeLegs = gate.negativeLegs;
  }
  const moves: WareMove[] = [];
  let no = opts.startNo;
  for (const x of resolved) {
    const { r, it, whId } = x;
    if (!it) continue;
    if (!whId) continue;
    const finalKind: WareMove['kind'] = opts.invKind === 'buy' || opts.invKind === 'sellReturn' ? 'in' : 'out';
    moves.push({
      id: uid(), no: no++, date: opts.invDate, kind: finalKind,
      warehouseId: whId, itemId: r.itemId, qty: r.qty, unitPrice: r.price,
      desc: `${opts.kindLabel} شماره ${opts.invNo} — ${it.title}`,
      sanadId: opts.sanadId, fromInvoiceId: opts.invId, createdBy: opts.createdBy,
    });
  }
  return { moves, nextNo: no, negativeLegs };
}

/* ============================================================
   موج ۵ (v6.5.0) — DEC-22: گزارش‌های مالیاتی + DEC-33: لایه HR
   نرخ‌های جرایم با جست‌وجوی منابع رسمی راستی‌آزمایی شد (گزارش موج ۵ بند ۸) —
   محاسبات «هشداری» است؛ قطعیت نهایی با سازمان امور مالیاتی است.
   ============================================================ */

/** انواع جریمه مالیاتی با استناد قانونی — رفع بحرانی T-R30-1/T-R31-3 */
export type TaxPenaltyKind = 'file-legal' | 'file-real' | 'vat-file' | 'late-pay';

export const TAX_PENALTY_LABEL: Record<TaxPenaltyKind, string> = {
  'file-legal': 'عدم تسلیم اظهارنامه — اشخاص حقوقی (ماده ۱۹۲ ق.م.م — ۴۰٪ غیرقابل بخشودگی)',
  'file-real': 'عدم تسلیم اظهارنامه — مشاغل حقیقی بند ج ماده ۹۵ (ماده ۱۹۲ — ۳۰٪ غیرقابل بخشودگی)',
  'vat-file': 'عدم تسلیم اظهارنامه ارزش افزوده (قانون تازه ماده ۱۹ — ۱۰٪ + ۱٪ در ماه، حداکثر ۱۵ ماه)',
  'late-pay': 'دیرکرد پرداخت مالیات (ماده ۱۵۷ ق.م.م — ۲.۵٪ در ماه)',
};

/** محاسبه هشداری جریمه مالیاتی — monthsLate: ماه‌های تأخیر از مهلت قانونی */
export function taxPenalty(kind: TaxPenaltyKind, taxAmount: number, monthsLate: number): number {
  if (taxAmount <= 0) return 0;
  const m = Math.max(0, monthsLate);
  switch (kind) {
    case 'file-legal': return Math.round(taxAmount * 0.40);
    case 'file-real': return Math.round(taxAmount * 0.30);
    case 'vat-file': return Math.round(taxAmount * (0.10 + Math.min(m, 15) * 0.01));
    case 'late-pay': return Math.round(taxAmount * Math.min(m, 12) * 0.025);
  }
}

/** مالیات تکلیفی ماده ۱۰۴ — کارمزد پرداختی: ۳٪ به اشخاص حقوقی / ۱۰٪ اشخاص حقیقی غیرمشمول */
export function art104Tax(base: number, person: 'legal' | 'real'): number {
  return Math.round(base * (person === 'legal' ? 0.03 : 0.10));
}

export type TaxCheckItem = {
  id: string; label: string; due: string;
  note: string; refModule?: string;
  kind: 'operational' | 'vat' | 'salary' | 'insurance' | 'art104' | 'moadian';
  /** وضعیت نسبت به امروز — در taxChecklist محاسبه می‌شود */
  status?: 'overdue' | 'due';
};

/** چک‌لیست مالیاتی سال — رفع T-R27-1/T-R31-1 (بدون شرط فصلی) — قابل خروجی (معیار DEC-22) */
export function taxChecklist(jy: number, jm: number, jd: number): TaxCheckItem[] {
  const today = fmtJ(jy, jm, jd);
  const monthEnd = (y: number, m: number) => fmtJ(y, m, monthLength(y, m));
  const items: TaxCheckItem[] = [];
  // عملکرد — همیشه: تا پایان تیر سال جاری برای سال قبل؛ پس از آن «در جریان با جریمه»
  items.push({
    id: 'op', kind: 'operational',
    label: `اظهارنامه عملکرد سال ${jy - 1} (ماده ۱۱۰)`,
    due: fmtJ(jy, 4, 31),
    note: cmpDate(today, fmtJ(jy, 4, 31)) > 0 ? 'مهلت گذشته — جریمه ماده ۱۹۲ در جریان (۴۰٪ حقوقی / ۳۰٪ حقیقی)' : 'مهلت تا پایان تیر',
    refModule: 'tax',
  });
  // ارزش افزوده فصل قبل/جاری
  for (const q of [Math.ceil((jm - 1 > 0 ? jm - 1 : 12) / 3), Math.ceil(jm / 3)]) {
    const endMonth = q * 3;
    const endY = (jm === 1 && q === 4) ? jy - 1 : jy;
    const dueM = endMonth + 1 <= 12 ? endMonth + 1 : 1;
    const dueY = endMonth + 1 <= 12 ? endY : endY + 1;
    items.push({
      id: 'vat-q' + q, kind: 'vat',
      label: `اظهارنامه ارزش افزوده فصل ${q} (${MONTHS[endMonth - 3]}/${MONTHS[endMonth - 1]})`,
      due: fmtJ(dueY, dueM, 15),
      note: '۱۵ روز پس از پایان فصل — سامانه efarakesh',
      refModule: 'tax',
    });
  }
  // مالیات حقوق + لیست بیمه ماه قبل (ماده ۸۶ ق.م.م)
  const prevM = jm > 1 ? jm - 1 : 12, prevY = jm > 1 ? jy : jy - 1;
  items.push({
    id: 'sal', kind: 'salary',
    label: `مالیات حقوق ${MONTHS[prevM - 1]} ${prevY} (ماده ۸۶)`,
    due: monthEnd(jy, jm),
    note: 'تا پایان ماه بعد — کسر و پرداخت به حساب سازمان امور مالیاتی',
    refModule: 'payroll',
  });
  items.push({
    id: 'ins', kind: 'insurance',
    label: `لیست بیمه و حق بیمه ${MONTHS[prevM - 1]} ${prevY}`,
    due: monthEnd(jy, jm),
    note: 'تا پایان ماه بعد — سامانه Tamin.ir (خروجی CSV استاندارد از ماژول HR)',
    refModule: 'hr',
  });
  // ماده ۱۰۴ — کارمزد پرداختی ماه قبل
  items.push({
    id: 'art104', kind: 'art104',
    label: `مالیات تکلیفی کارمزد پرداختی ${MONTHS[prevM - 1]} (ماده ۱۰۴)`,
    due: monthEnd(jy, jm),
    note: '۳٪ اشخاص حقوقی / ۱۰٪ اشخاص حقیقی غیرمشمول — تا پایان ماه بعد',
    refModule: 'tax',
  });
  return items.map(i => ({ ...i, status: (cmpDate(today, i.due) > 0 ? 'overdue' : 'due') as 'overdue' | 'due' }));
}

/** تسویه خروج کارمند (DEC-33 — رفع T-R35-002) — استنادها:
 *  سنوات: ماده ۲۴ ق.کار (هر سال خدمت = معادل یک ماه آخرین حقوق، مبنای روزهای خدمت)
 *  عیدی/سنوات پایان خدمت: مصوبه عیدی ۱۴۰۵ = دو برابر پایه روزانه سنوات به‌ازای هر روز کارکرد
 *  مرخصی ذخیره: ماده ۶۶ ق.کار (حقوق کامل روزهای مرخصی ذخیره) */
export function endOfServiceSettlement(p: { monthlyWage: number; daysOfService: number; unusedLeaveDays: number }): { seniat: number; eydi: number; leavePay: number; total: number } {
  const daily = p.monthlyWage / 30;
  const seniat = Math.round(p.monthlyWage * p.daysOfService / 365);
  const eydi = Math.round(RATES_1405.baseSeniors * 2 * p.daysOfService / 365);
  const leavePay = Math.round(daily * p.unusedLeaveDays);
  return { seniat, eydi, leavePay, total: seniat + eydi + leavePay };
}

/** خروجی CSV استاندارد لیست بیمه (رفع T-R35-005) — ستون‌های شناسایی استاندارد سامانه Tamin.ir
 *  (نام و نام خانوادگی، کد ملی، شماره بیمه، از/تاریخ، مزد مشمول، سهم کارگر، سهم کارفرما+بیکاری) */
export function insuranceListCsv(run: PayrollRun, employees: Employee[]): { headers: string[]; rows: string[][] } {
  const byId = new Map(employees.map(e => [e.id, e]));
  const rows = run.lines.map(l => {
    const e = byId.get(l.empId);
    return [
      e?.title || l.title,
      toEnDigits(e?.nationalId || ''),
      toEnDigits(e?.insuranceNo || ''),
      toEnDigits(run.yearMonth + '-01'),
      toEnDigits(run.yearMonth + '-' + String(monthLength(parseInt(run.yearMonth.slice(0, 4), 10), parseInt(run.yearMonth.slice(5, 7), 10))).padStart(2, '0')),
      String(l.insBase),
      String(l.insWorker),
      String(Math.round(l.insBase * RATES_1405.insurance.employer / 100) + Math.round(l.insBase * RATES_1405.insurance.unemployment / 100)),
    ];
  });
  return {
    headers: ['نام و نام خانوادگی', 'کد ملی', 'شماره بیمه', 'از تاریخ', 'تا تاریخ', 'مزد مشمول بیمه (ریال)', 'سهم کارگر (ریال)', 'سهم کارفرما + بیکاری (ریال)'],
    rows,
  };
}

/* ============================================================
   موج ۶ (v6.6.0) — DEC-23: مغایرت‌گیری بانکی + DEC-24: تخصیص فاکتور + DEC-25: خرید
   ============================================================ */

/** DEC-23 — مغایرت‌گیری بانکی (رفع بحرانی T-R37-1):
 *  تطبیق تراکنش‌های دفتری یک حساب بانک با صورت‌حساب بانک (ورودی دستی/CSV) —
 *  جفت‌سازی بر اساس مبلغ دقیق (+ تطابق شرح به‌عنوان امتیاز) در همان بازه؛
 *  خروجی: جفت‌های تطبیق‌شده + مانده در هر سمت + تفاوت نهایی */
export type ReconStatementLine = { id: string; date: string; desc: string; amount: number };
export type ReconRow = { ledgerId: string; date: string; desc: string; ledgerAmount: number; stmtId?: string; stmtDesc?: string; status: 'matched' | 'ledger-only' | 'stmt-only' };

export function bankReconcile(
  sanads: Sanad[], accounts: Account[], bankAccId: string,
  statement: ReconStatementLine[], uptoDate?: string,
): { rows: ReconRow[]; matched: number; ledgerOnly: number; stmtOnly: number; bookBalance: number; statementBalance: number; diff: number } {
  const byId = new Map(accounts.map(a => [a.id, a]));
  // سمت دفتری: تراکنش‌های حساب بانک از اسناد قطعی/قفل (بدهکار=واریز +، بستانکار=برداشت −)
  type L = { id: string; date: string; desc: string; amount: number };
  const ledger: L[] = [];
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    if (uptoDate && cmpDate(s.date, uptoDate) > 0) continue;
    for (const r of s.rows) {
      const a = byId.get(r.accountId);
      if (!a) continue;
      const isBank = r.accountId === bankAccId || (a.code || '').startsWith('1102');
      if (!isBank) continue;
      const amt = r.bed - r.bes;
      ledger.push({ id: s.id + '/' + r.id, date: s.date, desc: `${s.desc || 'سند'} — ${r.desc || ''}`, amount: amt });
    }
  }
  // جفت‌سازی حریصانه: مبلغ مساوی نزدیک‌ترین تاریخ
  type SLine = ReconStatementLine & { _used?: boolean };
  const stmt: SLine[] = statement.map(l => ({ ...l }));
  const usedStmt = new Set<string>();
  const rows: ReconRow[] = [];
  let matched = 0;
  for (const l of ledger) {
    let hit: typeof stmt[number] | undefined;
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < stmt.length; i++) {
      const st = stmt[i];
      if (usedStmt.has(st.id) || Math.abs(st.amount - l.amount) >= 1) continue;
      // امتیاز: تطابق شرح + نزدیکی تاریخ
      const score = (st.desc && l.desc.includes(st.desc.slice(0, 8)) ? 2 : 0) + (st.date === l.date ? 1 : 0);
      if (score > bestScore) { bestScore = score; hit = st; bestIdx = i; }
    }
    if (hit && bestIdx >= 0) {
      usedStmt.add(hit.id);
      matched++;
      rows.push({ ledgerId: l.id, date: l.date, desc: l.desc, ledgerAmount: l.amount, stmtId: hit.id, stmtDesc: hit.desc, status: 'matched' });
      stmt[bestIdx]._used = true;
    } else {
      rows.push({ ledgerId: l.id, date: l.date, desc: l.desc, ledgerAmount: l.amount, status: 'ledger-only' });
    }
  }
  const ledgerOnly = rows.filter(r => r.status === 'ledger-only').length;
  const stmtOnlyRows = stmt.filter(s => !s._used);
  for (const s of stmtOnlyRows) {
    rows.push({ ledgerId: '—', date: s.date, desc: s.desc, ledgerAmount: 0, stmtId: s.id, stmtDesc: s.desc, status: 'stmt-only' });
  }
  const bookBalance = ledger.reduce((t, l) => t + l.amount, 0);
  const statementBalance = statement.reduce((t, l) => t + l.amount, 0);
  return { rows, matched, ledgerOnly, stmtOnly: stmtOnlyRows.length, bookBalance, statementBalance, diff: bookBalance - statementBalance };
}

/** DEC-24 — خلاصه تخصیص دریافت/پرداخت به فاکتورها (رفع T-R36-3 بخش تخصیص):
 *  باز فاکتور = جمع ردیف‌ها + مالیات − برگشت‌های متناظر − تخصیص‌های ثبت‌شده در خزانه */
export type AllocRow = { invoiceId: string; no: number; date: string; kind: string; partner: string; total: number; allocated: number; open: number };

export function invoiceAllocationSummary(
  data: { invoices: Invoice[]; partners: Partner[]; treasuries: TreasuryDoc[]; items?: Item[] },
  kind: 'sell' | 'buy',
): AllocRow[] {
  const partnerTitle = new Map(data.partners.map(p => [p.id, p.title]));
  const out: AllocRow[] = [];
  const mains = data.invoices.filter(i => i.kind === kind && !i.fromMoveId);
  const returns = data.invoices.filter(i => i.kind === (kind === 'sell' ? 'sellReturn' : 'buyReturn') && !i.fromMoveId);
  for (const inv of mains) {
    const ret = returns.filter(r => r.refInvoiceId === inv.id).reduce((t, r) => t + invoiceTotals(r).total, 0);
    const alloc = data.treasuries
      .filter(t => t.type === (kind === 'sell' ? 'receive' : 'pay'))
      .reduce((t, d) => t + (d.allocations || []).filter(a => a.invoiceId === inv.id).reduce((t2, a) => t2 + a.amount, 0), 0);
    const total = invoiceTotals(inv).total - ret;
    out.push({
      invoiceId: inv.id, no: inv.no, date: inv.date, kind,
      partner: partnerTitle.get(inv.partnerId) || '—',
      total, allocated: alloc, open: total - alloc,
    });
  }
  return out.sort((a, b) => a.no - b.no);
}

/** DEC-25 — درخواست خرید و مقایسه فروشندگان (رفع T-R40-2) */
export type PurchaseQuote = { partnerId: string; price: number; leadDays?: number };
export type PurchaseRequest = {
  id: string; no: number; date: string;
  itemId: string; qty: number;
  quotes: PurchaseQuote[];
  chosenQuoteId?: string;
  status: 'draft' | 'ordered' | 'canceled';
  desc?: string; createdBy?: string;
};

/** بهترین پیشنهاد: کمترین قیمت؛ در تساوی، کوتاه‌ترین زمان تحویل */
export function bestQuote(q: PurchaseRequest): PurchaseQuote | null {
  if (!q.quotes.length) return null;
  return [...q.quotes].sort((a, b) => (a.price - b.price) || ((a.leadDays || 99) - (b.leadDays || 99)))[0];
}

/** جدول مقایسه با اختلاف نسبت به بهترین */
export function quoteCompare(q: PurchaseRequest): { partnerId: string; price: number; leadDays?: number; diffFromBest: number; best: boolean }[] {
  const b = bestQuote(q);
  const bestPrice = b?.price ?? 0;
  return q.quotes
    .map(c => ({ ...c, diffFromBest: c.price - bestPrice, best: !!b && c.partnerId === b.partnerId }))
    .sort((x, y) => (x.price - y.price) || ((x.leadDays || 99) - (y.leadDays || 99))); // همان منطق bestQuote
}

/* ============================================================
   موج ۷ (v6.7.0) — DEC-26: داشبورد مدیریتی (KPI سود، هشدار، سرمایه راکد، ABC)
   مبنای یگانه همه شاخص‌ها = توابع صورت‌های مالی (سود کارت = نمودار = سود و زیان گزارش)
   ============================================================ */

/** KPI سود با مبنای یگانه (رفع بحرانی T-R41-1 بخش مبدأ + T-R41-2) — همیشه از incomeStatement */
export function profitKpi(sanads: Sanad[], accounts: Account[], fromDate?: string, toDate?: string): { revenue: number; expense: number; net: number } {
  const pl = incomeStatement(sanads, accounts, fromDate, toDate);
  return { revenue: pl.totalRevenues, expense: pl.totalExpenses, net: pl.net };
}

/** ارزش ریالی موجودی بر مبنای دفتری (رفع T-R41-4): bookStock × میانگین موزون هر کالا */
export function inventoryValue(data: { invoices: Invoice[]; wareMoves: WareMove[]; items: Item[] }): { value: number; items: { itemId: string; code: string; title: string; unit: string; qty: number; unitCost: number; value: number }[] } {
  const rows = data.items.map(it => {
    const qty = bookStock(data, it.id);
    const unitCost = weightedAvgCost(data, it.id, it.buyPrice || 0);
    return { itemId: it.id, code: it.code, title: it.title, unit: it.unit, qty, unitCost, value: Math.round(qty * unitCost) };
  });
  return { value: rows.reduce((t, r) => t + r.value, 0), items: rows };
}

/** کالای راکد (رفع T-R41-4/T-R42-2): موجودی مثبت ولی بدون فروش در بازه — با آخرین فروش */
export function dormantItems(data: { invoices: Invoice[]; wareMoves: WareMove[]; items: Item[] }, fromDate: string, toDate: string): { itemId: string; code: string; title: string; qty: number; value: number; lastSaleDate: string | null }[] {
  const sold = new Map<string, string>(); // itemId → آخرین تاریخ فروش در بازه
  for (const i of data.invoices) {
    if (i.kind !== 'sell' && i.kind !== 'sellReturn') continue;
    if (cmpDate(i.date, fromDate) < 0 || cmpDate(i.date, toDate) > 0) continue;
    for (const r of i.rows) {
      const prev = sold.get(r.itemId);
      if (!prev || cmpDate(i.date, prev) > 0) sold.set(r.itemId, i.date);
    }
  }
  const inv = inventoryValue(data);
  return inv.items
    .filter(x => x.qty > 0 && !sold.get(x.itemId))
    .map(x => ({ itemId: x.itemId, code: x.code, title: x.title, qty: x.qty, value: x.value, lastSaleDate: sold.get(x.itemId) || null }));
}

export type MgmtAlert = { kind: 'check-bounced' | 'check-due' | 'draft-sanads' | 'sales-drop' | 'moadian'; severity: 'bad' | 'warn' | 'info'; label: string; detail: string; refModule?: string };

/** پنل هشدار مدیریتی (رفع T-R41-3) — همه از داده واقعی، بدون حدس */
export function managementAlerts(data: { checks: CheckDoc[]; sanads: Sanad[]; invoices: Invoice[]; moadian?: MoadianDoc[] }, t: JDate): MgmtAlert[] {
  const out: MgmtAlert[] = [];
  const today = fmtJ(t.jy, t.jm, t.jd);
  const addDaysStr = (d: string, n: number) => {
    const p = parseJ(d); if (!p) return d;
    const g = jToG(p.jy, p.jm, p.jd); g.setDate(g.getDate() + n);
    return fmtJDate(gToJ(g));
  };
  const bounced = data.checks.filter(c => c.status === 'bounced');
  if (bounced.length) out.push({
    kind: 'check-bounced', severity: 'bad',
    label: `${faNum(bounced.length)} چک برگشتی`,
    detail: `جمع: ${faNum(bounced.reduce((s, c) => s + c.amount, 0))} ریال — پیگیری و ثبت جریمه/سند معکوس`,
    refModule: 'checks',
  });
  const dueSoon = data.checks.filter(c => c.status === 'flow' && c.dueDate >= today && c.dueDate <= addDaysStr(today, 10));
  if (dueSoon.length) out.push({
    kind: 'check-due', severity: 'warn',
    label: `${faNum(dueSoon.length)} چک با سررسید نزدیک (۱۰ روز)`,
    detail: `جمع: ${faNum(dueSoon.reduce((s, c) => s + c.amount, 0))} ریال — تأمین موجودی حساب`,
    refModule: 'checks',
  });
  const drafts = data.sanads.filter(s => s.status === 'draft');
  if (drafts.length) out.push({
    kind: 'draft-sanads', severity: 'info',
    label: `${faNum(drafts.length)} سند پیش‌نویس باز`,
    detail: 'قطعی/مرتب‌سازی شود — در صورت‌های مالی و بستن سال دیده نمی‌شوند',
    refModule: 'sanad',
  });
  // افت فروش: ماه جاری در برابر میانگین ۳ ماه کامل قبل (مبنای خالص — همگون)
  const inMonth = (i: Invoice, y: number, m: number) => { const p = parseJ(i.date); return p && p.jy === y && p.jm === m; };
  const curSell = data.invoices.filter(i => i.kind === 'sell' && inMonth(i, t.jy, t.jm)).reduce((s, i) => s + invoiceTotals(i).net, 0);
  const monthsBack: number[] = [];
  for (let k = 1; k <= 3; k++) {
    let m = t.jm - k, y = t.jy;
    while (m <= 0) { m += 12; y -= 1; }
    monthsBack.push(data.invoices.filter(i => i.kind === 'sell' && inMonth(i, y, m)).reduce((s, i) => s + invoiceTotals(i).net, 0));
  }
  const avg = monthsBack.reduce((s, x) => s + x, 0) / 3;
  const dayFrac = t.jd / monthLength(t.jy, t.jm); // نیمه ماه نباید زود هشدار دهد
  if (avg > 0 && dayFrac >= 0.6 && curSell < avg * 0.7) out.push({
    kind: 'sales-drop', severity: 'warn',
    label: 'افت فروش ماه جاری',
    detail: `تا امروز: ${faNum(curSell)} ریال — میانگین ۳ ماه قبل: ${faNum(Math.round(avg))} ریال (کمتر از ۷۰٪)`,
    refModule: 'invoice',
  });
  const pendingMoadian = (data.moadian || []).filter(d => d.status === 'sent' || d.status === 'pending');
  if (pendingMoadian.length) out.push({
    kind: 'moadian', severity: 'info',
    label: `${faNum(pendingMoadian.length)} صورتحساب در انتظار واکنش خریدار`,
    detail: 'پیگیری در کارپوشه مودیان (مهلت ۳۰ روز)',
    refModule: 'moadian',
  });
  return out;
}

/** گزارش ABC کالا (رفع T-R42-1) — درآمد خالص بازه، مرتب نزولی، قطع ۸۰/۹۵٪
 *  کالای با فروش صفر و موجودی مثبت = راکد (رفع T-R42-2) */
export function abcAnalysis(data: { invoices: Invoice[]; wareMoves: WareMove[]; items: Item[] }, fromDate: string, toDate: string): { cls: 'A' | 'B' | 'C'; itemId: string; code: string; title: string; revenue: number; share: number; cumShare: number; dormant: boolean }[] {
  const rev = new Map<string, number>();
  for (const i of data.invoices) {
    if (i.kind !== 'sell') continue;
    if (i.fromMoveId) continue; // فاکتور نمایشی شمرده نمی‌شود
    if (cmpDate(i.date, fromDate) < 0 || cmpDate(i.date, toDate) > 0) continue;
    for (const r of i.rows) {
      const c = rowCalc(r);
      rev.set(r.itemId, (rev.get(r.itemId) || 0) + c.net);
    }
  }
  const total = [...rev.values()].reduce((s, x) => s + x, 0);
  const inv = inventoryValue(data);
  const dormant = new Set(dormantItems(data, fromDate, toDate).map(d => d.itemId));
  const rows = data.items
    .map(it => ({ itemId: it.id, code: it.code, title: it.title, revenue: rev.get(it.id) || 0, dormant: dormant.has(it.id) }))
    .sort((a, b) => b.revenue - a.revenue);
  let cum = 0;
  return rows.map(r => {
    const share = total > 0 ? r.revenue / total : 0;
    /* رده بر مبنای «کمبود تجمعی قبل از این ردیف»: ردیفی که مرز ۸۰/۹۵٪ را قطع می‌کند در همان رده می‌ماند */
    const cumBefore = cum;
    cum += share;
    const cls: 'A' | 'B' | 'C' = cumBefore < 0.80 ? 'A' : cumBefore < 0.95 ? 'B' : 'C';
    return { cls, itemId: r.itemId, code: r.code, title: r.title, revenue: r.revenue, share, cumShare: cum, dormant: r.dormant };
  });
}

/* ============================================================
   موج ۸ (v6.8.0) — DEC-28 (اصلاح‌شده: «موج ۸ فقط داده پایه و هشدار ساده»)
   - T-R44-1: ناهنجاری قیمت خرید با MAD (میانه انحراف مطلق) — robust-z
   - T-R42-3: پیشنهاد خرید قانون‌مند (پوشش/نقطه سفارش/نقدینگی/سقف نگهداری)
   - T-R44-3: یکتاسازی فازی طرف‌حساب
   همه فقط خواندنی و «هشداری» — تصمیم نهایی با کاربر.
   ============================================================ */

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

export type PriceAnomaly = {
  invoiceId: string; invoiceNo: number; date: string;
  itemId: string; code: string; title: string;
  price: number; medianPrice: number; mad: number; robustZ: number;
};

/** ناهنجاری قیمت خرید (رفع T-R44-1): برای هر ردیف خرید در بازه، قیمت با میانه تاریخی همان کالا
 *  مقایسه و robust-z = 0.6745×(x−median)/MAD محاسبه می‌شود؛ |z| > 3.5 = ناهنجاری */
export function buyPriceAnomalies(
  data: { invoices: Invoice[]; items: Item[] },
  fromDate: string, toDate: string, threshold = 3.5,
): PriceAnomaly[] {
  const byId = new Map(data.items.map(i => [i.id, i]));
  const buys = data.invoices.filter(i => i.kind === 'buy' && !i.fromMoveId
    && cmpDate(i.date, fromDate) >= 0 && cmpDate(i.date, toDate) <= 0);
  const history = new Map<string, number[]>();
  for (const inv of buys) for (const r of inv.rows) {
    if (!r.price || r.price <= 0) continue;
    const arr = history.get(r.itemId) || [];
    arr.push(r.price);
    history.set(r.itemId, arr);
  }
  const out: PriceAnomaly[] = [];
  /* محاسبه بدون خودِ ردیف (leave-one-out) — با پرتِ درون تاریخچه، MAD فرو می‌ریزد */
  const countOf = new Map<string, number>();
  for (const inv of buys) for (const r of inv.rows) if (r.price > 0) countOf.set(r.itemId, (countOf.get(r.itemId) || 0) + 1);
  for (const inv of buys) {
    for (const r of inv.rows) {
      if (!r.price || r.price <= 0) continue;
      if ((countOf.get(r.itemId) || 0) < 4) continue; // با داده کم قضاوت معنادار نیست
      /* تاریخچه بدون خود ردیف (leave-one-out): یک نمونه هم‌قیمت حذف می‌شود */
      const histLO = [...(history.get(r.itemId) || [])];
      const selfIdx = histLO.indexOf(r.price);
      if (selfIdx >= 0) histLO.splice(selfIdx, 1);
      const med = median(histLO);
      const mad = median(histLO.map(p2 => Math.abs(p2 - med)));
      const rel = med > 0 ? Math.abs(r.price - med) / med : 0;
      /* robust-z استاندارد؛ در فروپاشی MAD (داده همگن) fallback انحراف نسبی ۵۰٪ */
      const z = mad > 0 ? 0.6745 * (r.price - med) / mad : null;
      const flag = (z !== null && Math.abs(z) > threshold) || rel > 0.5;
      if (flag) {
        const it = byId.get(r.itemId);
        out.push({
          invoiceId: inv.id, invoiceNo: inv.no, date: inv.date,
          itemId: r.itemId, code: it?.code || '', title: it?.title || '',
          price: r.price, medianPrice: med, mad, robustZ: Math.round((z ?? rel * 10) * 100) / 100,
        });
      }
    }
  }
  return out.sort((a, b) => Math.abs(b.robustZ) - Math.abs(a.robustZ));
}

export type PurchaseSuggestion = {
  itemId: string; code: string; title: string;
  avgDaily: number; reorderPoint: number; stock: number;
  suggestedQty: number; unitCost: number; estimatedCost: number;
  liquidityOk: boolean | null; // null = حساب نقد موجود نیست
  cappedForHolding: boolean;   // سقف ۹۰ روز پوشش — هزینه نگهداری
};

/** پیشنهاد خرید قانون‌مند (رفع T-R42-3):
 *  پوشش هدف ۶۰ روز مصرف میانگین − موجودی دفتری؛ سقف نگهداری ۹۰ روز؛
 *  نقدینگی = هزینه تخمینی ≤ مانده صندوق+بانک (هشداری)؛ reorderPoint از قانون موجود */
export function purchaseSuggestion(
  data: { invoices: Invoice[]; wareMoves: WareMove[]; items: Item[]; sanads: Sanad[]; accounts: Account[] },
  itemId: string,
  targetDays = 60, holdingCapDays = 90,
): PurchaseSuggestion | null {
  const it = data.items.find(x => x.id === itemId);
  if (!it) return null;
  const avgDaily = avgDailyUsage(data, itemId, 3);
  const stock = bookStock(data, itemId);
  const rp = reorderPoint(it, avgDaily);
  const target = Math.max(0, Math.ceil(avgDaily * targetDays - stock));
  const capQty = Math.ceil(avgDaily * holdingCapDays);
  const cappedForHolding = target > capQty;
  const suggestedQty = Math.min(target, capQty);
  const unitCost = weightedAvgCost(data, itemId, it.buyPrice || 0);
  const estimatedCost = Math.round(suggestedQty * unitCost);
  const cashCodes = ['1101', '1102'];
  const cash = data.accounts.filter(a => a.isLeaf && cashCodes.some(c => (a.code || '').startsWith(c)))
    .reduce((s, a) => s + Math.max(0, accountBalance(data.sanads, a.id)), 0);
  const liquidityOk = cash > 0 ? estimatedCost <= cash : null;
  return {
    itemId, code: it.code, title: it.title,
    avgDaily: Math.round(avgDaily * 1000) / 1000, reorderPoint: rp, stock,
    suggestedQty, unitCost, estimatedCost, liquidityOk, cappedForHolding,
  };
}

/** نرمال‌سازی عنوان برای یکتاسازی فازی: حذف فاصله/علائم/یونیفای عرب→فارسی */
function normalizeTitle(s: string): string {
  return (s || '')
    .replace(/[\u064A]/g, '\u06CC')   // ي → ی
    .replace(/[\u0643]/g, '\u06A9')   // ك → ک
    .replace(/[\u200c\s\u0640]/g, '') // نیم‌فاصله/فاصله/کشیده
    .replace(/[«»"'().\-–_,.،؛:؟!]/g, '')
    .trim();
}

export type PartnerCluster = { key: string; partnerIds: string[]; titles: string[]; sameNationalId: boolean };

/** یکتاسازی فازی طرف‌حساب (رفع T-R44-3): خوشه‌های احتمالی تکراری —
 *  عنوان نرمال‌شده یکسان یا کد ملی یکسان (غیرخالی) */
export function fuzzyPartnerDuplicates(partners: Partner[]): PartnerCluster[] {
  const groups = new Map<string, Partner[]>();
  const byNat = new Map<string, Partner[]>();
  for (const p of partners) {
    const key = normalizeTitle(p.title);
    if (key) {
      const arr = groups.get(key) || [];
      arr.push(p);
      groups.set(key, arr);
    }
    const nid = (p as any).nationalId ? String((p as any).nationalId) : '';
    if (nid && nid.length >= 8) {
      const arr = byNat.get(nid) || [];
      arr.push(p);
      byNat.set(nid, arr);
    }
  }
  const seen = new Set<string>();
  const out: PartnerCluster[] = [];
  for (const [key, arr] of groups) {
    if (arr.length < 2) continue;
    const ids = arr.map(p => p.id);
    ids.forEach(i => seen.add(i));
    out.push({ key, partnerIds: ids, titles: arr.map(p => p.title), sameNationalId: false });
  }
  /* شواهد کد ملی: اگر همه اعضای خوشهٔ عنوانی کد ملی یکسان دارند → پرچم را روشن کن؛
     در غیر این صورت خوشهٔ جدید فقط برای جفت‌های دست‌نخورده */
  for (const [nid, arr] of byNat) {
    if (arr.length < 2) continue;
    const existing = out.find(c => arr.every(p => c.partnerIds.includes(p.id)));
    if (existing) { existing.sameNationalId = true; continue; }
    if (arr.every(p => seen.has(p.id))) continue;
    arr.forEach(p => seen.add(p.id));
    out.push({ key: 'nid:' + nid, partnerIds: arr.map(p => p.id), titles: arr.map(p => p.title), sameNationalId: true });
  }
  return out;
}
