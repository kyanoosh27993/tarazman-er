'use client';

/* کاردکس کالا — موج ۳ پلن ۰۲ (بند ۶)
 * کلیک هر کالا در کدینگ سه‌سطحی، کاردکس آن را باز می‌کند:
 * تاریخ رسیدها (خریدها) و حواله‌های خروج/مصرف + مانده تعدادی و ریالی با ترتیب زمانی.
 * طبق بند ۱: بازه «از تاریخ تا تاریخ» دارد (بدون بازه سند تا سند) + سرچ همه ستون‌ها.
 * مانده ریالی = مانده تعدادی × میانگین موزون بهاء سیستم؛ کلیک هر ردیف، پنجره سند مبدأ را باز می‌کند.
 */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { cmpDate, todayJ } from '@/lib/jalali';
import { weightedAvgCost, FiscalYear } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { downloadCsv } from '@/lib/export';
import { saveTablePdf } from '@/lib/pdf';
import { MetalButton, Badge, Select } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

const INV_LABELS: Record<string, string> = { sell: 'فاکتور فروش', buy: 'فاکتور خرید', sellReturn: 'برگشت از فروش', buyReturn: 'برگشت از خرید' };

type Mov = {
  key: string; date: string; side: 'in' | 'out'; type: string;
  refLabel: string; sanadId?: string; sanadNo?: number;
  qty: number; price: number; bal: number; balRial: number;
  partnerTitle?: string; whTitle?: string;
};

export default function Kardex({ itemId, onClose }: { itemId: string; onClose: () => void }) {
  const { data, openModule, showToast } = useStore();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  /* مأموریت v8.2.0 — سال مالی کاردکس: پیش‌فرض سال مالی فعال؛ حرکات خارج از سال مالی نمایش داده نمی‌شوند */
  const fys: FiscalYear[] = data.fiscalYears || [];
  const activeFyDefault = fys.find(x => x.id === data.activeFiscalYearId) || null;
  const [fyScope, setFyScope] = useState<string>(activeFyDefault?.id || '');
  const fy: FiscalYear | null = fys.find(x => x.id === fyScope) || null;
  const onFy = (id: string) => {
    setFyScope(id);
    const f = fys.find(x => x.id === id);
    if (f) { setFromDate(f.start); setToDate(f.end); }
  };

  const item = data.items.find(i => i.id === itemId);
  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const whById = useMemo(() => new Map(data.warehouses.map(w => [w.id, w])), [data.warehouses]);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  const avgCost = item ? (weightedAvgCost(data, itemId, item.buyPrice)) : 0;

  /* خط زمانی کامل حرکات کالا (برای مانده پس از هر ردیف) */
  const timeline = useMemo<Mov[]>(() => {
    if (!item) return [];
    const raw: Omit<Mov, 'bal' | 'balRial'>[] = [];
    for (const inv of data.invoices) {
      /* قانون یکپارچگی ماده ۴: فاکتور ساخته‌شده از رسید، نمایشی است — حرکت از حواله می‌آید */
      if (inv.fromMoveId) continue;
      for (const r of inv.rows) {
        if (r.itemId !== item.id) continue;
        const partner = partnerById.get(inv.partnerId)?.title || '؟';
        const label = INV_LABELS[inv.kind];
        if (inv.kind === 'buy') {
          raw.push({ key: 'bi-' + r.id, date: inv.date, side: 'in', type: 'رسید خرید (فاکتور)', refLabel: `${label} ${inv.no} — ${partner}`, sanadId: inv.sanadId, qty: r.qty, price: r.price, partnerTitle: partner });
        } else if (inv.kind === 'sell') {
          raw.push({ key: 'si-' + r.id, date: inv.date, side: 'out', type: 'حواله فروش (فاکتور)', refLabel: `${label} ${inv.no} — ${partner}`, sanadId: inv.sanadId, qty: r.qty, price: r.price, partnerTitle: partner });
        } else if (inv.kind === 'sellReturn') {
          raw.push({ key: 'sr-' + r.id, date: inv.date, side: 'in', type: 'برگشت از فروش', refLabel: `${label} ${inv.no} — ${partner}`, sanadId: inv.sanadId, qty: r.qty, price: r.price, partnerTitle: partner });
        } else if (inv.kind === 'buyReturn') {
          raw.push({ key: 'br-' + r.id, date: inv.date, side: 'out', type: 'برگشت به فروشنده', refLabel: `${label} ${inv.no} — ${partner}`, sanadId: inv.sanadId, qty: r.qty, price: r.price, partnerTitle: partner });
        }
      }
    }
    for (const m of data.wareMoves) {
      /* حواله ساخته‌شده از فاکتور، نمایشی است — حرکت از فاکتور مبدأ می‌آید */
      if (m.fromInvoiceId && (m.kind === 'in' || m.kind === 'out')) continue;
      /* فاکتور ساخته‌شده از رسید: فاکتور نمایشی است (skip می‌شود بالا) و حواله شمرده می‌شود */
      if (m.itemId !== item.id && m.toItemId !== item.id) continue;
      if (m.kind === 'convert' && m.toItemId === item.id) {
        /* ورود کالای مقصد در تبدیل */
        const wh = whById.get(m.warehouseId)?.title || '؟';
        raw.push({ key: 'mcv-i-' + m.id, date: m.date, side: 'in', type: 'ورود از تبدیل کالا', refLabel: `حواله تبدیل ${m.no} — ${wh}`, sanadId: m.sanadId, qty: m.toQty || 0, price: m.toUnitPrice || 0, whTitle: wh });
        if (m.itemId !== item.id) continue;
      }
      if (m.itemId !== item.id) continue;
      const wh = whById.get(m.warehouseId)?.title || '؟';
      if (m.kind === 'in') {
        raw.push({ key: 'mi-' + m.id, date: m.date, side: 'in', type: 'رسید انبار', refLabel: `رسید انبار ${m.no} — ${wh}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: wh });
      } else if (m.kind === 'consume') {
        raw.push({ key: 'mc-' + m.id, date: m.date, side: 'out', type: 'حواله مصرفی', refLabel: `حواله مصرفی ${m.no} — ${wh}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: wh });
      } else if (m.kind === 'waste') {
        raw.push({ key: 'mw-' + m.id, date: m.date, side: 'out', type: 'حواله ضایعات', refLabel: `حواله ضایعات ${m.no} — ${wh}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: wh });
      } else if (m.kind === 'carriage') {
        raw.push({ key: 'mcr-' + m.id, date: m.date, side: 'out', type: 'حواله حمل‌ونقل', refLabel: `حواله حمل ${m.no} — ${wh}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: wh });
      } else if (m.kind === 'out') {
        raw.push({ key: 'mo-' + m.id, date: m.date, side: 'out', type: 'حواله خروج', refLabel: `حواله خروج ${m.no} — ${wh}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: wh });
      } else if (m.kind === 'convert') {
        raw.push({ key: 'mcv-o-' + m.id, date: m.date, side: 'out', type: 'خروج به تبدیل', refLabel: `حواله تبدیل ${m.no} — ${wh}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: wh });
      } else if (m.kind === 'transfer') {
        const to = whById.get(m.toWarehouseId || '')?.title || '؟';
        raw.push({ key: 'mt-o-' + m.id, date: m.date, side: 'out', type: 'انتقال به انبار', refLabel: `انتقال انبار ${m.no}: ${wh} ← ${to}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: wh });
        raw.push({ key: 'mt-i-' + m.id, date: m.date, side: 'in', type: 'انتقال از انبار', refLabel: `انتقال انبار ${m.no}: ${wh} ← ${to}`, sanadId: m.sanadId, qty: m.qty, price: m.unitPrice, whTitle: to });
      }
    }
    raw.sort((a, b) => cmpDate(a.date, b.date));
    let bal = 0;
    return raw.map(r => {
      bal += r.side === 'in' ? r.qty : -r.qty;
      const unitVal = avgCost || r.price;
      const sanad = r.sanadId ? sanadById.get(r.sanadId) : undefined;
      return { ...r, bal, balRial: Math.round(bal * unitVal), sanadNo: sanad?.no };
    });
  }, [item, data.invoices, data.wareMoves, partnerById, whById, sanadById, avgCost]);

  /* نمایش با بازه تاریخ — مانده پس از ردیف از کل خط زمانی محاسبه می‌شود */
  const rows = useMemo(() => timeline.filter(r => {
    if (fy && (cmpDate(r.date, fy.start) < 0 || cmpDate(r.date, fy.end) > 0)) return false;
    if (fromDate && cmpDate(r.date, fromDate) < 0) return false;
    if (toDate && cmpDate(r.date, toDate) > 0) return false;
    return true;
  }), [timeline, fromDate, toDate, fy]);

  const totals = rows.reduce((s, r) => ({ in: s.in + (r.side === 'in' ? r.qty : 0), out: s.out + (r.side === 'out' ? r.qty : 0) }), { in: 0, out: 0 });
  const lastBal = timeline.length ? timeline[timeline.length - 1].bal : 0;

  const COLS: DataCol<Mov>[] = [
    { key: 'date', label: 'تاریخ', kind: 'text', width: 92 },
    { key: 'type', label: 'نوع حرکت', width: 130, render: r => <Badge kind={r.side === 'in' ? 'ok' : 'warn'}>{r.type}</Badge>, val: r => r.type },
    { key: 'refLabel', label: 'مبدأ (کلیک = پنجره سند)' },
    { key: 'in', label: 'ورود (رسید)', kind: 'num', width: 105, render: r => (r.side === 'in' ? faNum(r.qty) : ''), val: r => (r.side === 'in' ? r.qty : 0), total: true },
    { key: 'out', label: 'خروج (حواله)', kind: 'num', width: 105, render: r => (r.side === 'out' ? faNum(r.qty) : ''), val: r => (r.side === 'out' ? r.qty : 0), total: true },
    { key: 'price', label: 'بهای واحد', kind: 'money', width: 110, render: r => faNum(r.price), val: r => r.price },
    { key: 'bal', label: 'مانده تعدادی', kind: 'num', width: 100, render: r => <b className={r.bal < 0 ? 'diff-bad' : ''}>{faNum(r.bal)}</b>, val: r => r.bal },
    { key: 'balRial', label: 'مانده ریالی (میانگین موزون)', kind: 'money', width: 160, render: r => faNum(r.balRial), val: r => r.balRial },
  ];

  const todayFa = `${todayJ().jy}/${String(todayJ().jm).padStart(2, '0')}/${String(todayJ().jd).padStart(2, '0')}`;
  const expExcel = () => {
    downloadCsv(`کاردکس-${item?.code || ''}-${todayFa}`, ['تاریخ', 'نوع', 'مبدأ', 'ورود', 'خروج', 'بهای واحد', 'مانده تعدادی', 'مانده ریالی'],
      rows.map(r => [r.date, r.type, r.refLabel, r.side === 'in' ? r.qty : '', r.side === 'out' ? r.qty : '', r.price, r.bal, r.balRial]));
    showToast('فایل Excel (CSV) دانلود شد');
  };
  const expPdf = async () => {
    try {
      await saveTablePdf({
        title: `کاردکس کالا — ${item?.code || ''} ${item?.title || ''}`,
        subtitle: `بازه: ${fromDate || 'ابتدا'} تا ${toDate || 'امروز'} — تاریخ گزارش: ${todayFa} — واحد: ${item?.unit || ''} / ریال`,
        headers: ['تاریخ', 'نوع', 'مبدأ', 'ورود', 'خروج', 'بهای واحد', 'مانده تعدادی', 'مانده ریالی'],
        rows: rows.map(r => [r.date, r.type, r.refLabel, r.side === 'in' ? faNum(r.qty) : '', r.side === 'out' ? faNum(r.qty) : '', faNum(r.price), faNum(r.bal), faNum(r.balRial)]),
        foot: [{ label: 'مانده نهایی', value: faNum(lastBal) }],
        filename: 'کاردکس',
      });
      showToast('PDF ذخیره شد یا پنجره چاپ باز شد');
    } catch (err: any) { showToast(String(err?.message || 'چاپ PDF ناموفق بود')); }
  };

  if (!item) return <div className="muted">کالا یافت نشد</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="toolbar">
        <span>کالا: <b className="mono">{faNumOpt(item.code)}</b> — <b>{item.title}</b> ({item.unit})</span>
        <span className="muted">میانگین موزون بهاء: <b>{faNum(avgCost)}</b> ریال</span>
        <span className="spacer" />
        <MetalButton size="sm" icon="download" variant="green" onClick={expExcel}>Excel</MetalButton>
        <MetalButton size="sm" icon="print" onClick={expPdf}>PDF</MetalButton>
        <MetalButton size="sm" icon="x" variant="dark" onClick={onClose}>بستن</MetalButton>
      </div>
      <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
        {fys.length > 0 && (
          <Select value={fyScope} onChange={onFy} placeholder="سال مالی"
            options={fys.map(x => ({ value: x.id, label: `سال مالی: ${x.title}` }))} />
        )}
        <input className="input" style={{ width: 110 }} placeholder="از تاریخ — ۱۴۰۵/۰۱/۰۱" value={fromDate} onChange={e => setFromDate(e.target.value)} />
        <input className="input" style={{ width: 110 }} placeholder="تا تاریخ — ۱۴۰۵/۱۲/۲۹" value={toDate} onChange={e => setToDate(e.target.value)} />
        <span className="muted">جمع ورود: {faNum(totals.in)} — جمع خروج: {faNum(totals.out)} — مانده نهایی کل دفتر: <b>{faNum(lastBal)}</b> {item.unit}</span>
      </div>
      <DataList
        rows={rows}
        columns={COLS}
        rowKey={r => r.key}
        selectable={false}
        storageKey="kardex"
        emptyText="حرکتی در این بازه ثبت نشده است"
        onRowClick={r => { if (r.sanadId) openModule('sanad', `سند شماره ${r.sanadNo || ''}`, { viewSanadId: r.sanadId }); else showToast('این حرکت سند حسابداری ندارد'); }}
        renderActions={r => (r.sanadId
          ? <MetalButton size="icon" icon="search" title="باز کردن سند مبدأ" onClick={e => { e.stopPropagation(); openModule('sanad', `سند شماره ${r.sanadNo || ''}`, { viewSanadId: r.sanadId }); }} />
          : <span className="muted">—</span>)}
      />
      <div className="hint-box">
        کاردکس طبق بند ۶: تاریخ رسیدها (خریدها)، حواله‌های خروج و مصرف و مانده تعدادی/ریالی.
        بازه «از تاریخ تا تاریخ» طبق بند ۱ (بدون بازه سند تا سند). مانده پس از هر ردیف از کل خط زمانی کالا محاسبه می‌شود و با بازه تغییر نمی‌کند.
        کلیک هر ردیف، پنجره سند مبدأ را باز می‌کند.
      </div>
    </div>
  );
}

