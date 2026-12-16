'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto } from '@/lib/store';
import { InvCount, InvCountRow, invCountTotals, sanadRowsInvCount, uid } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Badge } from '@/components/ui';

export default function InventoryCount() {
  const { data, setData, showToast, openModule } = useStore();
  const am = accMap(data.accounts);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{ title: string; date: string; rows: InvCountRow[] }>({ title: 'انبار مرکزی', date: todayStr(), rows: [] });

  /** موجودی دفتر هر کالا = جمع خرید − جمع فروش (از فاکتورها) */
  const stockOf = useMemo(() => {
    const m = new Map<string, number>();
    for (const inv of data.invoices) {
      const sign = inv.kind === 'buy' ? 1 : -1;
      for (const r of inv.rows) m.set(r.itemId, (m.get(r.itemId) || 0) + sign * r.qty);
    }
    return m;
  }, [data.invoices]);

  const addRow = () => {
    const item = data.items[0];
    setForm(f => ({
      ...f,
      rows: [...f.rows, {
        id: uid(), itemId: item?.id || '', sysQty: item ? (stockOf.get(item.id) || 0) : 0,
        countedQty: 0, unitPrice: item?.buyPrice || 0,
      }],
    }));
  };

  const upd = (id: string, patch: Partial<InvCountRow>) =>
    setForm(f => ({ ...f, rows: f.rows.map(r => (r.id === id ? { ...r, ...patch } : r)) }));

  const rm = (id: string) => setForm(f => ({ ...f, rows: f.rows.filter(r => r.id !== id) }));

  const pickItem = (rowId: string, itemId: string) => {
    const item = data.items.find(i => i.id === itemId);
    upd(rowId, { itemId, sysQty: stockOf.get(itemId) || 0, unitPrice: item?.buyPrice || 0 });
  };

  const totals = invCountTotals(form.rows);

  const save = () => {
    const valid = form.rows.filter(r => r.itemId);
    if (!valid.length) { showToast('حداقل یک ردیف شمارش لازم است', 'bad'); return; }
    if (!totals.shortage && !totals.surplus) { showToast('مغایرتی وجود ندارد — سند اصلاحیه صادر نمی‌شود', 'info'); }
    const no = data.counters.invCount;
    const ic: InvCount = { id: uid(), no, date: form.date, title: form.title || 'انبارگردانی', rows: valid };
    const drafts = sanadRowsInvCount(ic, { inventory: am.inventory, adminExp: am.adminExp });
    let sanads = data.sanads;
    let counters = { ...data.counters, invCount: no + 1 };
    let sanadId: string | undefined;
    if (drafts.length) {
      if (drafts.some(d => !d.accountId)) { showToast('حساب‌های ۱۲۰۱/۵۲۰۳ در کدینگ یافت نشد', 'bad'); return; }
      const auto = addSanadAuto(data, drafts, ic.date, `اصلاحیه انبارگردانی شماره ${no} — ${ic.title}`, `انبارگردانی ${no}`);
      sanads = auto.sanads;
      counters.sanad = auto.counters.sanad;
      sanadId = auto.sanad.id;
    }
    setData({ invCounts: [...data.invCounts, { ...ic, sanadId }], sanads, counters });
    showToast(`انبارگردانی شماره ${no} ثبت شد${sanadId ? ' — سند اصلاحیه صادر شد' : ''}`);
    setForm({ title: 'انبار مرکزی', date: todayStr(), rows: [] });
    setOpen(false);
  };

  const del = (ic: InvCount) => {
    if (!window.confirm(`انبارگردانی شماره ${ic.no} و سند اصلاحیه آن حذف شود؟`)) return;
    setData({ invCounts: data.invCounts.filter(x => x.id !== ic.id), sanads: data.sanads.filter(s => s.id !== ic.sanadId) });
    showToast('حذف شد');
  };

  const list = data.invCounts.slice().sort((a, b) => b.no - a.no);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="toolbar">
        <MetalButton icon="layers" variant="gold" onClick={() => { setOpen(true); if (!form.rows.length) addRow(); }}>انبارگردانی جدید</MetalButton>
        <span className="muted">موجودی دفتر به‌صورت خودکار از فاکتورهای خرید و فروش محاسبه می‌شود</span>
      </div>

      {open && (
        <Panel icon="layers" title="شمارش فیزیکی انبار">
          <div className="form-row">
            <Field label="نام انبار"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="تاریخ شمارش"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          </div>

          <table className="table" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th style={{ width: 240 }}>کالا</th>
                <th style={{ width: 110 }}>موجودی دفتر</th>
                <th style={{ width: 110 }}>شمارش فیزیکی</th>
                <th style={{ width: 110 }}>مغایرت</th>
                <th style={{ width: 150, textAlign: 'left' }}>بهای واحد (ریال)</th>
                <th style={{ width: 150, textAlign: 'left' }}>ارزش مغایرت</th>
                <th style={{ width: 36 }} />
              </tr>
            </thead>
            <tbody>
              {form.rows.map((r, i) => {
                const diff = r.countedQty - r.sysQty;
                const val = Math.abs(diff) * r.unitPrice;
                return (
                  <tr key={r.id}>
                    <td className="muted">{i + 1}</td>
                    <td>
                      <select className="select" value={r.itemId} onChange={e => pickItem(r.id, e.target.value)}>
                        <option value="">— انتخاب کنید —</option>
                        {data.items.map(i => <option key={i.id} value={i.id}>{i.code} — {i.title}</option>)}
                      </select>
                    </td>
                    <td><NumberInput value={r.sysQty} onChange={v => upd(r.id, { sysQty: v })} /></td>
                    <td><NumberInput value={r.countedQty} onChange={v => upd(r.id, { countedQty: v })} /></td>
                    <td>
                      {diff === 0 ? <Badge kind="ok">برابر</Badge>
                        : diff > 0 ? <Badge kind="info">اضافه {faNum(diff)}</Badge>
                        : <Badge kind="bad">کمبود {faNum(-diff)}</Badge>}
                    </td>
                    <td><NumberInput value={r.unitPrice} onChange={v => upd(r.id, { unitPrice: v })} /></td>
                    <td className="num">{diff === 0 ? '—' : faNum(val)}</td>
                    <td><MetalButton size="icon" icon="x" variant="danger" onClick={() => rm(r.id)} /></td>
                  </tr>
                );
              })}
              {!form.rows.length && <tr><td colSpan={8} className="muted">با دکمه زیر ردیف شمارش اضافه کنید</td></tr>}
            </tbody>
          </table>
          <div className="toolbar">
            <MetalButton icon="plus" onClick={addRow}>افزودن کالا</MetalButton>
          </div>

          <div className="grid-2" style={{ marginTop: 12 }}>
            <div className="hint-box">
              سند اصلاحیه: اضافه موجودی ← بدهکار ۱۲۰۱ موجودی کالا / بستانکار ۵۲۰۳ هزینه‌ها؛ کمبود ← بدهکار ۵۲۰۳ / بستانکار ۱۲۰۱.
              <br />اگر مغایرتی نباشد سند صادر نمی‌شود. موجودی دفتر قابل ویرایش است (برای کالاهای قبل از نصب برنامه).
            </div>
            <table className="table glass" style={{ borderRadius: 12 }}>
              <tbody>
                <tr><td>جمع کمبود (کسر از موجودی)</td><td className="num diff-bad">{faNum(totals.shortage)}</td></tr>
                <tr><td>جمع اضافه (افزایش موجودی)</td><td className="num diff-ok">{faNum(totals.surplus)}</td></tr>
                <tr><td><b>اثر خالص</b></td><td className="num">{faNum(totals.surplus - totals.shortage)}</td></tr>
              </tbody>
            </table>
          </div>

          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" size="lg" onClick={save}>ثبت انبارگردانی</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setOpen(false)}>انصراف</MetalButton>
          </div>
        </Panel>
      )}

      <Panel icon="layers" title="فهرست انبارگردانی‌ها">
        <table className="table">
          <thead>
            <tr><th>شماره</th><th>تاریخ</th><th>انبار</th><th style={{ width: 120, textAlign: 'left' }}>کمبود</th><th style={{ width: 120, textAlign: 'left' }}>اضافه</th><th>سند اصلاحیه</th><th style={{ width: 50 }} /></tr>
          </thead>
          <tbody>
            {list.map(ic => {
              const t = invCountTotals(ic.rows);
              return (
                <tr key={ic.id} className="row-hover">
                  <td className="mono">{ic.no}</td>
                  <td className="mono">{ic.date}</td>
                  <td>{ic.title}</td>
                  <td className="num diff-bad">{t.shortage ? faNum(t.shortage) : '—'}</td>
                  <td className="num diff-ok">{t.surplus ? faNum(t.surplus) : '—'}</td>
                  <td>
                    {ic.sanadId && sanadById.get(ic.sanadId) ? (
                      <MetalButton size="sm" onClick={() => openModule('sanad', 'سند دستی', { viewSanadId: ic.sanadId })}>سند {sanadById.get(ic.sanadId)!.no}</MetalButton>
                    ) : '—'}
                  </td>
                  <td><MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(ic)} /></td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={7} className="muted">انبارگردانی ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
