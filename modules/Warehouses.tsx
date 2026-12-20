'use client';

/* انبارهای متعدد + حواله انبار — مأخذ docs/19 و قانون یکپارچگی:
   رسید انبار (in) / حواله خروج فروش (out) / حواله مصرفی (consume) / انتقال بین انبارها (transfer)
   موج ۷ پلن ۰۲ — یکپارچگی بخش ۲: حواله خروج مستقل با فاکتور فروش متناظر (برعکسِ فاکتور→حواله)
   + بازرسی کامل یکپارچگی (ماده ۷ و ۸ قانون) + دریل دوسویه حواله‌های تولید */

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import { sanadRowsInvoiceBuy, sanadRowsInvoiceSell, itemVatRate, integrationAudit, assertSanadRemovable, assertStockDeltasAllowed, assertMovesRemovalAllowed, StockBlockedError, type StockPolicy } from '@/lib/rules';
import { Warehouse, WareMove, WareMoveKind, uid, bookStock, warehouseStock, weightedAvgCost, bookStockAll, warehouseStockAll, weightedAvgCostAll, hasPerm, activeItems, itemChain, catAccResolver } from '@/lib/rules';
import { sanadRowsWareMove } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge, Modal } from '@/components/ui';
import SearchableSelect from '@/components/SearchableSelect';

const KIND_LABEL: Record<WareMoveKind, string> = { in: 'رسید انبار', out: 'حواله خروج فروش', consume: 'حواله مصرفی', transfer: 'انتقال انبار', waste: 'حواله ضایعات', carriage: 'حواله حمل و نقل', convert: 'حواله تبدیل کالا' };
const KIND_LABEL_FA: Record<string, string> = { sell: 'فروش', buy: 'خرید', sellReturn: 'برگشت فروش', buyReturn: 'برگشت خرید' };
const KIND_KIND: Record<WareMoveKind, 'ok' | 'warn' | 'info' | 'bad'> = { in: 'ok', out: 'info', consume: 'warn', transfer: 'info', waste: 'bad', carriage: 'info', convert: 'warn' };

export default function Warehouses({ params }: { params?: any }) {
  const { data, setData, showToast, settings, openModule, audit } = useStore();
  const me = currentPerms({ settings, data });
  const am = accMap(data.accounts);
  const canCreate = hasPerm(me.perms, 'create', 'items');

  const itemById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
  const whById = useMemo(() => new Map(data.warehouses.map(w => [w.id, w])), [data.warehouses]);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);
  const prodById = useMemo(() => new Map(data.productions.map(p => [p.id, p])), [data.productions]);

  /* موج ۷ — باز شدن با پارامتر دریل (تب حواله‌ها + هایلایت ردیف مبدأ) */
  const [tab, setTab] = useState<'wh' | 'moves' | 'audit'>(params?.focusMoveId || params?.focusProdId || params?.editDocId ? 'moves' : params?.tab === 'audit' ? 'audit' : 'wh');
  const [focusMoveId] = useState<string>(params?.focusMoveId || params?.editDocId || '');
  const [focusProdId] = useState<string>(params?.focusProdId || '');
  const [whForm, setWhForm] = useState({ code: '', title: '', keeper: '' });
  const [mvOpen, setMvOpen] = useState(false);
  const [mvForm, setMvForm] = useState<{ date: string; kind: WareMoveKind; warehouseId: string; toWarehouseId: string; itemId: string; qty: number; unitPrice: number; counterAccId: string; desc: string; toItemId: string; toQty: number; toUnitPrice: number; makeInvoice: boolean; invoicePartnerId: string }>({
    date: todayStr(), kind: 'in', warehouseId: '', toWarehouseId: '', itemId: '', qty: 1, unitPrice: 0, counterAccId: '', desc: '', toItemId: '', toQty: 0, toUnitPrice: 0, makeInvoice: false, invoicePartnerId: '',
  });
  const [stockWh, setStockWh] = useState('');

  const addWh = () => {
    if (!whForm.title.trim()) { showToast('عنوان انبار الزامی است', 'bad'); return; }
    const code = whForm.code.trim() || 'W' + (data.warehouses.length + 1);
    const w: Warehouse = { id: uid(), code, title: whForm.title.trim(), keeper: whForm.keeper.trim() };
    setData({ warehouses: [...data.warehouses, w] });
    setWhForm({ code: '', title: '', keeper: '' });
    showToast(`انبار «${w.title}» ثبت شد`);
  };

  const delWh = (w: Warehouse) => {
    if (w.id === data.warehouses[0]?.id) { showToast('انبار مرکزی (اول) قابل حذف نیست — موجودی فاکتورها به آن تعلق دارد', 'bad'); return; }
    if (!window.confirm(`انبار «${w.title}» حذف شود؟`)) return;
    setData({ warehouses: data.warehouses.filter(x => x.id !== w.id) });
    showToast('انبار حذف شد');
  };

  const openMove = (kind: WareMoveKind) => {
    if (!canCreate) { showToast('پرمیشن ایجاد حواله را ندارید', 'bad'); return; }
    if (!data.warehouses.length) { showToast('ابتدا انبار تعریف کنید', 'bad'); return; }
    /* موج ۱ (رفع T-R38-4): برای انتقال و تبدیل، بهای واحد خودکار از میانگین موزون پر می‌شود (قابل ویرایش) —
       سند انتظامی ۸۱۰۴/۸۱۰۵ بی‌ارزش صادر نمی‌شود */
    setMvForm(f => ({
      ...f, kind, warehouseId: f.warehouseId || data.warehouses[0].id, toWarehouseId: data.warehouses[1]?.id || '',
      unitPrice: kind === 'transfer' ? weightedAvgCost(data, f.itemId, 0) : 0,
      toItemId: '', toQty: 0, toUnitPrice: 0, makeInvoice: false, invoicePartnerId: '',
    }));
    setMvOpen(true);
  };

  const saveMove = () => {
    if (!mvForm.itemId) { showToast('کالا الزامی است', 'bad'); return; }
    if (!mvForm.warehouseId) { showToast('انبار مبدأ الزامی است', 'bad'); return; }
    if (mvForm.kind === 'transfer' && (!mvForm.toWarehouseId || mvForm.toWarehouseId === mvForm.warehouseId)) { showToast('انبار مقصد باید متفاوت باشد', 'bad'); return; }
    if (!mvForm.qty || mvForm.qty <= 0) { showToast('مقدار باید بزرگ‌تر از صفر باشد', 'bad'); return; }
    if (mvForm.kind === 'consume' && !mvForm.counterAccId) { showToast('حساب هزینه مصرف الزامی است', 'bad'); return; }
    /* موج ۷ — حواله خروج: با فاکتور متناظر طرف‌حساب لازم ندارد (سند فاکتور صادر می‌شود)؛ بدون فاکتور حساب طرف‌حساب خروج الزامی است */
    if (mvForm.kind === 'out' && !mvForm.makeInvoice && !mvForm.counterAccId) { showToast('حساب طرف حساب خروج الزامی است (خروج بدون فاکتور فروش)', 'bad'); return; }
    if (mvForm.kind === 'waste' && !am.wasteExp) { showToast('حساب ۵۲۰۴ حواله ضایعات در کدینگ یافت نشد (مهاجرت موج ۹)', 'bad'); return; }
    if (mvForm.kind === 'carriage' && !am.carriageExp) { showToast('حساب ۵۲۰۵ حمل و نقل در کدینگ یافت نشد (مهاجرت موج ۹)', 'bad'); return; }
    /* تبدیل کالا — بند ۶ پلن ۰۲ و قانون یکپارچگی ماده ۱ */
    if (mvForm.kind === 'convert') {
      if (!mvForm.toItemId) { showToast('کالای مقصد تبدیل الزامی است', 'bad'); return; }
      if (!mvForm.toQty || mvForm.toQty <= 0) { showToast('مقدار کالای مقصد باید بزرگ‌تر از صفر باشد', 'bad'); return; }
      if (mvForm.toItemId === mvForm.itemId) { showToast('کالای مقصد نباید همان کالای مبدأ باشد', 'bad'); return; }
    }
    /* رسید خرید → فاکتور خرید متناظر (قانون یکپارچگی ماده ۱ — برعکسِ فاکتور→رسید) */
    if (mvForm.kind === 'in' && mvForm.makeInvoice && !mvForm.invoicePartnerId) { showToast('تأمین‌کننده فاکتور متناظر الزامی است', 'bad'); return; }
    /* موج ۷ — حواله خروج → فاکتور فروش متناظر (برعکسِ فاکتور فروش→حواله خروج) */
    if (mvForm.kind === 'out' && mvForm.makeInvoice && !mvForm.invoicePartnerId) { showToast('خریدار (مشتری) فاکتور متناظر الزامی است', 'bad'); return; }
    if (mvForm.kind === 'out' && mvForm.makeInvoice && mvForm.unitPrice <= 0) { showToast('قیمت فروش واحد برای فاکتور متناظر باید بزرگ‌تر از صفر باشد', 'bad'); return; }
    /* موج ۱ (رفع بسیار مهم T-R38-3 — DEC-05): گارد قانون‌مندی موجودی در حواله‌های مستقل —
       هم‌سان با ماژول تولید؛ انتقال به خودِ انبار مستثنا (تأثیر صفر دارد)؛ موجودی در انبار مبدأ کنترل می‌شود */
    /* فاز ۱ (P0/QA-04) — کنترل به لایهٔ دامنه منتقل شد (تک‌منبع حقیقت): همان منطق شبیه‌سازی
       فاکتور/تولید/انبارگردانی؛ انتقال به خودِ انبار مستثنا (تأثیر صفر — رفتار قبلی حفظ شد) */
    if (['out', 'consume', 'waste', 'carriage', 'transfer', 'convert'].includes(mvForm.kind)) {
      const selfTransfer = mvForm.kind === 'transfer' && mvForm.toWarehouseId === mvForm.warehouseId;
      if (!selfTransfer) {
        const _policy: StockPolicy = { allowNegativeStock: !!settings.allowNegativeStock };
        try {
          const _legs = assertStockDeltasAllowed(data, [{ itemId: mvForm.itemId, warehouseId: mvForm.warehouseId, qty: mvForm.qty }], _policy, `${KIND_LABEL[mvForm.kind]} — حواله دستی`);
          if (_legs.negativeLegs > 0) {
            audit('status', 'انبار', mvForm.itemId, `حواله دستی با مجوز موجودی منفی مدیر ثبت شد`);
            showToast('هشدار: ثبت با مجوز موجودی منفی انجام شد — در Audit Log ثبت شد', 'bad');
          }
        } catch (e) {
          if (e instanceof StockBlockedError) { showToast(e.message, 'bad'); return; }
          throw e;
        }
      }
    }
    /* موج ۱ (رفع T-R38-4 بخش دوم): کنترل بهای انتقال */
    if (mvForm.kind === 'transfer' && mvForm.unitPrice <= 0) { showToast('بهای واحد انتقال الزامی است (مبنای سند انتظامی ۸۱۰۴/۸۱۰۵)', 'bad'); return; }
    const no = data.counters.ware;
    const m: WareMove = {
      id: uid(), no, date: mvForm.date, kind: mvForm.kind,
      warehouseId: mvForm.warehouseId, toWarehouseId: mvForm.kind === 'transfer' ? mvForm.toWarehouseId : undefined,
      itemId: mvForm.itemId, qty: mvForm.qty, unitPrice: mvForm.unitPrice,
      toItemId: mvForm.kind === 'convert' ? mvForm.toItemId : undefined,
      toQty: mvForm.kind === 'convert' ? mvForm.toQty : undefined,
      toUnitPrice: mvForm.kind === 'convert' ? (mvForm.toUnitPrice || weightedAvgCost(data, mvForm.toItemId, 0)) : undefined,
      desc: mvForm.desc, createdBy: me.userId || undefined,
    };
    /* ---- رسید خرید با فاکتور متناظر: فاکتور مبدأ سند مالی می‌سازد؛ حواله نمایشی ارجاع می‌گیرد ---- */
    if (mvForm.kind === 'in' && mvForm.makeInvoice) {
      const invNo = data.counters.buy;
      const inv = {
        id: uid(), no: invNo, date: mvForm.date, kind: 'buy' as const, partnerId: mvForm.invoicePartnerId,
        rows: [{ id: uid(), itemId: mvForm.itemId, qty: mvForm.qty, price: mvForm.unitPrice, discount: 0, vatRate: 0, vatable: false }],
        desc: mvForm.desc || `متناظر رسید انبار ${no}`, fromMoveId: m.id,
      };
      const drafts = sanadRowsInvoiceBuy(inv, am, { accOf: catAccResolver(data) });
      if (drafts.some(d => !d.accountId)) { showToast('حساب‌های پیش‌فرض در کدینگ یافت نشد', 'bad'); return; }
      const auto = addSanadAuto(data, drafts, mvForm.date, `فاکتور خرید شماره ${invNo} — متناظر رسید انبار ${no}`, `فاکتور خرید ${invNo}`,
        { locked: settings.lockSanads, createdBy: me.userId || undefined });
      setData({
        invoices: [...data.invoices, { ...inv, sanadId: auto.sanad.id }],
        sanads: auto.sanads,
        wareMoves: [...data.wareMoves, { ...m, sanadId: auto.sanad.id, linkedInvoiceId: inv.id }],
        counters: { ...auto.counters, buy: invNo + 1, ware: no + 1 } as any,
      });
      showToast(`رسید انبار ${no} + فاکتور خرید ${invNo} متناظر ثبت شد — سند ${auto.sanad.no} (قانون یکپارچگی)`);
      setMvOpen(false);
      return;
    }
    /* ---- موج ۷ — حواله خروج با فاکتور فروش متناظر: فاکتور مبدأ سند مالی فروش می‌سازد؛
         حواله نمایشی به همان سند ارجاع می‌گیرد؛ موجودی از حواله شمرده می‌شود (inv.fromMoveId — ماده ۴) ---- */
    if (mvForm.kind === 'out' && mvForm.makeInvoice) {
      const invNo = data.counters.sell;
      const it = itemById.get(mvForm.itemId);
      const vat = itemVatRate(it);
      const inv = {
        id: uid(), no: invNo, date: mvForm.date, kind: 'sell' as const, partnerId: mvForm.invoicePartnerId,
        rows: [{ id: uid(), itemId: mvForm.itemId, qty: mvForm.qty, price: mvForm.unitPrice, discount: 0, vatRate: vat, vatable: vat > 0 }],
        desc: mvForm.desc || `متناظر حواله خروج ${no}`, fromMoveId: m.id,
      };
      const drafts = sanadRowsInvoiceSell(inv, am, { accOf: catAccResolver(data) });
      if (drafts.some(d => !d.accountId)) { showToast('حساب‌های پیش‌فرض در کدینگ یافت نشد', 'bad'); return; }
      const auto = addSanadAuto(data, drafts, mvForm.date, `فاکتور فروش شماره ${invNo} — متناظر حواله خروج ${no}`, `فاکتور فروش ${invNo}`,
        { locked: settings.lockSanads, createdBy: me.userId || undefined });
      setData({
        invoices: [...data.invoices, { ...inv, sanadId: auto.sanad.id }],
        sanads: auto.sanads,
        wareMoves: [...data.wareMoves, { ...m, sanadId: auto.sanad.id, linkedInvoiceId: inv.id }],
        counters: { ...auto.counters, sell: invNo + 1, ware: no + 1 } as any,
      });
      showToast(`حواله خروج ${no} + فاکتور فروش ${invNo} متناظر ثبت شد — سند فروش ${auto.sanad.no} (قانون یکپارچگی)`);
      setMvOpen(false);
      return;
    }
    /* ---- بقیه انواع: سند خودکار (انتقال هم اکنون سند انتظامی ۸۱۰۴/۸۱۰۵ دارد — قانون یکپارچگی) ---- */
    const drafts = sanadRowsWareMove(m, am, mvForm.counterAccId);
    /* موج ۸ — ارجاع مستقیم سند حواله مستقل به خود حواله (ماده ۳ قانون) */
    const auto = addSanadAuto(data, drafts, m.date, `${KIND_LABEL[m.kind]} شماره ${no}`, `${KIND_LABEL[m.kind]} ${no}`,
      { locked: settings.lockSanads, createdBy: me.userId || undefined, sourceRef: { module: 'warehouses', docId: m.id, label: `${KIND_LABEL[m.kind]} شماره ${no}` } });
    setData({ warehouses: data.warehouses, wareMoves: [...data.wareMoves, { ...m, sanadId: auto.sanad.id }], sanads: auto.sanads, counters: { ...auto.counters, ware: no + 1 } });
    showToast(`${KIND_LABEL[m.kind]} شماره ${no} ثبت شد — سند ${auto.sanad.no} صادر شد${mvForm.kind === 'transfer' ? ' (انتظامی ۸۱۰۴/۸۱۰۵)' : ''}`);
    setMvOpen(false);
  };

  const invById = useMemo(() => new Map(data.invoices.map(i => [i.id, i])), [data.invoices]);
  const delMove = (m: WareMove) => {
    audit('delete', 'حواله انبار', m.id, `حذف ${KIND_LABEL[m.kind]} شماره ${m.no} — کالا ${m.itemId} مقدار ${m.qty}`);
    /* قانون یکپارچگی ماده ۴: حواله ناشی از فاکتور فقط با حذف فاکتور مبدأ حذف می‌شود */
    if (m.fromInvoiceId) { showToast('این حواله به‌صورت خودکار از فاکتور ساخته شده — از ماژول فاکتور مبدأ حذف کنید', 'bad'); return; }
    /* موج ۱ (رفع بحرانی T-R22-01 — ماده ۶): حذف فقط با سند پیش‌نویس */
    const gate = assertSanadRemovable(sanadById.get(m.sanadId || ''), true);
    if (!gate.ok) { showToast(gate.msg!, 'bad'); return; }
    if (!window.confirm(`${KIND_LABEL[m.kind]} شماره ${m.no} حذف شود؟`)) return;
    /* فاز ۱ (P0) — اثر معکوس حذف: حذف رسید ورودی/انتقال/تبدیل موجودی مقصد را کم می‌کند؛
       اگر کالا مصرف/فروخته شده باشد، حذف موجودی را منفی می‌کرد → مسدود (بند ۲.۳ فرمان) */
    let _remLegs = 0;
    try {
      _remLegs = assertMovesRemovalAllowed(data, [m], { allowNegativeStock: !!settings.allowNegativeStock }, `حذف ${KIND_LABEL[m.kind]} شماره ${m.no}`).negativeLegs;
    } catch (e) {
      if (e instanceof StockBlockedError) { showToast('حذف ممکن نیست: ' + e.message, 'bad'); return; }
      throw e;
    }
    if (_remLegs > 0) {
      audit('status', 'انبار', m.id, `حذف ${KIND_LABEL[m.kind]} شماره ${m.no} با مجوز موجودی منفی مدیر — در Audit Log ثبت شد`);
      showToast('هشدار: حذف با مجوز موجودی منفی انجام شد — در Audit Log ثبت شد', 'bad');
    }
    const linkedInv = m.linkedInvoiceId ? data.invoices.find(i => i.id === m.linkedInvoiceId) : undefined;
    if (linkedInv && window.confirm(`فاکتور متناظر شماره ${linkedInv.no} هم حذف شود (قانون یکپارچگی — حذف مبدأ)؟`)) {
      const lg = assertSanadRemovable(data.sanads.find(s => s.id === linkedInv.sanadId), true);
      if (!lg.ok) { showToast(lg.msg!, 'bad'); return; }
      setData({
        wareMoves: data.wareMoves.filter(x => x.id !== m.id),
        sanads: data.sanads.filter(s => s.id !== m.sanadId && s.id !== linkedInv.sanadId),
        invoices: data.invoices.filter(i => i.id !== linkedInv.id),
      });
      showToast('حواله + فاکتور متناظر + سند حذف شد');
      return;
    }
    setData({
      wareMoves: data.wareMoves.filter(x => x.id !== m.id),
      sanads: m.sanadId ? data.sanads.filter(s => s.id !== m.sanadId) : data.sanads,
    });
    showToast('حذف شد');
  };

  /* ممیزی v7.1.0 (C-02): سه اسکن کامل به‌جای هر ردیف → سه اسکن کل در کل جدول (هم‌ارزی تست‌شده) */
  const stockRows = useMemo(() => {
    if (!stockWh) return [];
    const whQty = warehouseStockAll(data, stockWh);
    const book = bookStockAll(data);
    const avg = weightedAvgCostAll(data);
    return data.items.map(i => ({
      item: i,
      whQty: whQty.get(i.id) || 0,
      book: book.get(i.id) || 0,
      avg: avg.get(i.id) || i.buyPrice,
    }));
  }, [stockWh, data]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabbar">
        <button className={`tab${tab === 'wh' ? ' active' : ''}`} onClick={() => setTab('wh')}>انبارها و موجودی</button>
        <button className={`tab${tab === 'moves' ? ' active' : ''}`} onClick={() => setTab('moves')}>رسید و حواله انبار</button>
        <button className={`tab${tab === 'audit' ? ' active' : ''}`} onClick={() => setTab('audit')}>بازرسی یکپارچگی</button>
      </div>

      {tab === 'wh' && (
        <>
          <Panel icon="warehouse" title="انبارهای سازمان">
            <div className="form-row">
              <Field label="کد"><TextInput value={whForm.code} onChange={e => setWhForm({ ...whForm, code: e.target.value })} placeholder="خودکار" /></Field>
              <Field label="عنوان انبار"><TextInput value={whForm.title} onChange={e => setWhForm({ ...whForm, title: e.target.value })} /></Field>
              <Field label="انباردار"><TextInput value={whForm.keeper} onChange={e => setWhForm({ ...whForm, keeper: e.target.value })} /></Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <MetalButton icon="plus" variant="gold" onClick={addWh}>افزودن انبار</MetalButton>
              </div>
            </div>
            <table className="table" style={{ marginTop: 10 }}>
              <thead><tr><th style={{ width: 80 }}>کد</th><th>عنوان</th><th>انباردار</th><th style={{ width: 170 }}>عملیات</th></tr></thead>
              <tbody>
                {data.warehouses.map((w, i) => (
                  <tr key={w.id}>
                    <td className="mono">{faNumOpt(w.code)}</td>
                    <td>{w.title} {i === 0 && <Badge kind="info">مرکزی — انبار پیش‌فرض فاکتورها</Badge>}</td>
                    <td className="muted">{w.keeper || '—'}</td>
                    <td><MetalButton size="icon" icon="trash" variant="danger" onClick={() => delWh(w)} /></td>
                  </tr>
                ))}
                {!data.warehouses.length && <tr><td colSpan={4} className="muted">انباری تعریف نشده است</td></tr>}
              </tbody>
            </table>
          </Panel>

          <Panel icon="layers" title="موجودی انبار به تفکیک کالا"
            actions={
              <Select value={stockWh} onChange={setStockWh}
                options={data.warehouses.map(w => ({ value: w.id, label: w.title }))} />
            }
          >
            {stockWh ? (
              <div className="scroll-y" style={{ maxHeight: '40vh' }}>
                <table className="table">
                  <thead><tr><th>کالا</th><th style={{ width: 130, textAlign: 'left' }}>موجودی این انبار</th><th style={{ width: 130, textAlign: 'left' }}>موجودی کل دفتر</th><th style={{ width: 150, textAlign: 'left' }}>میانگین موزون بهاء</th></tr></thead>
                  <tbody>
                    {stockRows.map(r => (
                      <tr key={r.item.id}>
                        <td>{r.item.code} — {r.item.title}</td>
                        <td className={`num ${r.whQty < 0 ? 'diff-bad' : ''}`}>{faNum(r.whQty)} {r.item.unit}</td>
                        <td className={`num ${r.book < 0 ? 'diff-bad' : ''}`}>{faNum(r.book)}</td>
                        <td className="num">{faNum(r.avg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="muted">یک انبار انتخاب کنید</div>}
            <div className="hint-box">موجودی کل دفتر = خرید − فروش ± رسید/مصرف؛ میانگین موزون بهاء = Σ(مقدار × بهاء خرید) ÷ Σمقدار — مبنای COGS در «سیستم انبار دائمی».</div>
          </Panel>
        </>
      )}

      {tab === 'moves' && (
        <Panel icon="exchange" title="رسید و حواله انبار"
          actions={
            <div className="toolbar">
              <MetalButton size="sm" icon="receive" variant="green" onClick={() => openMove('in')}>رسید انبار</MetalButton>
              <MetalButton size="sm" icon="send" variant="gold" onClick={() => openMove('out')}>حواله خروج فروش</MetalButton>
              <MetalButton size="sm" icon="send" onClick={() => openMove('consume')}>حواله مصرفی</MetalButton>
              <MetalButton size="sm" icon="exchange" onClick={() => openMove('transfer')}>انتقال انبار</MetalButton>
              <MetalButton size="sm" icon="exchange" variant="gold" onClick={() => openMove('convert')}>تبدیل کالا به کالا</MetalButton>
              <MetalButton size="sm" icon="trash" variant="danger" onClick={() => openMove('waste')}>حواله ضایعات (۵۲۰۴)</MetalButton>
              <MetalButton size="sm" icon="exchange" onClick={() => openMove('carriage')}>حواله حمل (۵۲۰۵)</MetalButton>
            </div>
          }
        >
          <div className="scroll-y" style={{ maxHeight: '50vh' }}>
            <table className="table">
              <thead><tr><th style={{ width: 60 }}>شماره</th><th style={{ width: 100 }}>تاریخ</th><th style={{ width: 110 }}>نوع</th><th>کالا</th><th style={{ width: 80 }}>مقدار</th><th>مبدأ → مقصد</th><th style={{ width: 120, textAlign: 'left' }}>مبلغ</th><th>سند</th><th style={{ width: 60 }} /></tr></thead>
              <tbody>
                {data.wareMoves.slice().sort((a, b) => b.no - a.no).map(m => (
                  <tr key={m.id} style={m.id === focusMoveId || (focusProdId && m.productionId === focusProdId) ? { outline: '2px solid var(--accent, #d4a017)' } : undefined}>
                    <td className="mono">{m.no}</td>
                    <td className="mono">{m.date}</td>
                    <td><Badge kind={KIND_KIND[m.kind]}>{KIND_LABEL[m.kind]}</Badge></td>
                    <td>{itemById.get(m.itemId)?.title}</td>
                    <td className="num">{faNum(m.qty)}</td>
                    <td className="muted">
                      {whById.get(m.warehouseId)?.title || '—'}
                      {m.kind === 'transfer' ? ` → ${whById.get(m.toWarehouseId || '')?.title || '—'}` : ''}
                      {m.kind === 'convert' && <span> — تبدیل به «{itemById.get(m.toItemId || '')?.title || '؟'}» × {faNum(m.toQty || 0)}</span>}
                      {m.fromInvoiceId && invById.get(m.fromInvoiceId) && (
                        <MetalButton size="sm" title="باز کردن فاکتور مبدأ (دریل دوسویه)" onClick={() => openModule('invoice', 'فاکتور مبدأ', { kind: invById.get(m.fromInvoiceId)!.kind })}>{KIND_LABEL_FA[invById.get(m.fromInvoiceId)!.kind]} {invById.get(m.fromInvoiceId)!.no}</MetalButton>
                      )}
                      {m.linkedInvoiceId && invById.get(m.linkedInvoiceId) && (
                        <MetalButton size="sm" title="باز کردن فاکتور متناظر (دریل دوسویه)" onClick={() => openModule('invoice', 'فاکتور متناظر', { kind: invById.get(m.linkedInvoiceId)!.kind })}>فاکتور {invById.get(m.linkedInvoiceId)!.no}</MetalButton>
                      )}
                      {m.productionId && prodById.get(m.productionId) && (
                        <MetalButton size="sm" title="باز کردن دستور تولید مبدأ (دریل دوسویه)" onClick={() => openModule('production', `تولید ${prodById.get(m.productionId)!.no}`, { editDocId: m.productionId })}>تولید {prodById.get(m.productionId)!.no}</MetalButton>
                      )}
                    </td>
                    <td className="num">{m.kind === 'transfer' ? '—' : faNum(m.qty * m.unitPrice)}</td>
                    <td>
                      {m.sanadId && sanadById.get(m.sanadId)
                        ? <MetalButton size="sm" title="باز کردن پنجره سند این حواله (دریل — قانون یکپارچگی)" onClick={() => openModule('sanad', `سند شماره ${sanadById.get(m.sanadId!)!.no}`, { viewSanadId: m.sanadId })}>سند {sanadById.get(m.sanadId!)!.no}</MetalButton>
                        : m.productionId && prodById.get(m.productionId)?.sanadId
                          ? <MetalButton size="sm" title="سند دستور تولید مبدأ" onClick={() => openModule('sanad', `سند شماره ${prodById.get(m.productionId)!.sanadId}`, { viewSanadId: prodById.get(m.productionId)!.sanadId })}>سند {sanadById.get(prodById.get(m.productionId)!.sanadId!)?.no}</MetalButton>
                          : m.kind === 'transfer' ? 'بدون سند' : '—'}
                    </td>
                    <td><MetalButton size="icon" icon="trash" variant="danger" onClick={() => delMove(m)} /></td>
                  </tr>
                ))}
                {!data.wareMoves.length && <tr><td colSpan={9} className="muted">حواله‌ای ثبت نشده است</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {mvOpen && (
        <Modal title={`ثبت ${KIND_LABEL[mvForm.kind]}`} onClose={() => setMvOpen(false)} wide>
          <div className="form-row">
            <Field label="تاریخ"><DateInput value={mvForm.date} onChange={v => setMvForm({ ...mvForm, date: v })} /></Field>
            <Field label="کالا">
              <Select value={mvForm.itemId} onChange={v => {
                const it = itemById.get(v);
                /* حواله خروج با فاکتور فروش متناظر: قیمت پیش‌فرض = قیمت فروش کالا؛ بقیه: میانگین موزون بهاء */
                const defPrice = mvForm.kind === 'in' ? (it?.buyPrice || 0)
                  : mvForm.kind === 'out' ? (it?.sellPrice || 0)
                  : weightedAvgCost(data, v, it?.buyPrice || 0);
                setMvForm({ ...mvForm, itemId: v, unitPrice: defPrice });
              }} options={activeItems(data).map(i => ({ value: i.id, label: `${i.code} — ${i.title}` }))} />
            </Field>
            <Field label="مقدار"><NumberInput value={mvForm.qty} onChange={v => setMvForm({ ...mvForm, qty: v })} /></Field>
            <Field label={mvForm.kind === 'in' ? 'بهای واحد خرید' : mvForm.kind === 'out' ? 'قیمت فروش واحد' : 'بهای واحد (میانگین موزون)'}>
              <NumberInput value={mvForm.unitPrice} onChange={v => setMvForm({ ...mvForm, unitPrice: v })} />
            </Field>
            <Field label="انبار مبدأ">
              <Select value={mvForm.warehouseId} onChange={v => setMvForm({ ...mvForm, warehouseId: v })}
                options={data.warehouses.map(w => ({ value: w.id, label: w.title }))} />
            </Field>
            {mvForm.kind === 'transfer' && (
              <Field label="انبار مقصد">
                <Select value={mvForm.toWarehouseId} onChange={v => setMvForm({ ...mvForm, toWarehouseId: v })}
                  options={data.warehouses.filter(w => w.id !== mvForm.warehouseId).map(w => ({ value: w.id, label: w.title }))} />
              </Field>
            )}
            {/* موج ۶ — تبدیل کالا به کالا (قانون یکپارچگی ماده ۱) */}
            {mvForm.kind === 'convert' && (
              <>
                <Field label="کالای مقصد (از فیلد کالای انتقالی کالا)">
                  <SearchableSelect value={mvForm.toItemId} onChange={v => {
                    const it = data.items.find(x => x.id === v);
                    setMvForm({ ...mvForm, toItemId: v, toQty: mvForm.qty * ((data.items.find(x => x.id === mvForm.itemId)?.transferCoef || 1) * 1), toUnitPrice: it ? weightedAvgCost(data, v, it.buyPrice) : 0 });
                  }}
                    options={activeItems(data).filter(x => x.id !== mvForm.itemId).map(x => ({ value: x.id, label: `${x.code} — ${x.title}`, keywords: [x.code, x.title] }))}
                    placeholder="جستجوی کالای مقصد…" />
                </Field>
                <Field label="مقدار کالای مقصد (ضریب انتقالی خودکار)">
                  <NumberInput value={mvForm.toQty} onChange={v => setMvForm({ ...mvForm, toQty: v })} />
                </Field>
                <Field label="بهای واحد کالای مقصد (میانگین)">
                  <NumberInput value={mvForm.toUnitPrice} onChange={v => setMvForm({ ...mvForm, toUnitPrice: v })} />
                </Field>
              </>
            )}
            {/* موج ۶ — رسید خرید → فاکتور خرید متناظر | موج ۷ — حواله خروج → فاکتور فروش متناظر */}
            {(mvForm.kind === 'in' || mvForm.kind === 'out') && (
              <>
                <Field label={mvForm.kind === 'in' ? 'صدور فاکتور خرید متناظر (قانون یکپارچگی)' : 'صدور فاکتور فروش متناظر (قانون یکپارچگی)'}>
                  <Select value={mvForm.makeInvoice ? '1' : '0'} onChange={v => setMvForm({ ...mvForm, makeInvoice: v === '1' })}
                    options={mvForm.kind === 'in'
                      ? [{ value: '0', label: 'بدون فاکتور — سند رسید عادی' }, { value: '1', label: 'بله — فاکتور خرید متناظر صادر شود' }]
                      : [{ value: '0', label: 'بدون فاکتور — خروج غیرفروشی با حساب طرف‌حساب' }, { value: '1', label: 'بله — فاکتور فروش متناظر صادر شود' }]} />
                </Field>
                {mvForm.makeInvoice && (
                  <Field label={mvForm.kind === 'in' ? 'تأمین‌کننده فاکتور متناظر' : 'خریدار (مشتری) فاکتور متناظر'}>
                    <SearchableSelect value={mvForm.invoicePartnerId} onChange={v => setMvForm({ ...mvForm, invoicePartnerId: v })}
                      options={data.partners.filter(p => mvForm.kind === 'in' ? (p.type === 'supplier' || p.type === 'both') : (p.type === 'customer' || p.type === 'both')).map(p => ({ value: p.id, label: `${p.code} — ${p.title}`, keywords: [p.code, p.title] }))}
                      placeholder={mvForm.kind === 'in' ? 'جستجوی تأمین‌کننده…' : 'جستجوی مشتری…'} />
                  </Field>
                )}
              </>
            )}
            {((mvForm.kind === 'in' || mvForm.kind === 'out') && !mvForm.makeInvoice) || mvForm.kind === 'consume' ? (
              <Field label={mvForm.kind === 'in' ? 'طرف حساب رسید (حساب بستانکار)' : mvForm.kind === 'out' ? 'حساب طرف حساب خروج (حساب بدهکار)' : 'حساب هزینه مصرف'}>
                <Select value={mvForm.counterAccId} onChange={v => setMvForm({ ...mvForm, counterAccId: v })}
                  options={data.accounts.filter(a => a.isLeaf && !['1101', '1102', '1103', '1201'].some(c => a.code.startsWith(c))).map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
              </Field>
            ) : null}
            <div style={{ gridColumn: 'span 2' }}>
              <Field label="شرح"><TextInput value={mvForm.desc} onChange={e => setMvForm({ ...mvForm, desc: e.target.value })} /></Field>
            </div>
          </div>
          <div className="hint-box">
            {mvForm.kind === 'convert'
              ? 'حواله تبدیل کالا (بند ۶ پلن ۰۲): خروج کالای مبدأ و ورود کالای مقصد با ضریب؛ سند: بدهکار موجودی مقصد / بستانکار موجودی مبدأ + اختلاف به ۵۲۰۶.'
              : mvForm.kind === 'transfer'
                ? 'انتقال بین انبارها: موجودی دو انبار جابجا می‌شود و سند انتظامی ۸۱۰۴/۸۱۰۵ (بدون اثر بر سود و زیان) صادر می‌شود (قانون یکپارچگی ماده ۱).'
              : mvForm.kind === 'in'
                ? mvForm.makeInvoice ? 'با فعال‌بودن «فاکتور خرید متناظر»: فاکتور مبدأ سند مالی خرید می‌سازد و این رسید به آن ارجاع می‌گیرد (بدون دوبارشماری — ماده ۴).' : 'سند رسید: بدهکار موجودی کالا (1201) / بستانکار طرف حساب.'
              : mvForm.kind === 'out'
                ? mvForm.makeInvoice ? 'موج ۷ — حواله خروج با فاکتور فروش متناظر: فاکتور سند مالی فروش (دریافتنی + فروش + مالیات) را می‌سازد و این حواله به همان سند ارجاع می‌گیرد؛ موجودی از حواله شمرده می‌شود (ماده ۴ — بدون دوبارشماری).' : 'حواله خروج بدون فاکتور (خروج غیرفروشی): بدهکار حساب طرف‌حساب / بستانکار موجودی کالا.'
                : mvForm.kind === 'waste'
                  ? 'حواله ضایعات غیرعادی (نظر کارشناسان — حساب جدا): بدهکار ۵۲۰۴ حواله ضایعات / بستانکار موجودی کالا.'
                  : mvForm.kind === 'carriage'
                    ? 'حواله حمل و نقل: بدهکار ۵۲۰۵ حمل‌ونقل / بستانکار موجودی کالا.'
                    : 'سند حواله مصرفی: بدهکار حساب هزینه / بستانکار موجودی کالا.'}
          </div>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" onClick={saveMove}>ثبت</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setMvOpen(false)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {tab === 'audit' && (
        <Panel icon="warn" title="بازرسی کامل یکپارچگی — ماده ۷ و ۸ قانون یکپارچگی">
          <IntegrationAuditPanel />
        </Panel>
      )}
    </div>
  );
}

/* ---- پنل بازرسی یکپارچگی (موج ۷): برای هر ردیف جدول ماده ۱ بررسی خودکار
   با موتور integrationAudit در lib/rules — هر خروجی = خرابی یکپارچگی (ماده ۸) ---- */
function IntegrationAuditPanel() {
  const { data, openModule } = useStore();
  const issues = useMemo(() => integrationAudit(data), [data]);
  const byScope = useMemo(() => {
    const m: Record<string, number> = {};
    for (const i of issues) m[i.scope] = (m[i.scope] || 0) + 1;
    return m;
  }, [issues]);
  return (
    <>
      {!issues.length ? (
        <div className="hint-box" style={{ borderColor: 'var(--ok, #3ddc84)' }}>
          <b>خرابی یکپارچگی یافت نشد.</b> همه قواعد ماده ۱ برقرار است: هر ثبت مبدأ متناظر و سند مالی خود را دارد،
          ارجاع‌های دوسویه سالم است و هیچ دوبارشماری موجودی/سند وجود ندارد (ماده ۴ و ۵).
        </div>
      ) : (
        <>
          <div className="hint-box" style={{ borderColor: 'var(--bad, #ff5c5c)' }}>
            <b style={{ color: 'var(--bad, #ff5c5c)' }}>{faNum(issues.length)} خرابی یکپارچگی کشف شد</b>
            {' '}— به تعریف ماده ۸ قانون، انتشار نسخه با خرابی یکپارچگی مسدود است. جزئیات:
            {Object.entries(byScope).map(([k, v]) => ` ${k}: ${faNum(v)}`).join(' | ')}
          </div>
          <table className="table">
            <thead><tr><th style={{ width: 90 }}>دامنه</th><th>رکورد</th><th>شرح خرابی</th><th style={{ width: 120 }} /></tr></thead>
            <tbody>
              {issues.map((x, i) => (
                <tr key={i}>
                  <td><Badge kind="bad">{x.scope}</Badge></td>
                  <td className="mono">{x.docLabel}</td>
                  <td>{x.message}</td>
                  <td>
                    <MetalButton size="sm" onClick={() => openModule(x.scope === 'انبار' ? 'warehouses' : x.scope === 'تولید' ? 'production' : 'invoice', x.docLabel)}>
                      باز کردن ماژول
                    </MetalButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="hint-box" style={{ marginTop: 8 }}>
        چک‌های این بازرسی: سند مالی هر فاکتور؛ حواله/رسید متناظر هر فاکتور؛ ارجاع دوسویه فاکتور↔حواله؛
        سند واحد برای زوج فاکتور↔حواله (ضد دوبارصدور)؛ سند حواله‌های مستقل؛ سند انتظامی انتقال انبار؛
        سند و حواله‌های دستور تولید (مواد + محصول)؛ زنده‌بودن مبدأ اسناد خودکار.
      </div>
    </>
  );
}
