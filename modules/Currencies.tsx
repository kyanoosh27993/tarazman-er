'use client';

/* ارز و ثبات ارزی — مدیریت نرخ ارزها + تبدیلگر + نرخ لحظه سند
   در دریافت/پرداخت، مبلغ ارزی با نرخ ثبت‌شده در همان تاریخ به ریال تبدیل و
   نرخ در سند حفظ می‌شود (اصل ثبات ارزی) */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { CurrencyRate, toRial, uid } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

export default function Currencies() {
  const { data, setData, showToast, settings } = useStore();
  const [form, setForm] = useState({ code: '', title: '', rate: 0, date: todayStr() });
  const [conv, setConv] = useState({ curId: '', amount: 1000 });

  const curById = useMemo(() => new Map(data.currencies.map(c => [c.id, c])), [data.currencies]);

  const addCur = () => {
    if (!form.code.trim() || !form.title.trim()) { showToast('کد و عنوان ارز الزامی است', 'bad'); return; }
    const c: CurrencyRate = { id: uid(), code: form.code.trim().toUpperCase(), title: form.title.trim(), rate: form.rate, date: form.date };
    setData({ currencies: [...data.currencies, c] });
    setForm({ code: '', title: '', rate: 0, date: todayStr() });
    showToast(`ارز «${c.title}» ثبت شد`);
  };

  const updRate = (id: string, rate: number, date?: string) => {
    setData({ currencies: data.currencies.map(c => (c.id === id ? { ...c, rate, date: date || todayStr() } : c)) });
  };

  const delCur = (c: CurrencyRate) => {
    if (!window.confirm(`ارز «${c.title}» حذف شود؟`)) return;
    setData({ currencies: data.currencies.filter(x => x.id !== c.id) });
    showToast('حذف شد');
  };

  const cur = curById.get(conv.curId);
  const rial = cur ? toRial(conv.amount, cur.rate) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="coins" title="نرخ ارزها — ثبات ارزی (نرخ لحظه سند حفظ می‌شود)">
        <div className="form-row">
          <Field label="کد ارز"><TextInput value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder="USD" /></Field>
          <Field label="عنوان"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="دلار آمریکا" /></Field>
          <Field label="نرخ ریالی"><NumberInput value={form.rate} onChange={v => setForm({ ...form, rate: v })} /></Field>
          <Field label="تاریخ نرخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton icon="plus" variant="gold" onClick={addCur}>افزودن</MetalButton>
          </div>
        </div>
        {/* موج ۳ (DEC-32 — T-R15-1): مهاجرت به DataList — سرچ/سورت/صفحه‌بندی قانونی */}
        <DataList
          rows={data.currencies}
          columns={[
            { key: 'code', label: 'کد', width: 80 },
            { key: 'title', label: 'عنوان' },
            { key: 'rate', label: 'نرخ (ریال)', kind: 'num', width: 190, render: c => <NumberInput value={c.rate} onChange={v => updRate(c.id, v)} /> },
            { key: 'date', label: 'تاریخ نرخ', kind: 'date', width: 130 },
          ] as DataCol<CurrencyRate>[]}
          rowKey={c => c.id}
          ranges={[{ key: 'date', label: 'بازه تاریخ نرخ', kind: 'date', get: c => c.date }]}
          emptyText="ارزی تعریف نشده است"
          storageKey="currencies"
          renderActions={c => (
            <MetalButton size="icon" icon="trash" variant="danger" onClick={() => delCur(c)} />
          )}
        />
        <div className="hint-box">
          نرخ‌ها را دستی به‌روز کنید (نرخ روز). هنگام ثبت دریافت/پرداخت ارزی، نرخ همان لحظه در سند ثبت می‌شود و
          معادل ریالی طبق «اصل ثبات ارزی» مبنای سند حسابداری قرار می‌گیرد.
        </div>
      </Panel>

      <Panel icon="exchange" title="تبدیلگر ارز">
        <div className="toolbar">
          <div style={{ minWidth: 200 }}>
            <Select value={conv.curId} onChange={v => setConv({ ...conv, curId: v })}
              options={data.currencies.map(c => ({ value: c.id, label: `${c.code} — ${c.title}` }))} />
          </div>
          <NumberInput value={conv.amount} onChange={v => setConv({ ...conv, amount: v })} />
          <MetalButton icon="exchange" onClick={() => { if (cur) showToast(`${faNumOpt(conv.amount)} ${cur.code} = ${faNum(rial)} ${settings.currency}`); }}>محاسبه</MetalButton>
          <span className="num">= {faNum(rial)} {settings.currency}</span>
        </div>
        {cur && conv.amount > 0 && (
          <div className="hint-box">
            نرخ استفاده‌شده: {faNum(cur.rate)} ریال — تاریخ نرخ: {cur.date} {cur.rate === 0 && <Badge kind="warn">نرخ ثبت نشده</Badge>}
          </div>
        )}
      </Panel>
    </div>
  );
}
