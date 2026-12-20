'use client';

/* پیش‌فاکتور فروش/خرید — در مدل مرجع type=buy&is_pre_factor=true (docs/19 §19.9)
   نکته تحقیقی: مدل مرجع ماژول مستقل «دستور خرید» ندارد؛ جریان خرید با
   پیش‌فاکتور خرید → فاکتور خرید مدیریت می‌شود */

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import type { Proforma as ProformaDoc, ProformaStatus, InvoiceRow } from '@/lib/rules';
import { uid, invoiceTotals, rowCalc, proformaExpired, sanadRowsInvoiceSell, sanadRowsInvoiceBuy, hasPerm, activeItems, catAccResolver, movesForInvoiceRows, itemChain, weightedAvgCost, sanadRowsCogs, StockBlockedError, type StockPolicy } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, parseJ, gToJ, jToG, fmtJDate } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge, Modal } from '@/components/ui';
import PrintInvoice from './PrintInvoice';

const STATUS_LABEL: Record<ProformaStatus, string> = {
  pending: 'در انتظار', accepted: 'تأیید طرف', canceled: 'ابطال‌شده', expired: 'منقضی', converted: 'تبدیل به فاکتور',
};
const STATUS_KIND: Record<ProformaStatus, 'ok' | 'warn' | 'bad' | 'info' | 'dim'> = {
  pending: 'info', accepted: 'ok', canceled: 'bad', expired: 'warn', converted: 'ok',
};
const KIND_LABEL = { sell: 'پیش‌فاکتور فروش', buy: 'پیش‌فاکتور خرید' };
const INV_LABEL = { sell: 'فاکتور فروش', buy: 'فاکتور خرید' };

export default function Proforma({ params }: { params?: any }) {
  const kind: 'sell' | 'buy' = params?.kind === 'buy' ? 'buy' : 'sell';
  const { data, setData, showToast, settings, openModule, audit } = useStore();
  const am = accMap(data.accounts);
  const vatDefault = settings.vatRate;
  const me = currentPerms({ settings, data });
  const canCreate = hasPerm(me.perms, 'create', 'proforma');
  const canConvert = hasPerm(me.perms, 'convert', 'proforma');

  const itemById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);

  const [form, setForm] = useState<{ date: string; validUntil: string; partnerId: string; desc: string; rows: InvoiceRow[] }>({ date: todayStr(), validUntil: '', partnerId: '', desc: '', rows: [] });
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ProformaDoc | null>(null);
  const [printPf, setPrintPf] = useState<string | null>(null);

  const addRow = () => setForm(f => ({ ...f, rows: [...f.rows, { id: uid(), itemId: '', qty: 1, price: 0, discount: 0, vatRate: vatDefault, vatable: true }] }));

  const upd = (id: string, patch: Partial<InvoiceRow>) =>
    setForm(prev => ({ ...prev, rows: prev.rows.map(x => (x.id === id ? { ...x, ...patch } : x)) }));

  const rm = (id: string) => setForm(prev => ({ ...prev, rows: prev.rows.filter(x => x.id !== id) }));

  const defaultValid = () => {
    const t0 = todayStr();
    const p = parseJ(t0)!;
    const g = jToG(p.jy, p.jm, p.jd);
    g.setDate(g.getDate() + 30);
    return fmtJDate(gToJ(g));
  };

  const total = invoiceTotals(form);

  const save = () => {
    if (!canCreate) { showToast('پرمیشن ایجاد پیش‌فاکتور را ندارید', 'bad'); return; }
    if (!form.partnerId) { showToast('طرف حساب الزامی است', 'bad'); return; }
    const valid = form.rows.filter(r => r.itemId && r.qty > 0 && r.price > 0);
    if (!valid.length) { showToast('حداقل یک ردیف کالا لازم است', 'bad'); return; }
    const no = data.counters.proforma;
    const pf: ProformaDoc = {
      id: uid(), no, date: form.date, validUntil: form.validUntil || defaultValid(),
      kind, partnerId: form.partnerId, rows: valid, desc: form.desc, status: 'pending',
      createdBy: me.userId || undefined,
    };
    setData({ proformas: [...data.proformas, pf], counters: { ...data.counters, proforma: no + 1 } });
    showToast(`${KIND_LABEL[kind]} شماره ${no} ثبت شد (اعتبار تا ${pf.validUntil})`);
    setForm({ date: todayStr(), validUntil: '', partnerId: '', desc: '', rows: [] });
    setOpen(false);
  };

  const setStatus = (p: ProformaDoc, status: ProformaStatus) => {
    setData({ proformas: data.proformas.map(x => (x.id === p.id ? { ...x, status } : x)) });
    showToast(`وضعیت پیش‌فاکتور ${p.no}: ${STATUS_LABEL[status]}`);
  };

  /** تبدیل پیش‌فاکتور به فاکتور فروش/خرید با صدور سند خودکار
   *  موج ۱ (رفع بحرانی T-R40-1 — DEC-08، قانون یکپارچگی ماده ۱ و ۴): پیش‌تر فاکتورِ تبدیلی بدون
   *  حواله متناظر ثبت می‌شد و بازرسی یکپارچگی خودش آن را block می‌زد (زوج نیمه‌کاره)؛ در انبار
   *  دائمی هم COGS مسیر فروشِ تبدیلی جا می‌افتد. اکنون همان منطق مشترک مسیر مستقیم استفاده می‌شود. */
  const convert = (p: ProformaDoc) => {
    if (!canConvert) { showToast('پرمیشن تبدیل پیش‌فاکتور را ندارید (convert)', 'bad'); return; }
    if (p.status !== 'pending' && p.status !== 'accepted') { showToast('فقط پیش‌فاکتور در انتظار یا تأییدشده قابل تبدیل است', 'bad'); return; }
    const k = p.kind;
    const no = k === 'sell' ? data.counters.sell : data.counters.buy;
    /* انبار تعلق از گروه کالای ردیف اول (بند ۳ پلن ۰۲) — رفع T-R38-5 در مسیر تبدیل هم */
    const firstChain = itemChain(data, itemById.get(p.rows[0]?.itemId || '') || ({} as any));
    const destWh = (firstChain.group?.warehouseId && data.warehouses.some(w => w.id === firstChain.group!.warehouseId))
      ? firstChain.group!.warehouseId : undefined;
    const inv = { id: uid(), no, date: todayStr(), kind: k, partnerId: p.partnerId, rows: p.rows, desc: p.desc || `تبدیل از پیش‌فاکتور ${p.no}`, destWarehouseId: destWh };
    let drafts = k === 'sell' ? sanadRowsInvoiceSell(inv, am, { accOf: catAccResolver(data) }) : sanadRowsInvoiceBuy(inv, am, { accOf: catAccResolver(data) });
    /* انبار دائمی — فروش تبدیلی هم COGS می‌گیرد (رفع بخش دوم T-R40-1: سود غلط) */
    let cogsNote = '';
    if (k === 'sell' && settings.perpetual) {
      const cogs = sanadRowsCogs(inv, data.items, { cogs: am.cogs, inventory: am.inventory },
        settings.cogsMethod === 'avg' ? (itemId) => weightedAvgCost(data, itemId, itemById.get(itemId)?.buyPrice || 0) : undefined);
      if (cogs.length) { drafts = [...drafts, ...cogs]; cogsNote = ` + COGS ${faNum(cogs[0].bed || 0)}`; }
    }
    if (drafts.some(d => !d.accountId)) { showToast('حساب‌های پیش‌فرض در کدینگ یافت نشد', 'bad'); return; }
    const auto = addSanadAuto(data, drafts, inv.date, `${INV_LABEL[k]} شماره ${no} — ${partnerById.get(inv.partnerId)?.title || ''}`, `${INV_LABEL[k]} ${no}`,
      { locked: settings.lockSanads, createdBy: me.userId || undefined, sourceRef: { module: 'invoice', docId: inv.id, label: `${INV_LABEL[k]} شماره ${no}` } });
    /* حواله‌های متناظر با همان منطق مشترک فاکتور (ماده ۱)
       فاز ۱ (P0/QA-04) — گارد ممنوعیت موجودی منفی: رد عملیات = هیچ سند/حواله/تغییری ذخیره نمی‌شود */
    const stockPolicy: StockPolicy = { allowNegativeStock: !!settings.allowNegativeStock };
    let built: ReturnType<typeof movesForInvoiceRows>;
    try {
      built = movesForInvoiceRows(data, p.rows, {
        invKind: k, invNo: no, invDate: inv.date, invId: inv.id, sanadId: auto.sanad.id,
        destWarehouseId: destWh, startNo: data.counters.ware, createdBy: me.userId || undefined, kindLabel: INV_LABEL[k],
        policy: stockPolicy,
      });
    } catch (e) {
      if (e instanceof StockBlockedError) { showToast(e.message, 'bad'); return; }
      throw e;
    }
    if (built.negativeLegs > 0) {
      audit('status', 'انبار', inv.id, `${INV_LABEL[k]} شماره ${no} (تبدیل پیش‌فاکتور) با مجوز موجودی منفی مدیر ثبت شد — ${faNum(built.negativeLegs)} ردیف`);
      showToast(`هشدار: ثبت با مجوز موجودی منفی انجام شد (${faNum(built.negativeLegs)} ردیف) — در Audit Log ثبت شد`, 'bad');
    }
    setData({
      invoices: [...data.invoices, { ...inv, sanadId: auto.sanad.id, wareMoveIds: built.moves.map(m => m.id) }],
      sanads: auto.sanads,
      wareMoves: [...data.wareMoves, ...built.moves],
      counters: { ...auto.counters, [k]: no + 1, ware: built.nextNo } as any,
      proformas: data.proformas.map(x => (x.id === p.id ? { ...x, status: 'converted' as ProformaStatus, convertedInvoiceId: inv.id } : x)),
    });
    showToast(`${KIND_LABEL[p.kind]} ${p.no} به ${INV_LABEL[k]} شماره ${no} تبدیل شد — سند ${auto.sanad.no} صادر شد${built.moves.length ? ` + ${faNum(built.moves.length)} حواله متناظر` : ''}${settings.lockSanads ? ' (قفل‌شده)' : ''}${cogsNote}`);
  };

  const del = (p: ProformaDoc) => {
    if (!window.confirm(`پیش‌فاکتور شماره ${p.no} حذف شود؟`)) return;
    setData({ proformas: data.proformas.filter(x => x.id !== p.id) });
    showToast('حذف شد');
  };

  const list = data.proformas.filter(p => p.kind === kind).slice().sort((a, b) => b.no - a.no);
  const statusOf = (p: ProformaDoc): ProformaStatus => (proformaExpired(p) ? 'expired' : p.status);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* بند ۸ اصلاحات جدید — کلید نوع همیشه مرئی برای پیش‌فاکتور هم */}
      <div className="tabbar">
        <button className={`tab${kind === 'sell' ? ' active' : ''}`} onClick={() => openModule('proforma', 'پیش‌فاکتور فروش', { kind: 'sell' })}>پیش‌فاکتور فروش</button>
        <button className={`tab${kind === 'buy' ? ' active' : ''}`} onClick={() => openModule('proforma', 'پیش‌فاکتور خرید', { kind: 'buy' })}>پیش‌فاکتور خرید</button>
        <span className="muted" style={{ padding: '0 10px' }}>فرم فعال: <b>{KIND_LABEL[kind]}</b></span>
      </div>
      <div className="toolbar">
        <MetalButton icon="docplus" variant="gold" onClick={() => { setOpen(true); if (!form.rows.length) addRow(); }}>صدور {KIND_LABEL[kind]}</MetalButton>
        <span className="muted">شماره بعدی: {faNum(data.counters.proforma)} — پیش‌فاکتور سند حسابداری ندارد و با تبدیل به {INV_LABEL[kind]} سند صادر می‌شود</span>
      </div>

      {open && (
        <Panel icon="doc" title={`صدور ${KIND_LABEL[kind]}`}>
          <div className="form-row">
            <Field label={kind === 'sell' ? 'مشتری' : 'تأمین‌کننده'}>
              <Select value={form.partnerId} onChange={v => setForm({ ...form, partnerId: v })}
                options={data.partners.filter(p => kind === 'sell' ? p.type === 'customer' || p.type === 'both' : p.type === 'supplier' || p.type === 'both').map(p => ({ value: p.id, label: `${p.code} — ${p.title}` }))} />
            </Field>
            <Field label="تاریخ صدور"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
            <Field label="اعتبار تا (پیشنهاد: ۳۰ روز)"><DateInput value={form.validUntil} onChange={v => setForm({ ...form, validUntil: v })} /></Field>
            <div style={{ gridColumn: 'span 2' }}>
              <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
            </div>
          </div>

          <table className="table" style={{ marginTop: 12 }}>
            <thead>
              <tr><th style={{ width: 40 }}>#</th><th style={{ width: 230 }}>کالا / خدمت</th><th style={{ width: 90 }}>مقدار</th><th style={{ width: 140, textAlign: 'left' }}>مبلغ واحد</th><th style={{ width: 130, textAlign: 'left' }}>تخفیف</th><th style={{ width: 80 }}>مالیات</th><th style={{ width: 120, textAlign: 'left' }}>جمع ردیف</th><th style={{ width: 36 }} /></tr>
            </thead>
            <tbody>
              {form.rows.map((r, i) => {
                const c = rowCalc(r);
                return (
                  <tr key={r.id}>
                    <td className="muted">{i + 1}</td>
                    <td>
                      <Select value={r.itemId} onChange={v => {
                        const item = itemById.get(v);
                        upd(r.id, { itemId: v, price: kind === 'sell' ? (item?.sellPrice || 0) : (item?.buyPrice || 0), vatable: item ? item.vatable : true, vatRate: item?.vatable ? vatDefault : 0 });
                      }} options={activeItems(data).map(i => ({ value: i.id, label: `${i.code} — ${i.title}` }))} />
                    </td>
                    <td><NumberInput value={r.qty} onChange={v => upd(r.id, { qty: v })} /></td>
                    <td><NumberInput value={r.price} onChange={v => upd(r.id, { price: v })} /></td>
                    <td><NumberInput value={r.discount} onChange={v => upd(r.id, { discount: v })} /></td>
                    <td>{r.vatable ? <Badge kind="info">{faNum(r.vatRate)}٪</Badge> : <Badge kind="dim">معاف</Badge>}</td>
                    <td className="num">{faNum(c.total)}</td>
                    <td><MetalButton size="icon" icon="x" variant="danger" onClick={() => rm(r.id)} /></td>
                  </tr>
                );
              })}
              {!form.rows.length && <tr><td colSpan={8} className="muted">ردیفی اضافه نشده است</td></tr>}
            </tbody>
          </table>
          <div className="toolbar">
            <MetalButton icon="plus" onClick={addRow}>افزودن کالا</MetalButton>
          </div>

          <div className="grid-2" style={{ marginTop: 12 }}>
            <div className="hint-box">پیش‌فاکتور سند حسابداری ندارد؛ پس از تبدیل به {INV_LABEL[kind]}، سند به‌صورت خودکار صادر می‌شود. اگر اعتبار نگذارید به‌صورت ۳۰ روزه تنظیم می‌شود.</div>
            <table className="table glass" style={{ borderRadius: 12 }}>
              <tbody>
                <tr><td>مبلغ خالص</td><td className="num">{faNum(total.net)}</td></tr>
                <tr><td>مالیات ارزش افزوده</td><td className="num">{faNum(total.vat)}</td></tr>
                <tr><td><b>جمع کل</b></td><td className="num diff-ok">{faNum(total.total)}</td></tr>
              </tbody>
            </table>
          </div>

          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" size="lg" onClick={save}>ثبت پیش‌فاکتور</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setOpen(false)}>انصراف</MetalButton>
          </div>
        </Panel>
      )}

      <Panel icon="doc" title={`فهرست ${KIND_LABEL[kind]}`}>
        <table className="table">
          <thead>
            <tr><th>شماره</th><th>تاریخ</th><th>اعتبار تا</th><th>{kind === 'sell' ? 'مشتری' : 'تأمین‌کننده'}</th><th style={{ width: 120, textAlign: 'left' }}>جمع کل</th><th>وضعیت</th><th>فاکتور</th><th style={{ width: 150 }} /></tr>
          </thead>
          <tbody>
            {list.map(p => {
              const st = statusOf(p);
              const t2 = invoiceTotals(p);
              return (
                <tr key={p.id} className="row-hover">
                  <td className="mono">{p.no}</td>
                  <td className="mono">{p.date}</td>
                  <td className={`mono${st === 'expired' ? ' diff-bad' : ''}`}>{p.validUntil}</td>
                  <td>{partnerById.get(p.partnerId)?.title}</td>
                  <td className="num">{faNum(t2.total)}</td>
                  <td><Badge kind={STATUS_KIND[st]}>{STATUS_LABEL[st]}</Badge></td>
                  <td>
                    {p.convertedInvoiceId && data.invoices.find(i => i.id === p.convertedInvoiceId)
                      ? <span className="mono">فاکتور {data.invoices.find(i => i.id === p.convertedInvoiceId)!.no}</span>
                      : '—'}
                  </td>
                  <td>
                    <div className="toolbar" style={{ gap: 5 }}>
                      <MetalButton size="icon" icon="print" title="خروجی رسمی پیش‌فاکتور با سربرگ اداره دارایی (بند ۹)" onClick={() => setPrintPf(p.id)} />
                      <MetalButton size="icon" icon="doc" title="مشاهده ردیف‌ها" onClick={() => setDetail(p)} />
                      {(p.status === 'pending' || p.status === 'accepted') && (
                        <MetalButton size="sm" icon="cart" title={`تبدیل به ${INV_LABEL[kind]}`} onClick={() => convert(p)}>تبدیل</MetalButton>
                      )}
                      {p.status === 'pending' && <MetalButton size="sm" icon="check" title="تأیید طرف" onClick={() => setStatus(p, 'accepted')}>تأیید</MetalButton>}
                      {p.status === 'pending' && <MetalButton size="icon" icon="x" variant="danger" title="ابطال" onClick={() => setStatus(p, 'canceled')} />}
                      <MetalButton size="icon" icon="trash" variant="danger" title="حذف" onClick={() => del(p)} />
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={8} className="muted">پیش‌فاکتوری ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>

      {detail && (
        <Modal title={`پیش‌فاکتور شماره ${detail.no}`} onClose={() => setDetail(null)} wide>
          <div className="form-row">
            <Field label={detail.kind === 'sell' ? 'مشتری' : 'تأمین‌کننده'}><TextInput value={partnerById.get(detail.partnerId)?.title || ''} readOnly /></Field>
            <Field label="اعتبار تا"><TextInput value={detail.validUntil} readOnly /></Field>
          </div>
          <table className="table" style={{ marginTop: 10 }}>
            <tbody>
              {detail.rows.map(r => {
                const c = rowCalc(r);
                return (
                  <tr key={r.id}>
                    <td>{itemById.get(r.itemId)?.title}</td>
                    <td className="num">{faNum(r.qty)}</td>
                    <td className="num">{faNum(r.price)}</td>
                    <td className="num">{faNum(c.total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Modal>
      )}

      {/* خروجی رسمی پیش‌فاکتور (بند ۹) — نیازمند ثبت در فاکتورها: پیش‌فاکتور تبدیل‌شده، فاکتور متناظر دارد */}
      {printPf && (() => {
        const pf = data.proformas.find(x => x.id === printPf);
        const mirror = pf ? data.invoices.find(i => i.kind === (pf.kind as any) && i.partnerId === pf.partnerId && Math.abs(invoiceTotals(i).total - invoiceTotals(pf).total) < 1) : null;
        return (
          <Modal title="خروجی رسمی پیش‌فاکتور" onClose={() => setPrintPf(null)} wide>
            {mirror ? (
              <PrintInvoice invoiceId={mirror.id} onClose={() => setPrintPf(null)} preFactor />
            ) : (
              <div className="hint-box">
                این پیش‌فاکتور هنوز به فاکتور تبدیل نشده است؛ خروجی رسمی «پیش فاکتور فروش کالا و خدمات» پس از تبدیل به فاکتور با دکمه «تبدیل» در دسترس است
                (اطلاعات خریدار و فروشنده در فرم طرف حساب‌ها تکمیل شود — بند ۹).
              </div>
            )}
          </Modal>
        );
      })()}
    </div>
  );
}
