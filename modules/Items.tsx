'use client';

import React, { useState } from 'react';
import { useStore } from '@/lib/store';
import { Item, uid, bookStock, weightedAvgCost } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { MetalButton, Panel, Field, TextInput, NumberInput, Select, Badge, Modal } from '@/components/ui';

export default function Items() {
  const { data, setData, showToast } = useStore();
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState({ code: '', title: '', unit: 'عدد', buyPrice: 0, sellPrice: 0, vatable: true });

  const startNew = () => {
    const code = `K-${String(data.items.length + 101).padStart(3, '0')}`;
    setForm({ code, title: '', unit: 'عدد', buyPrice: 0, sellPrice: 0, vatable: true });
    setEditing({ id: '', code, title: '', unit: '', buyPrice: 0, sellPrice: 0, vatable: true });
  };
  const startEdit = (i: Item) => {
    setForm({ code: i.code, title: i.title, unit: i.unit, buyPrice: i.buyPrice, sellPrice: i.sellPrice, vatable: i.vatable });
    setEditing(i);
  };
  const save = () => {
    if (!form.title.trim()) { showToast('عنوان کالا الزامی است', 'bad'); return; }
    if (editing?.id) {
      setData({ items: data.items.map(x => x.id === editing.id ? { ...x, ...form } : x) });
      showToast('کالا ویرایش شد');
    } else {
      setData({ items: [...data.items, { id: uid(), ...form }] });
      showToast('کالا ثبت شد');
    }
    setEditing(null);
  };
  const del = (i: Item) => {
    if (data.invoices.some(inv => inv.rows.some(r => r.itemId === i.id))) { showToast('کالا در فاکتور استفاده شده است', 'bad'); return; }
    if (!window.confirm(`کالای «${i.title}» حذف شود؟`)) return;
    setData({ items: data.items.filter(x => x.id !== i.id) });
    showToast('کالا حذف شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel
        icon="box"
        title="کالا و خدمات (انبار)"
        actions={<MetalButton icon="plus" variant="gold" onClick={startNew}>کالای جدید</MetalButton>}
      >
        <table className="table">
          <thead>
            <tr><th>کد</th><th>عنوان</th><th>واحد</th><th style={{ width: 120, textAlign: 'left' }}>قیمت خرید</th><th style={{ width: 120, textAlign: 'left' }}>میانگین موزون</th><th style={{ width: 120, textAlign: 'left' }}>قیمت فروش</th><th style={{ width: 90, textAlign: 'left' }}>موجودی</th><th>ارزش افزوده</th><th style={{ width: 100 }}>عملیات</th></tr>
          </thead>
          <tbody>
            {data.items.map(i => (
              <tr key={i.id}>
                <td className="mono">{i.code}</td>
                <td>{i.title}</td>
                <td>{i.unit}</td>
                <td className="num">{faNum(i.buyPrice)}</td>
                <td className="num">{faNum(weightedAvgCost(data, i.id, i.buyPrice))}</td>
                <td className="num">{faNum(i.sellPrice)}</td>
                <td className={`num ${(bookStock(data, i.id)) < 0 ? 'diff-bad' : ''}`}>{faNum(bookStock(data, i.id))}</td>
                <td>{i.vatable ? <Badge kind="ok">مشمول ۱۰٪</Badge> : <Badge kind="dim">معاف</Badge>}</td>
                <td>
                  <div className="toolbar" style={{ gap: 5 }}>
                    <MetalButton size="icon" icon="edit" onClick={() => startEdit(i)} />
                    <MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(i)} />
                  </div>
                </td>
              </tr>
            ))}
            {!data.items.length && <tr><td colSpan={9} className="muted">کالایی ثبت نشده است</td></tr>}
          </tbody>
        </table>
        <div className="hint-box">نرخ مالیات ارزش افزوده پیش‌فرض هر ردیف فاکتور از تنظیمات (۱۰٪ — قانون ۱۴۰۵) خوانده می‌شود. میانگین موزون بهاء = Σ(مقدار×بهای خرید)÷Σمقدار از فاکتورهای خرید و رسیدها — مبنای COGS سیستم انبار دائمی.</div>
      </Panel>

      {editing && (
        <Modal title={editing.id ? 'ویرایش کالا' : 'کالای جدید'} onClose={() => setEditing(null)}>
          <div className="grid-2">
            <Field label="کد کالا"><TextInput className="input mono" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="عنوان"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="واحد شمارش">
              <Select value={form.unit} onChange={v => setForm({ ...form, unit: v })}
                options={['عدد', 'کیلوگرم', 'متر', 'لیتر', 'بسته', 'خدمت'].map(u => ({ value: u, label: u }))} />
            </Field>
            <Field label="مشمول مالیات ارزش افزوده">
              <Select value={form.vatable ? '1' : '0'} onChange={v => setForm({ ...form, vatable: v === '1' })}
                options={[{ value: '1', label: 'بله (۱۰٪ پیش‌فرض ۱۴۰۵)' }, { value: '0', label: 'خیر — معاف (ماده ۹)' }]} />
            </Field>
            <Field label="قیمت خرید (ریال)"><NumberInput value={form.buyPrice} onChange={v => setForm({ ...form, buyPrice: v })} /></Field>
            <Field label="قیمت فروش (ریال)"><NumberInput value={form.sellPrice} onChange={v => setForm({ ...form, sellPrice: v })} /></Field>
          </div>
          <div className="toolbar" style={{ marginTop: 14 }}>
            <MetalButton icon="save" variant="gold" onClick={save}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setEditing(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
