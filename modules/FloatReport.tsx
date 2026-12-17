'use client';

/* تراز تفصیلی دوگانه — صفحه مستقل (بند ۱۱ اصلاحات جدید)
 * تحلیل گردش و مانده به تفکیک دو بعد شناور (حسابداری ۸ سطحی) + جزئیات هر بعد با دریل به سند.
 * سرچ همه ستون‌ها طبق قانون لیست‌ها (بند ۱۵ پلن ۰۱).
 */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { cmpSanadBook, Sanad, FloatAccount } from '@/lib/rules';
import { downloadCsv } from '@/lib/export';
import { saveTablePdf } from '@/lib/pdf';
import { faNum } from '@/lib/format';
import { cmpDate, todayJ } from '@/lib/jalali';
import { MetalButton, Panel, Modal, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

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

export default function FloatReport() {
  const { data, openModule, showToast } = useStore();
  const [rng, setRng] = useState<Range>({ fromDate: '', toDate: '', fromNo: '', toNo: '', onlyFinal: false });
  const setF = (fn: (v: Range) => Range) => setRng(v => fn(v));
  const [detail, setDetail] = useState<{ dim: 1 | 2; fid: string } | null>(null);

  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);
  const floatById = useMemo(() => new Map(data.floats.map((f: FloatAccount) => [f.id, f])), [data.floats]);
  const fgroupById = useMemo(() => new Map(data.floatGroups.map(g => [g.id, g])), [data.floatGroups]);

  const rangedSanads = useMemo(() => data.sanads.filter(s => passRange(s, rng)), [data.sanads, rng]);
  const sortedSanads = useMemo(() => [...rangedSanads].sort(cmpSanadBook), [rangedSanads]);

  /* خلاصه ابعاد شناور */
  const rows = useMemo(() => {
    const agg = new Map<string, { dim: 1 | 2; fid: string; bed: number; bes: number; n: number }>();
    for (const s of rangedSanads) {
      for (const r of s.rows) {
        for (const pair of [[1, r.float1Id], [2, r.float2Id]] as const) {
          if (!pair[1]) continue;
          const k = pair[0] + ':' + pair[1];
          const cur = agg.get(k) || { dim: pair[0] as 1 | 2, fid: pair[1], bed: 0, bes: 0, n: 0 };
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

  /* جزئیات یک بعد شناور — ردیف‌های سند با حساب و شرح */
  const detailRows = useMemo(() => {
    if (!detail) return [];
    const out: { key: string; sanadId: string; no: number; aatf: number; date: string; accCode: string; accTitle: string; desc: string; bed: number; bes: number; otherDim: string; status: string }[] = [];
    for (const s of sortedSanads) {
      for (const r of s.rows) {
        const fid = detail.dim === 1 ? r.float1Id : r.float2Id;
        if (fid !== detail.fid) continue;
        const a = accById.get(r.accountId);
        const otherId = detail.dim === 1 ? r.float2Id : r.float1Id;
        out.push({ key: r.id, sanadId: s.id, no: s.no, aatf: s.aatf, date: s.date, accCode: a?.code || '؟', accTitle: a?.title || '؟', desc: r.desc || s.desc, bed: r.bed, bes: r.bes, otherDim: otherId ? (floatById.get(otherId)?.title || '؟') : '—', status: s.status });
      }
    }
    return out;
  }, [detail, sortedSanads, accById, floatById]);

  const openSanad = (sanadId: string, no: number) => openModule('sanad', `سند شماره ${no}`, { viewSanadId: sanadId });

  const COLS: DataCol<(typeof rows)[number]>[] = [
    { key: 'dim', label: 'بعد', width: 60, render: r => <Badge kind={r.dim === 1 ? 'info' : 'warn'}>بعد {faNum(r.dim)}</Badge>, val: r => r.dim },
    { key: 'fcode', label: 'کد', kind: 'text', width: 70 },
    { key: 'ftitle', label: 'عنوان تفصیلی دوگانه' },
    { key: 'fgroup', label: 'گروه', width: 150 },
    { key: 'n', label: 'تعداد ردیف سند', kind: 'num', width: 110 },
    { key: 'bed', label: 'گردش بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'گردش بستانکار', kind: 'money', total: true },
    { key: 'balBed', label: 'مانده بدهکار', kind: 'money', total: true },
    { key: 'balBes', label: 'مانده بستانکار', kind: 'money', total: true },
  ];

  const DETAIL_COLS: DataCol<(typeof detailRows)[number]>[] = [
    { key: 'date', label: 'تاریخ', kind: 'text', width: 92 },
    { key: 'no', label: 'سند', kind: 'num', width: 58 },
    { key: 'aatf', label: 'عطف', kind: 'num', width: 58 },
    { key: 'status', label: 'وضعیت', width: 90, render: r => <Badge kind={r.status === 'draft' ? 'warn' : r.status === 'final' ? 'info' : 'dim'}>{r.status === 'draft' ? 'پیش‌نویس' : r.status === 'final' ? 'قطعی' : 'قفل'}</Badge>, val: r => r.status },
    { key: 'accCode', label: 'کد حساب', kind: 'text', width: 92 },
    { key: 'accTitle', label: 'حساب', width: 150 },
    { key: 'desc', label: 'شرح' },
    { key: 'bed', label: 'بدهکار', kind: 'money', total: true },
    { key: 'bes', label: 'بستانکار', kind: 'money', total: true },
    { key: 'otherDim', label: 'بعد شناور دیگر', width: 130 },
  ];

  const todayFa = `${todayJ().jy}/${String(todayJ().jm).padStart(2, '0')}/${String(todayJ().jd).padStart(2, '0')}`;
  const expExcel = () => {
    downloadCsv(`تراز-تفصیلی-دوگانه-${todayFa}`, ['بعد', 'کد', 'عنوان', 'گروه', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'],
      rows.map(r => [r.dim, r.fcode, r.ftitle, r.fgroup, r.bed, r.bes, r.balBed, r.balBes]));
    showToast('فایل Excel (CSV) دانلود شد');
  };
  const expPdf = async () => {
    try {
      await saveTablePdf({
        title: 'تراز تفصیلی دوگانه',
        subtitle: `بازه: ${rng.fromDate || 'ابتدا'} تا ${rng.toDate || 'امروز'} — تاریخ گزارش: ${todayFa} — واحد: ریال`,
        headers: ['بعد', 'کد', 'عنوان', 'گروه', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'],
        rows: rows.map(r => [r.dim === 1 ? 'بعد ۱' : 'بعد ۲', r.fcode, r.ftitle, r.fgroup, r.bed, r.bes, r.balBed, r.balBes]),
        filename: 'تراز-تفصیلی-دوگانه',
      });
      showToast('PDF ذخیره شد یا پنجره چاپ باز شد');
    } catch (err: any) { showToast(String(err?.message || 'چاپ PDF ناموفق بود')); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="layers" title="تراز تفصیلی دوگانه — گزارش مستقل (بند ۱۱)"
        actions={
          <div className="toolbar">
            <MetalButton size="sm" icon="download" variant="green" onClick={expExcel}>خروجی Excel</MetalButton>
            <MetalButton size="sm" icon="print" onClick={expPdf}>چاپ PDF</MetalButton>
          </div>
        }
      >
        <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <input className="input" style={{ width: 110 }} placeholder="از تاریخ — ۱۴۰۵/۰۱/۰۱" value={rng.fromDate} onChange={e => setF(v => ({ ...v, fromDate: e.target.value }))} />
          <input className="input" style={{ width: 110 }} placeholder="تا تاریخ — ۱۴۰۵/۱۲/۲۹" value={rng.toDate} onChange={e => setF(v => ({ ...v, toDate: e.target.value }))} />
          <input className="input" style={{ width: 90 }} placeholder="از سند #" value={rng.fromNo} onChange={e => setF(v => ({ ...v, fromNo: e.target.value.replace(/[^\d]/g, '') }))} />
          <input className="input" style={{ width: 90 }} placeholder="تا سند #" value={rng.toNo} onChange={e => setF(v => ({ ...v, toNo: e.target.value.replace(/[^\d]/g, '') }))} />
          <MetalButton size="sm" variant={rng.onlyFinal ? 'green' : 'silver'} onClick={() => setF(v => ({ ...v, onlyFinal: !v.onlyFinal }))}>
            {rng.onlyFinal ? 'فقط اسناد قطعی ✓' : 'همه اسناد'}
          </MetalButton>
        </div>

        <div className="toolbar muted">
          <span>گروه‌ها: {faNum(data.floatGroups.length)} — ابعاد: {faNum(data.floats.length)}</span>
          <span className="spacer" />
          <span>جستجوی پنل در کد، عنوان، گروه و همه اطلاعات ابعاد می‌گردد (قانون لیست‌ها)</span>
        </div>

        <DataList
          rows={rows}
          columns={COLS}
          rowKey={r => r.key}
          selectable={false}
          storageKey="float-standalone"
          emptyText="هنوز تفصیلی دوگانه‌ای در ردیف اسناد استفاده نشده است"
          onRowClick={r => setDetail({ dim: r.dim, fid: r.fid })}
          renderActions={r => (
            <MetalButton size="icon" icon="search" title="جزئیات ردیف‌های سند این بعد" onClick={e => { e.stopPropagation(); setDetail({ dim: r.dim, fid: r.fid }); }} />
          )}
        />

        {detail && (
          <Modal title={`جزئیات بعد شناور ${detail.dim === 1 ? '۱' : '۲'}: ${floatById.get(detail.fid)?.title || ''}`} onClose={() => setDetail(null)} wide>
            <DataList
              rows={detailRows}
              columns={DETAIL_COLS}
              rowKey={r => r.key}
              selectable={false}
              storageKey="float-standalone-detail"
              emptyText="ردیفی ثبت نشده است"
              onRowClick={r => openSanad(r.sanadId, r.no)}
              renderActions={r => (
                <MetalButton size="icon" icon="search" title={`باز کردن سند شماره ${r.no}`} onClick={e => { e.stopPropagation(); openSanad(r.sanadId, r.no); }} />
              )}
            />
            <div className="hint-box">
              جستجو در همه اطلاعات این بعد: کد و عنوان، حساب، شرح ردیف، تاریخ، شماره سند و عطف. کلیک هر ردیف = باز شدن پنجره خود سند (بند ۳).
            </div>
          </Modal>
        )}

        <div className="hint-box">
          این صفحه مستقل از «گردش حساب» است (بند ۱۱ اصلاحات جدید — دو گزارش دو صفحه با دو UI متمایز).
        </div>
      </Panel>
    </div>
  );
}
