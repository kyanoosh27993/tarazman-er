'use client';

/* گزارش‌ها — بندهای ۳ و ۱۱ و ۱۵ اصلاحات ۲۳گانه
 * بند ۱۱: تراز آزمایشی استاندارد — بازه تاریخ + بازه شماره سند + انتخاب سطح + فقط قطعی + لیست طبق «قانون لیست‌ها» (DataList)
 * بند ۳ (کلیک‌پذیری الگوی یونیک): کلیک ردیف تراز آزمایشی → پنجره «مرور حساب‌ها» روی همان حساب؛
 *   کلیک هر ردیف دفتر روزنامه / گردش حساب / جزئیات تفصیلی → باز شدن پنجره خود سند (openMode کاربر)
 * بند ۱۵: جستجو در همه اطلاعات ثبت‌شده تفصیلی دوگانه (کد، عنوان، گروه، حساب، شرح ردیف) — سرچ همه ستون‌های DataList */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { trialBalanceMulti, TB_FORMATS, type TBFormat, type MultiBalRow, cmpSanadBook, Sanad, SanadRow, FiscalYear } from '@/lib/rules';
import { downloadCsv } from '@/lib/export';
import { saveTablePdf } from '@/lib/pdf';
import { faNum } from '@/lib/format';
import { cmpDate, todayJ } from '@/lib/jalali';
import { MetalButton, Panel, Select, DateRangeInput } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import Icon from '@/components/Icon';

/* بند ۱۱ اصلاحات جدید: گردش حساب و تراز تفصیلی دوگانه به صفحات مستقل Ledger.tsx و FloatReport.tsx منتقل شدند
   و دیگر تب این پنجره نیستند — هر گزارش صفحه متمایز خودش را دارد */
const TABS = [
  { id: 'trial', label: 'تراز آزمایشی', icon: 'scale' },
  { id: 'journal', label: 'دفتر روزنامه', icon: 'journal' },
  { id: 'monthly', label: 'روزنامه تجمیعی ماهانه', icon: 'calendar' },
];

type Range = { fromDate: string; toDate: string; fromNo: string; toNo: string; onlyFinal: boolean };

/* مأموریت v8.2.0 — محدودیت سال مالی: هر گزارش فقط در بازهٔ سال مالی انتخابی است.
   وقتی سال مالی تعریف شده و انتخاب شده باشد، هیچ سند خارج از بازهٔ آن سال وارد گزارش نمی‌شود
   (کنترل در لایه فیلتر — تنظیم دستی تاریخ هم فقط می‌تواند زیرمجموعهٔ سال باشد).
   بدون تعریف سال مالی، رفتار قدیمی حفظ می‌شود (سازگاری داده‌های فعلی). */
function passRange(s: Sanad, f: Range, fy: FiscalYear | null): boolean {
  if (f.onlyFinal && s.status === 'draft') return false;
  if (fy && (cmpDate(s.date, fy.start) < 0 || cmpDate(s.date, fy.end) > 0)) return false;
  if (f.fromDate && cmpDate(s.date, f.fromDate) < 0) return false;
  if (f.toDate && cmpDate(s.date, f.toDate) > 0) return false;
  const fromNo = parseInt(f.fromNo, 10), toNo = parseInt(f.toNo, 10);
  if (Number.isFinite(fromNo) && s.no < fromNo) return false;
  if (Number.isFinite(toNo) && s.no > toNo) return false;
  return true;
}

/* نوار بازه مشترک هر گزارش (بند ۱۱ — همان تنظیمات روی همه گزارش‌های کتاب)
   موج ۳ (DEC-16 — T-R16-3): بازه تاریخ با تقویم بازه‌ای + میان‌برها جایگزین ورود دستی متنی
   مأموریت v8.2.0: انتخابگر سال مالی — پیش‌فرض سال مالی فعال؛ تغییر آن بازهٔ تاریخ را
   به بازهٔ همان سال مالی قفل می‌کند و فیلتر، تاریخ‌های خارج از سال را رد می‌کند */
function RangeBar({ f, setF, fys, fyScope, onFy }: {
  f: Range; setF: (fn: (v: Range) => Range) => void;
  fys: FiscalYear[]; fyScope: string; onFy: (id: string) => void;
}) {
  return (
    <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
      {fys.length > 0 && (
        <Select value={fyScope} onChange={onFy}
          options={fys.map(x => ({ value: x.id, label: `سال مالی: ${x.title} (${x.start} تا ${x.end})` }))} />
      )}
      <DateRangeInput from={f.fromDate} to={f.toDate}
        onChange={r => setF(v => ({ ...v, fromDate: r.fromDate, toDate: r.toDate }))} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <input className="input" style={{ width: 90 }} placeholder="از سند #" value={f.fromNo}
          onChange={e => setF(v => ({ ...v, fromNo: e.target.value.replace(/[^\d]/g, '') }))} />
        <input className="input" style={{ width: 90 }} placeholder="تا سند #" value={f.toNo}
          onChange={e => setF(v => ({ ...v, toNo: e.target.value.replace(/[^\d]/g, '') }))} />
      </div>
      <MetalButton size="sm" variant={f.onlyFinal ? 'green' : 'silver'} onClick={() => setF(v => ({ ...v, onlyFinal: !v.onlyFinal }))}>
        {f.onlyFinal ? 'فقط اسناد قطعی ✓' : 'همه اسناد'}
      </MetalButton>
    </div>
  );
}

export default function Reports({ params }: { params?: any }) {
  const { data, openModule, showToast } = useStore();
  const [tab, setTab] = useState(params?.tab || 'trial');
  const [level, setLevel] = useState<'3' | '4' | '5'>('4');
  const [tbFormat, setTbFormat] = useState<TBFormat>('4col');
  const [showZero, setShowZero] = useState(true);
  const [rng, setRng] = useState<Range>({ fromDate: '', toDate: '', fromNo: '', toNo: '', onlyFinal: false });
  /* بند ۱۲ — ماه انتخابی روزنامه تجمیعی ('all' = خلاصه همه ماه‌ها) */
  const [monthlyMonth, setMonthlyMonth] = useState<string>('latest');

  /* مأموریت v8.2.0 — سال مالی گزارش: پیش‌فرض سال مالی فعال؛ بدون سال تعریف‌شده کنترل بی‌اثر */
  const fys: FiscalYear[] = data.fiscalYears || [];
  const activeFyDefault = fys.find(x => x.id === data.activeFiscalYearId) || null;
  const [fyScope, setFyScope] = useState<string>(activeFyDefault?.id || '');
  const fy: FiscalYear | null = fys.find(x => x.id === fyScope) || null;
  const onFy = (id: string) => {
    setFyScope(id);
    const f = fys.find(x => x.id === id);
    if (f) setRng(v => ({ ...v, fromDate: f.start, toDate: f.end }));
  };

  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);

  const rangedSanads = useMemo(() => data.sanads.filter(s => passRange(s, rng, fy)), [data.sanads, rng, fy]);
  const sortedSanads = useMemo(() => [...rangedSanads].sort(cmpSanadBook), [rangedSanads]); // کلید کتاب: (تاریخ ثبت، عطف) — بند ۶

  /* بند ۱۲ — روزنامه تجمیعی ماهانه: ردیف‌های همه اسناد هر ماه بر اساس حساب تجمیع می‌شوند
     (یک ردیف به‌ازای هر حساب با جمع بدهکار/بستانکار ماه + تعداد اسناد مبدأ) — مبنای تحریر دفاتر قانونی */
  const monthlyMonths = useMemo(() => {
    const set = new Set(rangedSanads.map(s => s.date.slice(0, 7)));
    return [...set].sort();
  }, [rangedSanads]);

  const monthlyRows = useMemo(() => {
    if (monthlyMonths.length === 0) return [];
    if (monthlyMonth === 'all') {
      /* خلاصه ماهانه — یک ردیف به‌ازای هر ماه */
      const agg = new Map<string, { month: string; sanadIds: Set<string>; bed: number; bes: number }>();
      for (const s of rangedSanads) {
        const m = s.date.slice(0, 7);
        const cur = agg.get(m) || { month: m, sanadIds: new Set<string>(), bed: 0, bes: 0 };
        cur.sanadIds.add(s.id); cur.bed += s.rows.reduce((x, r) => x + r.bed, 0); cur.bes += s.rows.reduce((x, r) => x + r.bes, 0);
        agg.set(m, cur);
      }
      return [...agg.values()].map(v => ({
        key: 'm:' + v.month, month: v.month, accId: '', n: v.sanadIds.size, acc: '— همه حساب‌های ماه —',
        bed: v.bed, bes: v.bes, balBed: 0, balBes: 0,
      })).sort((a, b) => a.month.localeCompare(b.month));
    }
    const month = monthlyMonth === 'latest' ? monthlyMonths[monthlyMonths.length - 1] : monthlyMonth;
    /* تجمیع حساب‌های ماه انتخابی */
    const agg = new Map<string, { accId: string; sanadIds: Set<string>; bed: number; bes: number }>();
    for (const s of rangedSanads) {
      if (s.date.slice(0, 7) !== month) continue;
      for (const r of s.rows) {
        const cur = agg.get(r.accountId) || { accId: r.accountId, sanadIds: new Set<string>(), bed: 0, bes: 0 };
        cur.sanadIds.add(s.id); cur.bed += r.bed; cur.bes += r.bes;
        agg.set(r.accountId, cur);
      }
    }
    return [...agg.values()].map(v => {
      const a = accById.get(v.accId);
      const bal = v.bed - v.bes;
      return {
        key: 'a:' + v.accId, month, accId: v.accId, acc: a ? `${a.code} — ${a.title}` : '؟',
        n: v.sanadIds.size, bed: v.bed, bes: v.bes, balBed: bal > 0 ? bal : 0, balBes: bal < 0 ? -bal : 0,
      };
    }).sort((a, b) => a.acc.localeCompare(b.acc, 'fa'));
  }, [rangedSanads, monthlyMonth, monthlyMonths, accById]);

  const monthlyTotals = monthlyRows.reduce((s, r) => ({ bed: s.bed + r.bed, bes: s.bes + r.bes }), { bed: 0, bes: 0 });

  const openSanad = (sanadId: string, no: number) => openModule('sanad', `سند شماره ${no}`, { viewSanadId: sanadId });

  /* تراز آزمایشی — بند ۱۰ (بازه‌ها + سطح + قالب ستونی + مانده صفر + فقط قطعی) */
  const tbAll = useMemo(() => trialBalanceMulti(data.sanads, data.accounts, parseInt(level) as any,
    rng.fromDate, rng.toDate, rng.onlyFinal), [data.sanads, data.accounts, level, rng.fromDate, rng.toDate, rng.onlyFinal]);
  const tb = useMemo(() => (showZero ? tbAll : tbAll.filter(r => r.balBed !== 0 || r.balBes !== 0)), [tbAll, showZero]);
  const fmt = TB_FORMATS[tbFormat];
  const tbTotals = tb.reduce((s, r) => ({
    bed: s.bed + r.bed, bes: s.bes + r.bes, balBed: s.balBed + r.balBed, balBes: s.balBes + r.balBes,
    openBed: s.openBed + r.openBed, openBes: s.openBes + r.openBes, preBed: s.preBed + r.preBed, preBes: s.preBes + r.preBes,
    loss: s.loss + r.loss, profit: s.profit + r.profit,
  }), { bed: 0, bes: 0, balBed: 0, balBes: 0, openBed: 0, openBes: 0, preBed: 0, preBes: 0, loss: 0, profit: 0 });

  /* ستون‌های DataList هر گزارش — ستون‌های تراز طبق قالب انتخابی (بند ۱۰) */
  const tbCols: DataCol<MultiBalRow>[] = [
    { key: 'code', label: 'کد', kind: 'text', width: 100 },
    { key: 'title', label: 'عنوان حساب' },
    ...fmt.cols.map(c => ({ key: String(c.key), label: c.label, kind: 'money' as const, total: true, val: (r: MultiBalRow) => (r as any)[c.key] as number })),
  ];

  const journalCols: DataCol<{ key: string; sanadId: string; no: number; aatf: number; date: string; acc: string; desc: string; bed: number; bes: number; status: string }>[] = [
    { key: 'date', label: 'تاریخ', kind: 'text', width: 92 },
    { key: 'no', label: 'سند', kind: 'num', width: 58 },
    { key: 'aatf', label: 'عطف', kind: 'num', width: 58 },
    { key: 'acc', label: 'حساب' },
    { key: 'desc', label: 'شرح' },
    { key: 'bed', label: 'بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'بستانکار', kind: 'money', total: true },
  ];
  const journalRows = useMemo(() => sortedSanads.flatMap(s => s.rows.map(r => {
    const a = accById.get(r.accountId);
    return { key: r.id, sanadId: s.id, no: s.no, aatf: s.aatf, date: s.date, acc: a ? `${a.code} — ${a.title}` : '؟', desc: r.desc, bed: r.bed, bes: r.bes, status: s.status };
  })), [sortedSanads, accById]);

  /* ستون‌های روزنامه تجمیعی ماهانه (بند ۱۲) — دو حالت: تجمیع حساب ماه / خلاصه همه ماه‌ها */
  const monthlyAccCols: DataCol<(typeof monthlyRows)[number]>[] = [
    { key: 'acc', label: 'حساب' },
    { key: 'n', label: 'تعداد اسناد مبدأ', kind: 'num', width: 130 },
    { key: 'bed', label: 'گردش بدهکار ماه', kind: 'money', total: true },
    { key: 'bes', label: 'گردش بستانکار ماه', kind: 'money', total: true },
    { key: 'balBed', label: 'مانده بدهکار', kind: 'money', total: true },
    { key: 'balBes', label: 'مانده بستانکار', kind: 'money', total: true },
  ];
  const monthlySumCols: DataCol<(typeof monthlyRows)[number]>[] = [
    { key: 'month', label: 'ماه', kind: 'text', width: 110 },
    { key: 'n', label: 'تعداد اسناد', kind: 'num', width: 110 },
    { key: 'acc', label: 'دامنه' },
    { key: 'bed', label: 'گردش بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'گردش بستانکار', kind: 'money', total: true },
  ];

  /* ---------- خروجی Excel/PDF هر تب ---------- */
  const todayFa = `${todayJ().jy}/${String(todayJ().jm).padStart(2, '0')}/${String(todayJ().jd).padStart(2, '0')}`;

  const trialRowsX = () => tb.map(r => [r.code, r.title, ...fmt.cols.map(c => (r as any)[c.key] as number)]);
  const trialHeadersX = () => ['کد', 'عنوان حساب', ...fmt.cols.map(c => c.label)];
  const journalRowsX = () => journalRows.map(r => [r.date, r.no, r.acc, r.desc, r.bed || '', r.bes || '']);
  const monthlyRowsX = () => monthlyRows.map(r => [r.month, r.acc, r.n, r.bed, r.bes]);

  const expExcel = () => {
    if (tab === 'trial') downloadCsv(`تراز-آزمایشی-${tbFormat}-${todayFa}`, trialHeadersX(), trialRowsX());
    else if (tab === 'journal') downloadCsv(`دفتر-روزنامه-${todayFa}`, ['تاریخ', 'سند', 'حساب', 'شرح', 'بدهکار', 'بستانکار'], journalRowsX());
    else downloadCsv(`روزنامه-تجمیعی-${monthlyLabel()}-${todayFa}`, ['ماه', 'حساب', 'تعداد اسناد مبدأ', 'بدهکار', 'بستانکار'], monthlyRowsX());
    showToast('فایل Excel (CSV) دانلود شد');
  };

  /* بند ۱۳ — چاپ/ذخیره PDF با انتخاب محل ذخیره (الکترون: دیالوگ ویندوز — وب: پنجره چاپ + راهنما) */
  const expPdf = async () => {
    try {
      let res: 'saved' | 'printed' | 'canceled';
      if (tab === 'trial') res = await saveTablePdf({ title: `تراز آزمایشی ${fmt.label}`, subtitle: `بازه: ${rng.fromDate || 'ابتدای سال'} تا ${rng.toDate || 'امروز'} — تاریخ گزارش: ${todayFa} — واحد: ریال — سطح: ${level === '3' ? 'کل' : level === '4' ? 'معین' : 'تفصیلی'}`, headers: trialHeadersX(), rows: trialRowsX(), foot: [{ label: 'جمع کل', value: faNum(tbTotals.bed) }], filename: `تراز-آزمایشی-${tbFormat}` });
      else if (tab === 'journal') res = await saveTablePdf({ title: 'دفتر روزنامه', subtitle: `تاریخ گزارش: ${todayFa} — واحد: ریال — مرتب بر اساس (تاریخ ثبت، عطف)`, headers: ['تاریخ', 'سند', 'حساب', 'شرح', 'بدهکار', 'بستانکار'], rows: journalRowsX(), filename: 'دفتر-روزنامه' });
      else res = await saveTablePdf({ title: 'دفتر روزنامه تجمیعی ماهانه', subtitle: `ماه: ${monthlyLabel()} — تاریخ گزارش: ${todayFa} — واحد: ریال — مبنای تحریر دفاتر قانونی (بند ۱۲)`, headers: ['ماه', 'حساب', 'تعداد اسناد مبدأ', 'گردش بدهکار', 'گردش بستانکار'], rows: monthlyRowsX(), foot: [{ label: 'جمع کل', value: faNum(monthlyTotals.bed) }], filename: 'روزنامه-تجمیعی-ماهانه' });
      if (res === 'saved') showToast('PDF ذخیره شد — محل ذخیره از شما پرسیده شد (بند ۱۳)');
      else if (res === 'printed') showToast('پنجره چاپ باز شد — در دیالوگ چاپ «ذخیره به‌صورت PDF» را انتخاب کنید (بند ۱۳)');
    } catch (err: any) {
      showToast(String(err?.message || 'چاپ PDF ناموفق بود'));
    }
  };

  function monthlyLabel(): string {
    if (monthlyMonth === 'all') return 'همه ماه‌ها (خلاصه ماهانه)';
    const m = monthlyMonth === 'latest' ? monthlyMonths[monthlyMonths.length - 1] : monthlyMonth;
    return m || '—';
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabbar">
        {TABS.map(t => (
          <button key={t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={13} /> {t.label}
          </button>
        ))}
        <div className="spacer" />
        <MetalButton size="sm" icon="download" variant="green" onClick={expExcel}>خروجی Excel</MetalButton>
        <MetalButton size="sm" icon="print" onClick={expPdf}>چاپ PDF</MetalButton>
      </div>

      {tab === 'trial' && (
        <Panel icon="scale" title="تراز آزمایشی — بازه سندی/تاریخی + قالب ستونی + سطح + مانده صفر (بند ۱۰)"
          actions={
            <div className="toolbar">
              <Select value={tbFormat} onChange={v => setTbFormat(v as TBFormat)} options={Object.entries(TB_FORMATS).map(([k, v2]) => ({ value: k, label: v2.label }))} />
              <Select value={level} onChange={v => setLevel(v as any)} options={[
                { value: '3', label: 'سطح کل' }, { value: '4', label: 'سطح معین' }, { value: '5', label: 'سطح تفصیلی' }]} />
              <MetalButton size="sm" variant={showZero ? 'silver' : 'green'} onClick={() => setShowZero(v => !v)}>
                {showZero ? 'حساب‌های مانده صفر: نمایش' : 'حساب‌های مانده صفر: مخفی'}
              </MetalButton>
            </div>
          }
        >
          <RangeBar f={rng} setF={setRng} fys={fys} fyScope={fyScope} onFy={onFy} />
          <DataList
            rows={tb}
            columns={tbCols}
            rowKey={r => r.accountId}
            selectable={false}
            storageKey="reports-trial"
            emptyText="در این بازه گردشی ثبت نشده است"
            /* بند ۳ — کلیک‌پذیری: ردیف تراز → پنجره مرور حساب‌ها روی همان حساب */
            onRowClick={r => openModule('accreview', 'مرور حساب‌ها', { accId: r.accountId })}
            renderActions={r => (
              <>
                <MetalButton size="icon" icon="tree" title="مرور حساب‌ها — درخت روی این حساب" onClick={e => { e.stopPropagation(); openModule('accreview', 'مرور حساب‌ها', { accId: r.accountId }); }} />
                <MetalButton size="icon" icon="journal" title="گردش حساب — صفحه مستقل" onClick={e => { e.stopPropagation(); openModule('ledger', 'گردش حساب', { accId: r.accountId }); }} />
              </>
            )}
          />
          <div className={tbTotals.bed === tbTotals.bes ? 'diff-ok' : 'diff-bad'}>
            {tbTotals.bed === tbTotals.bes ? 'سندبخشی: تراز است — جمع گردش بدهکار و بستانکار دوره برابر است' : `عدم تراز: اختلاف ${faNum(tbTotals.bed - tbTotals.bes)} ریال`}
            {' '}— مانده نهایی: بدهکار {faNum(tbTotals.balBed)} / بستانکار {faNum(tbTotals.balBes)}
            {fmt.cols.some(c => c.key === 'loss') && <> — جمع زیان: {faNum(tbTotals.loss)} / جمع سود: {faNum(tbTotals.profit)} / سود خالص دوره: {faNum(tbTotals.profit - tbTotals.loss)}</>}
          </div>
          <div className="hint-box">
            قالب‌های استاندارد (بند ۱۰): ۴ ستونه؛ ۶ ستونه با سند افتتاحیه (مانده افتتاحیه + گردش دوره + مانده)؛ ۶ ستونه دوره‌ای (گردش تا ابتدای دوره + گردش دوره + مانده)؛ ۸ ستونه با افتتاحیه (+ گردش تا ابتدای دوره)؛ ۸ ستونه دوره‌ای (+ زیان/سود)؛ ۱۰ ستونه با افتتاحیه (همه ستون‌ها + زیان/سود).
            «مانده افتتاحیه» = خالص گردش اسناد پیش از «از تاریخ». کلیک هر ردیف پنجره «مرور حساب‌ها» را باز می‌کند (بند ۳). خروجی Excel/PDF با ستون‌های همان قالب.
          </div>
        </Panel>
      )}

      {tab === 'journal' && (
        <Panel icon="journal" title="دفتر روزنامه — مرتب بر اساس (تاریخ ثبت، عطف) — بند ۶">
          <RangeBar f={rng} setF={setRng} fys={fys} fyScope={fyScope} onFy={onFy} />
          <DataList
            rows={journalRows}
            columns={journalCols}
            rowKey={r => r.key}
            selectable={false}
            storageKey="reports-journal"
            /* بند ۳ — کلیک هر ردیف → پنجره خود سند */
            onRowClick={r => openSanad(r.sanadId, r.no)}
            renderActions={r => (
              <MetalButton size="icon" icon="search" title={`باز کردن سند شماره ${r.no}`} onClick={e => { e.stopPropagation(); openSanad(r.sanadId, r.no); }} />
            )}
          />
          <div className="hint-box">کلیک هر ردیف، پنجره خود سند را باز می‌کند (مشاهده/چاپ — بند ۳).</div>
        </Panel>
      )}

      {tab === 'monthly' && (
        <Panel icon="calendar" title="دفتر روزنامه تجمیعی ماهانه — مبنای تحریر دفاتر قانونی (بند ۱۲)"
          actions={
            <Select value={monthlyMonth} onChange={v => setMonthlyMonth(v as any)} options={[
              { value: 'latest', label: 'آخرین ماه' },
              ...monthlyMonths.map(m => ({ value: m, label: `ماه ${m}` })),
              { value: 'all', label: 'همه ماه‌ها (خلاصه)' },
            ]} />
          }
        >
          <RangeBar f={rng} setF={setRng} fys={fys} fyScope={fyScope} onFy={onFy} />
          <DataList
            rows={monthlyRows}
            columns={monthlyMonth === 'all' ? monthlySumCols : monthlyAccCols}
            rowKey={r => r.key}
            selectable={false}
            storageKey="reports-monthly"
            emptyText="در این بازه سندی ثبت نشده است"
            /* بند ۳ — کلیک ردیف حساب تجمیعی → مرور حساب‌ها روی همان حساب */
            onRowClick={r => { if (r.accId) openModule('accreview', 'مرور حساب‌ها', { accId: r.accId }); }}
            renderActions={r => r.accId ? (
              <MetalButton size="icon" icon="tree" title="مرور حساب‌ها — این حساب" onClick={e => { e.stopPropagation(); openModule('accreview', 'مرور حساب‌ها', { accId: r.accId }); }} />
            ) : undefined}
          />
          <div className={monthlyTotals.bed === monthlyTotals.bes ? 'diff-ok' : 'diff-bad'}>
            {monthlyTotals.bed === monthlyTotals.bes
              ? `${monthlyMonth === 'all' ? 'خلاصه ماهانه' : `تجمیع ماه ${monthlyLabel()}`} تراز است — جمع بدهکار و بستانکار برابر است`
              : `عدم تراز تجمیع: اختلاف ${faNum(monthlyTotals.bed - monthlyTotals.bes)} ریال`}
          </div>
          <div className="hint-box">
            در پایان هر ماه، ردیف‌های همه اسناد آن ماه بر اساس حساب تجمیع می‌شوند: یک ردیف به‌ازای هر حساب با جمع بدهکار/بستانکار ماه و تعداد اسناد مبدأ (بند ۱۲). جزئیات هر حساب همچنان در تب «دفتر روزنامه» موجود است. کلیک ردیف هر حساب = پنجره مرور حساب‌ها (بند ۳). خروجی PDF این گزارش «مبنای تحریر دفاتر قانونی» است (بند ۱۳).
          </div>
        </Panel>
      )}

    </div>
  );
}
