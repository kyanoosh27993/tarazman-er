'use client';

/* گردش حساب — صفحه مستقل (بند ۱۱ اصلاحات جدید)
 * پیش‌تر این گزارش «تب» پنجره گزارش‌ها بود و تراز تفصیلی دوگانه هم همان پنجره را باز می‌کرد؛
 * طبق بند ۱۱ هر دو اکنون صفحات کاملاً مستقل با UI متمایز هستند.
 * کلیک هر ردیف گردش → باز شدن پنجره خود سند (بند ۳ پلن ۰۱).
 */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { cmpSanadBook, Sanad, FiscalYear } from '@/lib/rules';
import { downloadCsv } from '@/lib/export';
import { saveTablePdf } from '@/lib/pdf';
import { faNum } from '@/lib/format';
import { cmpDate, todayJ } from '@/lib/jalali';
import { MetalButton, Panel, Badge, Select } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import SearchableSelect from '@/components/SearchableSelect';

type Range = { fromDate: string; toDate: string; fromNo: string; toNo: string; onlyFinal: boolean };

/* مأموریت v8.2.0 — محدودیت سال مالی گردش حساب (کنترل در لایه فیلتر) */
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

export default function Ledger({ params }: { params?: any }) {
  const { data, openModule, showToast } = useStore();
  const [accId, setAccId] = useState(params?.accId || '');
  const [rng, setRng] = useState<Range>({ fromDate: '', toDate: '', fromNo: '', toNo: '', onlyFinal: false });
  const setF = (fn: (v: Range) => Range) => setRng(v => fn(v));

  /* مأموریت v8.2.0 — سال مالی گردش: پیش‌فرض سال مالی فعال */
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
  const sortedSanads = useMemo(() => [...rangedSanads].sort(cmpSanadBook), [rangedSanads]);

  /* گردش حساب یک حساب: ردیف‌های کتاب با مانده پس از هر ردیف */
  const rows = useMemo(() => {
    if (!accId) return [];
    const out: { key: string; sanadId: string; no: number; aatf: number; date: string; desc: string; bed: number; bes: number; bal: number; status: string }[] = [];
    let bal = 0;
    for (const s of sortedSanads) {
      for (const r of s.rows) {
        if (r.accountId !== accId) continue;
        bal += r.bed - r.bes;
        out.push({ key: r.id, sanadId: s.id, no: s.no, aatf: s.aatf, date: s.date, desc: r.desc || s.desc, bed: r.bed, bes: r.bes, bal, status: s.status });
      }
    }
    return out;
  }, [accId, sortedSanads]);

  const totals = rows.reduce((s, r) => ({ bed: s.bed + r.bed, bes: s.bes + r.bes }), { bed: 0, bes: 0 });
  const acc = accId ? accById.get(accId) : null;

  const openSanad = (sanadId: string, no: number) => openModule('sanad', `سند شماره ${no}`, { viewSanadId: sanadId });

  const COLS: DataCol<(typeof rows)[number]>[] = [
    { key: 'date', label: 'تاریخ', kind: 'text', width: 92 },
    { key: 'no', label: 'سند', kind: 'num', width: 58 },
    { key: 'aatf', label: 'عطف', kind: 'num', width: 58 },
    { key: 'status', label: 'وضعیت', width: 90, render: r => <Badge kind={r.status === 'draft' ? 'warn' : r.status === 'final' ? 'info' : 'dim'}>{r.status === 'draft' ? 'پیش‌نویس' : r.status === 'final' ? 'قطعی' : 'قفل'}</Badge>, val: r => r.status },
    { key: 'desc', label: 'شرح' },
    { key: 'bed', label: 'بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'بستانکار', kind: 'money', total: true },
    { key: 'bal', label: 'مانده پس از ردیف', kind: 'money' },
  ];

  const todayFa = `${todayJ().jy}/${String(todayJ().jm).padStart(2, '0')}/${String(todayJ().jd).padStart(2, '0')}`;
  const expExcel = () => {
    downloadCsv(`گردش-حساب-${todayFa}`, ['تاریخ', 'سند', 'عطف', 'شرح', 'بدهکار', 'بستانکار', 'مانده'], rows.map(r => [r.date, r.no, r.aatf, r.desc, r.bed, r.bes, r.bal]));
    showToast('فایل Excel (CSV) دانلود شد');
  };
  const expPdf = async () => {
    try {
      await saveTablePdf({
        title: 'گردش حساب',
        subtitle: `حساب: ${acc ? acc.code + ' — ' + acc.title : '—'} — بازه: ${rng.fromDate || 'ابتدا'} تا ${rng.toDate || 'امروز'} — تاریخ گزارش: ${todayFa} — واحد: ریال`,
        headers: ['تاریخ', 'سند', 'عطف', 'شرح', 'بدهکار', 'بستانکار', 'مانده'],
        rows: rows.map(r => [r.date, r.no, r.aatf, r.desc, r.bed, r.bes, r.bal]),
        foot: [{ label: 'جمع گردش', value: faNum(totals.bed) }],
        filename: 'گردش-حساب',
      });
      showToast('PDF ذخیره شد یا پنجره چاپ باز شد');
    } catch (err: any) { showToast(String(err?.message || 'چاپ PDF ناموفق بود')); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="tree" title="گردش حساب — گزارش مستقل (بند ۱۱)"
        actions={
          <div className="toolbar">
            <MetalButton size="sm" icon="download" variant="green" onClick={expExcel}>خروجی Excel</MetalButton>
            <MetalButton size="sm" icon="print" onClick={expPdf}>چاپ PDF</MetalButton>
          </div>
        }
      >
        <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div style={{ minWidth: 260, flex: 1 }}>
            <SearchableSelect value={accId} onChange={setAccId}
              options={data.accounts.filter(a => a.isLeaf).map(a => ({ value: a.id, label: `${a.code} — ${a.title}`, keywords: [a.code, a.title] }))}
              placeholder="جستجوی حساب تفصیلی (کد یا عنوان)…" />
          </div>
          {fys.length > 0 && (
            <Select value={fyScope} onChange={onFy} placeholder="سال مالی"
              options={fys.map(x => ({ value: x.id, label: `سال مالی: ${x.title}` }))} />
          )}
          <input className="input" style={{ width: 110 }} placeholder="از تاریخ — ۱۴۰۵/۰۱/۰۱" value={rng.fromDate} onChange={e => setF(v => ({ ...v, fromDate: e.target.value }))} />
          <input className="input" style={{ width: 110 }} placeholder="تا تاریخ — ۱۴۰۵/۱۲/۲۹" value={rng.toDate} onChange={e => setF(v => ({ ...v, toDate: e.target.value }))} />
          <input className="input" style={{ width: 90 }} placeholder="از سند #" value={rng.fromNo} onChange={e => setF(v => ({ ...v, fromNo: e.target.value.replace(/[^\d]/g, '') }))} />
          <input className="input" style={{ width: 90 }} placeholder="تا سند #" value={rng.toNo} onChange={e => setF(v => ({ ...v, toNo: e.target.value.replace(/[^\d]/g, '') }))} />
          <MetalButton size="sm" variant={rng.onlyFinal ? 'green' : 'silver'} onClick={() => setF(v => ({ ...v, onlyFinal: !v.onlyFinal }))}>
            {rng.onlyFinal ? 'فقط اسناد قطعی ✓' : 'همه اسناد'}
          </MetalButton>
        </div>

        {acc ? (
          <>
            <DataList
              rows={rows}
              columns={COLS}
              rowKey={r => r.key}
              selectable={false}
              storageKey="ledger-standalone"
              emptyText="در این بازه گردشی برای این حساب ثبت نشده است"
              onRowClick={r => openSanad(r.sanadId, r.no)}
              renderActions={r => (
                <MetalButton size="icon" icon="search" title={`باز کردن سند شماره ${r.no}`} onClick={e => { e.stopPropagation(); openSanad(r.sanadId, r.no); }} />
              )}
            />
            <div className={totals.bed === totals.bes ? 'diff-ok' : ''}>
              جمع گردش: بدهکار <b>{faNum(totals.bed)}</b> / بستانکار <b>{faNum(totals.bes)}</b> — مانده نهایی: <b className={bal15(rows, acc) >= 0 ? 'diff-ok' : 'diff-bad'}>{faNum(bal15(rows, acc))}</b> ریال ({bal15(rows, acc) >= 0 ? 'بدهکار' : 'بستانکار'})
            </div>
            <div className="hint-box">
              این صفحه مستقل از «تراز تفصیلی دوگانه» است (بند ۱۱ اصلاحات جدید — دو گزارش دو صفحه). کلیک هر ردیف، پنجره خود سند را باز می‌کند (بند ۳).
            </div>
          </>
        ) : (
          <div className="hint-box">برای شروع، یک حساب تفصیلی از جستجوی بالا انتخاب کنید — سپس گردش، مانده پس از هر ردیف و جمع گردش نمایش داده می‌شود.</div>
        )}
      </Panel>
    </div>
  );
}

/** مانده نهایی حساب طبق طبیعت حساب (بدهکار/بستانکار) */
function bal15(rows: { bed: number; bes: number }[], acc: { kind: string } | undefined): number {
  const net = rows.reduce((s, r) => s + r.bed - r.bes, 0);
  if (!acc) return net;
  if (acc.kind === 'debtor') return net;
  if (acc.kind === 'creditor') return -net;
  return net;
}
