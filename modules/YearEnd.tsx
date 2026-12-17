'use client';

/* بستن سال مالی و سند افتتاحیه — عملیات close.financialYear مدل مرجع (docs/15 §4):
   ۱) گزارش سود و زیان دوره (درآمدها − هزینه‌ها از اسناد قطعی)
   ۲) سند بستن حساب‌های موقت → سود و زیان انباشته (3102)
   ۳) سند افتتاحیه سال مالی جدید از مانده حساب‌های ترازنامه
   داده‌های سال قبل با «خروجی JSON» تنظیمات آرشیو می‌شود */

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import { sanadRowsCloseYear, sanadRowsOpening, hasPerm } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayJ, monthLength, fmtJ } from '@/lib/jalali';
import { MetalButton, Panel, Field, DateInput } from '@/components/ui';
import { downloadCsv } from '@/lib/export';

export default function YearEnd() {
  const { data, setData, showToast, settings } = useStore();
  const me = currentPerms({ settings, data });
  const t = todayJ();

  const [closeDate, setCloseDate] = useState(fmtJ(t.jy, 12, monthLength(t.jy, 12)));
  const [newDate, setNewDate] = useState(fmtJ(t.jy + 1, 1, 1));

  /* سود و زیان از اسناد قطعی/قفل */
  const pld = useMemo(() => {
    const byId = new Map(data.accounts.map(a => [a.id, a]));
    let inc = 0, exp = 0;
    for (const s of data.sanads) {
      if (s.status !== 'final' && s.status !== 'locked') continue;
      for (const r of s.rows) {
        const a = byId.get(r.accountId);
        if (!a) continue;
        if (a.group === 'income') inc += r.bes - r.bed;
        if (a.group === 'expense') exp += r.bed - r.bes;
      }
    }
    return { inc: Math.max(0, inc), exp: Math.max(0, exp), profit: inc - exp };
  }, [data]);

  const acc3102 = useMemo(() => data.accounts.find(a => a.code.startsWith('3102') && a.isLeaf)?.id || '', [data.accounts]);
  const openingRows = useMemo(() => sanadRowsOpening(data.sanads, data.accounts), [data.sanads, data.accounts]);

  const postClose = () => {
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    if (!acc3102) { showToast('حساب سود و زیان انباشته (3102) در کدینگ یافت نشد', 'bad'); return; }
    /* موج ۴ (رفع T-R26-03): بستن فقط تا تاریخ بستن انتخابی — درآمد/هزینه بعد از مرز به سال بعد می‌رود */
    const rows = sanadRowsCloseYear(data.sanads, data.accounts, acc3102, closeDate);
    if (!rows.length) { showToast('حساب‌های موقتی گردشی ندارند — سند بستن لازم نیست', 'info'); return; }
    /* موج ۱ (رفع بسیار مهم T-R26-02 — DEC-04): سند بستن «قفل‌شده» ثبت می‌شود (هم‌راستا با متن راهنما) —
       sanadRowsOpening فقط از اسناد final/locked مانده می‌گیرد؛ اگر بستن پیش‌نویس بماند، افتتاحیه ناتوازن می‌شد */
    const auto = addSanadAuto(data, rows, closeDate, 'بستن حساب‌های موقت سال مالی — انتقال به سود و زیان انباشته', 'بستن سال مالی',
      { locked: true, createdBy: me.userId || undefined });
    setData({ sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad } });
    showToast(`سند بستن سال مالی شماره ${auto.sanad.no} ثبت شد${pld.profit >= 0 ? ` — سود دوره: ${faNum(pld.profit)}` : ` — زیان دوره: ${faNum(-pld.profit)}`}`, pld.profit >= 0 ? 'ok' : 'bad');
  };

  const postOpening = () => {
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    /* موج ۱ (رفع T-R26-02 — DEC-04): اگر سند بستن پیش‌نویس باشد، مانده‌ها سود را ندارند و افتتاحیه
       ناتوازن می‌ماند — ثبت افتتاحیه با پیش‌نویس بستن منع می‌شود + assert تراز در addSanadAuto */
    const pendingClose = data.sanads.find(s => s.auto && s.ref === 'بستن سال مالی' && s.status === 'draft');
    if (pendingClose) {
      showToast('ابتدا سند بستن سال را قطعی/مرتب کنید — افتتاحیه فقط از اسناد قطعی/قفل محاسبه می‌شود', 'bad');
      return;
    }
    const rows = sanadRowsOpening(data.sanads, data.accounts);
    if (!rows.length) { showToast('مانده‌ای برای افتتاحیه وجود ندارد', 'info'); return; }
    const auto = addSanadAuto(data, rows, newDate, `سند افتتاحیه سال مالی ${t.jy + 1} — مانده حساب‌های ترازنامه`, 'افتتاحیه سال جدید',
      { locked: false, createdBy: me.userId || undefined });
    setData({ sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad } });
    showToast(`سند افتتاحیه شماره ${auto.sanad.no} ثبت شد — مانده‌های ترازنامه منتقل شد`);
  };

  const exportPL = () => {
    downloadCsv(`سود-و-زیان-${t.jy}`, ['مؤلفه', 'مبلغ (ریال)'], [
      ['جمع درآمدها', pld.inc], ['جمع هزینه‌ها', pld.exp], ['سود (زیان) خالص', pld.profit],
    ]);
    showToast('گزارش سود و زیان دانلود شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="scale" title="سود و زیان دوره مالی (از اسناد قطعی)">
        <table className="table glass" style={{ borderRadius: 12, maxWidth: 520 }}>
          <tbody>
            <tr><td>جمع درآمدها</td><td className="num diff-ok">{faNum(pld.inc)}</td></tr>
            <tr><td>جمع هزینه‌ها</td><td className="num diff-bad">{faNum(pld.exp)}</td></tr>
            <tr>
              <td><b>{pld.profit >= 0 ? 'سود خالص دوره' : 'زیان خالص دوره'}</b></td>
              <td className={`num ${pld.profit >= 0 ? 'diff-ok' : 'diff-bad'}`}>{faNum(Math.abs(pld.profit))}</td>
            </tr>
          </tbody>
        </table>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <MetalButton size="sm" icon="download" variant="green" onClick={exportPL}>خروجی Excel</MetalButton>
        </div>
      </Panel>

      <Panel icon="lock" title="بستن سال مالی">
        <div className="form-row">
          <Field label="تاریخ بستن (پایانه سال مالی)"><DateInput value={closeDate} onChange={setCloseDate} /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton icon="lock" variant="gold" onClick={postClose}>ثبت سند بستن حساب‌های موقت</MetalButton>
          </div>
        </div>
        <div className="hint-box">
          سند بستن: همه حساب‌های درآمد (بدهکار) و هزینه (بستانکار) در برابر حساب «سود و زیان انباشته (3102)» بسته می‌شوند؛
          سود → بستانکار 3102، زیان → بدهکار 3102. سند به‌صورت خودکار «قفل‌شده» ثبت می‌شود. قبل از بستن، از داده‌ها با «خروجی JSON» پشتیبان بگیرید.
        </div>
      </Panel>

      <Panel icon="docplus" title="سند افتتاحیه سال مالی جدید">
        <div className="form-row">
          <Field label="تاریخ سال جدید (اول فروردین)"><DateInput value={newDate} onChange={setNewDate} /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton icon="docplus" onClick={postOpening}>ثبت سند افتتاحیه از مانده‌ها</MetalButton>
          </div>
        </div>
        <table className="table" style={{ marginTop: 10 }}>
          <thead><tr><th>حساب</th><th style={{ width: 150, textAlign: 'left' }}>مانده بدهکار</th><th style={{ width: 150, textAlign: 'left' }}>مانده بستانکار</th></tr></thead>
          <tbody>
            {openingRows.map((r, i) => {
              const a = data.accounts.find(x => x.id === r.accountId);
              return <tr key={i}><td>{a?.code} — {a?.title}</td><td className="num">{r.bed ? faNum(r.bed) : '—'}</td><td className="num">{r.bes ? faNum(r.bes) : '—'}</td></tr>;
            })}
            {!openingRows.length && <tr><td colSpan={3} className="muted">مانده‌ای برای انتقال وجود ندارد</td></tr>}
          </tbody>
        </table>
        <div className="hint-box">
          گردش کار پیشنهادی: ۱) بستن حساب‌های موقت ۲) خروجی JSON از داده‌های سال (آرشیو) ۳) ثبت سند افتتاحیه سال جدید ۴) پاک‌سازی اسناد سال قبل از تنظیمات در صورت نیاز.
          سود/زیان پس از بستن، داخل «سود و زیان انباشته» به ترازنامه منتقل می‌شود و مانده‌های دارایی/بدهی/سرمایه به سال جدید می‌آیند.
        </div>
      </Panel>
    </div>
  );
}
