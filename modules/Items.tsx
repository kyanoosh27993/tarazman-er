'use client';

/* کالا و خدمات — کدینگ سه‌سطحی (موج ۲ پلن ۰۲ — بندهای ۲ تا ۶)
 * ساختار دقیقاً مثل کدینگ حسابداری:
 *   گروه کالا و خدمات (مثل حساب کل) ← زیرگروه (مثل کل) ← دسته (مثل معین) ← کالا و خدمات (مثل تفضیلی)
 * بندها:
 *   ۲) ساختار گروه/زیرگروه/دسته با تعریف و ویرایش
 *   ۳) کد هر سطح را خود برنامه می‌دهد + لینک هر گروه به انبار مربوطه
 *   ۴) کلیک هر ردیف گروه → زیرگروه‌ها؛ حذف ممنوع، فقط غیرفعال‌سازی آبشاری و فعال‌سازی آبشاری
 *   ۵) کلیک هر ردیف زیرگروه → دسته‌ها + سرفصل‌های مالی هر دسته برای اسناد اتوماتیک
 *   ۶) کلیک هر ردیف دسته → کالاها؛ هیچ سطحی حذف نمی‌شود؛ کد کالا = GGSSCC-NNN خودکار
 */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Item, ItemGroup, ItemSub, ItemCat, uid, bookStock, bookStockAll, weightedAvgCost, weightedAvgCostAll, recipeCost, suggestedPrice,
  nextGroupCode, nextSubCode, nextCatCode, nextItemCode, itemChain, itemActive,
  itemMonthlyUsage, itemAnnualUsage, itemMinOrderQty, itemTopSupplier, itemBuyPriceStats, unit2ToUnit3Coef, reorderPoint, avgDailyUsage } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, Select, Badge, Modal } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import SearchableSelect from '@/components/SearchableSelect';
import Kardex from './Kardex';

const VAT_HINT = 'نرخ مالیات ارزش افزوده هر کالا جداگانه و دستی است — پیش‌فرض ۰ (الزام مالیاتی بند ۲۲؛ نظر کارشناسان).';

export default function Items() {
  const { data, setData, showToast } = useStore();
  /* v7.1.0 (C-02): یک‌پاس موجودی/میانگین برای جدول — هم‌ارز تست‌شده با bookStock/weightedAvgCost */
  const stockMap = useMemo(() => bookStockAll(data), [data]);
  const avgMap = useMemo(() => weightedAvgCostAll(data), [data]);
  /* دریل سه‌سطحی: کلیک هر ردیف سطح بالاتر، سطح بعد را باز می‌کند */
  const [selGroup, setSelGroup] = useState<string | null>(null);
  const [selSub, setSelSub] = useState<string | null>(null);
  const [selCat, setSelCat] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(true);

  /* فرم‌های ویرایش هر سطح */
  const [groupForm, setGroupForm] = useState<{ id?: string; code: string; title: string; warehouseId: string } | null>(null);
  const [subForm, setSubForm] = useState<{ id?: string; code: string; title: string; groupId: string } | null>(null);
  const [catForm, setCatForm] = useState<{ id?: string; code: string; title: string; subId: string; purchAccId: string; invAccId: string; salesAccId: string } | null>(null);

  /* فرم کالا (همه ویژگی‌های موج ۷ و ۹ حفظ شده + ساختار موج ۲) */
  const [editing, setEditing] = useState<Item | null>(null);
  const [kardexId, setKardexId] = useState<string | null>(null);
  const [form, setForm] = useState({ code: '', title: '', unit: 'عدد', buyPrice: 0, sellPrice: 0, vatable: true, barcode: '', unit2: '', unit2Coef: 0, vatRate: 0, active: true,
    unit3: '', unit3Coef: 0, expiryDate: '', shelf: '', rowNo: '', transferItemId: '', transferCoef: 0, itemTaxId: '', notes: '',
    recipe: [] as { itemId: string; qty: number; wastePct: number }[], overheadPct: 0, targetMargin: 0, leadDays: 0, safetyQty: 0 });

  const groupById = useMemo(() => new Map(data.itemGroups.map(g => [g.id, g])), [data.itemGroups]);
  const subById = useMemo(() => new Map(data.itemSubs.map(s => [s.id, s])), [data.itemSubs]);
  const catById = useMemo(() => new Map(data.itemCats.map(c => [c.id, c])), [data.itemCats]);
  const whById = useMemo(() => new Map(data.warehouses.map(w => [w.id, w])), [data.warehouses]);
  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);
  const leafAccounts = useMemo(() => data.accounts.filter(a => a.isLeaf), [data.accounts]);

  const subCountOf = (gid: string) => data.itemSubs.filter(s => s.groupId === gid).length;
  const catCountOf = (sid: string) => data.itemCats.filter(c => c.subId === sid).length;
  const itemCountOf = (cid: string) => data.items.filter(i => i.catId === cid).length;
  const chainTitle = (i: Item) => {
    const { group, sub, cat } = itemChain(data, i);
    return [group?.title, sub?.title, cat?.title].filter(Boolean).join(' ← ') || '—';
  };

  /* ---------- غیرفعال‌سازی/فعال‌سازی آبشاری (بندهای ۴ و ۵) ---------- */
  const cascade = (ids: { groups?: string[]; subs?: string[]; cats?: string[] }, active: boolean) => {
    const gset = new Set(ids.groups || []);
    const sset = new Set(ids.subs || []);
    const cset = new Set(ids.cats || []);
    data.itemSubs.forEach(s => { if (gset.has(s.groupId)) sset.add(s.id); });
    data.itemCats.forEach(c => { if (sset.has(c.subId)) cset.add(c.id); });
    setData({
      itemGroups: data.itemGroups.map(g => (gset.has(g.id) ? { ...g, active } : g)),
      itemSubs: data.itemSubs.map(s => (sset.has(s.id) ? { ...s, active } : s)),
      itemCats: data.itemCats.map(c => (cset.has(c.id) ? { ...c, active } : c)),
      items: data.items.map(i => (i.catId && cset.has(i.catId) ? { ...i, active } : i)),
    });
  };
  const toggleGroup = (g: ItemGroup) => { cascade({ groups: [g.id] }, !g.active); showToast(g.active ? `گروه «${g.title}» و همه زیرگروه‌ها، دسته‌ها و کالاهای وابسته غیرفعال شدند (بند ۴)` : `گروه «${g.title}» و همه وابستگان فعال شدند`); };
  const toggleSub = (s: ItemSub) => { cascade({ subs: [s.id] }, !s.active); showToast(s.active ? `زیرگروه «${s.title}» و همه دسته‌ها و کالاهای وابسته غیرفعال شدند` : `زیرگروه «${s.title}» و همه وابستگان فعال شدند`); };
  const toggleCat = (c: ItemCat) => { cascade({ cats: [c.id] }, !c.active); showToast(c.active ? `دسته «${c.title}» و همه کالاهای وابسته غیرفعال شدند` : `دسته «${c.title}» و همه کالاهای وابسته فعال شدند`); };
  const toggleItem = (i: Item) => { setData({ items: data.items.map(x => (x.id === i.id ? { ...x, active: !(x.active !== false) } : x)) }); showToast(i.active !== false ? `کالای «${i.title}» غیرفعال شد (حذف ممنوع — بند ۶)` : `کالای «${i.title}» فعال شد`); };

  /* ---------- ذخیره سطوح ---------- */
  const saveGroup = () => {
    if (!groupForm?.title.trim()) { showToast('عنوان گروه الزامی است', 'bad'); return; }
    if (groupForm.id) {
      setData({ itemGroups: data.itemGroups.map(g => (g.id === groupForm.id ? { ...g, title: groupForm.title.trim(), warehouseId: groupForm.warehouseId || undefined } : g)) });
      showToast('گروه ویرایش شد');
    } else {
      const g: ItemGroup = { id: uid(), code: nextGroupCode(data.itemGroups), title: groupForm.title.trim(), active: true, warehouseId: groupForm.warehouseId || undefined };
      setData({ itemGroups: [...data.itemGroups, g] });
      showToast(`گروه «${g.title}» با کد ${faNumOpt(g.code)} ثبت شد (بند ۳)`);
    }
    setGroupForm(null);
  };
  const saveSub = () => {
    if (!subForm?.title.trim()) { showToast('عنوان زیرگروه الزامی است', 'bad'); return; }
    if (subForm.id) {
      setData({ itemSubs: data.itemSubs.map(s => (s.id === subForm.id ? { ...s, title: subForm.title.trim() } : s)) });
      showToast('زیرگروه ویرایش شد');
    } else {
      const s: ItemSub = { id: uid(), code: nextSubCode(data.itemSubs, subForm.groupId), title: subForm.title.trim(), groupId: subForm.groupId, active: true };
      setData({ itemSubs: [...data.itemSubs, s] });
      showToast(`زیرگروه «${s.title}» با کد ${faNumOpt(s.code)} ثبت شد`);
    }
    setSubForm(null);
  };
  const saveCat = () => {
    if (!catForm?.title.trim()) { showToast('عنوان دسته الزامی است', 'bad'); return; }
    const payload = { title: catForm.title.trim(), purchAccId: catForm.purchAccId || undefined, invAccId: catForm.invAccId || undefined, salesAccId: catForm.salesAccId || undefined };
    if (catForm.id) {
      setData({ itemCats: data.itemCats.map(c => (c.id === catForm.id ? { ...c, ...payload } : c)) });
      showToast('دسته ویرایش شد — سرفصل‌های مالی به‌روز شد (بند ۵)');
    } else {
      const c: ItemCat = { id: uid(), code: nextCatCode(data.itemCats, catForm.subId), subId: catForm.subId, active: true, ...payload };
      setData({ itemCats: [...data.itemCats, c] });
      showToast(`دسته «${c.title}» با کد ${faNumOpt(c.code)} ثبت شد`);
    }
    setCatForm(null);
  };

  /* ---------- کالا ---------- */
  const startNew = () => {
    if (!selCat) { showToast('ابتدا یک دسته را باز کنید', 'bad'); return; }
    const code = nextItemCode(data, selCat);
    setForm({ code, title: '', unit: 'عدد', buyPrice: 0, sellPrice: 0, vatable: true, barcode: '', unit2: '', unit2Coef: 0, vatRate: 0, active: true,
      unit3: '', unit3Coef: 0, expiryDate: '', shelf: '', rowNo: '', transferItemId: '', transferCoef: 0, itemTaxId: '', notes: '',
      recipe: [], overheadPct: 0, targetMargin: 0, leadDays: 0, safetyQty: 0 });
    setEditing({ id: '', code, title: '', unit: '', buyPrice: 0, sellPrice: 0, vatable: true, catId: selCat, active: true, createdAt: todayStr() });
  };
  const startEdit = (i: Item) => {
    setForm({ code: i.code, title: i.title, unit: i.unit, buyPrice: i.buyPrice, sellPrice: i.sellPrice, vatable: i.vatable, barcode: i.barcode || '', unit2: i.unit2 || '', unit2Coef: i.unit2Coef || 0, vatRate: i.vatRate ?? 0, active: i.active !== false,
      unit3: i.unit3 || '', unit3Coef: i.unit3Coef || 0, expiryDate: i.expiryDate || '', shelf: i.shelf || '', rowNo: i.rowNo || '', transferItemId: i.transferItemId || '', transferCoef: i.transferCoef || 0, itemTaxId: i.itemTaxId || '', notes: i.notes || '',
      recipe: (i.recipe || []).map(r => ({ ...r })), overheadPct: i.overheadPct || 0, targetMargin: i.targetMargin || 0, leadDays: i.leadDays || 0, safetyQty: i.safetyQty || 0 });
    setEditing(i);
  };
  const save = () => {
    if (!form.title.trim()) { showToast('عنوان کالا الزامی است', 'bad'); return; }
    if (!editing?.catId) { showToast('دسته کالا مشخص نیست', 'bad'); return; }
    const cat = catById.get(editing.catId);
    if (form.active && (!cat || cat.active === false)) { showToast('دسته این کالا غیرفعال است — فعال‌سازی کالا ممکن نیست، ابتدا دسته را فعال کنید (بند ۴)', 'bad'); return; }
    if (form.unit2 && (!form.unit2Coef || form.unit2Coef <= 0)) { showToast('ضریب تبدیل واحد دوم باید بزرگ‌تر از صفر باشد (بند ۲۲)', 'bad'); return; }
    if (form.vatRate < 0 || form.vatRate > 100) { showToast('نرخ ارزش افزوده باید بین ۰ تا ۱۰۰ باشد', 'bad'); return; }
    if (form.recipe.length && form.recipe.some(r => !r.itemId || r.qty <= 0)) { showToast('ردیف‌های ریسیپی باید ماده و مقدار داشته باشند (بند ۲۲)', 'bad'); return; }
    if (form.recipe.length && form.recipe.some(r => r.wastePct < 0 || r.wastePct > 100)) { showToast('درصد ضایعات ریسیپی باید بین ۰ تا ۱۰۰ باشد', 'bad'); return; }
    const recipeIds = form.recipe.map(r => r.itemId);
    if (editing?.id && recipeIds.includes(editing.id)) { showToast('محصول نمی‌تواند ماده اولیه خودش باشد', 'bad'); return; }
    if (new Set(recipeIds).size !== recipeIds.length) { showToast('ماده اولیه در ریسیپی تکراری است', 'bad'); return; }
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
      unit3: form.unit3.trim() || undefined,
      unit3Coef: form.unit3 ? (form.unit3Coef || 0) : undefined,
      expiryDate: form.expiryDate.trim() || undefined,
      shelf: form.shelf.trim() || undefined,
      rowNo: form.rowNo.trim() || undefined,
      transferItemId: form.transferItemId || undefined,
      transferCoef: form.transferItemId ? (form.transferCoef || 0) : undefined,
      itemTaxId: form.itemTaxId.trim() || undefined,
      notes: form.notes.trim() || undefined,
      vatRate: form.vatRate,
      vatable: form.vatRate > 0 ? true : form.vatable,
      active: form.active,
      recipe: form.recipe.length ? form.recipe.map(r => ({ itemId: r.itemId, qty: r.qty, wastePct: r.wastePct || 0 })) : undefined,
      overheadPct: form.recipe.length ? (form.overheadPct || 0) : undefined,
      targetMargin: form.targetMargin || undefined,
      leadDays: form.leadDays || undefined,
      safetyQty: form.safetyQty || undefined,
    };
    if (editing?.id) {
      setData({ items: data.items.map(x => (x.id === editing.id ? { ...x, ...payload } : x)) });
      showToast('کالا ویرایش شد');
    } else {
      setData({ items: [...data.items, { id: uid(), catId: editing.catId, ...payload }] });
      showToast('کالا ثبت شد');
    }
    setEditing(null);
  };

  /* ---------- ستون‌های فهرست‌ها ---------- */
  const groupCols: DataCol<ItemGroup>[] = [
    { key: 'code', label: 'کد', width: 70, render: g => <span className="mono">{faNumOpt(g.code)}</span>, val: g => g.code },
    { key: 'title', label: 'عنوان گروه', render: g => g.title, val: g => g.title },
    { key: 'wh', label: 'انبار متصل (بند ۳)', width: 150, render: g => (g.warehouseId ? whById.get(g.warehouseId)?.title || '؟' : <span className="muted">—</span>), val: g => whById.get(g.warehouseId || '')?.title || '' },
    { key: 'subs', label: 'تعداد زیرگروه', kind: 'num', width: 110, render: g => faNum(subCountOf(g.id)), val: g => subCountOf(g.id) },
    { key: 'st', label: 'وضعیت', width: 90, render: g => (g.active ? <Badge kind="ok">فعال</Badge> : <Badge kind="dim">غیرفعال</Badge>), val: g => (g.active ? 'فعال' : 'غیرفعال') },
  ];
  const subCols: DataCol<ItemSub>[] = [
    { key: 'code', label: 'کد', width: 70, render: s => <span className="mono">{faNumOpt(s.code)}</span>, val: s => s.code },
    { key: 'title', label: 'عنوان زیرگروه', render: s => s.title, val: s => s.title },
    { key: 'cats', label: 'تعداد دسته', kind: 'num', width: 100, render: s => faNum(catCountOf(s.id)), val: s => catCountOf(s.id) },
    { key: 'st', label: 'وضعیت', width: 90, render: s => (s.active ? <Badge kind="ok">فعال</Badge> : <Badge kind="dim">غیرفعال</Badge>), val: s => (s.active ? 'فعال' : 'غیرفعال') },
  ];
  const catCols: DataCol<ItemCat>[] = [
    { key: 'code', label: 'کد', width: 70, render: c => <span className="mono">{faNumOpt(c.code)}</span>, val: c => c.code },
    { key: 'title', label: 'عنوان دسته', render: c => c.title, val: c => c.title },
    { key: 'n', label: 'تعداد کالا', kind: 'num', width: 90, render: c => faNum(itemCountOf(c.id)), val: c => itemCountOf(c.id) },
    { key: 'purch', label: 'سرفصل خرید (بند ۵)', width: 160, render: c => (c.purchAccId ? <span className="mono">{faNumOpt(accById.get(c.purchAccId)?.code || '')}</span> : <span className="muted">پیش‌فرض</span>), val: c => accById.get(c.purchAccId || '')?.code || '' },
    { key: 'sales', label: 'سرفصل فروش (بند ۵)', width: 160, render: c => (c.salesAccId ? <span className="mono">{faNumOpt(accById.get(c.salesAccId)?.code || '')}</span> : <span className="muted">پیش‌فرض</span>), val: c => accById.get(c.salesAccId || '')?.code || '' },
    { key: 'st', label: 'وضعیت', width: 90, render: c => (c.active ? <Badge kind="ok">فعال</Badge> : <Badge kind="dim">غیرفعال</Badge>), val: c => (c.active ? 'فعال' : 'غیرفعال') },
  ];
  const catItems = useMemo(() => (selCat ? data.items.filter(i => i.catId === selCat && (showInactive || itemActive(data, i))) : []), [selCat, data, showInactive]);
  const itemCols: DataCol<Item>[] = useMemo(() => [
    { key: 'code', label: 'کد', width: 100, render: i => <span className="mono">{faNumOpt(i.code)}</span>, val: i => i.code },
    { key: 'title', label: 'عنوان کالا', render: i => i.title, val: i => i.title },
    { key: 'barcode', label: 'بارکد', width: 130, render: i => (i.barcode ? <span className="mono">{faNumOpt(i.barcode)}</span> : <span className="muted">—</span>), val: i => i.barcode || '' },
    { key: 'unit', label: 'واحد پایه', width: 80, render: i => i.unit, val: i => i.unit },
    { key: 'unit2', label: 'واحد دوم (ضریب)', width: 110, render: i => (i.unit2 ? `${i.unit2}=${faNum(i.unit2Coef || 0)}` : <span className="muted">—</span>), val: i => i.unit2 || '' },
    { key: 'unit3', label: 'واحد سوم (ضریب)', width: 110, render: i => (i.unit3 ? `${i.unit3}=${faNum(i.unit3Coef || 0)}` : <span className="muted">—</span>), val: i => i.unit3 || '' },
    { key: 'exp', label: 'تاریخ مصرف', kind: 'date', width: 95, render: i => (i.expiryDate ? <span className="mono">{faNumOpt(i.expiryDate)}</span> : <span className="muted">—</span>), val: i => i.expiryDate || '' },
    { key: 'loc', label: 'قفسه/ردیف', width: 90, render: i => (i.shelf || i.rowNo ? `${i.shelf || '—'}/${i.rowNo || '—'}` : <span className="muted">—</span>), val: i => `${i.shelf || ''}${i.rowNo || ''}` },
    { key: 'stock', label: 'موجودی', kind: 'num', width: 90, render: i => { const st = stockMap.get(i.id) || 0; return <span className={st < 0 ? 'diff-bad' : ''}>{faNum(st)}</span>; }, val: i => stockMap.get(i.id) || 0 },
    { key: 'muse', label: 'مصرف ماهانه', kind: 'num', width: 100, render: i => faNum(itemMonthlyUsage(data, i.id)), val: i => itemMonthlyUsage(data, i.id) },
    { key: 'yuse', label: 'مصرف سالانه', kind: 'num', width: 100, render: i => faNum(itemAnnualUsage(data, i.id)), val: i => itemAnnualUsage(data, i.id) },
    { key: 'rop', label: 'نقطه سفارش', kind: 'num', width: 95, render: i => { const rp = reorderPoint(i, avgDailyUsage(data, i.id, 3)); const st = stockMap.get(i.id) || 0; return st <= rp ? <span className="diff-bad">{faNum(rp)} ▼</span> : faNum(rp); }, val: i => reorderPoint(i, avgDailyUsage(data, i.id, 3)) },
    { key: 'moq', label: 'حداقل سفارش', kind: 'num', width: 95, render: i => faNum(itemMinOrderQty(data, i)), val: i => itemMinOrderQty(data, i) },
    { key: 'last', label: 'آخرین خرید', kind: 'money', width: 110, render: i => { const st2 = itemBuyPriceStats(data, i.id); return st2.last ? faNum(st2.last.price) : <span className="muted">—</span>; }, val: i => itemBuyPriceStats(data, i.id).last?.price || 0 },
    { key: 'chg', label: 'تغییر قیمت ٪', width: 95, render: i => { const st2 = itemBuyPriceStats(data, i.id); if (!st2.last || !st2.prev) return <span className="muted">—</span>; return <span className={st2.changePct > 0 ? 'diff-bad' : st2.changePct < 0 ? 'diff-ok' : ''}>{st2.changePct > 0 ? '+' : ''}{faNum(st2.changePct)}٪</span>; }, val: i => itemBuyPriceStats(data, i.id).changePct },
    { key: 'sup', label: 'فروشنده برتر', width: 130, render: i => { const t = itemTopSupplier(data, i.id); return t ? t.title : <span className="muted">—</span>; }, val: i => itemTopSupplier(data, i.id)?.title || '' },
    { key: 'vat', label: 'نرخ مالیات', width: 90, render: i => (i.vatRate ? <Badge kind="ok">{faNum(i.vatRate)}٪</Badge> : <Badge kind="dim">معاف</Badge>), val: i => i.vatRate ?? 0 },
    { key: 'st', label: 'وضعیت', width: 85, render: i => (itemActive(data, i) ? <Badge kind="ok">فعال</Badge> : <Badge kind="dim">غیرفعال</Badge>), val: i => (itemActive(data, i) ? 'فعال' : 'غیرفعال') },
  ], [data]);

  const selGroupObj = selGroup ? groupById.get(selGroup) : null;
  const selSubObj = selSub ? subById.get(selSub) : null;
  const selCatObj = selCat ? catById.get(selCat) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* سطح ۱ — گروه‌های کالا و خدمات */}
      <Panel icon="box" title="گروه‌های کالا و خدمات — کدینگ سه‌سطحی مثل حساب کل (بندهای ۲ تا ۶)"
        actions={
          <div className="toolbar">
            <MetalButton size="sm" variant={showInactive ? 'silver' : 'green'} onClick={() => setShowInactive(v => !v)}>{showInactive ? 'نمایش همه (فعال و غیرفعال)' : 'فقط فعال‌ها'}</MetalButton>
            <MetalButton size="sm" icon="plus" variant="gold" onClick={() => setGroupForm({ code: nextGroupCode(data.itemGroups), title: '', warehouseId: '' })}>گروه جدید</MetalButton>
          </div>
        }
      >
        <DataList
          rows={data.itemGroups.filter(g => showInactive || g.active)}
          rowKey={g => g.id}
          columns={groupCols}
          storageKey="itemgroups"
          ranges={[{ key: 'code', label: 'بازه کد گروه', kind: 'num', get: g => parseInt(g.code, 10) || 0 }]}
          emptyText="گروهی ثبت نشده است — با «گروه جدید» اولین گروه را بسازید (کد خودکار از ۰۱)"
          onRowClick={g => { setSelGroup(g.id); setSelSub(null); setSelCat(null); }}
          renderActions={g => (
            <div className="toolbar" style={{ gap: 5 }}>
              <MetalButton size="sm" icon="doc" onClick={e => { e.stopPropagation(); setSelGroup(g.id); setSelSub(null); setSelCat(null); }}>زیرگروه‌ها</MetalButton>
              <MetalButton size="icon" icon="edit" onClick={e => { e.stopPropagation(); setGroupForm({ id: g.id, code: g.code, title: g.title, warehouseId: g.warehouseId || '' }); }} title="ویرایش" />
              <MetalButton size="icon" icon={g.active ? 'lock' : 'check'} variant={g.active ? 'danger' : 'green'} onClick={e => { e.stopPropagation(); toggleGroup(g); }} title={g.active ? 'غیرفعال‌سازی آبشاری (کل زیرگروه‌ها)' : 'فعال‌سازی آبشاری'} />
            </div>
          )}
        />
        <div className="hint-box">
          کد گروه را خود برنامه می‌دهد (۰۱، ۰۲، ...) — بند ۳. هر گروه می‌تواند به انبار مربوطه لینک شود تا موجودی هر انبار مشخص باشد.
          حذف هیچ سطحی ممکن نیست؛ غیرفعال‌سازی گروه، کل زیرگروه‌ها، دسته‌ها و کالاهای وابسته را هم غیرفعال می‌کند و فعال‌سازی مجدد، همه را فعال می‌کند (بند ۴).
          کلیک هر ردیف، وارد گروه می‌شود.
        </div>
      </Panel>

      {/* سطح ۲ — زیرگروه‌های گروه انتخابی */}
      {selGroupObj && (
        <Panel icon="layers" title={`زیرگروه‌های گروه «${selGroupObj.title}» — مثل حساب کل (بند ۴)`}
          actions={
            <div className="toolbar">
              <MetalButton size="sm" icon="x" variant="dark" onClick={() => { setSelGroup(null); setSelSub(null); setSelCat(null); }}>بازگشت</MetalButton>
              <MetalButton size="sm" icon="plus" variant="gold" onClick={() => setSubForm({ code: nextSubCode(data.itemSubs, selGroupObj.id), title: '', groupId: selGroupObj.id })}>زیرگروه جدید</MetalButton>
            </div>
          }
        >
          <DataList
            rows={data.itemSubs.filter(s => s.groupId === selGroupObj.id && (showInactive || s.active))}
            rowKey={s => s.id}
            columns={subCols}
            storageKey="itemsubs"
            ranges={[{ key: 'code', label: 'بازه کد زیرگروه', kind: 'num', get: s => parseInt(s.code, 10) || 0 }]}
            emptyText="زیرگروهی برای این گروه ثبت نشده است"
            onRowClick={s => { setSelSub(s.id); setSelCat(null); }}
            renderActions={s => (
              <div className="toolbar" style={{ gap: 5 }}>
                <MetalButton size="sm" icon="doc" onClick={e => { e.stopPropagation(); setSelSub(s.id); setSelCat(null); }}>دسته‌ها</MetalButton>
                <MetalButton size="icon" icon="edit" onClick={e => { e.stopPropagation(); setSubForm({ id: s.id, code: s.code, title: s.title, groupId: s.groupId }); }} title="ویرایش" />
                <MetalButton size="icon" icon={s.active ? 'lock' : 'check'} variant={s.active ? 'danger' : 'green'} onClick={e => { e.stopPropagation(); toggleSub(s); }} title={s.active ? 'غیرفعال‌سازی آبشاری' : 'فعال‌سازی آبشاری'} />
              </div>
            )}
          />
        </Panel>
      )}

      {/* سطح ۳ — دسته‌های زیرگروه انتخابی */}
      {selSubObj && (
        <Panel icon="layers" title={`دسته‌های زیرگروه «${selSubObj.title}» — مثل حساب معین + سرفصل مالی (بند ۵)`}
          actions={
            <div className="toolbar">
              <MetalButton size="sm" icon="x" variant="dark" onClick={() => { setSelSub(null); setSelCat(null); }}>بازگشت</MetalButton>
              <MetalButton size="sm" icon="plus" variant="gold" onClick={() => setCatForm({ code: nextCatCode(data.itemCats, selSubObj.id), title: '', subId: selSubObj.id, purchAccId: '', invAccId: '', salesAccId: '' })}>دسته جدید</MetalButton>
            </div>
          }
        >
          <DataList
            rows={data.itemCats.filter(c => c.subId === selSubObj.id && (showInactive || c.active))}
            rowKey={c => c.id}
            columns={catCols}
            storageKey="itemcats"
            ranges={[{ key: 'code', label: 'بازه کد دسته', kind: 'num', get: c => parseInt(c.code, 10) || 0 }]}
            emptyText="دسته‌ای برای این زیرگروه ثبت نشده است"
            onRowClick={c => setSelCat(c.id)}
            renderActions={c => (
              <div className="toolbar" style={{ gap: 5 }}>
                <MetalButton size="sm" icon="box" onClick={e => { e.stopPropagation(); setSelCat(c.id); }}>کالاها</MetalButton>
                <MetalButton size="icon" icon="edit" onClick={e => { e.stopPropagation(); setCatForm({ id: c.id, code: c.code, title: c.title, subId: c.subId, purchAccId: c.purchAccId || '', invAccId: c.invAccId || '', salesAccId: c.salesAccId || '' }); }} title="ویرایش" />
                <MetalButton size="icon" icon={c.active ? 'lock' : 'check'} variant={c.active ? 'danger' : 'green'} onClick={e => { e.stopPropagation(); toggleCat(c); }} title={c.active ? 'غیرفعال‌سازی آبشاری' : 'فعال‌سازی آبشاری'} />
              </div>
            )}
          />
          <div className="hint-box">
            هنگام ثبت یا ویرایش دسته، سرفصل‌های مالی آن (خرید، موجودی، فروش) را مشخص می‌کنید تا اسناد مالی اتوماتیک فاکتورها در سرفصل درست صادر شوند (بند ۵) — در نبود آن، حساب‌های پیش‌فرض کدینگ استفاده می‌شود.
          </div>
        </Panel>
      )}

      {/* سطح ۴ — کالاهای دسته انتخابی */}
      {selCatObj && (
        <Panel icon="box" title={`کالاهای دسته «${selCatObj.title}» — مثل حساب تفضیلی؛ حذف ممنوع (بند ۶)`}
          actions={
            <div className="toolbar">
              <MetalButton size="sm" icon="x" variant="dark" onClick={() => setSelCat(null)}>بازگشت</MetalButton>
              <MetalButton size="sm" icon="plus" variant="gold" onClick={startNew}>کالای جدید</MetalButton>
            </div>
          }
        >
          <DataList
            rows={catItems}
            rowKey={i => i.id}
            columns={itemCols}
            storageKey="items-coding"
            ranges={[
              { key: 'code', label: 'بازه کد کالا', kind: 'num', get: i => parseInt(i.code.replace(/\D/g, ''), 10) || 0 },
              { key: 'createdAt', label: 'بازه تاریخ ثبت', kind: 'date', get: i => i.createdAt || '' },
            ]}
            emptyText="کالایی در این دسته ثبت نشده است — کد کالا خودکار ساخته می‌شود"
            onRowClick={i => setKardexId(i.id)}
            renderActions={i => (
              <div className="toolbar" style={{ gap: 5 }}>
                <MetalButton size="icon" icon="journal" onClick={e => { e.stopPropagation(); setKardexId(i.id); }} title="کاردکس کالا (بند ۶)" />
                <MetalButton size="icon" icon="edit" onClick={e => { e.stopPropagation(); startEdit(i); }} title="ویرایش" />
                <MetalButton size="icon" icon={i.active !== false ? 'lock' : 'check'} variant={i.active !== false ? 'danger' : 'green'} onClick={e => { e.stopPropagation(); toggleItem(i); }} title={i.active !== false ? 'غیرفعال‌سازی (حذف ممنوع — بند ۶)' : 'فعال‌سازی'} />
              </div>
            )}
          />
          <div className="hint-box">
            کد کالا بر اساس گروه، زیرگروه، دسته و شماره تفضیلی توسط برنامه ساخته می‌شود (GGSSCC-NNN).
            <b> کلیک هر ردیف کالا = باز شدن کاردکس</b> (تاریخ رسیدها، حواله‌های خروج، مانده تعدادی/ریالی — بند ۶).
            مصرف ماهانه/سالانه، نقطه سفارش و حداقل سفارش هوشمند، آخرین بهای خرید، درصد تغییر قیمت و فروشنده برتر همگی خودکار محاسبه می‌شوند.
            بازه تاریخ ثبت طبق بند ۱ (فقط از تاریخ تا تاریخ — بدون بازه سند).
            {data.items.some(i => i.legacyCode) && <> کالاهای مهاجرت‌شده کد قبلی خود را در فرم ویرایش می‌بینند.</>}
          </div>
        </Panel>
      )}

      {/* ---------- مودال گروه ---------- */}
      {groupForm && (
        <Modal title={groupForm.id ? `ویرایش گروه ${faNumOpt(groupForm.code)}` : `گروه جدید — کد پیشنهادی ${faNumOpt(groupForm.code)}`} onClose={() => setGroupForm(null)}>
          <div className="grid-2">
            <Field label="کد گروه (خود برنامه می‌دهد — بند ۳)"><TextInput className="input mono" value={faNumOpt(groupForm.code)} readOnly /></Field>
            <Field label="عنوان گروه"><TextInput value={groupForm.title} onChange={e => setGroupForm({ ...groupForm, title: e.target.value })} placeholder="مثال: کالای غذایی" /></Field>
            <Field label="انبار متصل به گروه (بند ۳)">
              <SearchableSelect value={groupForm.warehouseId} onChange={v => setGroupForm({ ...groupForm, warehouseId: v })}
                options={data.warehouses.map(w => ({ value: w.id, label: `${w.code} — ${w.title}`, keywords: [w.code, w.title] }))}
                placeholder="انتخاب انبار…" />
            </Field>
          </div>
          <div className="hint-box">ویرایش گروه، عنوان و انبار متصل را تغییر می‌دهد؛ کد گروه تغییر نمی‌کند و گروه قابل حذف نیست (بندهای ۳ و ۴).</div>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" onClick={saveGroup}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setGroupForm(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {/* ---------- مودال زیرگروه ---------- */}
      {subForm && (
        <Modal title={subForm.id ? `ویرایش زیرگروه ${faNumOpt(subForm.code)}` : `زیرگروه جدید — کد پیشنهادی ${faNumOpt(subForm.code)}`} onClose={() => setSubForm(null)}>
          <div className="grid-2">
            <Field label="کد زیرگروه (خود برنامه می‌دهد)"><TextInput className="input mono" value={faNumOpt(subForm.code)} readOnly /></Field>
            <Field label="عنوان زیرگروه"><TextInput value={subForm.title} onChange={e => setSubForm({ ...subForm, title: e.target.value })} /></Field>
          </div>
          <div className="hint-box">حذف زیرگروه ممکن نیست؛ فقط ویرایش یا غیرفعال‌سازی آبشاری (بند ۴).</div>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" onClick={saveSub}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setSubForm(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {/* ---------- مودال دسته ---------- */}
      {catForm && (
        <Modal title={catForm.id ? `ویرایش دسته ${faNumOpt(catForm.code)}` : `دسته جدید — کد پیشنهادی ${faNumOpt(catForm.code)}`} onClose={() => setCatForm(null)} wide>
          <div className="grid-2">
            <Field label="کد دسته (خود برنامه می‌دهد)"><TextInput className="input mono" value={faNumOpt(catForm.code)} readOnly /></Field>
            <Field label="عنوان دسته"><TextInput value={catForm.title} onChange={e => setCatForm({ ...catForm, title: e.target.value })} /></Field>
            <Field label="سرفصل حساب خرید این دسته (بند ۵)">
              <SearchableSelect value={catForm.purchAccId} onChange={v => setCatForm({ ...catForm, purchAccId: v })}
                options={leafAccounts.map(a => ({ value: a.id, label: `${a.code} — ${a.title}`, keywords: [a.code, a.title] }))}
                placeholder="جستجوی حساب… (خالی = پیش‌فرض)" />
            </Field>
            <Field label="سرفصل موجودی کالا این دسته (بند ۵)">
              <SearchableSelect value={catForm.invAccId} onChange={v => setCatForm({ ...catForm, invAccId: v })}
                options={leafAccounts.map(a => ({ value: a.id, label: `${a.code} — ${a.title}`, keywords: [a.code, a.title] }))}
                placeholder="جستجوی حساب… (خالی = پیش‌فرض)" />
            </Field>
            <Field label="سرفصل حساب فروش این دسته (بند ۵)">
              <SearchableSelect value={catForm.salesAccId} onChange={v => setCatForm({ ...catForm, salesAccId: v })}
                options={leafAccounts.map(a => ({ value: a.id, label: `${a.code} — ${a.title}`, keywords: [a.code, a.title] }))}
                placeholder="جستجوی حساب… (خالی = پیش‌فرض)" />
            </Field>
          </div>
          <div className="hint-box">
            اسناد مالی اتوماتیک فاکتورهای خرید و فروش، خالص هر ردیف را در سرفصل دسته کالای همان ردیف ثبت می‌کنند (بند ۵)؛ در نبود تعیین سرفصل، حساب‌های پیش‌فرض کدینگ استفاده می‌شود. دسته قابل حذف نیست (بند ۵).
          </div>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <MetalButton icon="save" variant="gold" onClick={saveCat}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setCatForm(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}

      {/* ---------- مودال کالا ---------- */}
      {editing && (
        <Modal title={editing.id ? 'ویرایش کالا' : 'کالای جدید'} onClose={() => setEditing(null)} wide>
          <div className="grid-2">
            <Field label="کد کالا (خودکار — GGSSCC-NNN)"><TextInput className="input mono" value={faNumOpt(form.code)} readOnly /></Field>
            <Field label="عنوان"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
            {editing.legacyCode && <Field label="کد قبلی (مهاجرت کدینگ)"><TextInput className="input mono" value={faNumOpt(editing.legacyCode)} readOnly /></Field>}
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
            <Field label="واحد شمارش سوم (اختیاری — بند ۶)">
              <TextInput value={form.unit3} onChange={e => setForm({ ...form, unit3: e.target.value })} placeholder="مثال: پالت" />
            </Field>
            <Field label="ضریب تبدیل واحد سوم به پایه">
              <NumberInput value={form.unit3Coef} onChange={v => setForm({ ...form, unit3Coef: v })} placeholder="مثال: ۱۴۴ (پالت = ۱۲ کارتن)" />
            </Field>
            <Field label="ضریب تبدیل واحد دوم به سوم (خودکار)">
              <TextInput className="input mono" value={unit2ToUnit3Coef({ ...(editing || {}), unit2Coef: form.unit2Coef, unit3Coef: form.unit3Coef } as Item) ? faNum(unit2ToUnit3Coef({ ...(editing || {}), unit2Coef: form.unit2Coef, unit3Coef: form.unit3Coef } as Item)!) : '—'} readOnly />
            </Field>
            <Field label="تاریخ مصرف کالا (بند ۶)">
              <TextInput className="input mono" value={form.expiryDate} onChange={e => setForm({ ...form, expiryDate: e.target.value })} placeholder="۱۴۰۶/۰۳/۱۵" />
            </Field>
            <Field label="شماره قفسه">
              <TextInput value={form.shelf} onChange={e => setForm({ ...form, shelf: e.target.value })} placeholder="مثال: A-12" />
            </Field>
            <Field label="شماره ردیف">
              <TextInput value={form.rowNo} onChange={e => setForm({ ...form, rowNo: e.target.value })} placeholder="مثال: ۳" />
            </Field>
            <Field label="کالای انتقالی (تبدیل به کالای دیگر — بند ۶)">
              <SearchableSelect value={form.transferItemId} onChange={v => setForm({ ...form, transferItemId: v })}
                options={data.items.filter(x => x.id !== editing?.id).map(x => ({ value: x.id, label: `${x.code} — ${x.title}`, keywords: [x.code, x.title] }))}
                placeholder="جستجوی کالای مقصد…" />
            </Field>
            <Field label="ضریب تبدیل انتقالی (هر واحد این کالا = چند واحد مقصد)">
              <NumberInput value={form.transferCoef} onChange={v => setForm({ ...form, transferCoef: v })} placeholder="مثال: ۱۰" />
            </Field>
            <Field label="شناسه مالیاتی کالا (سامانه مودیان — بند ۶)">
              <TextInput className="input mono" value={form.itemTaxId} onChange={e => setForm({ ...form, itemTaxId: e.target.value })} placeholder="کد شناسه کالا در مودیان" />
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
            <Field label="وضعیت (حذف ممنوع — بند ۶)">
              <Select value={form.active ? '1' : '0'} onChange={v => setForm({ ...form, active: v === '1' })}
                options={[{ value: '1', label: 'فعال' }, { value: '0', label: 'غیرفعال' }]} />
            </Field>
            <div style={{ gridColumn: 'span 2' }}>
              <Field label="سایر توضیحات و مشخصات کالا (بند ۶)">
                <TextInput value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </Field>
            </div>
          </div>

          {/* ---- محاسبات هوشمند کالا (موج ۳ — بند ۶) ---- */}
          {editing?.id && (() => {
            const it2 = data.items.find(x => x.id === editing.id)!;
            const st2 = itemBuyPriceStats(data, it2.id);
            const sup = itemTopSupplier(data, it2.id);
            const rp = reorderPoint(it2, avgDailyUsage(data, it2.id, 3));
            const stock = stockMap.get(it2.id) || 0;
            return (
              <div className="hint-box" style={{ marginTop: 10 }}>
                <b>محاسبات هوشمند (خودکار):</b>
                مصرف ماهانه <b>{faNum(itemMonthlyUsage(data, it2.id))}</b> — مصرف سالانه <b>{faNum(itemAnnualUsage(data, it2.id))}</b>
                {' '}— نقطه سفارش <b>{faNum(rp)}</b>{stock <= rp && <span className="diff-bad"> (زیر نقطه سفارش!)</span>}
                {' '}— حداقل سفارش خرید <b>{faNum(itemMinOrderQty(data, it2))}</b> {it2.unit}
                {st2.last && <>{' '}— آخرین خرید <b>{faNum(st2.last.price)}</b> ({st2.last.partnerTitle}، فاکتور {faNum(st2.last.no)})</>}
                {st2.prev && <> — قبلی {faNum(st2.prev.price)} — تغییر <b className={st2.changePct > 0 ? 'diff-bad' : 'diff-ok'}>{st2.changePct > 0 ? '+' : ''}{faNum(st2.changePct)}٪</b></>}
                {sup && <> — فروشنده برتر: <b>{sup.title}</b> ({faNum(sup.qty)} {it2.unit})</>}
              </div>
            );
          })()}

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
                            options={data.items.filter(x => x.id !== editing.id && itemActive(data, x)).map(x => ({ value: x.id, label: `${x.code} — ${x.title}`, keywords: [x.code, x.title] }))} placeholder="جستجوی ماده…" />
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
      {/* ---------- مودال کاردکس (بند ۶) ---------- */}
      {kardexId && (
        <Modal title="کاردکس کالا" onClose={() => setKardexId(null)} wide>
          <Kardex itemId={kardexId} onClose={() => setKardexId(null)} />
        </Modal>
      )}
    </div>
  );
}
