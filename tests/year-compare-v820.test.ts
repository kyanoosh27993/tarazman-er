/* مأموریت سال مالی v8.2.0 — تست عمیق گزارش مقایسه‌ای بین سال‌های مالی:
 * پرامپت مالک: «کلیه گزارشات مقایسه‌ای بین سال‌های مالی، چه مالی و چه عملکردی، باید شامل
 * تمام سال‌های مالی باشد و به‌صورت ماهانه، فصلی، نیم‌سالانه، سالانه و بازه دلخواه کاربر
 * بتواند مقایسه انجام دهد»
 * پوشش: تفکیک دوره‌ها (۱۲ماه/۴فصل/۲نیم‌سال/سالانه/دلخواه + بریدن بازه + طول ماه‌ها)
 * + سنجه‌ها (فروش/خرید/برگشت/درآمد/هزینه/سود/خزانه/شمارش) + ماتریس چندساله */
import { describe, it, expect } from 'vitest';
import {
  comparePeriods, comparisonMetricValue, comparisonMatrix,
  COMPARE_BASIS_LABEL, COMPARE_METRIC_LABEL,
  type FiscalYear, type Account, type Sanad, type Invoice, type TreasuryDoc, type InvoiceRow,
} from '../lib/rules';
import { FY_REF_PL } from '../lib/rules';
import { monthLength } from '../lib/jalali';

const fy = (id: string, title: string, start: string, end: string, status: 'open' | 'closed' = 'open'): FiscalYear =>
  ({ id, title, start, end, status });

const FYS = [
  fy('fy1404', 'سال مالی ۱۴۰۴', '1404/01/01', '1404/12/29'),
  fy('fy1405', 'سال مالی ۱۴۰۵', '1405/01/01', '1405/12/29'),
];

/* ---------- تفکیک دوره‌ها ---------- */
describe('comparePeriods — تفکیک دوره‌های مقایسه', () => {
  it('ماهانه: ۱۲ دوره با مرزهای درست طول ماه‌ها (از monthLength)', () => {
    const ps = comparePeriods('monthly', '1405/01/01', '1405/12/29');
    expect(ps).toHaveLength(12);
    expect(ps[0]).toMatchObject({ label: 'فروردین', from: '1405/01/01', to: '1405/01/31' });
    expect(ps[2].from).toBe('1405/03/01');
    expect(ps[11].to).toBe(`1405/12/${monthLength(1405, 12)}`); /* اسفند عادی/کبیسه */
    /* پوشش پیوسته — پایان هر دوره = روز پایانی ماه قبلِ شروع دورهٔ بعد */
    for (let i = 1; i < ps.length; i++) {
      const [y, m] = ps[i].from.split('/').map(Number);
      const pm = m - 1;
      expect(ps[i].from.endsWith('/01')).toBe(true);
      expect(ps[i - 1].to).toBe(`${y}/${String(pm).padStart(2, '0')}/${monthLength(y, pm)}`);
    }
  });

  it('ماهانه با بازهٔ ناقص: دوره‌های خارج بازه حذف و مرزها بریده می‌شوند', () => {
    const ps = comparePeriods('monthly', '1405/03/15', '1405/07/20');
    expect(ps).toHaveLength(5); /* خرداد تا مهر */
    expect(ps[0].from).toBe('1405/03/15'); /* بریده از شروع */
    expect(ps[0].to).toBe('1405/03/31');
    expect(ps[4].to).toBe('1405/07/20');
    expect(ps[4].label).toBe('مهر');
  });

  it('فصلی: ۴ دوره — نیم‌سالانه: ۲ دوره — سالانه: ۱ دوره — دلخواه: ۱ دوره', () => {
    expect(comparePeriods('quarterly', '1405/01/01', '1405/12/29')).toHaveLength(4);
    const q = comparePeriods('quarterly', '1405/01/01', '1405/12/29');
    expect(q[0].to).toBe('1405/03/31');
    expect(q[3].from).toBe('1405/10/01');
    const h = comparePeriods('half', '1405/01/01', '1405/12/29');
    expect(h).toHaveLength(2);
    expect(h[0].to).toBe('1405/06/31');
    expect(h[1].from).toBe('1405/07/01');
    const y = comparePeriods('yearly', '1405/01/01', '1405/12/29');
    expect(y).toHaveLength(1);
    expect(y[0]).toMatchObject({ from: '1405/01/01', to: '1405/12/29' });
    const c = comparePeriods('custom', '1405/02/10', '1405/05/25');
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ from: '1405/02/10', to: '1405/05/25' });
  });

  it('اسفند کبیسه — پایان دورهٔ ۱۲ = ۳۰', () => {
    /* ۱۴۰۳ کبیسه است (jalaali) — monthLength(1403,12)=30 */
    const ps = comparePeriods('monthly', '1403/01/01', `1403/12/${monthLength(1403, 12)}`);
    expect(ps).toHaveLength(12);
    expect(ps[11].to).toBe(`1403/12/${monthLength(1403, 12)}`);
  });

  it('برچسب‌های پایه و سنجه‌ها تعریف‌شده‌اند', () => {
    expect(COMPARE_BASIS_LABEL.monthly).toBe('ماهانه');
    expect(COMPARE_BASIS_LABEL.quarterly).toBe('فصلی');
    expect(COMPARE_BASIS_LABEL.half).toBe('نیم‌سالانه');
    expect(COMPARE_BASIS_LABEL.yearly).toBe('سالانه');
    expect(COMPARE_BASIS_LABEL.custom).toBe('بازه دلخواه');
    expect(COMPARE_METRIC_LABEL.sales).toContain('فروش');
    expect(COMPARE_METRIC_LABEL.netProfit).toContain('سود');
  });
});

/* ---------- دادهٔ ماتریس ---------- */
const accounts: Account[] = [
  { id: 'acc-bank', code: '1001', title: 'بانک', level: 4, parentId: null, kind: 'debtor', group: 'asset', isLeaf: true },
  { id: 'acc-3102', code: '310201', title: 'سود و زیان انباشته', level: 4, parentId: null, kind: 'both', group: 'equity', isLeaf: true },
  { id: 'acc-rev', code: '4001', title: 'درآمد', level: 4, parentId: null, kind: 'creditor', group: 'income', isLeaf: true },
  { id: 'acc-exp', code: '5001', title: 'هزینه', level: 4, parentId: null, kind: 'debtor', group: 'expense', isLeaf: true },
];

let n = 0;
function sanad(date: string, rows: { accountId: string; bed?: number; bes?: number }[], status: Sanad['status'] = 'locked', ref?: string): Sanad {
  n++;
  return { id: 's' + n, no: n, date, desc: 'تست', rows: rows.map((r, i) => ({ id: `r${n}_${i}`, accountId: r.accountId, desc: '', bed: r.bed || 0, bes: r.bes || 0 })), status, auto: true, ref, aatf: n };
}

function inv(date: string, kind: Invoice['kind'], rows: InvoiceRow[]): Invoice {
  n++;
  return { id: 'inv' + n, no: n, date, kind, partnerId: 'p1', rows, desc: '' };
}

function treasury(date: string, type: 'receive' | 'pay', amount: number): TreasuryDoc {
  n++;
  return { id: 'tr' + n, no: n, date, type, method: 'cash', treasuryAccId: 'acc-bank', counterAccId: 'acc-rev', amount, desc: '' };
}

function buildData() {
  const invoices: Invoice[] = [
    inv('1404/02/15', 'sell', [{ id: 'i1', itemId: 'it1', qty: 2, price: 60, discount: 20, vatRate: 0, vatable: false }]), /* خالص ۱۰۰ */
    inv('1405/03/10', 'sell', [{ id: 'i2', itemId: 'it1', qty: 1, price: 300, discount: 0, vatRate: 0, vatable: false }]), /* خالص ۳۰۰ */
    inv('1405/04/01', 'buy', [{ id: 'i3', itemId: 'it1', qty: 1, price: 50, discount: 0, vatRate: 0, vatable: false }]), /* خالص ۵۰ */
    inv('1405/05/20', 'sellReturn', [{ id: 'i4', itemId: 'it1', qty: 1, price: 30, discount: 0, vatRate: 0, vatable: false }]), /* برگشت ۳۰ */
    inv('1405/05/25', 'sell', [{ id: 'i5', itemId: 'it1', qty: 1, price: 70, discount: 0, vatRate: 0, vatable: false }]), /* خالص ۷۰ */
  ];
  const sanads: Sanad[] = [
    /* ۱۴۰۴: درآمد ۸۰۰ (ماه ۵) و هزینه ۲۰۰ (ماه ۱۰) */
    sanad('1404/05/05', [{ accountId: 'acc-bank', bed: 800 }, { accountId: 'acc-rev', bes: 800 }]),
    sanad('1404/10/02', [{ accountId: 'acc-exp', bed: 200 }, { accountId: 'acc-bank', bes: 200 }]),
    /* سند ماشین‌کاری بستن سال ۱۴۰۴ — نباید در سنجه‌های عملیاتی شمرده شود */
    sanad('1404/12/29', [{ accountId: 'acc-rev', bed: 800 }, { accountId: 'acc-exp', bes: 200 }, { accountId: 'acc-3102', bes: 600 }], 'locked', FY_REF_PL),
    /* ۱۴۰۵: درآمد ۵۰۰ (ماه ۷) */
    sanad('1405/07/11', [{ accountId: 'acc-bank', bed: 500 }, { accountId: 'acc-rev', bes: 500 }], 'final'),
    /* پیش‌نویس — در هیچ سنجه‌ای شمرده نمی‌شود */
    sanad('1405/09/01', [{ accountId: 'acc-bank', bed: 999 }, { accountId: 'acc-rev', bes: 999 }], 'draft'),
  ];
  const treasuries: TreasuryDoc[] = [
    treasury('1405/06/01', 'receive', 700),
    treasury('1405/08/01', 'pay', 250),
    treasury('1404/11/01', 'receive', 120),
  ];
  return { sanads, invoices, treasuries, accounts };
}

/* ---------- سنجه‌ها ---------- */
describe('comparisonMetricValue — سنجه‌ها در بازه', () => {
  const data = buildData();

  it('فروش خالص از فاکتورهای فروش (بدون مالیات) در بازهٔ دقیق', () => {
    expect(comparisonMetricValue('sales', data, '1404/02/01', '1404/02/29')).toBe(100);
    expect(comparisonMetricValue('sales', data, '1405/03/01', '1405/03/31')).toBe(300);
    expect(comparisonMetricValue('sales', data, '1405/05/01', '1405/05/31')).toBe(70); /* برگشت جدا شمرده می‌شود */
    expect(comparisonMetricValue('sales', data, '1404/01/01', '1404/12/29')).toBe(100);
  });

  it('خرید و برگشت‌ها', () => {
    expect(comparisonMetricValue('purchases', data, '1405/04/01', '1405/04/31')).toBe(50);
    expect(comparisonMetricValue('salesReturn', data, '1405/05/01', '1405/05/31')).toBe(30);
    expect(comparisonMetricValue('buyReturn', data, '1405/01/01', '1405/12/29')).toBe(0);
  });

  it('درآمد/هزینه/سود از اسناد قطعی — اسناد بستن سال و پیش‌نویس وارد نمی‌شوند', () => {
    /* ۱۴۰۴: اگر سند ماشین‌کاری حذف نشده بود درآمد صفر می‌شد — نباید صفر باشد */
    expect(comparisonMetricValue('income', data, '1404/01/01', '1404/12/29')).toBe(800);
    expect(comparisonMetricValue('expense', data, '1404/01/01', '1404/12/29')).toBe(200);
    expect(comparisonMetricValue('netProfit', data, '1404/01/01', '1404/12/29')).toBe(600);
    /* ۱۴۰۵: پیش‌نویس ۹۹۹ نباید داخل باشد */
    expect(comparisonMetricValue('income', data, '1405/01/01', '1405/12/29')).toBe(500);
    expect(comparisonMetricValue('netProfit', data, '1405/01/01', '1405/12/29')).toBe(500);
  });

  it('خزانه: دریافت/پرداخت در بازه', () => {
    expect(comparisonMetricValue('treasuryIn', data, '1405/01/01', '1405/12/29')).toBe(700);
    expect(comparisonMetricValue('treasuryOut', data, '1405/01/01', '1405/12/29')).toBe(250);
    expect(comparisonMetricValue('treasuryIn', data, '1404/01/01', '1404/12/29')).toBe(120);
  });

  it('شمارش اسناد (بدون ماشین‌کاری/پیش‌نویس) و شمارش فاکتورها', () => {
    expect(comparisonMetricValue('sanadCount', data, '1404/01/01', '1404/12/29')).toBe(2); /* سند ماشین‌کاری حذف */
    expect(comparisonMetricValue('sanadCount', data, '1405/01/01', '1405/12/29')).toBe(1); /* پیش‌نویس حذف */
    expect(comparisonMetricValue('invoiceCount', data, '1405/01/01', '1405/12/29')).toBe(4);
    expect(comparisonMetricValue('invoiceCount', data, '1404/01/01', '1404/12/29')).toBe(1);
  });
});

/* ---------- ماتریس کامل ---------- */
describe('comparisonMatrix — ماتریس چندساله', () => {
  const data = buildData();

  it('ماهانه دو ساله: هر سال ستون خودش را دارد و دوره‌ها هم‌شمارند', () => {
    const { periods, seriesByMetric } = comparisonMatrix({
      data, fys: FYS, basis: 'monthly', metrics: ['sales', 'netProfit'],
    });
    expect(periods).toHaveLength(12);
    const sales = seriesByMetric.sales!;
    expect(sales).toHaveLength(2);
    expect(sales[0].fyId).toBe('fy1404'); /* مرتب بر اساس شروع */
    expect(sales[0].values[1]).toBe(100); /* اردیبهشت ۱۴۰۴ */
    expect(sales[1].values[2]).toBe(300); /* خرداد ۱۴۰۵ */
    expect(sales[1].values[4]).toBe(70);
    expect(sales[0].values[11]).toBe(0);
    const np = seriesByMetric.netProfit!;
    expect(np[0].values[4]).toBe(800); /* مرداد ۱۴۰۴ درآمد */
    expect(np[0].values[9]).toBe(-200); /* دی ۱۴۰۴ هزینه */
    expect(np[0].total).toBe(600); /* سود خالص ۱۴۰۴ */
    expect(np[1].total).toBe(500);
  });

  it('فصلی/نیم‌سالانه/سالانه: جمع دوره‌ها = جمع سال', () => {
    for (const basis of ['quarterly', 'half', 'yearly'] as const) {
      const { periods, seriesByMetric } = comparisonMatrix({ data, fys: FYS, basis, metrics: ['sales'] });
      const s1405 = seriesByMetric.sales!.find(x => x.fyId === 'fy1405')!;
      expect(s1405.total).toBe(370); /* ۳۰۰ + ۷۰ — برگشت جدا */
      expect(periods.length).toBe(basis === 'quarterly' ? 4 : basis === 'half' ? 2 : 1);
    }
    const { seriesByMetric: ym } = comparisonMatrix({ data, fys: FYS, basis: 'yearly', metrics: ['sales'] });
    expect(ym.sales!.find(x => x.fyId === 'fy1405')!.values[0]).toBe(370);
  });

  it('بازه دلخواه: به‌صورت نسبی در همهٔ سال‌ها اعمال می‌شود (جابجایی به سال هر سال مالی)', () => {
    const { periods, seriesByMetric } = comparisonMatrix({
      data, fys: FYS, basis: 'custom', metrics: ['sales', 'purchases', 'treasuryIn'],
      customRange: { from: '1405/03/01', to: '1405/08/30' }, /* آبان ۳۰ روز است */
    });
    expect(periods).toHaveLength(1);
    /* بازهٔ الگو از اولین سال (۱۴۰۴) با جابجایی نسبی: ۱۴۰۴/۰۳/۰۱ تا ۱۴۰۴/۰۸/۳۰ */
    expect(periods[0].from).toBe('1404/03/01');
    expect(periods[0].to).toBe('1404/08/30');
    const sales = seriesByMetric.sales!;
    expect(sales.find(x => x.fyId === 'fy1405')!.values[0]).toBe(370); /* خرداد ۳۰۰ + مرداد ۷۰ — بازهٔ خودش */
    expect(sales.find(x => x.fyId === 'fy1404')!.values[0]).toBe(0); /* فروش ۱۴۰۴ در اردیبهشت است — خارج پنجرهٔ ۳-۸ */
    expect(seriesByMetric.purchases!.find(x => x.fyId === 'fy1405')!.values[0]).toBe(50);
    expect(seriesByMetric.treasuryIn!.find(x => x.fyId === 'fy1405')!.values[0]).toBe(700);
  });

  it('بدون سال مالی: ماتریس خالی بدون خطا', () => {
    const { periods, seriesByMetric } = comparisonMatrix({ data, fys: [], basis: 'monthly', metrics: ['sales'] });
    expect(periods).toHaveLength(0);
    expect(seriesByMetric.sales).toHaveLength(0);
  });

  it('فیلتر سال: فقط سال‌های انتخابی در ستون‌ها می‌آیند («شامل تمام سال‌های مالی» = پیش‌فرض همه)', () => {
    const { seriesByMetric } = comparisonMatrix({ data, fys: [FYS[1]], basis: 'yearly', metrics: ['sales'] });
    expect(seriesByMetric.sales).toHaveLength(1);
    expect(seriesByMetric.sales![0].fyId).toBe('fy1405');
  });
});
