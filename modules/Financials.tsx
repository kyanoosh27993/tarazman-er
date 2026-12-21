'use client';

/* صورت‌های مالی استاندارد — موج ۴ (DEC-21 — رفع بحرانی T-R26-01 بخش ترازنامه + T-R26-04)
 *   تب ۱: ترازنامه — مستقل از کدینگ انتخابی کاربر (ملاک = group ساختاری حساب)؛ سود دوره در حقوق صاحبان سرمایه
 *   تب ۲: سود و زیان دوره‌ای (از/تا)
 *   تب ۳: انحراف جذب سربار (DEC-20 — T-R24-05): جذب‌شده ۵۱۰۳ در برابر واقعی ۵۲۰۱..۵۲۰۵
 * تطبیق با تراز آزمایشی: ترازنامه متوازن است (معیار پذیرش DEC-21) */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { balanceSheet, incomeStatement, overheadVariance, FiscalYear } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, cmpDate } from '@/lib/jalali';
import { MetalButton, Panel, Badge, DateInput, DateRangeInput, Select } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import { saveTablePdf } from '@/lib/pdf';
import { downloadCsv } from '@/lib/export';

type Tab = 'bs' | 'pl' | 'ovh';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'bs', label: 'ترازنامه', icon: 'scale' },
  { id: 'pl', label: 'سود و زیان', icon: 'chart' },
  { id: 'ovh', label: 'انحراف سربار', icon: 'layers' },
];

const finCols = (label: string): DataCol<{ code: string; title: string; amount: number }>[] => [
  { key: 'code', label: 'کد', width: 90 },
  { key: 'title', label },
  { key: 'amount', label: 'مبلغ (ریال)', kind: 'money', total: true, width: 190 },
];

export default function Financials() {
  const { data, settings, showToast } = useStore();
  const [tab, setTab] = useState<Tab>('bs');
  const [untilDate, setUntilDate] = useState(todayStr());
  const [rng, setRng] = useState({ fromDate: '', toDate: todayStr() });

  /* مأموریت v8.2.0 — سال مالی صورت‌های مالی: پیش‌فرض سال مالی فعال؛
     ترازنامه فقط تا پایان سال مالی و سود و زیان فقط در بازهٔ همان سال (بریده‌شده در لایه فیلتر) */
  const fys: FiscalYear[] = data.fiscalYears || [];
  const activeFyDefault = fys.find(x => x.id === data.activeFiscalYearId) || null;
  const [fyScope, setFyScope] = useState<string>(activeFyDefault?.id || '');
  const fy: FiscalYear | null = fys.find(x => x.id === fyScope) || null;
  const onFy = (id: string) => {
    setFyScope(id);
    const f = fys.find(x => x.id === id);
    if (f) {
      setUntilDate(prev => (cmpDate(prev, f.end) > 0 ? f.end : prev));
      setRng(v => ({
        fromDate: v.fromDate && cmpDate(v.fromDate, f.start) < 0 ? f.start : v.fromDate,
        toDate: v.toDate && cmpDate(v.toDate, f.end) > 0 ? f.end : v.toDate,
      }));
    }
  };
  /* بریدن به بازهٔ سال مالی — حتی اگر کاربر دستی خارج از سال وارد کند */
  const bsUntil = fy && cmpDate(untilDate, fy.end) > 0 ? fy.end : untilDate;
  const plFrom = fy && rng.fromDate && cmpDate(rng.fromDate, fy.start) < 0 ? fy.start : rng.fromDate;
  const plTo = fy && (cmpDate(rng.toDate, fy.end) > 0 || !rng.toDate) ? fy.end : rng.toDate;

  const bs = useMemo(() => balanceSheet(data.sanads, data.accounts, bsUntil), [data.sanads, data.accounts, bsUntil]);
  const pl = useMemo(() => incomeStatement(data.sanads, data.accounts, plFrom, plTo), [data.sanads, data.accounts, plFrom, plTo]);
  const ovh = useMemo(() => overheadVariance(data.sanads, data.accounts), [data.sanads, data.accounts]);

  const exportBs = () => {
    const rows = [
      ...bs.assets.map(r => ['دارایی', r.code, r.title, r.amount]),
      ...bs.liabilities.map(r => ['بدهی', r.code, r.title, r.amount]),
      ...bs.equity.map(r => ['حقوق صاحبان سرمایه', r.code, r.title, r.amount]),
    ];
    saveTablePdf({ title: `ترازنامه تا ${bsUntil}`, subtitle: `ترازمان_ERP — واحد: ${settings.currency} — تطبیق با تراز آزمایشی${fy ? ` — سال مالی: ${fy.title}` : ''}`, headers: ['طبقه', 'کد', 'عنوان', 'مبلغ (ریال)'], rows, foot: [{ label: 'جمع دارایی‌ها', value: faNum(bs.totalAssets) }, { label: 'جمع بدهی + سرمایه + سود', value: faNum(bs.totalLiabEquity) }], filename: `ترازنامه-${bsUntil}` }).catch(() => {});
    showToast('PDF ترازنامه ساخته شد');
  };
  const exportPl = () => {
    const rows = [
      ...pl.revenues.map(r => ['درآمد', r.code, r.title, r.amount]),
      ...pl.expenses.map(r => ['هزینه', r.code, r.title, r.amount]),
    ];
    saveTablePdf({ title: `صورت سود و زیان ${plFrom || 'ابتدای سال'} تا ${plTo || 'امروز'}`, subtitle: `ترازمان_ERP — واحد: ${settings.currency}${fy ? ` — سال مالی: ${fy.title}` : ''}`, headers: ['طبقه', 'کد', 'عنوان', 'مبلغ (ریال)'], rows, foot: [{ label: 'سود (زیان) خالص', value: faNum(pl.net) }], filename: 'سود-و-زیان' }).catch(() => {});
    showToast('PDF سود و زیان ساخته شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabbar">
        {TABS.map(t => (
          <button key={t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>

      {tab === 'bs' && (
        <Panel icon="scale" title={`ترازنامه تا ${bsUntil} — مستقل از کدینگ (گروه ساختاری حساب ملاک است)`}
          actions={<MetalButton icon="save" onClick={exportBs}>PDF</MetalButton>}>
          <div className="toolbar" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {fys.length > 0 && (
              <Select value={fyScope} onChange={onFy}
                options={fys.map(x => ({ value: x.id, label: `سال مالی: ${x.title} (${x.start} تا ${x.end})` }))} />
            )}
            <Field2 label="تاریخ ترازنامه"><DateInput value={untilDate} onChange={setUntilDate} ariaLabel="تاریخ ترازنامه" /></Field2>
            <Badge kind={bs.balanced ? 'ok' : 'bad'}>{bs.balanced ? 'ترازنامه متوازن است — تطبیق با تراز آزمایشی ✓' : 'ناتراز — اسناد قطعی را بررسی کنید'}</Badge>
          </div>
          <div className="grid-2" style={{ marginTop: 10 }}>
            <Panel icon="bank" title={`دارایی‌ها — جمع: ${faNum(bs.totalAssets)} ریال`}>
              <DataList rows={bs.assets} columns={finCols('عنوان')} rowKey={r => r.code + r.title} emptyText="موردی نیست" storageKey="fin-assets" />
            </Panel>
            <Panel icon="wallet" title={`بدهی‌ها + حقوق صاحبان سرمایه — جمع: ${faNum(bs.totalLiabEquity)} ریال`}>
              <DataList rows={[...bs.liabilities, ...bs.equity]} columns={finCols('عنوان')} rowKey={r => r.code + r.title} emptyText="موردی نیست" storageKey="fin-liab" />
            </Panel>
          </div>
          <div className="hint-box">حساب‌های انتظامی (گروه ۸) در صورت‌های مالی اثر ندارند (یادداشت همراه)؛ سود دوره از اسناد قطعی/قفل تا تاریخ ترازنامه محاسبه و در حقوق صاحبان سرمایه نمایش داده می‌شود.</div>
        </Panel>
      )}

      {tab === 'pl' && (
        <Panel icon="chart" title={`صورت سود و زیان ${plFrom || 'ابتدای سال'} تا ${plTo || 'امروز'}`}
          actions={<MetalButton icon="save" onClick={exportPl}>PDF</MetalButton>}>
          <div className="toolbar" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {fys.length > 0 && (
              <Select value={fyScope} onChange={onFy}
                options={fys.map(x => ({ value: x.id, label: `سال مالی: ${x.title} (${x.start} تا ${x.end})` }))} />
            )}
            <DateRangeInput from={rng.fromDate} to={rng.toDate} onChange={r => setRng(r)} />
          </div>
          <div className="grid-2" style={{ marginTop: 10 }}>
            <Panel icon="send" title={`درآمدها — جمع: ${faNum(pl.totalRevenues)} ریال`}>
              <DataList rows={pl.revenues} columns={finCols('عنوان')} rowKey={r => r.code + r.title} emptyText="درآمدی در این دوره نیست" storageKey="fin-rev" />
            </Panel>
            <Panel icon="pay" title={`هزینه‌ها — جمع: ${faNum(pl.totalExpenses)} ریال`}>
              <DataList rows={pl.expenses} columns={finCols('عنوان')} rowKey={r => r.code + r.title} emptyText="هزینه‌ای در این دوره نیست" storageKey="fin-exp" />
            </Panel>
          </div>
          <table className="table" style={{ marginTop: 10, maxWidth: 420 }}>
            <tbody>
              <tr><td>سود ناخالص دوره</td><td className="num">{faNum(pl.totalRevenues - pl.totalExpenses)} ریال</td></tr>
              <tr><td><b>سود (زیان) خالص دوره</b></td><td className={`num ${pl.net >= 0 ? 'diff-ok' : 'diff-bad'}`}><b>{faNum(pl.net)} ریال</b></td></tr>
            </tbody>
          </table>
        </Panel>
      )}

      {tab === 'ovh' && (
        <Panel icon="layers" title="انحراف جذب سربار (DEC-20 — T-R24-05)">
          <div className="grid-3" style={{ marginTop: 6 }}>
            <Stat label="سربار جذب‌شده در تولید (۵۱۰۳)" v={ovh.absorbed} />
            <Stat label="سربار واقعی عملیاتی (۵۲۰۱..۵۲۰۵)" v={ovh.actual} />
            <Stat label="انحراف (کم‌جذبی مثبت / بیش‌جذبی منفی)" v={ovh.variance} />
          </div>
          <div className="hint-box">
            سربار جذب‌شده = بستانکار ۵۱۰۳ در اسناد تولید (درصد سربار هر دستور × بهای مواد).
            سربار واقعی = مانده بدهکار هزینه‌های عملیاتی ۵۲۰۱ (حقوق) / ۵۲۰۲ (بیمه) / ۵۲۰۳ (اداری) / ۵۲۰۴ (ضایعات) / ۵۲۰۵ (حمل).
            انحراف مثبت یعنی سربار جذب‌شده کمتر از واقعی است — ضریب سربار دستورها (overheadPct) را بازبینی کنید.
          </div>
        </Panel>
      )}
    </div>
  );
}

function Field2({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="field"><label>{label}</label>{children}</div>;
}

function Stat({ label, v }: { label: string; v: number }) {
  return (
    <div className="stat-card glass">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{faNum(v)}</span>
    </div>
  );
}
