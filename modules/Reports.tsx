'use client';

/* گزارش‌ها — بندهای ۳ و ۱۱ و ۱۵ اصلاحات ۲۳گانه
 * بند ۱۱: تراز آزمایشی استاندارد — بازه تاریخ + بازه شماره سند + انتخاب سطح + فقط قطعی + لیست طبق «قانون لیست‌ها» (DataList)
 * بند ۳ (کلیک‌پذیری الگوی یونیک): کلیک ردیف تراز آزمایشی → پنجره «مرور حساب‌ها» روی همان حساب؛
 *   کلیک هر ردیف دفتر روزنامه / گردش حساب / جزئیات تفصیلی → باز شدن پنجره خود سند (openMode کاربر)
 * بند ۱۵: جستجو در همه اطلاعات ثبت‌شده تفصیلی دوگانه (کد، عنوان، گروه، حساب، شرح ردیف) — سرچ همه ستون‌های DataList */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { trialBalance, cmpSanadBook, Sanad, SanadRow, FloatAccount } from '@/lib/rules';
import { downloadCsv } from '@/lib/export';
import { saveTablePdf } from '@/lib/pdf';
import { faNum } from '@/lib/format';
import { cmpDate, todayJ } from '@/lib/jalali';
import { MetalButton, Panel, Select, Badge, Modal } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import Icon from '@/components/Icon';

const TABS = [
  { id: 'trial', label: 'تراز آزمایشی', icon: 'scale' },
  { id: 'journal', label: 'دفتر روزنامه', icon: 'journal' },
  { id: 'monthly', label: 'روزنامه تجمیعی ماهانه', icon: 'calendar' },
  { id: 'ledger', label: 'گردش حساب', icon: 'tree' },
  { id: 'float', label: 'تراز تفصیلی دوگانه', icon: 'layers' },
];

type Range = { fromDate: string; toDate: string; fromNo: string; toNo: string; onlyFinal: boolean };

function passRange(s: Sanad, f: Range): boolean {
  if (f.onlyFinal && s.status === 'draft') return false;
  if (f.fromDate && cmpDate(s.date, f.fromDate) < 0) return false;
  if (f.toDate && cmpDate(s.date, f.toDate) > 0) return false;
  const fromNo = parseInt(f.fromNo, 10), toNo = parseInt(f.toNo, 10);
  if (Number.isFinite(fromNo) && s.no < fromNo) return false;
  if (Number.isFinite(toNo) && s.no > toNo) return false;
  return true;
}

/* نوار بازه مشترک هر گزارش (بند ۱۱ — همان تنظیمات روی همه گزارش‌های کتاب) */
function RangeBar({ f, setF }: { f: Range; setF: (fn: (v: Range) => Range) => void }) {
  return (
    <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
      <input className="input" style={{ width: 110 }} placeholder="از تاریخ — ۱۴۰۵/۰۱/۰۱" value={f.fromDate}
        onChange={e => setF(v => ({ ...v, fromDate: e.target.value }))} />
      <input className="input" style={{ width: 110 }} placeholder="تا تاریخ — ۱۴۰۵/۱۲/۲۹" value={f.toDate}
        onChange={e => setF(v => ({ ...v, toDate: e.target.value }))} />
      <input className="input" style={{ width: 90 }} placeholder="از سند #" value={f.fromNo}
        onChange={e => setF(v => ({ ...v, fromNo: e.target.value.replace(/[^\d]/g, '') }))} />
      <input className="input" style={{ width: 90 }} placeholder="تا سند #" value={f.toNo}
        onChange={e => setF(v => ({ ...v, toNo: e.target.value.replace(/[^\d]/g, '') }))} />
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
  const [rng, setRng] = useState<Range>({ fromDate: '', toDate: '', fromNo: '', toNo: '', onlyFinal: false });
  const [ledgerAcc, setLedgerAcc] = useState(params?.accId || '');
  /* جزئیات بعد شناور (drill-down تفصیلی دوگانه) */
  const [floatDetail, setFloatDetail] = useState<{ dim: 1 | 2; fid: string } | null>(null);
  /* بند ۱۲ — ماه انتخابی روزنامه تجمیعی ('all' = خلاصه همه ماه‌ها) */
  const [monthlyMonth, setMonthlyMonth] = useState<string>('latest');

  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);
  const floatById = useMemo(() => new Map(data.floats.map((f: FloatAccount) => [f.id, f])), [data.floats]);
  const fgroupById = useMemo(() => new Map(data.floatGroups.map(g => [g.id, g])), [data.floatGroups]);

  const rangedSanads = useMemo(() => data.sanads.filter(s => passRange(s, rng)), [data.sanads, rng]);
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

  /* تراز آزمایشی — بند ۱۱ (بازه‌ها + سطح + فقط قطعی) */
  const tb = useMemo(() => trialBalance(rangedSanads, data.accounts, parseInt(level) as any, false), [rangedSanads, data.accounts, level]);
  const tbTotals = tb.reduce((s, r) => ({ bed: s.bed + r.bed, bes: s.bes + r.bes, balBed: s.balBed + r.balBed, balBes: s.balBes + r.balBes }), { bed: 0, bes: 0, balBed: 0, balBes: 0 });

  /* گردش حساب — ردیف‌های کتاب یک حساب */
  const ledgerRows = useMemo(() => {
    if (!ledgerAcc) return [];
    const rows: { key: string; sanadId: string; no: number; date: string; desc: string; bed: number; bes: number; bal: number }[] = [];
    let bal = 0;
    for (const s of sortedSanads) {
      for (const r of s.rows) {
        if (r.accountId !== ledgerAcc) continue;
        bal += r.bed - r.bes;
        rows.push({ key: r.id, sanadId: s.id, no: s.no, date: s.date, desc: r.desc || s.desc, bed: r.bed, bes: r.bes, bal });
      }
    }
    return rows;
  }, [ledgerAcc, sortedSanads]);

  /* تراز تفصیلی دوگانه — گردش هر بعد شناور + اطلاعات کامل برای سرچ (بند ۱۵) */
  const floatRows = useMemo(() => {
    const agg = new Map<string, { dim: 1 | 2; fid: string; bed: number; bes: number; n: number }>();
    for (const s of rangedSanads) {
      for (const r of s.rows) {
        if (r.float1Id) {
          const k = '1:' + r.float1Id;
          const cur = agg.get(k) || { dim: 1 as const, fid: r.float1Id, bed: 0, bes: 0, n: 0 };
          cur.bed += r.bed; cur.bes += r.bes; cur.n++;
          agg.set(k, cur);
        }
        if (r.float2Id) {
          const k = '2:' + r.float2Id;
          const cur = agg.get(k) || { dim: 2 as const, fid: r.float2Id, bed: 0, bes: 0, n: 0 };
          cur.bed += r.bed; cur.bes += r.bes; cur.n++;
          agg.set(k, cur);
        }
      }
    }
    return [...agg.values()].map(v => {
      const f = floatById.get(v.fid);
      const bal = v.bed - v.bes;
      return { key: v.dim + ':' + v.fid, dim: v.dim, fid: v.fid, fcode: f?.code || '؟', ftitle: f?.title || '؟', fgroup: f ? (fgroupById.get(f.groupId)?.title || '—') : '—', n: v.n, bed: v.bed, bes: v.bes, balBed: bal > 0 ? bal : 0, balBes: bal < 0 ? -bal : 0 };
    }).sort((a, b) => (a.dim - b.dim) || a.fcode.localeCompare(b.fcode, 'fa'));
  }, [rangedSanads, floatById, fgroupById]);

  /* ردیف‌های جزئیات یک بعد شناور — با شرح و حساب برای سرچ کامل (بند ۱۵) */
  const floatDetailRows = useMemo(() => {
    if (!floatDetail) return [];
    const out: { key: string; sanadId: string; no: number; aatf: number; date: string; accCode: string; accTitle: string; desc: string; bed: number; bes: number; otherDim: string; status: string }[] = [];
    for (const s of sortedSanads) {
      for (const r of s.rows) {
        const fid = floatDetail.dim === 1 ? r.float1Id : r.float2Id;
        if (fid !== floatDetail.fid) continue;
        const a = accById.get(r.accountId);
        const otherId = floatDetail.dim === 1 ? r.float2Id : r.float1Id;
        out.push({ key: r.id, sanadId: s.id, no: s.no, aatf: s.aatf, date: s.date, accCode: a?.code || '؟', accTitle: a?.title || '؟', desc: r.desc || s.desc, bed: r.bed, bes: r.bes, otherDim: otherId ? (floatById.get(otherId)?.title || '؟') : '—', status: s.status });
      }
    }
    return out;
  }, [floatDetail, sortedSanads, accById, floatById]);

  /* ستون‌های DataList هر گزارش */
  const tbCols: DataCol<(typeof tb)[number]>[] = [
    { key: 'code', label: 'کد', kind: 'text', width: 110 },
    { key: 'title', label: 'عنوان حساب' },
    { key: 'bed', label: 'گردش بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'گردش بستانکار', kind: 'money', total: true },
    { key: 'balBed', label: 'مانده بدهکار', kind: 'money', total: true },
    { key: 'balBes', label: 'مانده بستانکار', kind: 'money', total: true },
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

  const ledgerCols: DataCol<(typeof ledgerRows)[number]>[] = [
    { key: 'date', label: 'تاریخ', kind: 'text', width: 92 },
    { key: 'no', label: 'سند', kind: 'num', width: 58 },
    { key: 'desc', label: 'شرح' },
    { key: 'bed', label: 'بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'بستانکار', kind: 'money', total: true },
    { key: 'bal', label: 'مانده', kind: 'money' },
  ];

  const floatCols: DataCol<(typeof floatRows)[number]>[] = [
    { key: 'fcode', label: 'کد', kind: 'text', width: 70 },
    { key: 'ftitle', label: 'عنوان تفصیلی دوگانه' },
    { key: 'fgroup', label: 'گروه', width: 150 },
    { key: 'n', label: 'تعداد ردیف سند', kind: 'num', width: 110 },
    { key: 'bed', label: 'گردش بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'گردش بستانکار', kind: 'money', total: true },
    { key: 'balBed', label: 'مانده بدهکار', kind: 'money', total: true },
    { key: 'balBes', label: 'مانده بستانکار', kind: 'money', total: true },
  ];

  const floatDetailCols: DataCol<(typeof floatDetailRows)[number]>[] = [
    { key: 'date', label: 'تاریخ', kind: 'text', width: 92 },
    { key: 'no', label: 'سند', kind: 'num', width: 58 },
    { key: 'aatf', label: 'عطف', kind: 'num', width: 58 },
    { key: 'accCode', label: 'کد حساب', kind: 'text', width: 92 },
    { key: 'accTitle', label: 'حساب', width: 150 },
    { key: 'desc', label: 'شرح' },
    { key: 'bed', label: 'بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'بستانکار', kind: 'money', total: true },
    { key: 'otherDim', label: 'بعد شناور دیگر', width: 130 },
  ];

  /* ---------- خروجی Excel/PDF هر تب ---------- */
  const todayFa = `${todayJ().jy}/${String(todayJ().jm).padStart(2, '0')}/${String(todayJ().jd).padStart(2, '0')}`;

  const trialRowsX = () => tb.map(r => [r.code, r.title, r.bed, r.bes, r.balBed, r.balBes]);
  const journalRowsX = () => journalRows.map(r => [r.date, r.no, r.acc, r.desc, r.bed || '', r.bes || '']);
  const monthlyRowsX = () => monthlyRows.map(r => [r.month, r.acc, r.n, r.bed, r.bes]);
  const ledgerRowsX = () => ledgerRows.map(r => [r.date, r.no, r.desc, r.bed, r.bes, r.bal]);
  const floatRowsX = () => floatRows.map(r => [r.fcode, r.ftitle, r.fgroup, r.bed, r.bes, r.bed - r.bes]);

  const expExcel = () => {
    if (tab === 'trial') downloadCsv(`تراز-آزمایشی-${todayFa}`, ['کد', 'عنوان حساب', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'], trialRowsX());
    else if (tab === 'journal') downloadCsv(`دفتر-روزنامه-${todayFa}`, ['تاریخ', 'سند', 'حساب', 'شرح', 'بدهکار', 'بستانکار'], journalRowsX());
    else if (tab === 'monthly') downloadCsv(`روزنامه-تجمیعی-${monthlyLabel()}-${todayFa}`, ['ماه', 'حساب', 'تعداد اسناد مبدأ', 'بدهکار', 'بستانکار'], monthlyRowsX());
    else if (tab === 'ledger') downloadCsv(`گردش-حساب-${todayFa}`, ['تاریخ', 'سند', 'شرح', 'بدهکار', 'بستانکار', 'مانده'], ledgerRowsX());
    else downloadCsv(`تراز-تفصیلی-دوگانه-${todayFa}`, ['کد', 'عنوان', 'گروه', 'گردش بدهکار', 'گردش بستانکار', 'مانده'], floatRowsX());
    showToast('فایل Excel (CSV) دانلود شد');
  };

  /* بند ۱۳ — چاپ/ذخیره PDF با انتخاب محل ذخیره (الکترون: دیالوگ ویندوز — وب: پنجره چاپ + راهنما) */
  const expPdf = async () => {
    try {
      let res: 'saved' | 'printed' | 'canceled';
      if (tab === 'trial') res = await saveTablePdf({ title: 'تراز آزمایشی', subtitle: `تاریخ گزارش: ${todayFa} — واحد: ریال — سطح: ${level === '3' ? 'کل' : level === '4' ? 'معین' : 'تفصیلی'}`, headers: ['کد', 'عنوان حساب', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'], rows: trialRowsX(), foot: [{ label: 'جمع کل', value: faNum(tbTotals.bed) }], filename: 'تراز-آزمایشی' });
      else if (tab === 'journal') res = await saveTablePdf({ title: 'دفتر روزنامه', subtitle: `تاریخ گزارش: ${todayFa} — واحد: ریال — مرتب بر اساس (تاریخ ثبت، عطف)`, headers: ['تاریخ', 'سند', 'حساب', 'شرح', 'بدهکار', 'بستانکار'], rows: journalRowsX(), filename: 'دفتر-روزنامه' });
      else if (tab === 'monthly') res = await saveTablePdf({ title: 'دفتر روزنامه تجمیعی ماهانه', subtitle: `ماه: ${monthlyLabel()} — تاریخ گزارش: ${todayFa} — واحد: ریال — مبنای تحریر دفاتر قانونی (بند ۱۲)`, headers: ['ماه', 'حساب', 'تعداد اسناد مبدأ', 'گردش بدهکار', 'گردش بستانکار'], rows: monthlyRowsX(), foot: [{ label: 'جمع کل', value: faNum(monthlyTotals.bed) }], filename: 'روزنامه-تجمیعی-ماهانه' });
      else if (tab === 'ledger') res = await saveTablePdf({ title: 'گردش حساب', subtitle: `تاریخ گزارش: ${todayFa} — واحد: ریال`, headers: ['تاریخ', 'سند', 'شرح', 'بدهکار', 'بستانکار', 'مانده'], rows: ledgerRowsX(), filename: 'گردش-حساب' });
      else res = await saveTablePdf({ title: 'تراز تفصیلی دوگانه', subtitle: `تاریخ گزارش: ${todayFa} — واحد: ریال`, headers: ['کد', 'عنوان', 'گروه', 'گردش بدهکار', 'گردش بستانکار', 'مانده'], rows: floatRowsX(), filename: 'تراز-تفصیلی-دوگانه' });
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
        <Panel icon="scale" title="تراز آزمایشی — با بازه تاریخ و شماره سند و انتخاب سطح (بند ۱۱)"
          actions={
            <Select value={level} onChange={v => setLevel(v as any)} options={[
              { value: '3', label: 'سطح کل' }, { value: '4', label: 'سطح معین' }, { value: '5', label: 'سطح تفصیلی' }]} />
          }
        >
          <RangeBar f={rng} setF={setRng} />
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
                <MetalButton size="icon" icon="journal" title="گردش حساب" onClick={e => { e.stopPropagation(); setTab('ledger'); setLedgerAcc(r.accountId); }} />
              </>
            )}
          />
          <div className={tbTotals.bed === tbTotals.bes ? 'diff-ok' : 'diff-bad'}>
            {tbTotals.bed === tbTotals.bes ? 'سندبخشی: تراز است — جمع بدهکار و بستانکار برابر است' : `عدم تراز: اختلاف ${faNum(tbTotals.bed - tbTotals.bes)} ریال`}
          </div>
          <div className="hint-box">کلیک هر ردیف (یا آیکون درخت) پنجره «مرور حساب‌ها» را روی همان حساب باز می‌کند — تا ردیف سند (بند ۳).</div>
        </Panel>
      )}

      {tab === 'journal' && (
        <Panel icon="journal" title="دفتر روزنامه — مرتب بر اساس (تاریخ ثبت، عطف) — بند ۶">
          <RangeBar f={rng} setF={setRng} />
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
          <RangeBar f={rng} setF={setRng} />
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

      {tab === 'ledger' && (
        <Panel icon="tree" title="گردش حساب">
          <RangeBar f={rng} setF={setRng} />
          <div className="toolbar">
            <div style={{ flex: 1 }}>
              <Select value={ledgerAcc} onChange={setLedgerAcc}
                options={data.accounts.filter(a => a.isLeaf).map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
            </div>
            {ledgerAcc && (
              <MetalButton size="sm" icon="tree" onClick={() => openModule('accreview', 'مرور حساب‌ها', { accId: ledgerAcc })}>مرور در درخت حساب‌ها</MetalButton>
            )}
          </div>
          {ledgerAcc ? (
            <DataList
              rows={ledgerRows}
              columns={ledgerCols}
              rowKey={r => r.key}
              selectable={false}
              storageKey="reports-ledger"
              emptyText="گردشی ثبت نشده است"
              onRowClick={r => openSanad(r.sanadId, r.no)}
              renderActions={r => (
                <MetalButton size="icon" icon="search" title={`باز کردن سند شماره ${r.no}`} onClick={e => { e.stopPropagation(); openSanad(r.sanadId, r.no); }} />
              )}
            />
          ) : (
            <div className="hint-box">یک حساب تفصیلی انتخاب کنید. کلیک هر ردیف گردش، پنجره خود سند را باز می‌کند (بند ۳).</div>
          )}
        </Panel>
      )}

      {tab === 'float' && (
        <Panel icon="layers" title="تراز تفصیلی دوگانه — تحلیل به تفکیک ابعاد شناور (حسابداری ۸ سطحی)">
          <RangeBar f={rng} setF={setRng} />
          <div className="toolbar muted">
            <span>گروه‌ها: {faNum(data.floatGroups.length)} — ابعاد: {faNum(data.floats.length)}</span>
            <span className="spacer" />
            <span>جستجوی این پنل در کد، عنوان، گروه و همه اطلاعات ابعاد می‌گردد (بند ۱۵)</span>
          </div>
          <DataList
            rows={floatRows}
            columns={floatCols}
            rowKey={r => r.key}
            selectable={false}
            storageKey="reports-float"
            emptyText="هنوز تفصیلی دوگانه‌ای در ردیف اسناد استفاده نشده است"
            /* بند ۳ — کلیک بعد شناور → جزئیات ردیف‌های سند همان بعد */
            onRowClick={r => setFloatDetail({ dim: r.dim, fid: r.fid })}
            renderActions={r => (
              <MetalButton size="icon" icon="search" title="جزئیات ردیف‌های سند این بعد" onClick={e => { e.stopPropagation(); setFloatDetail({ dim: r.dim, fid: r.fid }); }} />
            )}
          />
          {floatDetail && (
            <Modal title={`جزئیات بعد شناور ${floatDetail.dim}: ${floatById.get(floatDetail.fid)?.title || ''}`} onClose={() => setFloatDetail(null)} wide>
              <DataList
                rows={floatDetailRows}
                columns={floatDetailCols}
                rowKey={r => r.key}
                selectable={false}
                storageKey="reports-float-detail"
                emptyText="ردیفی ثبت نشده است"
                onRowClick={r => openSanad(r.sanadId, r.no)}
                renderActions={r => (
                  <MetalButton size="icon" icon="search" title={`باز کردن سند شماره ${r.no}`} onClick={e => { e.stopPropagation(); openSanad(r.sanadId, r.no); }} />
                )}
              />
              <div className="hint-box">
                جستجو در همه اطلاعات ثبت‌شده این بعد کار می‌کند: کد و عنوان، حساب، شرح ردیف، تاریخ، شماره سند و عطف (بند ۱۵). کلیک هر ردیف = باز شدن پنجره خود سند (بند ۳).
              </div>
            </Modal>
          )}
        </Panel>
      )}
    </div>
  );
}
