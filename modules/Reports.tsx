'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { trialBalance, cmpSanadBook } from '@/lib/rules';
import { downloadCsv, printTablePdf } from '@/lib/export';
import { faNum } from '@/lib/format';
import { parseJ, fmtJDate, cmpDate, todayJ } from '@/lib/jalali';
import { MetalButton, Panel, Select, Badge } from '@/components/ui';
import Icon from '@/components/Icon';

const TABS = [
  { id: 'trial', label: 'تراز آزمایشی', icon: 'scale' },
  { id: 'journal', label: 'دفتر روزنامه', icon: 'journal' },
  { id: 'ledger', label: 'گردش حساب', icon: 'tree' },
  { id: 'float', label: 'تراز تفصیلی دوگانه', icon: 'layers' },
];

export default function Reports({ params }: { params?: any }) {
  const { data, showToast } = useStore();
  const [tab, setTab] = useState(params?.tab || 'trial');
  const [level, setLevel] = useState<'3' | '4' | '5'>('4');
  const [onlyFinal, setOnlyFinal] = useState(false);
  const [ledgerAcc, setLedgerAcc] = useState('');

  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);
  const floatById = useMemo(() => new Map(data.floats.map(f => [f.id, f])), [data.floats]);

  /* تراز تفصیلی دوگانه — تحلیل گردش به تفکیک دو بعد شناور (سطوح ۶ تا ۸ — تفصیلی دوگانه) */
  const floatRows = useMemo(() => {
    const agg = new Map<string, { label: string; bed: number; bes: number }>();
    const add = (key: string, label: string, bed: number, bes: number) => {
      const cur = agg.get(key) || { label, bed: 0, bes: 0 };
      cur.bed += bed; cur.bes += bes;
      agg.set(key, cur);
    };
    for (const s of data.sanads) {
      if (onlyFinal && s.status === 'draft') continue;
      for (const r of s.rows) {
        if (r.float1Id) add('1:' + r.float1Id, floatById.get(r.float1Id)?.title || '؟', r.bed, r.bes);
        if (r.float2Id) add('2:' + r.float2Id, floatById.get(r.float2Id)?.title || '؟', r.bed, r.bes);
      }
    }
    return [...agg.values()].sort((a, b) => b.bed - a.bed);
  }, [data.sanads, onlyFinal, floatById]);

  const sortedSanads = useMemo(() => [...data.sanads].sort(cmpSanadBook), [data.sanads]); // کلید مرتب‌سازی کتاب: (تاریخ ثبت، عطف) — بند ۶

  const tb = useMemo(() => trialBalance(data.sanads, data.accounts, parseInt(level) as any, onlyFinal), [data.sanads, data.accounts, level, onlyFinal]);
  const tbTotals = tb.reduce((s, r) => ({ bed: s.bed + r.bed, bes: s.bes + r.bes, balBed: s.balBed + r.balBed, balBes: s.balBes + r.balBes }), { bed: 0, bes: 0, balBed: 0, balBes: 0 });

  const ledgerRows = useMemo(() => {
    if (!ledgerAcc) return [];
    const rows: { date: string; no: number; desc: string; bed: number; bes: number; bal: number }[] = [];
    let bal = 0;
    for (const s of sortedSanads) {
      for (const r of s.rows) {
        if (r.accountId !== ledgerAcc) continue;
        bal += r.bed - r.bes;
        rows.push({ date: s.date, no: s.no, desc: r.desc || s.desc, bed: r.bed, bes: r.bes, bal });
      }
    }
    return rows;
  }, [ledgerAcc, sortedSanads]);

  /* ---------- خروجی Excel/PDF هر تب ---------- */
  const todayFa = `${todayJ().jy}/${String(todayJ().jm).padStart(2, '0')}/${String(todayJ().jd).padStart(2, '0')}`;

  const trialRowsX = () => tb.map(r => [r.code, r.title, r.bed, r.bes, r.balBed, r.balBes]);
  const journalRowsX = () => sortedSanads.flatMap(s2 => s2.rows.map(r => {
    const a = accById.get(r.accountId);
    return [s2.date, s2.no, a ? `${a.code} — ${a.title}` : '؟', r.desc, r.bed || '', r.bes || ''];
  }));
  const ledgerRowsX = () => ledgerRows.map(r => [r.date, r.no, r.desc, r.bed, r.bes, r.bal]);
  const floatRowsX = () => floatRows.map(r => [r.label, r.bed, r.bes, r.bed - r.bes]);

  const expExcel = () => {
    if (tab === 'trial') downloadCsv(`تراز-آزمایشی-${todayFa}`, ['کد', 'عنوان حساب', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'], trialRowsX());
    else if (tab === 'journal') downloadCsv(`دفتر-روزنامه-${todayFa}`, ['تاریخ', 'سند', 'حساب', 'شرح', 'بدهکار', 'بستانکار'], journalRowsX());
    else if (tab === 'ledger') downloadCsv(`گردش-حساب-${todayFa}`, ['تاریخ', 'سند', 'شرح', 'بدهکار', 'بستانکار', 'مانده'], ledgerRowsX());
    else downloadCsv(`تراز-تفصیلی-دوگانه-${todayFa}`, ['بعد شناور', 'گردش بدهکار', 'گردش بستانکار', 'مانده'], floatRowsX());
    showToast('فایل Excel (CSV) دانلود شد');
  };
  const expPdf = () => {
    if (tab === 'trial') printTablePdf('تراز آزمایشی', `تاریخ گزارش: ${todayFa} — واحد: ریال`, ['کد', 'عنوان حساب', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'], trialRowsX(), [{ label: 'جمع کل', value: faNum(tbTotals.bed) }]);
    else if (tab === 'journal') printTablePdf('دفتر روزنامه', `تاریخ گزارش: ${todayFa} — واحد: ریال`, ['تاریخ', 'سند', 'حساب', 'شرح', 'بدهکار', 'بستانکار'], journalRowsX());
    else if (tab === 'ledger') printTablePdf('گردش حساب', `تاریخ گزارش: ${todayFa} — واحد: ریال`, ['تاریخ', 'سند', 'شرح', 'بدهکار', 'بستانکار', 'مانده'], ledgerRowsX());
    else printTablePdf('تراز تفصیلی دوگانه', `تاریخ گزارش: ${todayFa} — واحد: ریال`, ['بعد شناور', 'گردش بدهکار', 'گردش بستانکار', 'مانده'], floatRowsX());
  };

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
        <Panel icon="scale" title="تراز آزمایشی"
          actions={
            <div className="toolbar">
              <Select value={level} onChange={v => setLevel(v as any)} options={[
                { value: '3', label: 'سطح کل' }, { value: '4', label: 'سطح معین' }, { value: '5', label: 'سطح تفصیلی' }]} />
              <MetalButton size="sm" variant={onlyFinal ? 'green' : 'silver'} onClick={() => setOnlyFinal(v => !v)}>{onlyFinal ? 'فقط اسناد قطعی' : 'همه اسناد'}</MetalButton>
            </div>
          }
        >
          <div className="scroll-y" style={{ maxHeight: '55vh' }}>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 90 }}>کد</th><th>عنوان حساب</th>
                  <th style={{ width: 130, textAlign: 'left' }}>گردش بدهکار</th>
                  <th style={{ width: 130, textAlign: 'left' }}>گردش بستانکار</th>
                  <th style={{ width: 130, textAlign: 'left' }}>مانده بدهکار</th>
                  <th style={{ width: 130, textAlign: 'left' }}>مانده بستانکار</th>
                </tr>
              </thead>
              <tbody>
                {tb.map(r => (
                  <tr key={r.accountId}>
                    <td className="mono">{r.code}</td>
                    <td>{r.title}</td>
                    <td className="num">{r.bed ? faNum(r.bed) : '—'}</td>
                    <td className="num">{r.bes ? faNum(r.bes) : '—'}</td>
                    <td className="num">{r.balBed ? faNum(r.balBed) : '—'}</td>
                    <td className="num">{r.balBes ? faNum(r.balBes) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>جمع کل</td>
                  <td className="num">{faNum(tbTotals.bed)}</td>
                  <td className="num">{faNum(tbTotals.bes)}</td>
                  <td className="num">{faNum(tbTotals.balBed)}</td>
                  <td className="num">{faNum(tbTotals.balBes)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className={tbTotals.bed === tbTotals.bes ? 'diff-ok' : 'diff-bad'}>
            {tbTotals.bed === tbTotals.bes ? 'سندبخشی: تراز است — جمع بدهکار و بستانکار برابر است' : `عدم تراز: اختلاف ${faNum(tbTotals.bed - tbTotals.bes)} ریال`}
          </div>
        </Panel>
      )}

      {tab === 'journal' && (
        <Panel icon="journal" title="دفتر روزنامه">
          <div className="scroll-y" style={{ maxHeight: '58vh' }}>
            <table className="table">
              <thead><tr><th style={{ width: 100 }}>تاریخ</th><th style={{ width: 60 }}>سند</th><th>حساب</th><th>شرح</th><th style={{ width: 130, textAlign: 'left' }}>بدهکار</th><th style={{ width: 130, textAlign: 'left' }}>بستانکار</th></tr></thead>
              <tbody>
                {sortedSanads.flatMap(s => s.rows.map((r, i) => {
                  const a = accById.get(r.accountId);
                  return (
                    <tr key={s.id + r.id}>
                      <td className="mono">{i === 0 ? s.date : ''}</td>
                      <td className="mono">{i === 0 ? s.no : ''}</td>
                      <td>{a ? `${a.code} — ${a.title}` : '؟'}</td>
                      <td>{r.desc}</td>
                      <td className="num">{r.bed ? faNum(r.bed) : ''}</td>
                      <td className="num">{r.bes ? faNum(r.bes) : ''}</td>
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === 'ledger' && (
        <Panel icon="tree" title="گردش حساب">
          <div className="toolbar">
            <div style={{ flex: 1 }}>
              <Select value={ledgerAcc} onChange={setLedgerAcc}
                options={data.accounts.filter(a => a.isLeaf).map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
            </div>
          </div>
          {ledgerAcc && (
            <div className="scroll-y" style={{ maxHeight: '50vh' }}>
              <table className="table">
                <thead><tr><th style={{ width: 100 }}>تاریخ</th><th style={{ width: 60 }}>سند</th><th>شرح</th><th style={{ width: 130, textAlign: 'left' }}>بدهکار</th><th style={{ width: 130, textAlign: 'left' }}>بستانکار</th><th style={{ width: 130, textAlign: 'left' }}>مانده</th></tr></thead>
                <tbody>
                  {ledgerRows.map((r, i) => (
                    <tr key={i}>
                      <td className="mono">{r.date}</td>
                      <td className="mono">{r.no}</td>
                      <td>{r.desc}</td>
                      <td className="num">{r.bed ? faNum(r.bed) : ''}</td>
                      <td className="num">{r.bes ? faNum(r.bes) : ''}</td>
                      <td className="num">{faNum(r.bal)}</td>
                    </tr>
                  ))}
                  {!ledgerRows.length && <tr><td colSpan={6} className="muted">گردشی ثبت نشده است</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === 'float' && (
        <Panel icon="layers" title="تراز تفصیلی دوگانه — تحلیل به تفکیک ابعاد شناور (حسابداری ۸ سطحی)">
          <div className="toolbar">
            <MetalButton size="sm" variant={onlyFinal ? 'green' : 'silver'} onClick={() => setOnlyFinal(v => !v)}>{onlyFinal ? 'فقط اسناد قطعی' : 'همه اسناد'}</MetalButton>
            <span className="muted">گروه‌ها: {faNum(data.floatGroups.length)} — ابعاد: {faNum(data.floats.length)}</span>
          </div>
          {!data.floats.length ? (
            <div className="hint-box">هنوز تفصیلی دوگانه‌ای در ردیف اسناد استفاده نشده است. در تنظیمات «حسابداری ۸ سطحی» را روشن کنید و در سند دستی، دو بعد شناور ردیف‌ها را پر کنید.</div>
          ) : (
            <div className="scroll-y" style={{ maxHeight: '52vh' }}>
              <table className="table">
                <thead>
                  <tr><th>بعد شناور</th><th style={{ width: 140, textAlign: 'left' }}>گردش بدهکار</th><th style={{ width: 140, textAlign: 'left' }}>گردش بستانکار</th><th style={{ width: 140, textAlign: 'left' }}>مانده</th></tr>
                </thead>
                <tbody>
                  {floatRows.map((r, i) => {
                    const bal = r.bed - r.bes;
                    return (
                      <tr key={i}>
                        <td>{r.label}</td>
                        <td className="num">{faNum(r.bed)}</td>
                        <td className="num">{faNum(r.bes)}</td>
                        <td className={`num ${bal >= 0 ? 'diff-ok' : 'diff-bad'}`}>{faNum(bal)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
