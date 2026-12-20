'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import { sanadRowsCogsReturn, Invoice, InvoiceRow, uid, invoiceTotals, rowCalc, sanadRowsInvoiceSell, sanadRowsInvoiceBuy, sanadRowsCogs, hasPerm, weightedAvgCost, itemVatRate, unit2ToBase, activeItems, catAccResolver, type WareMove, itemChain, movesForInvoiceRows, assertSanadRemovable, StockBlockedError, assertInvoicesRemovalAllowed, type StockPolicy } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr, parseJ, toEnDigits } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge, Modal } from '@/components/ui';
import PrintInvoice from './PrintInvoice';

const KIND_LABEL: Record<Invoice['kind'], string> = { sell: 'فاکتور فروش', buy: 'فاکتور خرید', sellReturn: 'برگشت از فروش', buyReturn: 'برگشت از خرید' };
const KIND_ICON: Record<Invoice['kind'], string> = { sell: 'cart', buy: 'box', sellReturn: 'exchange', buyReturn: 'exchange' };

export default function Invoices({ params }: { params?: any }) {
  const kind: Invoice['kind'] = ['sell', 'buy', 'sellReturn', 'buyReturn'].includes(params?.kind) ? params.kind : 'sell';
  const { data, setData, showToast, settings, openModule, audit } = useStore();
  const am = accMap(data.accounts);
  const me = currentPerms({ settings, data });
  const canCreate = hasPerm(me.perms, 'create', 'invoice');
  const canDelete = hasPerm(me.perms, 'delete', 'invoice');

  const itemById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  const [printInv, setPrintInv] = useState<string | null>(null);
  const [barcodeInput, setBarcodeInput] = useState('');
  /* موج ۸ — دریل مرحله ۲ از سند تجمیعی روزانه: هایلایت فاکتور مبدأ */
  const [focusInvId] = useState<string>(params?.focusInvoiceId || params?.editDocId || '');
  const [form, setForm] = useState<{ date: string; partnerId: string; desc: string; rows: InvoiceRow[] }>(
    { date: todayStr(), partnerId: '', desc: '', rows: [] });
  const [open, setOpen] = useState(params?.mode === 'new');
  /* موج ۳ (DEC-16 — T-R17-1): خطاهای درجای فرم فاکتور — چسبیده به فیلد و ماندگار تا رفع */
  const [errs, setErrs] = useState<{ partner?: string; rows?: string }>({});

  const isSellSide = kind === 'sell' || kind === 'sellReturn';
  const counterKey = kind === 'sell' ? 'sell' : kind === 'buy' ? 'buy' : kind === 'sellReturn' ? 'sellRet' : 'buyRet';
  const partnerOptions = data.partners
    .filter(p => isSellSide ? p.type === 'customer' || p.type === 'both' : p.type === 'supplier' || p.type === 'both')
    .map(p => ({ value: p.id, label: `${p.code} — ${p.title}`, keywords: [p.code, p.phone || '', p.nationalId || '', p.economicCode || ''] }));

  const addItemRow = () => {
    setErrs(e => ({ ...e, rows: undefined }));
    setForm(f => ({ ...f, rows: [...f.rows, { id: uid(), itemId: '', qty: 1, price: 0, discount: 0, vatRate: 0, vatable: false }] }));
  };

  /* اسکن/تایپ بارکد یا کد کالا → ساخت ردیف با نرخ VAT از کالا (موج ۷ — بند ۲۲) — فقط کالاهای فعال (بند ۶ پلن ۰۲) */
  const scanAdd = () => {
    const q = toEnDigits(barcodeInput).trim().toLowerCase();
    if (!q) return;
    const pool = activeItems(data);
    const item = pool.find(i => (i.barcode || '').toLowerCase() === q)
      || pool.find(i => i.code.toLowerCase() === q)
      || pool.find(i => i.title.toLowerCase().includes(q));
    if (!item) { showToast('کالایی با این بارکد/کد/عنوان یافت نشد (فقط کالاهای فعال)', 'bad'); return; }
    setForm(f => ({ ...f, rows: [...f.rows, {
      id: uid(), itemId: item.id, qty: 1,
      price: kind === 'sell' ? (item.sellPrice || 0) : (item.buyPrice || 0),
      discount: 0, vatRate: itemVatRate(item), vatable: itemVatRate(item) > 0,
    }] }));
    setBarcodeInput('');
    showToast(`ردیف «${item.title}» اضافه شد — نرخ مالیات از کالا: ${faNumOpt(itemVatRate(item))}٪`);
  };

  const updateRow = (id: string, patch: Partial<InvoiceRow>) => {
    setErrs(e => ({ ...e, rows: undefined }));
    setForm(prev => {
      const rows = prev.rows.map(x => (x.id === id ? { ...x, ...patch } : x));
      return { ...prev, rows };
    });
  };

  const removeRow = (id: string) => {
    setForm(prev => {
      const rows = prev.rows.filter(x => x.id !== id);
      return { ...prev, rows };
    });
  };

  const total = invoiceTotals(form);

  const save = () => {
    if (!canCreate) { showToast('پرمیشن ایجاد فاکتور را ندارید', 'bad'); return; }
    /* موج ۳ (DEC-16 — T-R17-1): خطای درجای ماندگار به‌جای فقط toast — پیام چسبیده به فیلد */
    const e2: { partner?: string; rows?: string } = {};
    if (!form.partnerId) e2.partner = 'طرف حساب الزامی است — از فهرست جستجو و انتخاب کنید';
    const valid = form.rows.filter(r => r.itemId && r.qty > 0 && r.price > 0);
    if (!valid.length) e2.rows = 'حداقل یک ردیف کالا با کالا، مقدار و مبلغ لازم است';
    setErrs(e2);
    if (e2.partner || e2.rows) { showToast('ثبت نشد — خطاهای فرم را برطرف کنید', 'bad'); return; }
    const counterKey = kind === 'sell' ? 'sell' : kind === 'buy' ? 'buy' : kind === 'sellReturn' ? 'sellRet' : 'buyRet';
    const no = (data.counters as any)[counterKey];
    /* موج ۱ (رفع T-R38-5): انبار تعلق فاکتور = انبار گروهِ کالای ردیف اول (بند ۳ پلن ۰۲) و در نبود آن مرکزی —
       موجودی فاکتور به همین انبار تعلق می‌گیرد و رسید گروهی دیگر صوری نمی‌ماند */
    const firstChain = itemChain(data, itemById.get(valid[0].itemId) || ({} as any));
    const destWh = (firstChain.group?.warehouseId && data.warehouses.some(w => w.id === firstChain.group!.warehouseId))
      ? firstChain.group!.warehouseId : undefined;
    const inv: Invoice = { id: uid(), no, date: form.date, kind, partnerId: form.partnerId, rows: valid, desc: form.desc, createdBy: me.userId || undefined, destWarehouseId: destWh };
    const catCtx = { accOf: catAccResolver(data) };
    let drafts = isSellSide ? sanadRowsInvoiceSell(inv, am, catCtx) : sanadRowsInvoiceBuy(inv, am, catCtx);
    /* فاز ۳-۷: حسابداری معکوس فاکتور فروش — سیستم انبار دائمی:
       بدهکار بهای تمام‌شده فروش‌رفته / بستانکار موجودی کالا (بهای خرید) */
    let cogsNote = '';
    if (kind === 'sell' && settings.perpetual) {
      const cogs = sanadRowsCogs(inv, data.items, { cogs: am.cogs, inventory: am.inventory },
        settings.cogsMethod === 'avg' ? (itemId) => weightedAvgCost(data, itemId, itemById.get(itemId)?.buyPrice || 0) : undefined);
      if (cogs.length) {
        drafts = [...drafts, ...cogs];
        const cogsSum = cogs[0].bed || 0;
        cogsNote = ` + COGS ${faNum(cogsSum)}`;
      }
    }
    /* موج ۴ (DEC-19 — رفع T-R24-02): برگشت از فروش در انبار دائمی = کسر بهاء از COGS (معکوس بهاء) */
    if (kind === 'sellReturn' && settings.perpetual) {
      const cogsRet = sanadRowsCogsReturn(inv, data.items, { cogs: am.cogs, inventory: am.inventory },
        (itemId) => weightedAvgCost(data, itemId, itemById.get(itemId)?.buyPrice || 0));
      if (cogsRet.length) {
        drafts = [...drafts, ...cogsRet];
        const retSum = cogsRet.reduce((t, d) => t + (d.bed || 0), 0);
        cogsNote = ` + کسر بهاء COGS ${faNum(retSum)}`;
      }
    }
    if (drafts.some(d => !d.accountId)) { showToast('حساب‌های پیش‌فرض در کدینگ یافت نشد — کدینگ را بررسی کنید', 'bad'); return; }
    /* موج ۸ — ارجاع مستقیم سند فاکتور به خود فاکتور (ماده ۳ قانون — از پنجره سند به مبدأ) */
    const auto = addSanadAuto(data, drafts, inv.date, `${KIND_LABEL[kind]} شماره ${no} — ${partnerById.get(inv.partnerId)?.title || ''}`, `${KIND_LABEL[kind]} ${no}`,
      { locked: settings.lockSanads, createdBy: me.userId || undefined, sourceRef: { module: 'invoice', docId: inv.id, label: `${KIND_LABEL[kind]} شماره ${no}` } });
    const sanadId = auto.sanad.id;
    /* ---- قانون یکپارچگی ماده ۱ و ۴: حواله‌های متناظر خودکار ----
       موج ۱ (رفع T-R40-1): منطق حواله‌سازی در movesForInvoiceRows مشترک شد تا مسیر مستقیم فاکتور
       و مسیر تبدیل پیش‌فاکتور هر دو یکسان و کامل باشند (بدون زوج نیمه‌کاره). */
    /* فاز ۱ (P0/QA-04) — گارد ممنوعیت موجودی منفی در لایهٔ دامنه: قبل از هر ثبت،
       همهٔ ردیف‌های خروجی (فروش/برگشت خرید) با شبیه‌سازی چندردیفی کنترل می‌شوند؛
       رد عملیات = هیچ سند/حواله/گردشی ذخیره نمی‌شود و فرم دست‌نخورده می‌ماند (بند ۲.۵/۲.۶ فرمان) */
    const stockPolicy: StockPolicy = { allowNegativeStock: !!settings.allowNegativeStock };
    let built: ReturnType<typeof movesForInvoiceRows>;
    try {
      built = movesForInvoiceRows(data, valid, {
        invKind: kind, invNo: no, invDate: form.date, invId: inv.id, sanadId,
        destWarehouseId: destWh, startNo: data.counters.ware, createdBy: me.userId || undefined, kindLabel: KIND_LABEL[kind],
        policy: stockPolicy,
      });
    } catch (e) {
      if (e instanceof StockBlockedError) { showToast(e.message, 'bad'); return; }
      throw e;
    }
    if (built.negativeLegs > 0) {
      /* مجوز صریح مدیر فعال است — ثبت هشدار در Audit Log (بند ۲.۳ فرمان) */
      audit('status', 'انبار', inv.id, `${KIND_LABEL[kind]} شماره ${no} با مجوز موجودی منفی مدیر ثبت شد — ${faNum(built.negativeLegs)} ردیف به زیر صفر رفت`);
      showToast(`هشدار: ثبت با مجوز موجودی منفی انجام شد (${faNum(built.negativeLegs)} ردیف) — در Audit Log ثبت شد`, 'bad');
    }
    const newMoves = built.moves;
    const wareNo = built.nextNo;
    setData({
      invoices: [...data.invoices, { ...inv, sanadId, wareMoveIds: newMoves.map(m => m.id) }],
      sanads: auto.sanads,
      wareMoves: [...data.wareMoves, ...newMoves],
      counters: { ...auto.counters, [counterKey]: no + 1, ware: wareNo } as any,
    });
    showToast(`${KIND_LABEL[kind]} شماره ${no} ثبت شد — سند ${auto.sanad.no} صادر شد${newMoves.length ? ` + ${faNum(newMoves.length)} حواله انبار متناظر` : ''}${settings.lockSanads ? ' (قفل‌شده)' : ''}${cogsNote}`);
    audit('create', 'فاکتور', inv.id, `${KIND_LABEL[kind]} شماره ${no} — سند ${auto.sanad.no} — ${faNum(total.total)} ریال`);
    setForm({ date: todayStr(), partnerId: '', desc: '', rows: [] });
    setOpen(false);
  };

  const list = data.invoices.filter(i => i.kind === kind).sort((a, b) => b.no - a.no);
  const delInv = (inv: Invoice) => {
    /* قانون یکپارچگی ماده ۴: فاکتورِ ساخته‌شده از حواله مبدأ، فقط با حذف مبدأ (ماژول انبار) حذف می‌شود */
    if (inv.fromMoveId) { showToast('این فاکتور از حواله/رسید مبدأ ساخته شده — حذف فقط از مبدأ در ماژول انبار ممکن است (ماده ۴ قانون)', 'bad'); return; }
    const sanad = sanadById.get(inv.sanadId || '');
    /* موج ۱ (رفع بحرانی T-R22-01 — ماده ۶): حذف مبدأ فقط با سند پیش‌نویس — قطعی/قفل مسدود */
    const gate = assertSanadRemovable(sanad, true);
    if (!gate.ok) { showToast(gate.msg!, 'bad'); return; }
    if (!canDelete) { showToast('پرمیشن حذف فاکتور را ندارید', 'bad'); return; }
    if (!window.confirm(`${KIND_LABEL[kind]} شماره ${inv.no} و سند و حواله‌های وابسته آن حذف شود؟`)) return;
    /* فاز ۱ (P0) — اثر معکوس حذف سند ورودی: حذف خرید/برگشت فروش موجودی را کم می‌کند؛
       اگر کالا فروخته شده باشد، حذف موجودی را منفی می‌کرد → مسدود (بند ۲.۳ فرمان) */
    if (kind === 'buy' || kind === 'sellReturn') {
      try {
        assertInvoicesRemovalAllowed(data, [inv], { allowNegativeStock: !!settings.allowNegativeStock }, `حذف ${KIND_LABEL[kind]} شماره ${inv.no}`);
      } catch (e) {
        if (e instanceof StockBlockedError) { showToast('حذف ممکن نیست: ' + e.message, 'bad'); return; }
        throw e;
      }
    }
    const linkedIds = new Set(inv.wareMoveIds || []);
    setData({
      invoices: data.invoices.filter(x => x.id !== inv.id),
      sanads: data.sanads.filter(s => s.id !== inv.sanadId),
      wareMoves: data.wareMoves.filter(m => !linkedIds.has(m.id)),
    });
    showToast(`${KIND_LABEL[kind]} و سند و حواله‌های متناظر آن حذف شد (قانون یکپارچگی)`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* بند ۷ اصلاحات جدید — کلید نوع همیشه مرئی: فعال‌بودن تب فعل نشان داده می‌شود و هر لحظه قابل تغییر است؛
          پارامتر kind از منو همیشه منبع اصلی است و این تب‌ها همان پارامتر را با باز شدن پنجره/صفحه نوع دیگر اعمال می‌کنند */}
      <div className="tabbar">
        <button className={`tab${kind === 'sell' ? ' active' : ''}`} onClick={() => openModule('invoice', 'فاکتور فروش', { kind: 'sell' })}>فاکتور فروش</button>
        <button className={`tab${kind === 'buy' ? ' active' : ''}`} onClick={() => openModule('invoice', 'فاکتور خرید', { kind: 'buy' })}>فاکتور خرید</button>
        <button className={`tab${kind === 'sellReturn' ? ' active' : ''}`} onClick={() => openModule('invoice', 'برگشت از فروش', { kind: 'sellReturn' })}>برگشت از فروش</button>
        <button className={`tab${kind === 'buyReturn' ? ' active' : ''}`} onClick={() => openModule('invoice', 'برگشت از خرید', { kind: 'buyReturn' })}>برگشت از خرید</button>
        <span className="muted" style={{ padding: '0 10px' }}>فرم فعال: <b>{KIND_LABEL[kind]}</b></span>
      </div>
      <div className="toolbar">
        <MetalButton icon="docplus" variant="gold" onClick={() => { setOpen(true); if (!form.rows.length) addItemRow(); }}>صدور {KIND_LABEL[kind]}</MetalButton>
        <span className="muted">شماره بعدی: {faNum((data.counters as any)[counterKey ?? 'sell'])}</span>
        {settings.perpetual && kind === 'sell' && <Badge kind="info">انبار دائمی — حسابداری معکوس فعال</Badge>}
      </div>

      {open && (
        <Panel icon="cart" title={`صدور ${KIND_LABEL[kind]} — سازگار با مودیان (نوع اول)`}>
          <div className="form-row">
            <Field label={kind === 'sell' ? 'خریدار (مشتری)' : 'فروشنده (تأمین‌کننده)'} error={errs.partner}>
              {/* موج ۳ (DEC-16 — T-R16-1): جستجوی زیررشته‌ای از هر جای متن (کد/نام/تلفن/شناسه ملی) */}
              <Select value={form.partnerId} searchable
                onChange={v => { setForm({ ...form, partnerId: v }); setErrs(e => ({ ...e, partner: undefined })); }}
                options={partnerOptions} />
            </Field>
            <Field label="تاریخ صدور"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
            <div style={{ gridColumn: 'span 2' }}>
              <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
            </div>
          </div>

          {/* اسکن بارکد / کد کالا — موج ۷ بند ۲۲ */}
          <div className="form-row" style={{ marginTop: 12 }}>
            <Field label="اسکن بارکد یا کد کالا (Enter = افزودن ردیف)">
              <TextInput className="input mono" value={barcodeInput} onChange={e => setBarcodeInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); scanAdd(); } }}
                placeholder="بارکد ۶۲۶۰۰۰۰۱۰۱۰۰۱ یا کد K-101…" />
            </Field>
            <Field label="&nbsp;">
              <MetalButton icon="plus" onClick={scanAdd}>افزودن با بارکد</MetalButton>
            </Field>
          </div>

          <table className="table" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th style={{ width: 210 }}>کالا / خدمت</th>
                <th style={{ width: 110 }}>مقدار (پایه)</th>
                <th style={{ width: 110 }}>مقدار (واحد دوم)</th>
                <th style={{ width: 120, textAlign: 'left' }}>مبلغ واحد</th>
                <th style={{ width: 110, textAlign: 'left' }}>تخفیف</th>
                <th style={{ width: 95 }}>نرخ مالیات</th>
                <th style={{ width: 110, textAlign: 'left' }}>جمع ردیف</th>
                <th style={{ width: 36 }} />
              </tr>
            </thead>
            <tbody>
              {form.rows.map((r, i) => {
                const c = rowCalc(r);
                const item = itemById.get(r.itemId);
                const hasUnit2 = !!(item?.unit2 && (item.unit2Coef || 0) > 0);
                const qty2 = hasUnit2 ? Math.round((r.qty / (item!.unit2Coef!)) * 1000) / 1000 : 0;
                return (
                  <tr key={r.id}>
                    <td className="muted">{i + 1}</td>
                    <td>
                      {/* موج ۳ (DEC-16 — T-R16-1): کالای ردیف همیشه قابل جستجو */}
                      <Select value={r.itemId} searchable onChange={v => {
                        const it = itemById.get(v);
                        /* موج ۷ — بند ۲۲: نرخ پیش‌فرض مالیات از خود کالا (پیش‌فرض ۰، دستی در کالا) */
                        updateRow(r.id, {
                          itemId: v,
                          price: kind === 'sell' ? (it?.sellPrice || 0) : (it?.buyPrice || 0),
                          vatable: itemVatRate(it) > 0,
                          vatRate: itemVatRate(it),
                        });
                      }} options={activeItems(data).map(x => ({ value: x.id, label: `${x.code} — ${x.title}` }))} />
                      {item?.unit2 && <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>واحد دوم: {item.unit2} = {faNum(item.unit2Coef || 0)} {item.unit}</div>}
                    </td>
                    <td><NumberInput value={r.qty} onChange={v => updateRow(r.id, { qty: v })} /></td>
                    <td>
                      {hasUnit2 ? (
                        <NumberInput value={qty2} onChange={v => updateRow(r.id, { qty: unit2ToBase(v, item!.unit2Coef) })} />
                      ) : <span className="muted">—</span>}
                    </td>
                    <td><NumberInput value={r.price} onChange={v => updateRow(r.id, { price: v })} /></td>
                    <td><NumberInput value={r.discount} onChange={v => updateRow(r.id, { discount: v })} /></td>
                    <td>
                      {r.vatable ? (
                        <Select value={String(r.vatRate)} onChange={v => updateRow(r.id, { vatRate: parseFloat(v) })}
                          options={Array.from(new Set([String(itemVatRate(item)), '0', '7', '9', '10', '18', '25']))
                            .filter(v => v !== 'undefined')
                            .map(v => ({ value: v, label: `${faNumOpt(parseFloat(v))}٪${v === String(itemVatRate(item)) ? ' (کالا)' : ''}` }))} />
                      ) : <Badge kind="dim">معاف (۰)</Badge>}
                    </td>
                    <td className="num">{faNum(c.total)}</td>
                    <td><MetalButton size="icon" icon="x" variant="danger" onClick={() => removeRow(r.id)} /></td>
                  </tr>
                );
              })}
              {!form.rows.length && <tr><td colSpan={9} className="muted">با اسکن بارکد یا دکمه زیر ردیف کالا اضافه کنید</td></tr>}
            </tbody>
          </table>
          <div className="toolbar">
            <MetalButton icon="plus" onClick={addItemRow}>افزودن کالا</MetalButton>
            {/* موج ۳ (DEC-16 — T-R17-1): خطای درجای ردیف‌ها */}
            {errs.rows && <span className="field-err" role="alert">{errs.rows}</span>}
          </div>

          <div className="grid-2" style={{ marginTop: 12 }}>
            <div className="hint-box">
              محاسبات طبق قانون ۱۴۰۵: مالیات = (مبلغ ردیف − تخفیف) × نرخ٪؛ جمع کل = خالص + مالیات.
              <br />نرخ پیش‌فرض مالیات هر ردیف از خود کالا خوانده می‌شود (بند ۲۲: نرخ هر کالا، پیش‌فرض ۰، دستی) و در فاکتور قابل ویرایش است.
              <br />مقدار واحد دوم با ضریب تبدیل به واحد پایه محاسبه می‌شود (مثلاً ۲ کارتن = ۲۴ عدد) — همه محاسبات به واحد پایه.
              <br />سند خودکار: {kind === 'sell' ? 'بدهکار دریافتنی (مبلغ کل) / بستانکار فروش (خالص) + مالیات فروش'
                : 'بدهکار خرید (خالص) + مالیات خرید / بستانکار پرداختنی (مبلغ کل)'}
              {kind === 'sell' && settings.perpetual && <><br />+ حسابداری معکوس: بدهکار بهای تمام‌شده فروش‌رفته / بستانکار موجودی کالا (بهای خرید)</>}
              {settings.lockSanads && <><br />افزونه LOCK_SANADS فعال است: سند خودکار مستقیماً «قفل‌شده» ثبت می‌شود.</>}
            </div>
            <table className="table glass" style={{ borderRadius: 12 }}>
              <tbody>
                <tr><td>جمع کل (قبل از تخفیف)</td><td className="num">{faNum(total.gross)}</td></tr>
                <tr><td>تخفیف</td><td className="num">{faNum(total.discount)}</td></tr>
                <tr><td>مبلغ خالص</td><td className="num">{faNum(total.net)}</td></tr>
                <tr><td>مالیات و عوارض ارزش افزوده</td><td className="num">{faNum(total.vat)}</td></tr>
                <tr><td><b>مبلغ کل قابل پرداخت</b></td><td className="num diff-ok">{faNum(total.total)}</td></tr>
              </tbody>
            </table>
          </div>

          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" size="lg" onClick={save}>ذخیره و صدور سند</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setOpen(false)}>انصراف</MetalButton>
          </div>
        </Panel>
      )}

      <Panel icon="journal" title={`فهرست ${KIND_LABEL[kind]}`}>
        <table className="table">
          <thead>
            <tr><th>شماره</th><th>تاریخ</th><th>{kind === 'sell' ? 'خریدار' : 'فروشنده'}</th><th style={{ width: 120, textAlign: 'left' }}>خالص</th><th style={{ width: 120, textAlign: 'left' }}>مالیات</th><th style={{ width: 130, textAlign: 'left' }}>مبلغ کل</th><th>سند</th><th style={{ width: 100 }} /></tr>
          </thead>
          <tbody>
            {list.map(inv => {
              const t2 = invoiceTotals(inv);
              return (
                <tr key={inv.id} style={inv.id === focusInvId ? { outline: '2px solid var(--accent, #d4a017)' } : undefined}>
                  <td className="mono">{inv.no}</td>
                  <td className="mono">{inv.date}</td>
                  <td>{partnerById.get(inv.partnerId)?.title}</td>
                  <td className="num">{faNum(t2.net)}</td>
                  <td className="num">{faNum(t2.vat)}</td>
                  <td className="num">{faNum(t2.total)}</td>
                  <td>
                    {inv.sanadId && sanadById.get(inv.sanadId) ? (
                      <MetalButton size="sm" onClick={() => openModule('sanad', 'سند دستی', { viewSanadId: inv.sanadId })}>سند {sanadById.get(inv.sanadId)!.no}</MetalButton>
                    ) : '—'}
                  </td>
                  <td>
                    <div className="toolbar" style={{ gap: 5 }}>
                      {inv.fromMoveId && (
                        <MetalButton size="sm" title="حواله/رسید مبدأ این فاکتور (دریل دوسویه — ماده ۳ قانون)" onClick={() => openModule('warehouses', 'انبارها و حواله انبار', { focusMoveId: inv.fromMoveId })}>مبدأ</MetalButton>
                      )}
                      <MetalButton size="icon" icon="print" title="خروجی رسمی با سربرگ" onClick={() => setPrintInv(inv.id)} />
                      <MetalButton size="icon" icon="trash" variant="danger" onClick={() => delInv(inv)} />
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={8} className="muted">فاکتوری ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>

      {printInv && (
        <Modal title="خروجی رسمی صورتحساب" onClose={() => setPrintInv(null)} wide>
          <PrintInvoice invoiceId={printInv} onClose={() => setPrintInv(null)} />
        </Modal>
      )}
    </div>
  );
}
