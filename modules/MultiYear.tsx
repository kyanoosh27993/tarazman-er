'use client';

/* گزارش سنواتی و مقایسه دوره‌ای (v8.1.1 — فرمان کارفرما):
   «کلیه گزارشات سنواتی مثل گزارشات مالی سنواتی و عملکرد‌های سنواتی باید شامل تمامی
   سالهای مالی همراه با قابلیت مقایسه‌ای ماهانه و فصلی و نیم سال و سالانه و یا هر بازه
   تاریخی که کاربر بخواهد باشد.»
   مبنای یگانه سنجه‌ها: periodMetrics در lib/fiscalClose.ts
   - عملکرد خرید/فروش از فاکتورها (قاعده مبدأ ماده ۴ + کسر برگشت‌ها)
   - درآمد/هزینه/سود از اسناد قطعی/قفل — پیش‌نویس هرگز دیده نمی‌شود
   دو حالت:
   ۱) مقایسه هم‌تراز سال‌های مالی (ماهانه/فصلی/نیم‌سالانه/سالانه) + ستون تغییر نسبت به سال قبل
   ۲) بازه دلخواه (از تاریخ تا تاریخ — حتی عبور از مرز چند سال) با تفکیک ماهانه */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import {
  multiYearCompare, rangeSeries, deltaPct, sumMetrics,
  FY_METRIC_LABELS, FY_METRIC_KEYS, Granularity, FyMetrics,
} from '@/lib/fiscalClose';
import { faNum } from '@/lib/format';
import { todayJ, monthLength, fmtJ, parseJ } from '@/lib/jalali';
import { MetalButton, Panel, Field, DateInput } from '@/components/ui';
import { downloadCsv } from '@/lib/export';

const GRAN_LABEL: Record<Granularity, string> = {
  month: 'ماهانه',
  quarter: 'فصلی',
  half: 'نیم‌سالانه',
  year: 'سالانه',
};
const GRANS: Granularity[] = ['month', 'quarter', 'half', 'year'];

export default function MultiYear() {
  const { data, showToast } = useStore();
  const t = todayJ();

  const fys = data.fiscalYears || [];
  const [mode, setMode] = useState<'compare' | 'custom'>('compare');
  const [gran, setGran] = useState<Granularity>('quarter');
  const [metric, setMetric] = useState<keyof FyMetrics>('salesNet');
  const [from, setFrom] = useState(fmtJ(t.jy, 1, 1));
  const [to, setTo] = useState(fmtJ(t.jy, 12, monthLength(t.jy, 12)));

  const input = useMemo(() => ({ sanads: data.sanads, invoices: data.invoices, accounts: data.accounts }),
    [data.sanads, data.invoices, data.accounts]);

  const cmp = useMemo(() => (mode === 'compare' ? multiYearCompare(input, fys, gran) : null), [mode, input, fys, gran]);
  const custom = useMemo(() => (mode === 'custom' ? rangeSeries(input, from, to) : null), [mode, input, from, to]);

  const val = (m: FyMetrics | null | undefined) => (m ? m[metric] : null);

  const exportCsv = () => {
    if (mode === 'compare' && cmp) {
      const headers = ['دوره', ...cmp.years.map(y => y.fy.title), ...(cmp.years.length >= 2 ? ['تغییر نسبت به سال قبل (٪)'] : [])];
      const rows = cmp.periods.map((p, i) => {
        const cells = cmp.years.map(y => val(y.cells[i]));
        const last = cells.filter((c): c is number => c !== null);
        let delta: string | number = '';
        if (cmp.years.length >= 2 && last.length >= 2) {
          const d = deltaPct(last[last.length - 1], last[last.length - 2]);
          delta = d === null ? '—' : d;
        }
        return [p.label, ...cells.map(c => (c === null ? '—' : c)), delta];
      });
      rows.push(['جمع کل', ...cmp.years.map(y => y.total[metric])]);
      downloadCsv(`گزارش-سنواتی-${FY_METRIC_LABELS[metric]}`, headers, rows as any);
      showToast('خروجی سنواتی دانلود شد');
      return;
    }
    if (mode === 'custom' && custom) {
      const total = sumMetrics(custom.map(r => r.metrics));
      downloadCsv(`بازه-دلخواه-${FY_METRIC_LABELS[metric]}`,
        ['ماه', 'از', 'تا', FY_METRIC_LABELS[metric]],
        [...custom.map(r => [r.label, r.from, r.to, r.metrics[metric]]), ['جمع بازه', from, to, total[metric]]]);
      showToast('خروجی بازه دلخواه دانلود شد');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="chart" title="گزارش سنواتی — مقایسه ماهانه/فصلی/نیم‌سال/سالانه/بازه دلخواه">
        <div className="form-row">
          <Field label="حالت گزارش">
            <select value={mode} onChange={e => setMode(e.target.value as 'compare' | 'custom')} className="input">
              <option value="compare">مقایسه سال‌های مالی (هم‌تراز)</option>
              <option value="custom">بازه دلخواه (از تاریخ تا تاریخ)</option>
            </select>
          </Field>
          {mode === 'compare' && (
            <Field label="تفکیک دوره">
              <select value={gran} onChange={e => setGran(e.target.value as Granularity)} className="input">
                {GRANS.map(g => <option key={g} value={g}>{GRAN_LABEL[g]}</option>)}
              </select>
            </Field>
          )}
          <Field label="شاخص">
            <select value={metric} onChange={e => setMetric(e.target.value as keyof FyMetrics)} className="input">
              {FY_METRIC_KEYS.map(k => <option key={k} value={k}>{FY_METRIC_LABELS[k]}</option>)}
            </select>
          </Field>
          {mode === 'custom' && (
            <>
              <Field label="از تاریخ"><DateInput value={from} onChange={setFrom} /></Field>
              <Field label="تا تاریخ"><DateInput value={to} onChange={setTo} /></Field>
            </>
          )}
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton size="sm" icon="download" variant="green" onClick={exportCsv}>خروجی Excel</MetalButton>
          </div>
        </div>

        {mode === 'compare' && (
          cmp && cmp.years.length ? (
            <>
              <table className="table" style={{ marginTop: 10 }}>
                <thead>
                  <tr>
                    <th>دوره</th>
                    {cmp.years.map(y => <th key={y.fy.id}>{y.fy.title}</th>)}
                    {cmp.years.length >= 2 && <th>تغییر نسبت به سال قبل (٪)</th>}
                  </tr>
                </thead>
                <tbody>
                  {cmp.periods.map((p, i) => {
                    const cells = cmp.years.map(y => val(y.cells[i]));
                    const present = cells.filter((c): c is number => c !== null);
                    let delta: number | null = null;
                    if (present.length >= 2) delta = deltaPct(present[present.length - 1], present[present.length - 2]);
                    return (
                      <tr key={p.index}>
                        <td><b>{p.label}</b></td>
                        {cells.map((c, j) => <td key={j} className="num">{c === null ? <span className="muted">—</span> : faNum(c)}</td>)}
                        {cmp.years.length >= 2 && (
                          <td className={`num ${delta === null ? '' : delta >= 0 ? 'diff-ok' : 'diff-bad'}`}>
                            {delta === null ? <span className="muted">—</span> : `${faNum(delta)}٪`}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  <tr>
                    <td><b>جمع کل</b></td>
                    {cmp.years.map(y => <td key={y.fy.id} className="num"><b>{faNum(y.total[metric])}</b></td>)}
                    {cmp.years.length >= 2 && (() => {
                      const ts = cmp.years.map(y => y.total[metric]);
                      const d = deltaPct(ts[ts.length - 1], ts[ts.length - 2]);
                      return <td className={`num ${d === null ? '' : d >= 0 ? 'diff-ok' : 'diff-bad'}`}>{d === null ? '—' : `${faNum(d)}٪`}</td>;
                    })()}
                  </tr>
                </tbody>
              </table>
              <div className="hint-box">
                هم‌ترازی دوره‌ای: ماه ۱ هر سال = ماه اول «همان سال مالی» (مستقل از تقویم میلادی)؛
                مقایسه فصلی/نیم‌سالی هم به همین ترتیب شاخص‌به‌شاخص انجام می‌شود.
                سال‌های مالی هم‌پوشان نیستند (گارد ایجاد سال) — هر سلول فقط اسناد/فاکتورهای داخل بازه همان دوره همان سال را می‌شمارد.
                ستون تغییر: درصد نسبت به دوره مشابه سال قبل — «—» یعنی مبدأ صفر یا دوره در آن سال وجود ندارد.
              </div>
            </>
          ) : (
            <div className="hint-box">سال مالی تعریف نشده است — ابتدا در «بستن سال مالی» سال‌های مالی را ایجاد کنید.</div>
          )
        )}

        {mode === 'custom' && (
          custom && custom.length ? (
            <>
              <table className="table" style={{ marginTop: 10 }}>
                <thead><tr><th>ماه</th><th>از</th><th>تا</th><th>{FY_METRIC_LABELS[metric]}</th></tr></thead>
                <tbody>
                  {custom.map((r, i) => (
                    <tr key={i}>
                      <td>{r.label}</td>
                      <td className="mono">{faNum(r.from)}</td>
                      <td className="mono">{faNum(r.to)}</td>
                      <td className="num">{faNum(r.metrics[metric])}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={3}><b>جمع بازه ({faNum(from)} تا {faNum(to)})</b></td>
                    <td className="num"><b>{faNum(sumMetrics(custom.map(r => r.metrics))[metric])}</b></td>
                  </tr>
                </tbody>
              </table>
              <div className="hint-box">
                هر بازه تاریخی دلخواه — حتی عبور از مرز چند سال مالی — با تفکیک ماهانه پوشش داده می‌شود؛
                قطعه اول از «از تاریخ» و قطعه آخر تا «تا تاریخ» بریده می‌شود و هیچ روزی دوبار یا جا نمی‌افتد.
              </div>
            </>
          ) : (
            <div className="hint-box">بازه معتبر نیست یا داده‌ای در آن وجود ندارد.</div>
          )
        )}
      </Panel>
    </div>
  );
}
