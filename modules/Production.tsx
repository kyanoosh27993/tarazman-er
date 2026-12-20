'use client';

/* تولید و ریسیپی + نقطه سفارش + حاشیه سود — موج ۹ (بند ۲۲ بخش دوم) + موج ۷ پلن ۰۲ (انبار مبدأ/مقصد + دریل)
   مأخذ: docs/EXPERT-PANEL-22.md «طراحی نهایی موج ۹» و docs/CORRECTIONS-PLAN-01.md بخش ۲ بند ۲۲:
   - دستور تولید → حواله مواد (قانون‌مند) + رسید محصول با بهای محاسبه‌شده + سند خودکار پیش‌نویس
   - سربار: درصدی از بهای مواد، قابل ویرایش در فرم تولید
   - ضایعات عادی داخل ریسیپی (در بهای تمام‌شده)؛ حواله ضایعات غیرعادی در ماژول انبار (حساب ۵۲۰۴)
   - نقطه سفارش = مصرف میانگین روزانه × leadTime + احتیاطی (قابل توضیح به ممیز)
   - قیمت‌گذاری اتوماتیک از ریسیپی + حاشیه هدف + هشدار فروش زیر بهای تمام‌شده
   موج ۷ پلن ۰۲: حواله مصرف مواد از انبار مبدأ و رسید محصول در انبار مقصد (قابل انتخاب) + دریل دوسویه با ماژول انبار */

import React, { useEffect, useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import { itemActive, 
  ProductionDoc, uid, bookStock, warehouseStock, weightedAvgCost, hasPerm,
  recipeCost, avgDailyUsage, reorderPoint, suggestedPrice, sanadRowsProduction,
  rowCalc, assertStockDeltasAllowed, assertMovesRemovalAllowed, StockBlockedError } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge } from '@/components/ui';
import SearchableSelect from '@/components/SearchableSelect';

export function hasRecipe(i?: { recipe?: unknown[] }): boolean {
  return !!i?.recipe?.length;
}

export default function Production({ params }: { params?: any }) {
  const { data, setData, showToast, settings, openModule, audit } = useStore();
  const me = currentPerms({ settings, data });
  const am = accMap(data.accounts);
  const canCreate = hasPerm(me.perms, 'create', 'items');
  const canDelete = hasPerm(me.perms, 'delete', 'sanad');

  const [tab, setTab] = useState<'prod' | 'reorder' | 'margin'>('prod');
  const itemById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  /* باز شدن مستقیم دستور مبدأ از پنجره سند (ارجاع مستقیم — بند ۲۲/۲۰ الگو) */
  useEffect(() => {
    const id = params?.editDocId as string | undefined;
    if (!id) return;
    setTab('prod');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.editDocId]);

  const avgCost = (itemId: string, fallback: number) => weightedAvgCost(data, itemId, fallback);

  /* ---------- دستور تولید ---------- */
  const mainWh = data.warehouses[0]?.id || '';
  /* موج ۴ (DEC-20 — T-R25-01): مرکز هزینه تولید = شناورِ گروه «مرکز هزینه» */
  const costCenters = data.floatGroups.filter(g => g.isCostCenter);
  const costCenterOptions = data.floats.filter(f => costCenters.some(g => g.id === f.groupId));
  const [form, setForm] = useState<{ date: string; productItemId: string; qty: number; overheadPct: number; desc: string; srcWarehouseId: string; dstWarehouseId: string; costCenterId: string }>(
    { date: todayStr(), productItemId: '', qty: 1, overheadPct: 0, desc: '', srcWarehouseId: '', dstWarehouseId: '', costCenterId: '' });
  const srcWh = form.srcWarehouseId || mainWh;   // انبار مبدأ مواد (موج ۷)
  const dstWh = form.dstWarehouseId || mainWh;   // انبار مقصد محصول (موج ۷)
  const whTitle = (id: string) => data.warehouses.find(w => w.id === id)?.title || '—';
  const product = form.productItemId ? itemById.get(form.productItemId) : undefined;
  const rc = useMemo(() => product
    ? recipeCost({ ...product, overheadPct: form.overheadPct }, data.items, avgCost)
    : null, [product, form.overheadPct, data.items]);
  const totalMaterialsNeeded = useMemo(() => (product?.recipe || []).map(r => ({ ...r, need: r.qty * (form.qty || 0) })), [product, form.qty]);

  const saveProduction = () => {
    if (!canCreate) { showToast('پرمیشن ایجاد را ندارید', 'bad'); return; }
    if (!product || !hasRecipe(product)) { showToast('محصولی با ریسیپی انتخاب کنید', 'bad'); return; }
    if (!form.qty || form.qty <= 0) { showToast('مقدار تولید باید بزرگ‌تر از صفر باشد', 'bad'); return; }
    if (form.overheadPct < 0 || form.overheadPct > 500) { showToast('سربار باید بین ۰ تا ۵۰۰ درصد باشد', 'bad'); return; }
    /* قانون‌مندی حواله مواد: موجودی کافی هر ماده در «انبار مبدأ» انتخابی (موج ۷ — موجودی انباری واقعی) */
    for (const r of totalMaterialsNeeded) {
      const m = itemById.get(r.itemId);
      const have = warehouseStock(data, srcWh, r.itemId);
      if (r.need > have) {
        showToast(`حواله قانون‌مند نیست: موجودی «${m?.title}» در انبار مبدأ «${whTitle(srcWh)}» (${faNum(have)}) کمتر از نیاز (${faNum(r.need)}) است`, 'bad');
        return;
      }
    }
    if (!rc?.complete) { showToast('ریسیپی ناقص است (ماده‌ای یافت نشد)', 'bad'); return; }

    const no = data.counters.production;
    const prod: ProductionDoc = {
      id: uid(), no, date: form.date, productItemId: product.id, qty: form.qty,
      overheadPct: form.overheadPct, unitCost: rc.unitCost, desc: form.desc,
      costCenterId: form.costCenterId || undefined,
      srcWarehouseId: srcWh, dstWarehouseId: dstWh, createdBy: me.userId || undefined,
    };
    /* حواله مواد از انبار مبدأ (موجودی کاهش) + رسید محصول در انبار مقصد — با ارجاع به دستور تولید
       فاز ۱ (P0/QA-04) — گارد ممنوعیت موجودی منفی: مصرف مواد بیش از موجودی انبار مبدأ رد می‌شود؛
       شبیه‌سازی چندردیفی همهٔ مواد قبل از هر ثبتی (هیچ سند/حوالهٔ یتیم ایجاد نمی‌شود) */
    const _policy = { allowNegativeStock: !!settings.allowNegativeStock };
    let _negativeLegs = 0;
    try {
      _negativeLegs = assertStockDeltasAllowed(data, (product.recipe || []).map(r => ({ itemId: r.itemId, warehouseId: srcWh, qty: r.qty * form.qty })), _policy, `دستور تولید شماره ${no}`).negativeLegs;
    } catch (e) {
      if (e instanceof StockBlockedError) { showToast(e.message, 'bad'); return; }
      throw e;
    }
    let wareMoves = data.wareMoves;
    let wareNo = data.counters.ware;
    const materialMoveIds: string[] = [];
    const materialRows = (product.recipe || []).map(r => {
      const m = itemById.get(r.itemId)!;
      const qty = r.qty * form.qty;
      const unitCost = weightedAvgCost(data, r.itemId, m.buyPrice) * (1 + (r.wastePct || 0) / 100);
      const mv = { id: uid(), no: wareNo++, date: form.date, kind: 'consume' as const, warehouseId: srcWh, itemId: r.itemId, qty, unitPrice: Math.round(unitCost), desc: `مصرف ماده «${m.title}» از انبار «${whTitle(srcWh)}» برای تولید شماره ${no}`, productionId: prod.id, createdBy: me.userId || undefined };
      materialMoveIds.push(mv.id);
      wareMoves = [...wareMoves, mv];
      return { itemId: r.itemId, qty, unitCost: Math.round(unitCost), desc: `مصرف «${m.title}» (${faNum(qty)} ${m.unit} × بهای با ضایعات) — از انبار «${whTitle(srcWh)}»` };
    });
    const productMove = { id: uid(), no: wareNo++, date: form.date, kind: 'in' as const, warehouseId: dstWh, itemId: product.id, qty: form.qty, unitPrice: rc.unitCost, desc: `رسید محصول «${product.title}» از تولید شماره ${no} در انبار «${whTitle(dstWh)}»`, productionId: prod.id, createdBy: me.userId || undefined };
    wareMoves = [...wareMoves, productMove];

    /* سند خودکار پیش‌نویس با ارجاع مستقیم به مبدأ (بخش ۴ پلن + بند ۲۲) */
    const drafts = sanadRowsProduction(prod, am, materialRows);
    const auto = addSanadAuto(data, drafts, form.date, `دستور تولید شماره ${no} — ${product.title} (${faNum(form.qty)} ${product.unit})`,
      `تولید ${no} (بند ۲۲)`, { sourceRef: { module: 'production', docId: prod.id, label: `تولید شماره ${no}` }, createdBy: me.userId || undefined });

    if (_negativeLegs > 0) {
      audit('status', 'انبار', prod.id, `دستور تولید شماره ${no} با مجوز موجودی منفی مدیر ثبت شد — ${faNum(_negativeLegs)} ماده به زیر صفر رفت`);
      showToast(`هشدار: ثبت با مجوز موجودی منفی انجام شد (${faNum(_negativeLegs)} ماده) — در Audit Log ثبت شد`, 'bad');
    }
    setData({
      productions: [...data.productions, { ...prod, sanadId: auto.sanad.id, materialMoveIds, productMoveId: productMove.id }],
      wareMoves, sanads: auto.sanads,
      counters: { ...auto.counters, ware: wareNo, production: no + 1 },
    });
    audit('create', 'تولید', prod.id, `تولید شماره ${no} — سند ${auto.sanad.no} — محصول ${product.title} (${faNum(form.qty)}) بهای ${faNum(rc.unitCost)}`);
    showToast(`تولید شماره ${faNum(no)} ثبت شد — سند ${faNum(auto.sanad.no)} + ${faNum(materialMoveIds.length)} حواله مواد از «${whTitle(srcWh)}» + رسید محصول در «${whTitle(dstWh)}»`);
    setForm({ date: todayStr(), productItemId: '', qty: 1, overheadPct: 0, desc: '', srcWarehouseId: '', dstWarehouseId: '', costCenterId: '' });
  };

  const delProduction = (p: ProductionDoc) => {
    const s = p.sanadId ? sanadById.get(p.sanadId) : undefined;
    if (s && s.status !== 'draft') { showToast('سند قطعی/قفل — حذف دستور تولید ممکن نیست؛ ابتدا با پرمیشن unlock به پیش‌نویس بازگردانید (بند ۹)', 'bad'); return; }
    if (!canDelete) { showToast('پرمیشن حذف سند را ندارید', 'bad'); return; }
    if (!window.confirm(`دستور تولید شماره ${faNum(p.no)} با سند و حواله‌های مبدأ حذف شود؟`)) return;
    /* فاز ۱ (P0) — اثر معکوس حذف تولید: حذف رسید محصول موجودی محصول را کم می‌کند؛
       اگر محصول فروخته/مصرف شده باشد، حذف موجودی را منفی می‌کرد → مسدود (بند ۲.۳ فرمان) */
    {
      const moveIds0 = new Set([...(p.materialMoveIds || []), p.productMoveId || '']);
      const removedMoves = data.wareMoves.filter(m => moveIds0.has(m.id));
      try {
        const _legs = assertMovesRemovalAllowed(data, removedMoves, { allowNegativeStock: !!settings.allowNegativeStock }, `حذف دستور تولید شماره ${p.no}`).negativeLegs;
        if (_legs > 0) {
          audit('status', 'انبار', p.id, `حذف دستور تولید شماره ${p.no} با مجوز موجودی منفی مدیر — در Audit Log ثبت شد`);
          showToast('هشدار: حذف با مجوز موجودی منفی انجام شد — در Audit Log ثبت شد', 'bad');
        }
      } catch (e) {
        if (e instanceof StockBlockedError) { showToast('حذف ممکن نیست: ' + e.message, 'bad'); return; }
        throw e;
      }
    }
    const moveIds = new Set([...(p.materialMoveIds || []), p.productMoveId || '']);
    setData({
      productions: data.productions.filter(x => x.id !== p.id),
      wareMoves: data.wareMoves.filter(m => !moveIds.has(m.id)),
      sanads: p.sanadId ? data.sanads.filter(x => x.id !== p.sanadId) : data.sanads,
    });
    showToast(`تولید شماره ${faNum(p.no)} و مدارک مبدأ حذف شد`);
  };

  /* ---------- نقطه سفارش ---------- */
  const reorderRows = useMemo(() => data.items
    .filter(i => (i.leadDays || 0) > 0 || (i.safetyQty || 0) > 0)
    .map(i => {
      const usage = avgDailyUsage(data, i.id);
      const rp = reorderPoint(i, usage);
      const stock = bookStock(data, i.id);
      const suggest = Math.max(0, Math.ceil(rp + usage * 30 - stock)); // پوشش ۳۰ روز + نقطه سفارش − موجودی
      return { item: i, usage, rp, stock, below: stock <= rp, suggest };
    }), [data]);

  /* ---------- حاشیه سود فروش ---------- */
  const marginRows = useMemo(() => data.invoices.filter(i => i.kind === 'sell').flatMap(inv => inv.rows.map(r => {
    const it = itemById.get(r.itemId);
    const c = rowCalc(r);
    const unitCost = it ? weightedAvgCost(data, r.itemId, it.buyPrice) : 0;
    const costTotal = unitCost * r.qty;
    const margin = c.net - costTotal;
    return { invNo: inv.no, date: inv.date, item: it?.title || '—', qty: r.qty, net: c.net, unitCost, costTotal, margin, pct: c.net ? Math.round(margin / c.net * 1000) / 10 : 0, belowCost: unitCost > 0 && (r.price - (r.discount / (r.qty || 1))) < unitCost };
  })), [data, itemById]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabbar">
        <button className={`tab${tab === 'prod' ? ' active' : ''}`} onClick={() => setTab('prod')}>تولید و ریسیپی</button>
        <button className={`tab${tab === 'reorder' ? ' active' : ''}`} onClick={() => setTab('reorder')}>نقطه سفارش و خرید پیشنهادی</button>
        <button className={`tab${tab === 'margin' ? ' active' : ''}`} onClick={() => setTab('margin')}>حاشیه سود فروش</button>
      </div>

      {tab === 'prod' && (
        <>
          <Panel icon="spark" title="دستور تولید جدید (بند ۲۲ — مأخذ EXPERT-PANEL-22.md)">
            <div className="form-row">
              <Field label="محصول (با ریسیپی)">
                <SearchableSelect value={form.productItemId} onChange={v => {
                  const it = itemById.get(v);
                  setForm({ ...form, productItemId: v, overheadPct: it?.overheadPct ?? 0 });
                }} options={data.items.filter(i => hasRecipe(i) && itemActive(data, i)).map(i => ({ value: i.id, label: `${i.code} — ${i.title}`, keywords: [i.code, i.title] }))} placeholder="جستجوی محصول…" />
              </Field>
              <Field label="مقدار تولید"><NumberInput value={form.qty} onChange={v => setForm({ ...form, qty: v })} /></Field>
              <Field label="سربار واقعی (٪ از بهای مواد)"><NumberInput value={form.overheadPct} onChange={v => setForm({ ...form, overheadPct: v })} /></Field>
              {/* موج ۷ — انبار مبدأ مواد و انبار مقصد محصول (یکپارچگی + کنترل موجودی انباری واقعی) */}
              <Field label="انبار مبدأ مواد (حواله مصرف از اینجا)">
                <Select value={srcWh} onChange={v => setForm({ ...form, srcWarehouseId: v })}
                  options={data.warehouses.map(w => ({ value: w.id, label: w.title }))} />
              </Field>
              <Field label="انبار مقصد محصول (رسید محصول به اینجا)">
                <Select value={dstWh} onChange={v => setForm({ ...form, dstWarehouseId: v })}
                  options={data.warehouses.map(w => ({ value: w.id, label: w.title }))} />
              </Field>
              <Field label="تاریخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
              <Field label="مرکز هزینه (سربار روی سطرهای سند)">
                <Select value={form.costCenterId} onChange={v => setForm({ ...form, costCenterId: v })}
                  options={[{ value: '', label: '— بدون مرکز هزینه —' }, ...costCenterOptions.map((f: any) => ({ value: f.id, label: `${f.code} — ${f.title}` }))]} />
              </Field>
            </div>

            {product && rc && (
              <div style={{ marginTop: 10 }}>
                <table className="table">
                  <thead><tr><th>ماده اولیه</th><th style={{ textAlign: 'left' }}>مقدار لازم</th><th style={{ textAlign: 'left' }}>ضایعات مجاز</th><th style={{ textAlign: 'left' }}>بهای واحد (میانگین)</th><th style={{ textAlign: 'left' }}>بهای این ردیف</th><th style={{ textAlign: 'left' }}>موجودی در انبار مبدأ</th></tr></thead>
                  <tbody>
                    {rc.rows.map(r => (
                      <tr key={r.item.id}>
                        <td>{r.item.code} — {r.item.title}</td>
                        <td className="num">{faNum(r.qty * (form.qty || 0))} {r.item.unit}</td>
                        <td className="num">{faNum(r.wastePct)}٪</td>
                        <td className="num">{faNum(avgCost(r.item.id, r.item.buyPrice))}</td>
                        <td className="num">{faNum(Math.round(r.cost * (form.qty || 0)))}</td>
                        <td className="num">{faNum(warehouseStock(data, srcWh, r.item.id))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr><td colSpan={4}>جمع بهای مواد</td><td className="num">{faNum(Math.round(rc.materialCost * (form.qty || 0)))}</td><td /></tr>
                    <tr><td colSpan={4}>سربار ({faNum(form.overheadPct)}٪ از مواد)</td><td className="num">{faNum(Math.round(rc.overhead * (form.qty || 0)))}</td><td /></tr>
                    <tr><td colSpan={4}><b>بهای تمام‌شده هر واحد / کل</b></td><td className="num diff-ok"><b>{faNum(rc.unitCost)} / {faNum(rc.unitCost * (form.qty || 0))}</b></td><td /></tr>
                  </tfoot>
                </table>
                <div className="hint-box">
                  ثبت دستور = {faNum((product.recipe || []).length)} حواله مصرف مواد از انبار مبدأ «{whTitle(srcWh)}» (قانون‌مند — کنترل موجودی انباری) + ۱ رسید محصول در انبار مقصد «{whTitle(dstWh)}» با بهای محاسبه‌شده + سند خودکار پیش‌نویس (بدهکار موجودی محصول / بستانکار موجودی مواد + سربار جذب‌شده ۵۱۰۳) با ارجاع مستقیم به همین دستور. از فهرست پایین می‌توانید حواله‌ها و رسید محصول را در ماژول انبار باز کنید (دریل دوسویه).
                  قیمت پیشنهادی با حاشیه هدف {faNum(product.targetMargin || 0)}٪ = <b>{faNum(suggestedPrice(rc.unitCost, product.targetMargin))}</b> ریال (قیمت فعلی: {faNum(product.sellPrice)}).
                </div>
              </div>
            )}
            <div className="toolbar" style={{ marginTop: 10 }}>
              <div style={{ flex: 1 }}>
                <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
              </div>
              <MetalButton icon="save" variant="gold" onClick={saveProduction}>ثبت دستور تولید</MetalButton>
            </div>
          </Panel>

          <Panel icon="journal" title="فهرست دستورات تولید">
            <table className="table">
              <thead><tr><th>شماره</th><th>تاریخ</th><th>محصول</th><th style={{ textAlign: 'left' }}>مقدار</th><th style={{ textAlign: 'left' }}>بهای واحد</th><th style={{ textAlign: 'left' }}>سربار</th><th>مبدأ مواد → مقصد محصول</th><th>سند</th><th>عملیات</th></tr></thead>
              <tbody>
                {[...data.productions].sort((a, b) => b.no - a.no).map(p => {
                  const prod = itemById.get(p.productItemId);
                  const s = p.sanadId ? sanadById.get(p.sanadId) : undefined;
                  return (
                    <tr key={p.id}>
                      <td className="mono">{p.no}</td>
                      <td className="mono">{p.date}</td>
                      <td>{prod?.title}</td>
                      <td className="num">{faNum(p.qty)} {prod?.unit}</td>
                      <td className="num">{faNum(p.unitCost)}</td>
                      <td className="num">{faNum(p.overheadPct)}٪</td>
                      <td className="muted">
                        {whTitle(p.srcWarehouseId || data.warehouses[0]?.id || '')} → {whTitle(p.dstWarehouseId || data.warehouses[0]?.id || '')}
                        {p.productMoveId && <MetalButton size="sm" title="باز کردن رسید محصول در ماژول انبار (دریل دوسویه)" onClick={() => openModule('warehouses', 'انبارها و حواله انبار', { focusMoveId: p.productMoveId })}>رسید محصول</MetalButton>}
                        {!!p.materialMoveIds?.length && <MetalButton size="sm" title="حواله‌های مصرف مواد در ماژول انبار (هایلایت همه — دریل دوسویه)" onClick={() => openModule('warehouses', 'انبارها و حواله انبار', { focusProdId: p.id })}>حواله‌های مواد ({faNum(p.materialMoveIds!.length)})</MetalButton>}
                      </td>
                      <td>
                        {s ? <MetalButton size="sm" onClick={() => openModule('sanad', `سند شماره ${s.no}`, { viewSanadId: s.id })}>سند {s.no}</MetalButton> : '—'}
                        {s && s.sourceRef && <MetalButton size="sm" variant="dark" title="باز کردن مبدأ" onClick={() => openModule('production', s.sourceRef!.label, { editDocId: s.sourceRef!.docId })}>مبدأ</MetalButton>}
                      </td>
                      <td><MetalButton size="icon" icon="trash" variant="danger" onClick={() => delProduction(p)} title="حذف دستور و مدارک مبدأ" /></td>
                    </tr>
                  );
                })}
                {!data.productions.length && <tr><td colSpan={9} className="muted">دستور تولیدی ثبت نشده است</td></tr>}
              </tbody>
            </table>
          </Panel>
        </>
      )}

      {tab === 'reorder' && (
        <Panel icon="warn" title="نقطه سفارش و خرید پیشنهادی (نظر کارشناسان — فرمول قابل توضیح به ممیز)">
          <table className="table">
            <thead><tr><th>کالا</th><th style={{ textAlign: 'left' }}>موجودی دفتر</th><th style={{ textAlign: 'left' }}>مصرف میانگین روزانه (۳ ماه)</th><th style={{ textAlign: 'left' }}>leadTime (روز)</th><th style={{ textAlign: 'left' }}>احتیاطی</th><th style={{ textAlign: 'left' }}>نقطه سفارش فرمولی</th><th>وضعیت</th><th style={{ textAlign: 'left' }}>خرید پیشنهادی (پوشش ۳۰ روز)</th><th /></tr></thead>
            <tbody>
              {reorderRows.map(r => (
                <tr key={r.item.id}>
                  <td>{r.item.code} — {r.item.title}</td>
                  <td className="num">{faNum(r.stock)} {r.item.unit}</td>
                  <td className="num">{faNum(r.usage)}</td>
                  <td className="num">{faNum(r.item.leadDays || 0)}</td>
                  <td className="num">{faNum(r.item.safetyQty || 0)}</td>
                  <td className="num">{faNum(r.rp)}</td>
                  <td>{r.below ? <Badge kind="bad">زیر نقطه سفارش</Badge> : <Badge kind="ok">عادی</Badge>}</td>
                  <td className="num">{faNum(r.suggest)} {r.item.unit}</td>
                  <td>
                    {r.suggest > 0 && <MetalButton size="sm" icon="cart" onClick={() => openModule('proforma', 'پیش‌فاکتور خرید', { kind: 'buy', mode: 'new' })}>تبدیل به پیش‌فاکتور خرید</MetalButton>}
                  </td>
                </tr>
              ))}
              {!reorderRows.length && <tr><td colSpan={9} className="muted">کالایی با leadTime یا موجودی احتیاطی تعریف نشده است</td></tr>}
            </tbody>
          </table>
          <div className="hint-box">
            نقطه سفارش = مصرف میانگین روزانه × زمان تدارک + موجودی احتیاطی (نظر کارشناسان — بدون حدس آماری).
            مصرف میانگین از خروجی‌های ۳ ماه اخیر (فروش + حواله مصرف/ضایعات) محاسبه می‌شود.
            خرید پیشنهادی = نقطه سفارش + مصرف ۳۰ روز − موجودی فعلی (حداقل صفر). دکمه تبدیل، پیش‌فاکتور خرید را باز می‌کند.
          </div>
        </Panel>
      )}

      {tab === 'margin' && (
        <Panel icon="chart" title="گزارش حاشیه سود فروش (بند ۲۲ — با پرچم فروش زیر بهای تمام‌شده)">
          <table className="table">
            <thead><tr><th>فاکتور</th><th>تاریخ</th><th>کالا</th><th style={{ textAlign: 'left' }}>مقدار</th><th style={{ textAlign: 'left' }}>فروش خالص ردیف</th><th style={{ textAlign: 'left' }}>بهای واحد (میانگین)</th><th style={{ textAlign: 'left' }}>بهای کل</th><th style={{ textAlign: 'left' }}>حاشیه ریالی</th><th style={{ textAlign: 'left' }}>حاشیه ٪</th><th>وضعیت</th></tr></thead>
            <tbody>
              {marginRows.map((r, i) => (
                <tr key={i}>
                  <td className="mono">{r.invNo}</td>
                  <td className="mono">{r.date}</td>
                  <td>{r.item}</td>
                  <td className="num">{faNum(r.qty)}</td>
                  <td className="num">{faNum(r.net)}</td>
                  <td className="num">{faNum(r.unitCost)}</td>
                  <td className="num">{faNum(r.costTotal)}</td>
                  <td className="num" style={{ color: r.margin >= 0 ? 'var(--ok)' : 'var(--bad)' }}>{faNum(r.margin)}</td>
                  <td className="num">{faNum(r.pct)}٪</td>
                  <td>{r.belowCost ? <Badge kind="bad">فروش زیر بهای تمام‌شده</Badge> : <Badge kind="ok">عادی</Badge>}</td>
                </tr>
              ))}
              {!marginRows.length && <tr><td colSpan={10} className="muted">فاکتور فروشی ثبت نشده است</td></tr>}
            </tbody>
            {marginRows.length > 0 && (
              <tfoot>
                <tr><td colSpan={6}><b>جمع</b></td><td className="num">{faNum(marginRows.reduce((s, r) => s + r.costTotal, 0))}</td>
                  <td className="num"><b>{faNum(marginRows.reduce((s, r) => s + r.margin, 0))}</b></td><td colSpan={2} /></tr>
              </tfoot>
            )}
          </table>
          <div className="hint-box">
            بهای مبنای حاشیه = میانگین موزون بهاء هر کالا در لحظه گزارش (سیستم انبار دائمی).
            فروش زیر بهای تمام‌شده با پرچم قرمز مشخص می‌شود (نظر کارشناسان: هشدار + تایید دستی).
          </div>
        </Panel>
      )}
    </div>
  );
}
