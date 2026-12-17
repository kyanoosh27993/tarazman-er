'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Item, uid, bookStock, weightedAvgCost, recipeCost, suggestedPrice } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { MetalButton, Panel, Field, TextInput, NumberInput, Select, Badge, Modal } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import SearchableSelect from '@/components/SearchableSelect';

const VAT_HINT = 'نرخ مالیات ارزش افزوده هر کالا جداگانه و دستی است — پیش‌فرض ۰ (الزام مالیاتی بند ۲۲؛ نظر کارشناسان).';

export default function Items() {
  const { data, setData, showToast } = useStore();
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState({ code: '', title: '', unit: 'عدد', buyPrice: 0, sellPrice: 0, vatable: true, barcode: '', unit2: '', unit2Coef: 0, vatRate: 0,
    recipe: [] as { itemId: string; qty: number; wastePct: number }[], overheadPct: 0, targetMargin: 0, leadDays: 0, safetyQty: 0 });

  const emptyForm = { code: '', title: '', unit: 'عدد', buyPrice: 0, sellPrice: 0, vatable: true, barcode: '', unit2: '', unit2Coef: 0, vatRate: 0,
    recipe: [] as { itemId: string; qty: number; wastePct: number }[], overheadPct: 0, targetMargin: 0, leadDays: 0, safetyQty: 0 };

  const startNew = () => {
    const code = `K-${String(data.items.length + 101).padStart(3, '0')}`;
    setForm({ ...emptyForm, code });
    setEditing({ id: '', code, title: '', unit: '', buyPrice: 0, sellPrice: 0, vatable: true });
  };
  const startEdit = (i: Item) => {
    setForm({ code: i.code, title: i.title, unit: i.unit, buyPrice: i.buyPrice, sellPrice: i.sellPrice, vatable: i.vatable, barcode: i.barcode || '', unit2: i.unit2 || '', unit2Coef: i.unit2Coef || 0, vatRate: i.vatRate ?? 0,
      recipe: (i.recipe || []).map(r => ({ ...r })), overheadPct: i.overheadPct || 0, targetMargin: i.targetMargin || 0, leadDays: i.leadDays || 0, safetyQty: i.safetyQty || 0 });
    setEditing(i);
  };
  const save = () => {
    if (!form.title.trim()) { showToast('عنوان کالا الزامی است', 'bad'); return; }
    if (form.unit2 && (!form.unit2Coef || form.unit2Coef <= 0)) { showToast('ضریب تبدیل واحد دوم باید بزرگ‌تر از صفر باشد (بند ۲۲)', 'bad'); return; }
    if (form.vatRate < 0 || form.vatRate > 100) { showToast('نرخ ارزش افزوده باید بین ۰ تا ۱۰۰ باشد', 'bad'); return; }
    if (form.recipe.length && form.recipe.some(r => !r.itemId || r.qty <= 0)) { showToast('ردیف‌های ریسیپی باید ماده و مقدار داشته باشند (بند ۲۲)', 'bad'); return; }
    if (form.recipe.length && form.recipe.some(r => r.wastePct < 0 || r.wastePct > 100)) { showToast('درصد ضایعات ریسیپی باید بین ۰ تا ۱۰۰ باشد', 'bad'); return; }
    /* ریسیپی نباید خود کالا یا تکراری باشد */
    const recipeIds = form.recipe.map(r => r.itemId);
    if (editing?.id && recipeIds.includes(editing.id)) { showToast('محصول نمی‌تواند ماده اولیه خودش باشد', 'bad'); return; }
    if (new Set(recipeIds).size !== recipeIds.length) { showToast('ماده اولیه در ریسیپی تکراری است', 'bad'); return; }
    /* بارکد یونیک — برای اسکن قابل اتکا باشد */
    const bc = form.barcode.trim();
    if (bc && data.items.some(x => x.barcode === bc && x.id !== editing?.id)) {
      showToast(`بارکد «${bc}» قبلاً برای کالای «${data.items.find(x => x.barcode === bc)?.title}» ثبت شده است`, 'bad');
      return;
    }
    const payload = {
      ...form,
      barcode: bc || undefined,
      unit2: form.unit2.trim() || undefined,
      unit2Coef: form.unit2 ? (form.unit2Coef || 0) : undefined,
      vatRate: form.vatRate,
      vatable: form.vatRate > 0 ? true : form.vatable,
      recipe: form.recipe.length ? form.recipe.map(r => ({ itemId: r.itemId, qty: r.qty, wastePct: r.wastePct || 0 })) : undefined,
      overheadPct: form.recipe.length ? (form.overheadPct || 0) : undefined,
      targetMargin: form.targetMargin || undefined,
      leadDays: form.leadDays || undefined,
      safetyQty: form.safetyQty || undefined,
    };
    if (editing?.id) {
      setData({ items: data.items.map(x => x.id === editing.id ? { ...x, ...payload } : x) });
      showToast('کالا ویرایش شد');
    } else {
      setData({ items: [...data.items, { id: uid(), ...payload }] });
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

  /* لیست کالا قانون‌مند (بند ۱۰/۲۲) — با ستون‌های جدید موج ۷ */
  const COLS: DataCol<Item>[] = useMemo(() => [
    { key: 'code', label: 'کد', width: 90, render: i => <span className="mono">{i.code}</span>, val: i => i.code },
    { key: 'title', label: 'عنوان کالا', render: i => i.title, val: i => i.title },
    { key: 'barcode', label: 'بارکد', width: 140, render: i => (i.barcode ? <span className="mono">{faNum(i.barcode)}</span> : <span className="muted">—</span>), val: i => i.barcode || '' },
    { key: 'unit', label: 'واحد پایه', width: 90, render: i => i.unit, val: i => i.unit },
    { key: 'unit2', label: 'واحد دوم (ضریب)', width: 130, render: i => (i.unit2 ? `${i.unit2} = ${faNum(i.unit2Coef || 0)} ${i.unit}` : <span className="muted">—</span>), val: i => i.unit2 || '' },
    { key: 'buyPrice', label: 'قیمت خرید', kind: 'money', width: 120, render: i => faNum(i.buyPrice), val: i => i.buyPrice },
    { key: 'avg', label: 'میانگین موزون', kind: 'money', width: 120, render: i => faNum(weightedAvgCost(data, i.id, i.buyPrice)), val: i => weightedAvgCost(data, i.id, i.buyPrice) },
    { key: 'sellPrice', label: 'قیمت فروش', kind: 'money', width: 120, render: i => faNum(i.sellPrice), val: i => i.sellPrice },
    { key: 'stock', label: 'موجودی (پایه)', kind: 'num', width: 110, render: i => <span className={bookStock(data, i.id) < 0 ? 'diff-bad' : ''}>{faNum(bookStock(data, i.id))}</span>, val: i => bookStock(data, i.id) },
    {
      key: 'vat', label: 'نرخ ارزش افزوده', width: 120,
      render: i => (i.vatRate ? <Badge kind="ok">{faNum(i.vatRate)}٪</Badge> : <Badge kind="dim">معاف (۰)</Badge>),
      val: i => i.vatRate ?? 0,
    },
  ], [data]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel
        icon="box"
        title="کالا و خدمات (انبار) — لیست قانون‌مند بند ۱۰ و ۲۲"
        actions={<MetalButton icon="plus" variant="gold" onClick={startNew}>کالای جدید</MetalButton>}
      >
        <DataList
          rows={data.items}
          rowKey={i => i.id}
          columns={COLS}
          storageKey="items"
          ranges={[{ key: 'code', label: 'بازه کد کالا', kind: 'num', get: i => parseInt(i.code.replace(/\D/g, ''), 10) || 0 }]}
          emptyText="کالایی ثبت نشده است"
          renderActions={i => (
            <div className="toolbar" style={{ gap: 5 }}>
              <MetalButton size="icon" icon="edit" onClick={() => startEdit(i)} title="ویرایش" />
              <MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(i)} title="حذف" />
            </div>
          )}
        />
        <div className="hint-box">
          {VAT_HINT} نرخ پیش‌فرض ردیف فاکتور خرید/فروش از همین نرخ کالا خوانده می‌شود و در فاکتور دستی قابل ویرایش است.
          بارکد یونیک است و در فاکتور با اسکن/تایپ بارکد یا کد، ردیف ساخته می‌شود.
          واحد شمارش دوم با ضریب تبدیل (مثلاً کارتن = ۱۲ عدد) — همه محاسبات به واحد پایه، نمایش دوگانه در فاکتور.
          میانگین موزون بهاء = Σ(مقدار×بهای خرید)÷Σمقدار از فاکتورهای خرید و رسیدها — مبنای COGS سیستم انبار دائمی.
        </div>
      </Panel>

      {editing && (
        <Modal title={editing.id ? 'ویرایش کالا' : 'کالای جدید'} onClose={() => setEditing(null)} wide>
          <div className="grid-2">
            <Field label="کد کالا"><TextInput className="input mono" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="عنوان"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="بارکد (برای اسکن ورود/خروج)">
              <TextInput className="input mono" value={form.barcode} onChange={e => setForm({ ...form, barcode: e.target.value })} placeholder="مثال: 6260000101001" />
            </Field>
            <Field label="واحد شمارش پایه">
              <Select value={form.unit} onChange={v => setForm({ ...form, unit: v })}
                options={['عدد', 'کیلوگرم', 'متر', 'لیتر', 'بسته', 'خدمت'].map(u => ({ value: u, label: u }))} />
            </Field>
            <Field label="واحد شمارش دوم (اختیاری)">
              <TextInput value={form.unit2} onChange={e => setForm({ ...form, unit2: e.target.value })} placeholder="مثال: کارتن" />
            </Field>
            <Field label="ضریب تبدیل واحد دوم به پایه">
              <NumberInput value={form.unit2Coef} onChange={v => setForm({ ...form, unit2Coef: v })} placeholder="مثال: ۱۲ (کارتن = ۱۲ عدد)" />
            </Field>
            <Field label="نرخ مالیات ارزش افزوده (٪) — پیش‌فرض ۰">
              <NumberInput value={form.vatRate} onChange={v => setForm({ ...form, vatRate: v })} />
            </Field>
            <Field label="مشمول مالیات (خودکار از نرخ)">
              <Select value={form.vatRate > 0 ? '1' : '0'} onChange={() => {}} disabled
                options={[{ value: '1', label: 'مشمول (نرخ بالای صفر)' }, { value: '0', label: 'معاف (نرخ صفر — ماده ۹)' }]} />
            </Field>
            <Field label="قیمت خرید (ریال)"><NumberInput value={form.buyPrice} onChange={v => setForm({ ...form, buyPrice: v })} /></Field>
            <Field label="قیمت فروش (ریال)"><NumberInput value={form.sellPrice} onChange={v => setForm({ ...form, sellPrice: v })} /></Field>
          </div>

          {/* ---- ریسیپی تولید + نقطه سفارش + قیمت‌گذاری (موج ۹ — بند ۲۲ بخش دوم) ---- */}
          {editing?.id && (
            <div style={{ marginTop: 12 }}>
              <div className="panel-head" style={{ borderTop: '1px solid var(--glass-border)', paddingTop: 10 }}>ریسیپی تولید، سربار و قیمت‌گذاری (موج ۹)</div>
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th style={{ width: 260 }}>ماده اولیه</th><th style={{ width: 110 }}>مقدار برای یک واحد</th><th style={{ width: 130 }}>ضایعات مجاز ٪</th><th style={{ textAlign: 'left' }}>بهای ردیف (میانگین×۱+ضایعات)</th><th style={{ width: 40 }} /></tr></thead>
                <tbody>
                  {form.recipe.map((r, idx) => {
                    const m = data.items.find(x => x.id === r.itemId);
                    const cost = m ? r.qty * weightedAvgCost(data, r.itemId, m.buyPrice) * (1 + (r.wastePct || 0) / 100) : 0;
                    return (
                      <tr key={idx}>
                        <td>
                          <SearchableSelect value={r.itemId} onChange={v => setForm({ ...form, recipe: form.recipe.map((x, i2) => i2 === idx ? { ...x, itemId: v } : x) })}
                            options={data.items.filter(x => x.id !== editing.id).map(x => ({ value: x.id, label: `${x.code} — ${x.title}`, keywords: [x.code, x.title] }))} placeholder="جستجوی ماده…" />
                        </td>
                        <td><NumberInput value={r.qty} onChange={v => setForm({ ...form, recipe: form.recipe.map((x, i2) => i2 === idx ? { ...x, qty: v } : x) })} /></td>
                        <td><NumberInput value={r.wastePct} onChange={v => setForm({ ...form, recipe: form.recipe.map((x, i2) => i2 === idx ? { ...x, wastePct: v } : x) })} /></td>
                        <td className="num">{faNum(Math.round(cost))}</td>
                        <td><MetalButton size="icon" icon="x" variant="danger" onClick={() => setForm({ ...form, recipe: form.recipe.filter((_, i2) => i2 !== idx) })} /></td>
                      </tr>
                    );
                  })}
                  {!form.recipe.length && <tr><td colSpan={5} className="muted">ریسیپی تعریف نشده — کالای خریداری‌شده است</td></tr>}
                </tbody>
              </table>
              <div className="toolbar" style={{ marginTop: 6 }}>
                <MetalButton size="sm" icon="plus" onClick={() => setForm({ ...form, recipe: [...form.recipe, { itemId: '', qty: 1, wastePct: 0 }] })}>افزودن ماده به ریسیپی</MetalButton>
              </div>
              <div className="form-row" style={{ marginTop: 8 }}>
                <Field label="سربار تولید (٪ از بهای مواد)"><NumberInput value={form.overheadPct} onChange={v => setForm({ ...form, overheadPct: v })} /></Field>
                <Field label="حاشیه سود هدف (٪)">
                  <NumberInput value={form.targetMargin} onChange={v => setForm({ ...form, targetMargin: v })} />
                </Field>
                <Field label="زمان تدارک leadTime (روز)"><NumberInput value={form.leadDays} onChange={v => setForm({ ...form, leadDays: v })} /></Field>
                <Field label="موجودی احتیاطی"><NumberInput value={form.safetyQty} onChange={v => setForm({ ...form, safetyQty: v })} /></Field>
              </div>
              {form.recipe.length > 0 && (() => {
                const tmp: Item = { id: editing.id, code: form.code, title: form.title, unit: form.unit, buyPrice: form.buyPrice, sellPrice: form.sellPrice, vatable: form.vatable, recipe: form.recipe, overheadPct: form.overheadPct };
                const rc = recipeCost(tmp, data.items, (id2, fb) => weightedAvgCost(data, id2, fb));
                const suggested = suggestedPrice(rc.unitCost, form.targetMargin);
                return (
                  <div className="hint-box">
                    بهای تمام‌شده هر واحد از ریسیپی: مواد <b>{faNum(rc.materialCost)}</b> + سربار <b>{faNum(rc.overhead)}</b> = <b>{faNum(rc.unitCost)}</b> ریال
                    {' '}— قیمت پیشنهادی با حاشیه {faNum(form.targetMargin)}٪ = <b>{faNum(suggested)}</b> ریال
                    <span style={{ marginInlineStart: 10 }}>
                      <MetalButton size="sm" icon="spark"
                        onClick={() => { setForm({ ...form, sellPrice: suggested }); showToast(suggested < rc.unitCost ? 'هشدار: قیمت پیشنهادی کمتر از بهای تمام‌شده است!' : `قیمت فروش = ${faNum(suggested)} ریال`); }}>
                        اعمال قیمت پیشنهادی
                      </MetalButton>
                    </span>
                  </div>
                );
              })()}
            </div>
          )}
          <div className="hint-box" style={{ marginTop: 8 }}>{VAT_HINT}</div>
          <div className="toolbar" style={{ marginTop: 14 }}>
            <MetalButton icon="save" variant="gold" onClick={save}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setEditing(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
