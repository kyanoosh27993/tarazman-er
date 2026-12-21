'use client';

/* گزارش مقایسه‌ای بین سال‌های مالی — مأموریت v8.2.0 (پرامپت مالک):
   «کلیه گزارشات مقایسه‌ای بین سال‌های مالی، چه مالی و چه عملکردی، باید شامل تمام سال‌های مالی
   باشد و به‌صورت ماهانه، فصلی، نیم‌سالانه، سالانه و بازه دلخواه کاربر بتواند مقایسه انجام دهد.»
   — پایه: comparePeriods/comparisonMatrix خالص در lib/rules.ts (تست‌شده)
   — همهٔ سال‌های مالی ثبت‌شده به‌صورت ستون مقایسه می‌آیند (انتخابی)
   — سنجه‌ها: فروش/خرید/برگشت‌ها (عملکردی) + درآمد/هزینه/سود (مالی) + خزانه + شمارش‌ها */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import {
  comparisonMatrix, comparePeriods, COMPARE_BASIS_LABEL, COMPARE_METRIC_LABEL,
  CompareBasis, CompareMetric, FiscalYear,
} from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, cmpDate } from '@/lib/jalali';
import { MetalButton, Panel, Select, Badge, DateInput } from '@/components/ui';
import { downloadCsv } from '@/lib/export';
import { saveTablePdf } from '@/lib/pdf';

const ALL_METRICS: CompareMetric[] = [
  'sales', 'purchases', 'salesReturn', 'buyReturn',
  'income', 'expense', 'netProfit',
  'treasuryIn', 'treasuryOut',
  'sanadCount', 'invoiceCount',
];

export default function YearCompare() {
  const { data, showToast, settings } = useStore();
  const fys = useMemo(() => [...(data.fiscalYears || [])].sort((a, b) => cmpDate(a.start, b.start)), [data.fiscalYears]);

  const [basis, setBasis] = useState<CompareBasis>('monthly');
  const [selectedFys, setSelectedFys] = useState<Record<string, boolean>>({});
  const [metrics, setMetrics] = useState<Record<CompareMetric, boolean>>(
    () => ALL_METRICS.reduce((acc, m) => ({ ...acc, [m]: m === 'sales' || m === 'purchases' || m === 'netProfit' }), {} as Record<CompareMetric, boolean>),
  );
  /* بازه دلخواه — پیش‌فرض: سال مالی فعال یا سال جاری */
  const activeFy = (data.fiscalYears || []).find(f => f.id === data.activeFiscalYearId) || fys[0] || null;
  const [customFrom, setCustomFrom] = useState(activeFy?.start || todayStr());
  const [customTo, setCustomTo] = useState(activeFy?.end || todayStr());

  const chosenFys: FiscalYear[] = fys.filter(f => selectedFys[f.id] !== false); /* پیش‌فرض: همهٔ سال‌ها */
  const chosenMetrics = ALL_METRICS.filter(m => metrics[m]);

  const matrix = useMemo(() => comparisonMatrix({
    data: { sanads: data.sanads, invoices: data.invoices, treasuries: data.treasuries, accounts: data.accounts },
    fys: chosenFys,
    basis,
    metrics: chosenMetrics,
    customRange: basis === 'custom' ? { from: customFrom, to: customTo } : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [data.sanads, data.invoices, data.treasuries, data.accounts, chosenFys, basis, chosenMetrics, customFrom, customTo]);

  const hasFys = fys.length > 0;
  const metricCount = chosenMetrics.length;
  const yearCount = chosenFys.length;

  /* خروجی CSV: هر ردیف = دوره، ستون‌ها = سنجه×سال */
  const exportCsv = () => {
    const headers = ['دوره', 'از', 'تا',
      ...chosenMetrics.flatMap(m => chosenFys.map(fy => `${COMPARE_METRIC_LABEL[m]} — ${fy.title}`))];
    const flatRows = matrix.periods.map(p => {
      const idx = matrix.periods.indexOf(p);
      const row: (string | number)[] = [p.label, p.from, p.to];
      for (const m of chosenMetrics) {
        for (const s of (matrix.seriesByMetric[m] || [])) row.push(s.values[idx] ?? 0);
      }
      return row;
    });
    downloadCsv(`مقایسه-سال‌های-مالی-${basis}`, headers, flatRows);
    showToast('فایل Excel (CSV) دانلود شد');
  };

  const exportPdf = async () => {
    try {
      const headers = ['دوره', ...chosenFys.map(fy => fy.title)];
      const rows = matrix.periods.map((p, idx) => [p.label, ...chosenFys.map(fy => {
        /* در PDF برای هر سال، سنجه‌های انتخابی با «مثبت/منفی» در یک سلول می‌آیند */
        return chosenMetrics.map(m => {
          const s = (matrix.seriesByMetric[m] || []).find(x => x.fyId === fy.id);
          return `${COMPARE_METRIC_LABEL[m]}: ${faNum(s?.values[idx] ?? 0)}`;
        }).join('  |  ');
      })]);
      await saveTablePdf({
        title: `گزارش مقایسه‌ای سال‌های مالی (${COMPARE_BASIS_LABEL[basis]})`,
        subtitle: `سنجه‌ها: ${chosenMetrics.map(m => COMPARE_METRIC_LABEL[m]).join('، ')} — واحد: ${settings.currency} — تاریخ گزارش: ${todayStr()}`,
        headers, rows, filename: 'مقایسه-سال‌های-مالی',
      });
      showToast('PDF ذخیره شد');
    } catch (err: any) {
      showToast(String(err?.message || 'چاپ PDF ناموفق بود'));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="chart" title="گزارش مقایسه‌ای بین سال‌های مالی — مالی و عملکردی">
        {!hasFys && (
          <div className="hint-box">
            هنوز سال مالی ثبت نشده است — ابتدا در ماژول «بستن سال مالی» سال‌های مالی را ثبت کنید.
            گزارش مقایسه‌ای روی تمام سال‌های مالی ثبت‌شده کار می‌کند.
          </div>
        )}
        {hasFys && (
          <>
            <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
              <Select value={basis} onChange={v => setBasis(v as CompareBasis)}
                options={(Object.keys(COMPARE_BASIS_LABEL) as CompareBasis[]).map(k => ({ value: k, label: COMPARE_BASIS_LABEL[k] }))} />
              {basis === 'custom' && (
                <>
                  <Field2 label="از تاریخ"><DateInput value={customFrom} onChange={setCustomFrom} ariaLabel="از تاریخ بازه دلخواه" /></Field2>
                  <Field2 label="تا تاریخ"><DateInput value={customTo} onChange={setCustomTo} ariaLabel="تا تاریخ بازه دلخواه" /></Field2>
                </>
              )}
              <MetalButton size="sm" icon="download" variant="green" onClick={exportCsv} disabled={!matrix.periods.length}>خروجی Excel</MetalButton>
              <MetalButton size="sm" icon="print" onClick={exportPdf} disabled={!matrix.periods.length}>چاپ PDF</MetalButton>
            </div>

            <div style={{ marginTop: 8 }}>
              <div className="muted" style={{ marginBottom: 4 }}>سال‌های مالی مقایسه (پیش‌فرض: تمام سال‌ها — «شامل تمام سال‌های مالی»):</div>
              <div className="toolbar" style={{ flexWrap: 'wrap', gap: 6 }}>
                {fys.map(fy => (
                  <MetalButton key={fy.id} size="sm" icon={chosenFys.some(f => f.id === fy.id) ? 'check' : 'close'}
                    variant={chosenFys.some(f => f.id === fy.id) ? 'green' : 'silver'}
                    onClick={() => setSelectedFys(v => ({ ...v, [fy.id]: v[fy.id] === false }))}
                    title={`${fy.start} تا ${fy.end}`}>
                    {fy.title}
                  </MetalButton>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="muted" style={{ marginBottom: 4 }}>سنجه‌های مقایسه (مالی + عملکردی):</div>
              <div className="toolbar" style={{ flexWrap: 'wrap', gap: 6 }}>
                {ALL_METRICS.map(m => (
                  <MetalButton key={m} size="sm" icon={metrics[m] ? 'check' : 'close'}
                    variant={metrics[m] ? 'green' : 'silver'}
                    onClick={() => setMetrics(v => ({ ...v, [m]: !v[m] }))}>
                    {COMPARE_METRIC_LABEL[m]}
                  </MetalButton>
                ))}
              </div>
            </div>

            {matrix.periods.length > 0 && yearCount > 0 && metricCount > 0 ? (
              <div style={{ overflowX: 'auto', marginTop: 12 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ position: 'sticky', right: 0 }}>دوره ({COMPARE_BASIS_LABEL[basis]})</th>
                      {chosenMetrics.map(m => (
                        <th key={m} colSpan={yearCount} style={{ textAlign: 'center' }}>{COMPARE_METRIC_LABEL[m]}</th>
                      ))}
                    </tr>
                    <tr>
                      <th style={{ position: 'sticky', right: 0 }} className="muted">بازه</th>
                      {chosenMetrics.map(m => chosenFys.map(fy => (
                        <th key={m + fy.id} className="muted" style={{ textAlign: 'left' }}>{fy.title}</th>
                      )))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrix.periods.map((p, idx) => (
                      <tr key={idx}>
                        <td style={{ position: 'sticky', right: 0 }}><b>{p.label}</b><br /><span className="muted mono">{faNum(p.from)} — {faNum(p.to)}</span></td>
                        {chosenMetrics.map(m => chosenFys.map(fy => {
                          const s = (matrix.seriesByMetric[m] || []).find(x => x.fyId === fy.id);
                          const v = s?.values[idx] ?? 0;
                          const isCount = m === 'sanadCount' || m === 'invoiceCount';
                          return (
                            <td key={m + fy.id} className={`num${v < 0 ? ' diff-bad' : ''}`} title={`${COMPARE_METRIC_LABEL[m]} — ${fy.title}`}>
                              {faNum(v)}
                              {!isCount && m === 'netProfit' && (v >= 0 ? <Badge kind="ok">سود</Badge> : v < 0 ? <Badge kind="bad">زیان</Badge> : null)}
                            </td>
                          );
                        }))}
                      </tr>
                    ))}
                    <tr>
                      <td style={{ position: 'sticky', right: 0 }}><b>جمع کل</b></td>
                      {chosenMetrics.map(m => chosenFys.map(fy => {
                        const s = (matrix.seriesByMetric[m] || []).find(x => x.fyId === fy.id);
                        return <td key={m + fy.id} className="num"><b>{faNum(s?.total ?? 0)}</b></td>;
                      }))}
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="hint-box" style={{ marginTop: 10 }}>
                {yearCount === 0 ? 'حداقل یک سال مالی را برای مقایسه انتخاب کنید.'
                  : metricCount === 0 ? 'حداقل یک سنجهٔ مقایسه را انتخاب کنید.'
                    : 'دوره‌ای در این بازه یافت نشد.'}
              </div>
            )}

            <div className="hint-box" style={{ marginTop: 10 }}>
              مقایسه بر اساس تقویم هر سال مالی انجام می‌شود: در «ماهانه» ۱۲ ماه شمسی، «فصلی» ۴ فصل، «نیم‌سالانه» دو نیم‌سال و
              «سالانه» کل هر سال مالی در ستون جداگانه می‌آید. «بازه دلخواه» به‌صورت نسبی مقایسه می‌شود: بازهٔ انتخابی متعلق به سالِ خودش است و برای هر سال مالی به همان ماه/روز در سال آن سال جابجا می‌شود (مثلاً ۱۴۰۵/۰۳/۰۱–۰۸/۳۱ برای سال مالی ۱۴۰۴ یعنی ۱۴۰۴/۰۳/۰۱–۰۸/۳۱).
              سنجه‌های مالی از اسناد قطعی/قفل محاسبه می‌شوند و اسناد ماشین‌کاری بستن سال (سود و زیان/اختتامیه/افتتاحیه) در سنجه‌های عملیاتی وارد نمی‌شوند.
              فروش/خرید = خالص فاکتورها (بدون مالیات ارزش افزوده) — هم‌مبنا با داشبورد.
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}

function Field2({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="field"><label>{label}</label>{children}</div>;
}
