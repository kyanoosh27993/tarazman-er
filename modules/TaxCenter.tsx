'use client';

/* مرکز مالیات — موج ۵ (DEC-22 — رفع بحرانی T-R30-1/T-R31-1/2/3 + T-R27-1)
 *   تب ۱: چک‌لیست مالیاتی سال (عملکرد ماده ۱۱۰، ارزش افزوده، حقوق ماده ۸۶، لیست بیمه، ماده ۱۰۴) — بدون شرط فصلی، خروجی CSV
 *   تب ۲: مالیات تکلیفی ماده ۱۰۴ (کارمزد پرداختی: ۳٪ حقوقی / ۱۰٪ حقیقی)
 *   تب ۳: محاسبه هشداری جرایم مالیاتی (ماده ۱۹۲/۱۵۷ ق.م.م + قانون ارزش افزوده)
 * همه نرخ‌ها با استناد قانونی در کامنت lib/rules.ts — محاسبه هشداری؛ قطعیت با سازمان امور مالیاتی */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { taxChecklist, taxPenalty, art104Tax, TAX_PENALTY_LABEL, TaxPenaltyKind, TaxCheckItem } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayJ } from '@/lib/jalali';
import { MetalButton, Panel, Badge, Field, NumberInput, Select } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import { downloadCsv } from '@/lib/export';

type Tab = 'checklist' | 'art104' | 'penalty';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'checklist', label: 'چک‌لیست مالیاتی', icon: 'doc' },
  { id: 'art104', label: 'تکلیفی ماده ۱۰۴', icon: 'send' },
  { id: 'penalty', label: 'محاسبه جرایم', icon: 'info' },
];

const KIND_LABEL: Record<TaxCheckItem['kind'], string> = {
  operational: 'عملکرد', vat: 'ارزش افزوده', salary: 'مالیات حقوق', insurance: 'بیمه', art104: 'ماده ۱۰۴', moadian: 'مودیان',
};

export default function TaxCenter() {
  const { data, showToast, audit } = useStore();
  const t = todayJ();
  const [tab, setTab] = useState<Tab>('checklist');
  const items = useMemo(() => taxChecklist(t.jy, t.jm, t.jd), [t.jy, t.jm, t.jd]);

  const checklistCols = [
    { key: 'kind', label: 'نوع', width: 110, val: (i: TaxCheckItem) => KIND_LABEL[i.kind], render: (i: TaxCheckItem) => <Badge kind="info">{KIND_LABEL[i.kind]}</Badge> },
    { key: 'label', label: 'موضوع' },
    { key: 'due', label: 'مهلت', kind: 'date', width: 120 },
    { key: 'status', label: 'وضعیت', width: 130, val: (i: TaxCheckItem) => i.status, render: (i: TaxCheckItem) => (
      i.status === 'overdue' ? <Badge kind="bad">مهلت گذشته</Badge> : <Badge kind="warn">در مهلت</Badge>
    ) },
    { key: 'note', label: 'توضیح' },
  ] as DataCol<TaxCheckItem>[];

  /* ماده ۱۰۴ */
  const [a104, setA104] = useState({ base: 0, person: 'legal' as 'legal' | 'real', payDate: '' });
  const tax104 = art104Tax(a104.base, a104.person);
  const register104 = () => {
    if (!a104.base) { showToast('پایه کارمزد الزامی است', 'bad'); return; }
    audit('create', 'مالیات تکلیفی ۱۰۴', 'art104-' + Date.now(), `پایه ${a104.base} ریال — ${a104.person === 'legal' ? '۳٪ حقوقی' : '۱۰٪ حقیقی'} — تکلیف ${tax104} ریال`);
    showToast(`مالیات تکلیف ${faNum(tax104)} ریال محاسبه و در دفتر رخدادها ثبت شد — سناد پرداخت با «سند دستی» زده شود (۵۲۰۳/۲۱۰۵)`);
  };

  /* جرایم */
  const [pen, setPen] = useState({ kind: 'vat-file' as TaxPenaltyKind, tax: 0, months: 0 });
  const penalty = taxPenalty(pen.kind, pen.tax, pen.months);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabbar">
        {TABS.map(x => <button key={x.id} className={`tab${tab === x.id ? ' active' : ''}`} onClick={() => setTab(x.id)}>{x.label}</button>)}
      </div>

      {tab === 'checklist' && (
        <Panel icon="doc" title={`چک‌لیست مالیاتی ${t.jy} — بدون شرط فصلی (رفع T-R27-1/T-R31-1)`}
          actions={
            <MetalButton icon="download" onClick={() => {
              downloadCsv(`چک‌لیست-مالیاتی-${t.jy}`,
                ['نوع', 'موضوع', 'مهلت', 'وضعیت', 'توضیح'],
                items.map(i => [KIND_LABEL[i.kind], i.label, i.due, i.status === 'overdue' ? 'مهلت گذشته' : 'در مهلت', i.note]));
              showToast('CSV چک‌لیست دانلود شد');
            }}>خروجی CSV</MetalButton>
          }>
          <DataList rows={items} columns={checklistCols} rowKey={i => i.id} emptyText="موردی نیست" storageKey="taxcheck" />
          <div className="hint-box">این چک‌لیست همیشه کامل است: عملکرد/ارزش افزوده/حقوق/بیمه/ماده ۱۰۴ — یادآورهای خودکار ماژول یادآوری هم از همین منطق تغذیه می‌شوند.</div>
        </Panel>
      )}

      {tab === 'art104' && (
        <Panel icon="send" title="مالیات تکلیفی ماده ۱۰۴ — کارمزد پرداختی">
          <div className="form-row">
            <Field label="پایه کارمزد پرداختی (ریال)"><NumberInput value={a104.base} onChange={v => setA104({ ...a104, base: v })} /></Field>
            <Field label="نوع دریافت‌کننده">
              <Select value={a104.person} onChange={v => setA104({ ...a104, person: v as any })}
                options={[{ value: 'legal', label: 'شخص حقوقی — نرخ ۳٪' }, { value: 'real', label: 'شخص حقیقی غیرمشمول — نرخ ۱۰٪' }]} />
            </Field>
            <Field label="مالیات تکلیف"><div className="input mono num" style={{ paddingTop: 8 }}>{faNum(tax104)} ریال</div></Field>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <MetalButton icon="save" variant="gold" onClick={register104}>ثبت در دفتر رخدادها</MetalButton>
            </div>
          </div>
          <div className="hint-box">ماده ۱۰۴ ق.م.م — کارمزد پرداختی به اشخاص حقوقی ۳٪ و اشخاص حقیقی غیرمشمول ۱۰٪ (نرخ‌ها قابل بازبینی با بخشنامه‌های سالانه است). سناد تکلیف با سند دستی: بدهکار ۵۲۰۳ (هزینه تکلیفی) / بستانکار ۲۱۰۵ (پرداختنی).</div>
        </Panel>
      )}

      {tab === 'penalty' && (
        <Panel icon="info" title="محاسبه هشداری جرایم مالیاتی (رفع بحرانی T-R31-3)">
          <div className="form-row">
            <Field label="نوع جریمه">
              <Select value={pen.kind} onChange={v => setPen({ ...pen, kind: v as TaxPenaltyKind })}
                options={Object.entries(TAX_PENALTY_LABEL).map(([k, v]) => ({ value: k, label: v }))} />
            </Field>
            <Field label="مالیات متعلق (ریال)"><NumberInput value={pen.tax} onChange={v => setPen({ ...pen, tax: v })} /></Field>
            <Field label="ماه‌های تأخیر"><NumberInput value={pen.months} onChange={v => setPen({ ...pen, months: v })} /></Field>
            <Field label="جریمه محاسبه‌شده"><div className="input mono num" style={{ paddingTop: 8 }}>{faNum(penalty)} ریال</div></Field>
          </div>
          <div className="hint-box">
            استنادها: ماده ۱۹۲ ق.م.م (۴۰٪ حقوقی / ۳۰٪ حقیقی — غیرقابل بخشودگی) · ماده ۱۵۷ ق.م.م (۲.۵٪ در ماه دیرکرد پرداخت) ·
            قانون مالیات بر ارزش افزوده (۱۰٪ + ۱٪ در ماه تا ۱۵ ماه). این محاسبه «هشداری» است — قطعیت نهایی با برگ قطعی سازمان امور مالیاتی است.
          </div>
        </Panel>
      )}
    </div>
  );
}
