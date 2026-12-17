'use client';

/* خرید و تدارکات — موج ۶ (DEC-25 — رفع T-R40-2): درخواست خرید، استعلام و مقایسه فروشندگان
 * چرخه: درخواست (کالا/مقدار) ← ثبت پیشنهادهای فروشندگان ← مقایسه و انتخاب بهترین ← سفارش */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { PurchaseRequest, PurchaseQuote, bestQuote, quoteCompare } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

export default function Purchasing() {
  const { data, setData, showToast, audit } = useStore();
  const activeItems = data.items.filter(i => (i as any).active !== false);
  const itemById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
  const partnerTitle = useMemo(() => new Map(data.partners.map(p => [p.id, p.title])), [data.partners]);

  const [form, setForm] = useState({ date: todayStr(), itemId: '', qty: 1, desc: '' });

  /* پیشنهادهای فرم */
  const [qPartner, setQPartner] = useState('');
  const [qPrice, setQPrice] = useState(0);
  const [qLead, setQLead] = useState(0);

  /* انتخاب برای مقایسه/سفارش */
  const [selId, setSelId] = useState('');
  const sel = data.purchaseRequests.find(p => p.id === selId);
  const cmp = sel ? quoteCompare(sel) : [];

  const addRequest = () => {
    if (!form.itemId || !form.qty) { showToast('کالا و مقدار الزامی است', 'bad'); return; }
    const no = (data as any).counters?.purchaseReq || (data as any).counters?.sanad || 1;
    const pr: PurchaseRequest = {
      id: 'pr-' + Math.random().toString(36).slice(2), no, date: form.date,
      itemId: form.itemId, qty: form.qty, quotes: [], status: 'draft', desc: form.desc,
    };
    setData({ purchaseRequests: [...data.purchaseRequests, pr] } as any);
    audit('create', 'درخواست خرید', pr.id, `شماره ${no} — کالا ${itemById.get(form.itemId)?.title} مقدار ${form.qty}`);
    showToast(`درخواست خرید شماره ${faNum(no)} ثبت شد — پیشنهادها را اضافه کنید`);
    setSelId(pr.id);
    setForm({ ...form, itemId: '', qty: 1, desc: '' });
  };

  const addQuote = () => {
    if (!sel) { showToast('یک درخواست انتخاب کنید', 'bad'); return; }
    if (!qPartner || !qPrice) { showToast('فروشنده و قیمت الزامی است', 'bad'); return; }
    const quote: PurchaseQuote = { partnerId: qPartner, price: qPrice, leadDays: qLead || undefined };
    const quotes = [...sel.quotes, quote];
    setData({ purchaseRequests: data.purchaseRequests.map(p => p.id === sel.id ? { ...p, quotes } : p) } as any);
    audit('edit', 'درخواست خرید', sel.id, `استعلام جدید — ${partnerTitle.get(qPartner)} به قیمت ${qPrice}`);
    setQPartner(''); setQPrice(0); setQLead(0);
    showToast('پیشنهاد فروشنده ثبت شد');
  };

  const chooseQuote = (q: PurchaseQuote) => {
    if (!sel) return;
    setData({ purchaseRequests: data.purchaseRequests.map(p => p.id === sel.id ? { ...p, chosenQuoteId: q.partnerId, status: 'ordered' } : p) } as any);
    audit('status', 'درخواست خرید', sel.id, `سفارش به ${partnerTitle.get(q.partnerId)} — قیمت ${q.price} ریال`);
    showToast(`سفارش به «${partnerTitle.get(q.partnerId)}» ثبت شد — فاکتور خرید در ماژول فاکتور ثبت شود`);
  };

  const cancelReq = () => {
    if (!sel) return;
    setData({ purchaseRequests: data.purchaseRequests.map(p => p.id === sel.id ? { ...p, status: 'canceled' } : p) } as any);
    audit('status', 'درخواست خرید', sel.id, 'لغو درخواست');
    showToast('درخواست لغو شد');
  };

  const listCols = [
    { key: 'no', label: 'شماره', kind: 'num', width: 80 },
    { key: 'date', label: 'تاریخ', kind: 'date', width: 110 },
    { key: 'itemId', label: 'کالا', val: (p: PurchaseRequest) => itemById.get(p.itemId)?.title || '', render: (p: PurchaseRequest) => itemById.get(p.itemId)?.title || '—' },
    { key: 'qty', label: 'مقدار', kind: 'num', width: 90 },
    { key: 'quotes', label: 'استعلام‌ها', kind: 'num', width: 100, val: (p: PurchaseRequest) => p.quotes.length, render: (p: PurchaseRequest) => faNum(p.quotes.length) },
    { key: 'best', label: 'بهترین قیمت', kind: 'money', width: 130, val: (p: PurchaseRequest) => bestQuote(p)?.price || 0, render: (p: PurchaseRequest) => bestQuote(p) ? faNum(bestQuote(p)!.price) : '—' },
    { key: 'status', label: 'وضعیت', width: 110, val: (p: PurchaseRequest) => p.status, render: (p: PurchaseRequest) => (
      p.status === 'ordered' ? <Badge kind="ok">سفارش‌شده</Badge> : p.status === 'canceled' ? <Badge kind="dim">لغو</Badge> : <Badge kind="warn">در استعلام</Badge>
    ) },
    { key: 'desc', label: 'شرح' },
  ] as DataCol<PurchaseRequest>[];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="cart" title="درخواست خرید جدید (DEC-25 — رفع T-R40-2)">
        <div className="form-row">
          <Field label="کالا">
            <select className="select" value={form.itemId} onChange={e => setForm({ ...form, itemId: e.target.value })}>
              <option value="">— انتخاب کالا —</option>
              {activeItems.map(i => <option key={i.id} value={i.id}>{i.code} — {i.title}</option>)}
            </select>
          </Field>
          <Field label="مقدار"><NumberInput value={form.qty} onChange={v => setForm({ ...form, qty: v })} /></Field>
          <Field label="تاریخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} placeholder="مثال: نیاز انبار مرکزی" /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton icon="plus" variant="gold" onClick={addRequest}>ثبت درخواست</MetalButton>
          </div>
        </div>
      </Panel>

      <Panel icon="journal" title="درخواست‌های خرید" actions={sel && <MetalButton size="sm" icon="x" variant="danger" onClick={cancelReq}>لغو انتخابی</MetalButton>}>
        <DataList rows={data.purchaseRequests} columns={listCols} rowKey={p => p.id}
          ranges={[{ key: 'date', label: 'بازه تاریخ', kind: 'date', get: p => p.date }, { key: 'no', label: 'بازه شماره', kind: 'num', get: p => p.no }]}
          onRowClick={p => setSelId(p.id)}
          emptyText="درخواستی ثبت نشده است" storageKey="purchase-req" />
        <div className="hint-box">برای استعلام/مقایسه، روی ردیف کلیک کنید.</div>
      </Panel>

      {sel && (
        <Panel icon="chart" title={`استعلام و مقایسه فروشندگان — درخواست شماره ${faNum(sel.no)}`}>
          <div className="form-row">
            <Field label="فروشنده">
              <select className="select" value={qPartner} onChange={e => setQPartner(e.target.value)}>
                <option value="">— انتخاب فروشنده —</option>
                {data.partners.map(p => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
              </select>
            </Field>
            <Field label="قیمت واحد (ریال)"><NumberInput value={qPrice} onChange={v => setQPrice(v)} /></Field>
            <Field label="زمان تحویل (روز — اختیاری)"><NumberInput value={qLead} onChange={v => setQLead(v)} /></Field>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <MetalButton icon="plus" onClick={addQuote}>افزودن پیشنهاد</MetalButton>
            </div>
          </div>
          {!!cmp.length && (
            <table className="table" style={{ marginTop: 10 }}>
              <thead><tr><th>فروشنده</th><th>قیمت واحد (ریال)</th><th>تحویل (روز)</th><th>اختلاف با بهترین</th><th /></tr></thead>
              <tbody>
                {cmp.map(c => (
                  <tr key={c.partnerId} style={c.best ? { background: 'rgba(52,211,153,.10)' } : undefined}>
                    <td><b>{partnerTitle.get(c.partnerId) || '—'}</b> {c.best && <Badge kind="ok">بهترین</Badge>}</td>
                    <td className="num">{faNum(c.price)}</td>
                    <td className="num">{c.leadDays ? faNum(c.leadDays) : '—'}</td>
                    <td className={`num ${c.diffFromBest ? 'diff-bad' : 'diff-ok'}`}>{c.diffFromBest ? faNum(c.diffFromBest) : '۰'}</td>
                    <td><MetalButton size="sm" icon="check" variant={c.best ? 'green' : 'silver'} onClick={() => chooseQuote(c)}>سفارش</MetalButton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!sel.quotes.length && <div className="muted" style={{ marginTop: 8 }}>پیشنهادی ثبت نشده است</div>}
          <div className="hint-box">بهترین پیشنهاد = کمترین قیمت؛ در تساوی، کوتاه‌ترین زمان تحویل (منطق bestQuote — تست واحد دارد).</div>
        </Panel>
      )}
    </div>
  );
}
