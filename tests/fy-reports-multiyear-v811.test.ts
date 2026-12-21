/* ============================================================
   v8.1.1 — تست عمیق موتور گزارش‌های سنواتی (lib/fiscalClose.ts)
   ------------------------------------------------------------
   پوشش:
   ۱) قطعه‌بندی ماه‌شمار (monthSegments): مرز درست، برش اول/آخر، پوشش کامل بازه
   ۲) دوره‌های سال مالی (fyPeriods): ماهانه/فصلی/نیم‌سالانه/سالانه برای سال استاندارد
   ۳) سنجه‌های بازه (periodMetrics): فروش/خرید خالص با کسر برگشت، استثنای فاکتور نمایشی
      (قاعده مبدأ ماده ۴)، درآمد/هزینه فقط از اسناد قطعی/قفل، شمارش‌ها
   ۴) مقایسه هم‌تراز چندساله (multiYearCompare): سلول‌ها، سلول خالی خارج از سال، جمع کل
   ۵) خاصیت پارتیشن: جمع سلول‌های ماهانه == جمع سالانه — برای همه سنجه‌ها و هر دو سال
   ۶) بازه دلخواه عبوری از مرز سال‌ها (rangeSeries) — هم‌ارزی با periodMetrics کل بازه
   ۷) deltaPct — شامل مبدأ صفر → null
   ۸) سود و زیان مختص سال (profitAndLossOfFy) — بدون نشت بین‌سال
   اعداد همه دست‌محاسبه‌شده‌اند (بدون استفاده از تابع تحت تست برای تولید انتظار).
   ============================================================ */
import { describe, it, expect } from 'vitest';
import {
  monthSegments, fyPeriods, periodMetrics, multiYearCompare, rangeSeries,
  deltaPct, sumMetrics, profitAndLossOfFy, EMPTY_METRICS,
  type FyMetrics,
} from '../lib/fiscalClose';
import { FiscalYear, Account, Sanad, Invoice, validateFiscalYearsForCreate } from '../lib/rules';
import { seedAccounts, fillMissing, addSanadAuto } from '../lib/store';

const FY1403: FiscalYear = { id: 'fy1403', title: 'سال مالی ۱۴۰۳', start: '1403/01/01', end: '1403/12/29', status: 'open' };
const FY1404: FiscalYear = { id: 'fy1404', title: 'سال مالی ۱۴۰۴', start: '1404/01/01', end: '1404/12/30', status: 'open' };

/* ---------------- صحنهٔ آزمون — اعداد دست‌محاسبه ----------------
   فاکتورها:
   #1  1403/02/15 فروش qty10×1000 تخفیف 0 → خالص 10,000
   #2  1403/05/10 فروش qty5×2000 تخفیف 500 → خالص 9,500
   #3  1403/08/02 برگشت از فروش qty2×1000 → خالص 2,000 (از فروش کسر)
   #4  1403/03/20 خرید qty8×900 → خالص 7,200
   #5  1403/12/28 خرید qty3×500 تخفیف 100 → خالص 1,400
   #D  1403/04/04 فروش نمایشی (fromMoveId) خالص 9,999 → باید نادیده گرفته شود
   #6  1404/01/20 فروش → خالص 30,000
   #7  1404/07/07 فروش → خالص 12,000
   #8  1404/03/03 خرید → خالص 9,000
   اسناد قطعی:
   A  1403/02/15 درآمد فروش 10,000
   B  1403/03/20 هزینه خرید 7,200
   C  1403/07/01 هزینه حقوق 5,000
   D  1403/06/06 هزینه پیش‌نویس 777 → هرگز در گزارش نیست
   E  1404/02/10 درآمد فروش 30,000
   F  1404/08/01 هزینه حقوق 4,000
   انتظار ۱۴۰۳: فروش خالص 17,500 | خرید خالص 8,600 | درآمد 10,000 | هزینه 12,200 | سود −2,200 | شمارش فروش 2 | خرید 2
   انتظار ۱۴۰۴: فروش خالص 42,000 | خرید خالص 9,000 | درآمد 30,000 | هزینه 4,000 | سود 26,000 | شمارش فروش 2 | خرید 1
--------------------------------------------------------------- */

function inv(id: string, date: string, kind: Invoice['kind'], rows: { qty: number; price: number; discount?: number; vatable?: boolean; vatRate?: number }[], fromMoveId?: string): Invoice {
  return {
    id, no: 1, date, kind, partnerId: 'p1', desc: '',
    rows: rows.map((r, i) => ({ id: id + '-' + i, itemId: 'it' + i, qty: r.qty, price: r.price, discount: r.discount || 0, vatRate: r.vatRate || 0, vatable: r.vatable || false })),
    fromMoveId,
  };
}

function buildScenario() {
  const data = fillMissing(undefined);
  data.accounts = seedAccounts();
  const invoices: Invoice[] = [
    inv('i1', '1403/02/15', 'sell', [{ qty: 10, price: 1000 }]),
    inv('i2', '1403/05/10', 'sell', [{ qty: 5, price: 2000, discount: 500, vatable: true, vatRate: 10 }]),
    inv('i3', '1403/08/02', 'sellReturn', [{ qty: 2, price: 1000 }]),
    inv('i4', '1403/03/20', 'buy', [{ qty: 8, price: 900 }]),
    inv('i5', '1403/12/28', 'buy', [{ qty: 3, price: 500, discount: 100 }]),
    inv('iD', '1403/04/04', 'sell', [{ qty: 9, price: 1111 }], 'mv-x'),
    inv('i6', '1404/01/20', 'sell', [{ qty: 30, price: 1000 }]),
    inv('i7', '1404/07/07', 'sell', [{ qty: 12, price: 1000 }]),
    inv('i8', '1404/03/03', 'buy', [{ qty: 9, price: 1000 }]),
  ];
  data.invoices = invoices;

  const acc = (code: string) => data.accounts.find(a => a.code === code && a.isLeaf)!.id;
  const ar = acc('110401'), sales = acc('410101'), purch = acc('510101'), salary = acc('520101'), ap = acc('210101'), bank = acc('110201');
  const sanad = (date: string, rows: { accountId: string; bed?: number; bes?: number }[], status: 'final' | 'draft' = 'final') => {
    const auto = addSanadAuto(data, rows.map(r => ({ accountId: r.accountId, desc: 'ردیف', bed: r.bed || 0, bes: r.bes || 0 })), date, 'آزمون', 'آزمون');
    data.sanads = auto.sanads.map(s => (s.id === auto.sanad.id ? { ...s, status } : s));
  };
  sanad('1403/02/15', [{ accountId: ar, bed: 10000 }, { accountId: sales, bes: 10000 }]);
  sanad('1403/03/20', [{ accountId: purch, bed: 7200 }, { accountId: ap, bes: 7200 }]);
  sanad('1403/07/01', [{ accountId: salary, bed: 5000 }, { accountId: bank, bes: 5000 }]);
  sanad('1403/06/06', [{ accountId: salary, bed: 777 }, { accountId: bank, bes: 777 }], 'draft');
  sanad('1404/02/10', [{ accountId: ar, bed: 30000 }, { accountId: sales, bes: 30000 }]);
  sanad('1404/08/01', [{ accountId: salary, bed: 4000 }, { accountId: bank, bes: 4000 }]);
  return data;
}

const inputOf = (data: ReturnType<typeof buildScenario>) => ({ sanads: data.sanads as Sanad[], invoices: data.invoices, accounts: data.accounts as Account[] });

const near = (a: number, b: number) => Math.abs(a - b) < 0.001;

describe('قطعه‌بندی ماه‌شمار (monthSegments)', () => {
  it('بازه یک سال استاندارد: ۱۲ قطعه ماه کامل با مرز درست', () => {
    const segs = monthSegments('1403/01/01', '1403/12/29');
    expect(segs.length).toBe(12);
    expect(segs[0]).toEqual({ label: expect.any(String), from: '1403/01/01', to: '1403/01/31' });
    expect(segs[0].label).toContain('فروردین');
    expect(segs[6].from).toBe('1403/07/01');
    expect(segs[11].from).toBe('1403/12/01');
    expect(segs[11].to).toBe('1403/12/29'); /* برش به پایان سال مالی */
  });

  it('بازه شروع از وسط ماه و عبور از مرز سال — بدون فاصله و بدون هم‌پوشانی', () => {
    const segs = monthSegments('1403/05/12', '1404/02/10');
    expect(segs.length).toBe(10);
    expect(segs[0].from).toBe('1403/05/12');
    expect(segs[0].to).toBe('1403/05/31');
    expect(segs[1].from).toBe('1403/06/01');
    expect(segs[8].from).toBe('1404/01/01');
    expect(segs[8].to).toBe('1404/01/31');
    expect(segs[9].from).toBe('1404/02/01');
    expect(segs[9].to).toBe('1404/02/10'); /* برش آخر */
    /* پیوستگی: هر قطعه درست بعد از قطعه قبل شروع می‌شود */
    for (let i = 1; i < segs.length; i++) {
      const prevLast = segs[i - 1].to;
      expect(segs[i].from <= prevLast).toBe(false);
    }
    /* پوشش کامل: اولین from == بازه و آخرین to == بازه */
    expect(segs[0].from).toBe('1403/05/12');
    expect(segs[segs.length - 1].to).toBe('1404/02/10');
  });

  it('بازه نامعتبر → خالی', () => {
    expect(monthSegments('1404/05/01', '1403/05/01')).toEqual([]);
    expect(monthSegments('نامعتبر', '1403/05/01')).toEqual([]);
  });
});

describe('دوره‌های سال مالی (fyPeriods)', () => {
  it('ماهانه: ۱۲ دوره با برچسب ماه شمسی', () => {
    const ps = fyPeriods(FY1403, 'month');
    expect(ps.length).toBe(12);
    expect(ps[0]).toEqual({ index: 1, label: expect.stringContaining('فروردین'), from: '1403/01/01', to: '1403/01/31' });
    expect(ps[11].to).toBe('1403/12/29');
  });
  it('فصلی: ۴ دوره — فصل ۲ از ۱۴۰۳/۰۴/۰۱ تا ۱۴۰۳/۰۶/۳۱', () => {
    const ps = fyPeriods(FY1403, 'quarter');
    expect(ps.length).toBe(4);
    expect(ps[1].from).toBe('1403/04/01');
    expect(ps[1].to).toBe('1403/06/31');
  });
  it('نیم‌سالانه: ۲ دوره — نیم‌سال دوم تا پایان واقعی سال', () => {
    const ps = fyPeriods(FY1404, 'half');
    expect(ps.length).toBe(2);
    expect(ps[1].from).toBe('1404/07/01');
    expect(ps[1].to).toBe('1404/12/30');
  });
  it('سالانه: یک دوره کل سال', () => {
    const ps = fyPeriods(FY1403, 'year');
    expect(ps).toEqual([{ index: 1, label: FY1403.title, from: '1403/01/01', to: '1403/12/29' }]);
  });

  it('تاب‌آوری: سال مالی با تاریخ پایان نامعتبر تقویمی (1404/12/30 — اسفند سال غیرکبیسه) خالی نمی‌شود', () => {
    /* دادهٔ واقعی می‌تواند چنین سالی داشته باشد (کدینگ قدیمی اعتبارسنجی تقویمی نداشت) —
       موتور باید تحلیل ملایم کند و پوشش بازه کامل بماند، نه اینکه بی‌صدا گزارش خالی بدهد */
    const fyBad: FiscalYear = { id: 'fy-bad', title: 'سال با پایان نامعتبر', start: '1404/01/01', end: '1404/12/30', status: 'open' };
    const ps = fyPeriods(fyBad, 'month');
    expect(ps.length).toBe(12);
    expect(ps[0].from).toBe('1404/01/01');
    expect(ps[11].to).toBe('1404/12/30'); /* قطعه آخر تا مرز گسترش می‌یابد — بدون روز گمشده */
    const psQ = fyPeriods(fyBad, 'quarter');
    expect(psQ.length).toBe(4);
    expect(psQ[3].to).toBe('1404/12/30');
  });
});

describe('سنجه‌های بازه (periodMetrics) — اعداد دست‌محاسبه', () => {
  const data = buildScenario();
  const input = inputOf(data);

  it('ماه فروردین ۱۴۰۳: فروش ۱۰٬۰۰۰ و درآمد ۱۰٬۰۰۰', () => {
    const m = periodMetrics(input, '1403/01/01', '1403/01/31');
    expect(m.salesNet).toBe(0);
    const m2 = periodMetrics(input, '1403/02/01', '1403/02/31');
    expect(m2.salesNet).toBe(10_000);
    expect(m2.revenue).toBe(10_000);
    expect(m2.expense).toBe(0);
    expect(m2.net).toBe(10_000);
    expect(m2.sellCount).toBe(1);
    expect(m2.sanadCount).toBe(1);
  });

  it('فاکتور نمایشی حواله (fromMoveId) شمرده نمی‌شود — قاعده مبدأ ماده ۴', () => {
    const m = periodMetrics(input, '1403/04/01', '1403/04/30');
    expect(m.salesNet).toBe(0); /* فقط iD (نمایشی) در این ماه است */
    expect(m.sellCount).toBe(0);
  });

  it('ماه خرداد ۱۴۰۳: خرید ۷٬۲۰۰ و هزینه ۷٬۲۰۰ — پیش‌نویس ۷۷۷ دیده نمی‌شود', () => {
    const m = periodMetrics(input, '1403/03/01', '1403/03/31');
    expect(m.purchasesNet).toBe(7_200);
    expect(m.expense).toBe(7_200);
    expect(m.net).toBe(-7_200);
    expect(m.buyCount).toBe(1);
    expect(m.expense).not.toBe(7_977);
  });

  it('برگشت از فروش از فروش خالص کسر می‌شود (ماه مرداد ۱۴۰۳ = −۲٬۰۰۰)', () => {
    const m = periodMetrics(input, '1403/08/01', '1403/08/31');
    expect(m.salesNet).toBe(-2_000);
  });

  it('کل سال ۱۴۰۳ در برابر کل سال ۱۴۰۴ — بدون نشت بین‌سال', () => {
    const m1403 = periodMetrics(input, FY1403.start, FY1403.end);
    expect(m1403.salesNet).toBe(17_500);
    expect(m1403.purchasesNet).toBe(8_600);
    expect(m1403.revenue).toBe(10_000);
    expect(m1403.expense).toBe(12_200);
    expect(m1403.net).toBe(-2_200);
    expect(m1403.sellCount).toBe(2);
    expect(m1403.buyCount).toBe(2);
    const m1404 = periodMetrics(input, FY1404.start, FY1404.end);
    expect(m1404.salesNet).toBe(42_000);
    expect(m1404.purchasesNet).toBe(9_000);
    expect(m1404.revenue).toBe(30_000);
    expect(m1404.expense).toBe(4_000);
    expect(m1404.net).toBe(26_000);
    expect(m1404.sellCount).toBe(2);
    expect(m1404.buyCount).toBe(1);
  });

  it('بازه خالی → همه سنجه‌ها صفر', () => {
    const m = periodMetrics(input, '1410/01/01', '1410/12/29');
    expect(m).toEqual(EMPTY_METRICS);
  });
});

describe('مقایسه هم‌تراز چندساله (multiYearCompare)', () => {
  const data = buildScenario();
  const input = inputOf(data);

  it('فصلی: سلول‌های هر فصل هر سال دقیقاً با محاسبه مستقل برابر است', () => {
    const cmp = multiYearCompare(input, [FY1403, FY1404], 'quarter');
    expect(cmp.periods.length).toBe(4);
    expect(cmp.years.length).toBe(2);
    expect(cmp.years[0].fy.id).toBe('fy1403');
    /* ۱۴۰۳ فصل ۲: فروش ۹٬۵۰۰ (ماه ۵) + خرید ۰ + هزینه ۰ */
    expect(cmp.years[0].cells[1]!.salesNet).toBe(9_500);
    /* ۱۴۰۳ فصل ۴: خرید ۱٬۴۰۰ (ماه ۱۲) */
    expect(cmp.years[0].cells[3]!.purchasesNet).toBe(1_400);
    /* ۱۴۰۴ فصل ۱: فروش ۳۰٬۰۰۰ */
    expect(cmp.years[1].cells[0]!.salesNet).toBe(30_000);
    /* ۱۴۰۴ فصل ۳: فروش ۱۲٬۰۰۰ + هزینه ۴٬۰۰۰ */
    expect(cmp.years[1].cells[2]!.salesNet).toBe(12_000);
    expect(cmp.years[1].cells[2]!.expense).toBe(4_000);
    /* جمع کل سال‌ها */
    expect(cmp.years[0].total.salesNet).toBe(17_500);
    expect(cmp.years[0].total.net).toBe(-2_200);
    expect(cmp.years[1].total.net).toBe(26_000);
  });

  it('سالانه: یک دوره با جمع کل هر سال + ستون تغییر', () => {
    const cmp = multiYearCompare(input, [FY1403, FY1404], 'year');
    expect(cmp.periods.length).toBe(1);
    expect(cmp.years[0].cells[0]!.salesNet).toBe(17_500);
    expect(cmp.years[1].cells[0]!.salesNet).toBe(42_000);
    expect(deltaPct(cmp.years[1].total.salesNet, cmp.years[0].total.salesNet)).toBe(140);
  });

  it('خاصیت پارتیشن: جمع سلول‌های ماهانه == جمع سالانه — برای همه سنجه‌ها و هر دو سال', () => {
    for (const g of ['month', 'quarter', 'half'] as const) {
      const cmp = multiYearCompare(input, [FY1403, FY1404], g);
      for (const y of cmp.years) {
        const year = periodMetrics(input, y.fy.start, y.fy.end);
        const sum = sumMetrics(y.cells.filter((c): c is FyMetrics => !!c));
        expect(sum.salesNet).toBe(year.salesNet);
        expect(sum.purchasesNet).toBe(year.purchasesNet);
        expect(sum.revenue).toBe(year.revenue);
        expect(sum.expense).toBe(year.expense);
        expect(sum.net).toBe(year.net);
        expect(sum.sellCount).toBe(year.sellCount);
        expect(sum.buyCount).toBe(year.buyCount);
        expect(sum.sanadCount).toBe(year.sanadCount);
      }
    }
  });

  it('بدون سال مالی → خالی', () => {
    expect(multiYearCompare(input, [], 'month').years).toEqual([]);
  });
});

describe('بازه دلخواه عبوری از مرز سال‌ها (rangeSeries)', () => {
  const data = buildScenario();
  const input = inputOf(data);

  it('سری ماهانه ۱۴۰۳/۰۵/۱۲ تا ۱۴۰۴/۰۲/۱۰ — هم‌ارز دقیق سنجه کل بازه', () => {
    const series = rangeSeries(input, '1403/05/12', '1404/02/10');
    expect(series.length).toBe(10);
    const sum = sumMetrics(series.map(r => r.metrics));
    const whole = periodMetrics(input, '1403/05/12', '1404/02/10');
    expect(sum.salesNet).toBe(whole.salesNet);
    expect(sum.purchasesNet).toBe(whole.purchasesNet);
    expect(sum.revenue).toBe(whole.revenue);
    expect(sum.expense).toBe(whole.expense);
    expect(sum.net).toBe(whole.net);
    expect(sum.sellCount).toBe(whole.sellCount);
    /* ماه دی ۱۴۰۳ (قطعه ۸) خرید ۱٬۴۰۰ دارد */
    expect(series[7].metrics.purchasesNet).toBe(1_400);
    /* ماه بهمن ۱۴۰۴؟ — آخرین قطعه ۱۴۰۴/۰۲/۰۱..۰۲/۱۰ خالی است */
    expect(series[9].metrics.salesNet).toBe(0);
  });

  it('بازه نامعتبر → خالی', () => {
    expect(rangeSeries(input, '1404/01/01', '1403/01/01')).toEqual([]);
  });
});

describe('deltaPct', () => {
  it('درصد تغییر با یک رقم اعشار', () => {
    expect(deltaPct(42000, 17500)).toBe(140);
    expect(deltaPct(110, 100)).toBe(10);
    expect(deltaPct(90, 100)).toBe(-10);
    expect(deltaPct(-2000, -1000)).toBe(-100); /* عمق زیان */
  });
  it('مبدأ صفر → null (نمایش «—»)', () => {
    expect(deltaPct(500, 0)).toBeNull();
    expect(deltaPct(0, 0)).toBeNull();
    expect(deltaPct(0, 100)).toBe(-100);
  });
});

describe('سود و زیان مختص سال (profitAndLossOfFy)', () => {
  it('هر سال فقط درآمد/هزینه بازه خودش — سال ۱۴۰۴ سود ۲۶٬۰۰۰ و ۱۴۰۳ زیان ۲٬۲۰۰', () => {
    const data = buildScenario();
    const p1403 = profitAndLossOfFy({ sanads: data.sanads, accounts: data.accounts }, FY1403);
    expect(p1403.totalRevenues).toBe(10_000);
    expect(p1403.totalExpenses).toBe(12_200);
    expect(p1403.net).toBe(-2_200);
    const p1404 = profitAndLossOfFy({ sanads: data.sanads, accounts: data.accounts }, FY1404);
    expect(p1404.totalRevenues).toBe(30_000);
    expect(p1404.totalExpenses).toBe(4_000);
    expect(p1404.net).toBe(26_000);
    near(p1404.net, 26000);
  });
});

describe('اعتبارسنجی تقویمی سال مالی (v8.1.1)', () => {
  it('تاریخ پایان نامعتبر تقویمی در ایجاد سال مالی مسدود می‌شود', () => {
    expect(validateFiscalYearsForCreate([], '1404/01/01', '1404/12/30').ok).toBe(false);
    expect(validateFiscalYearsForCreate([], '1403/01/01', '1403/12/29').ok).toBe(true);
    expect(validateFiscalYearsForCreate([], '1403/01/01', '1403/12/30').ok).toBe(true); /* ۱۴۰۳ کبیسه است — ۱۲/۳۰ معتبر */
    expect(validateFiscalYearsForCreate([], '1404/01/01', '1404/13/01').ok).toBe(false);
    expect(validateFiscalYearsForCreate([], '1404/01/01', '1404/12/29').ok).toBe(true);
  });
});
