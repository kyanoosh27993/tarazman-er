'use client';

/* بستن سال مالی v8.1.1 — گردش کار کامل فرمان کارفرما:
   گام ۱) بستن حساب‌های موقت + صدور سند سود و زیان دوره (محدود به بازه همان سال مالی — بدون نشت بین‌سال)
   گام ۲) بستن حساب‌های دائم + صدور سند اختتامیه (طرف حساب: 3103 حساب اختتامیه) — سال بسته می‌شود
   گام ۳) سند افتتاحیه سال مالی جدید فقط «از روی سند اختتامیه سال مالی قبل» صادر می‌شود
          (گارد مرکزی openingGate در lib/fiscalClose.ts — بدون اختتامیه قطعیِ سال قبل، افتتاحیه ممنوع)
   گزارش سود و زیان این ماژول نیز مختص همان سال مالی انتخابی است. */

import React, { useMemo, useState } from 'react';
import { useStore, addSanadAuto, currentPerms } from '@/lib/store';
import {
  sanadRowsCloseYear, sanadRowsOpening, hasPerm,
  validateFiscalYearsForCreate, fiscalDocCounts, FiscalYear, uid,
} from '@/lib/rules';
import {
  sanadRowsClosing, openingGate, findClosingAccId, prevFiscalYearOf,
  profitAndLossOfFy, CLOSING_ACC_CODE,
} from '@/lib/fiscalClose';
import { faNum } from '@/lib/format';
import { todayJ, monthLength, fmtJ } from '@/lib/jalali';
import { MetalButton, Panel, Field, DateInput, TextInput, Badge } from '@/components/ui';
import { downloadCsv } from '@/lib/export';

const STAGE_LABEL: Record<string, string> = {
  none: 'در جریان',
  temporary: 'موقت‌ها بسته شد',
  final: 'اختتامیه صادر شد',
};

export default function YearEnd() {
  const { data, setData, showToast, audit, settings } = useStore();
  const me = currentPerms({ settings, data });
  const t = todayJ();

  /* ممیزی v7.5.0 فاز ۳ (GAP-01) — فرم مدیریت سال مالی */
  const fys = data.fiscalYears || [];
  const [fyTitle, setFyTitle] = useState(`سال مالی ${t.jy}`);
  const [fyStart, setFyStart] = useState(fmtJ(t.jy, 1, 1));
  const [fyEnd, setFyEnd] = useState(fmtJ(t.jy, 12, monthLength(t.jy, 12)));
  const activeFy = fys.find(f => f.id === data.activeFiscalYearId) || null;
  const canFy = me.perms.includes('*.*') || me.perms.some(p => p.startsWith('create.company') || p.startsWith('update.company') || p.startsWith('define.company'));

  /* سال مالی انتخابی برای گردش کار و گزارش سود و زیان — پیش‌فرض: سال فعال یا آخرین سال */
  const [selFyId, setSelFyId] = useState('');
  const selFy = fys.find(f => f.id === selFyId) || activeFy || fys[fys.length - 1] || null;

  const acc3102 = useMemo(() => data.accounts.find(a => a.code.startsWith('3102') && a.isLeaf)?.id || '', [data.accounts]);
  const closingAcc = useMemo(() => findClosingAccId(data.accounts), [data.accounts]);

  /* سود و زیان مختص همان سال مالی — فقط اسناد داخل بازه همان سال (v8.1.1) */
  const pl = useMemo(() => (selFy
    ? profitAndLossOfFy({ sanads: data.sanads, accounts: data.accounts }, selFy)
    : { totalRevenues: 0, totalExpenses: 0, net: 0 }), [selFy, data.sanads, data.accounts]);
  const pld = { inc: pl.totalRevenues, exp: pl.totalExpenses, profit: pl.net };

  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  const patchFy = (id: string, patch: Partial<FiscalYear>, extra?: Record<string, unknown>) => {
    setData({
      fiscalYears: (data.fiscalYears || []).map(f => (f.id === id ? { ...f, ...patch } : f)),
      ...extra,
    } as any);
  };

  /* ---------- گام ۱ — بستن حساب‌های موقت + سند سود و زیان (مختص همان سال) ---------- */
  const postClose = (fy: FiscalYear) => {
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    if (fy.closeStage && fy.closeStage !== 'none') { showToast('حساب‌های موقت این سال قبلاً بسته شده است', 'bad'); return; }
    if (fy.status !== 'open') { showToast('سال مالی باید در وضعیت «باز» باشد تا اسناد بستن در آن ثبت شود', 'bad'); return; }
    if (!acc3102) { showToast('حساب سود و زیان انباشته (3102) در کدینگ یافت نشد', 'bad'); return; }
    /* v8.1.1 — بازه بستن = دقیقاً [fy.start .. fy.end] — درآمد/هزینه سال‌های دیگر بسته نمی‌شود */
    const rows = sanadRowsCloseYear(data.sanads, data.accounts, acc3102, fy.end, fy.start);
    if (rows.length) {
      const auto = addSanadAuto(data, rows, fy.end, `سند سود و زیان و بستن حساب‌های موقت ${fy.title}`, 'بستن حساب‌های موقت',
        { locked: true, createdBy: me.userId || undefined });
      patchFy(fy.id, { closeStage: 'temporary', plSanadId: auto.sanad.id },
        { sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad } });
      audit('create', 'سند بستن موقت', auto.sanad.id, `${fy.title} — سند شماره ${auto.sanad.no} (قفل‌شده)`);
      showToast(`سند سود و زیان شماره ${auto.sanad.no} صادر شد — حساب‌های موقت ${fy.title} بسته شد${pld.profit >= 0 ? ` — سود دوره: ${faNum(pld.profit)}` : ` — زیان دوره: ${faNum(-pld.profit)}`}`, pld.profit >= 0 ? 'ok' : 'bad');
    } else {
      patchFy(fy.id, { closeStage: 'temporary' });
      audit('status', 'سال مالی', fy.id, `بستن حساب‌های موقت ${fy.title} — گردشی وجود نداشت (سند لازم نبود)`);
      showToast('حساب‌های موقتی گردشی ندارند — مرحله بستن موقت‌ها ثبت شد', 'info');
    }
  };

  /* ---------- گام ۲ — بستن حساب‌های دائم + سند اختتامیه ---------- */
  const postClosing = (fy: FiscalYear) => {
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    if (fy.closeStage !== 'temporary') { showToast('ابتدا گام ۱ — بستن حساب‌های موقت — انجام شود', 'bad'); return; }
    if (fy.status !== 'open') { showToast('سال مالی باید در وضعیت «باز» باشد تا سند اختتامیه در آن ثبت شود', 'bad'); return; }
    if (!closingAcc) { showToast(`حساب اختتامیه (${CLOSING_ACC_CODE}) در کدینگ یافت نشد`, 'bad'); return; }
    if (!window.confirm(`سند اختتامیه «${fy.title}» صادر شود؟\nپس از صدور اختتامیه، سال «بسته» می‌شود، ثبت سند در آن مسدود خواهد بود و سند افتتاحیه سال بعد از روی همین سند صادر می‌شود.`)) return;
    const rows = sanadRowsClosing(data.sanads, data.accounts, closingAcc, { from: fy.start, to: fy.end });
    const today = fmtJ(t.jy, t.jm, t.jd);
    const nextActive = data.activeFiscalYearId === fy.id ? '' : data.activeFiscalYearId;
    if (rows.length) {
      const auto = addSanadAuto(data, rows, fy.end, `سند اختتامیه ${fy.title} — بستن حساب‌های دائم`, 'اختتامیه سال مالی',
        { locked: true, createdBy: me.userId || undefined });
      patchFy(fy.id, { closeStage: 'final', closeSanadId: auto.sanad.id, status: 'closed', closedAt: fy.closedAt || today },
        { sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad }, activeFiscalYearId: nextActive });
      audit('create', 'سند اختتامیه', auto.sanad.id, `${fy.title} — سند شماره ${auto.sanad.no} (قفل‌شده) — سال بسته شد`);
      showToast(`سند اختتامیه شماره ${auto.sanad.no} صادر شد — «${fy.title}» بسته شد و مبنای افتتاحیه سال بعد شد`);
    } else {
      patchFy(fy.id, { closeStage: 'final', status: 'closed', closedAt: fy.closedAt || today },
        { activeFiscalYearId: nextActive });
      audit('status', 'سال مالی', fy.id, `اختتامیه ${fy.title} — مانده‌ای برای بستن نبود؛ سال بسته شد`);
      showToast('مانده‌ای برای اختتامیه نبود — سال بدون سند اختتامیه بسته شد', 'info');
    }
  };

  /* ---------- گام ۳ — افتتاحیه سال جدید فقط از روی اختتامیه سال قبل ---------- */
  const [newDate, setNewDate] = useState(fmtJ(t.jy + 1, 1, 1));
  /* هدف افتتاحیه: سال مالی جدید (دارای سال قبلی) — پیش‌فرض: اولین سالِ بدون افتتاحیه */
  const openTargets = useMemo(() => fys.filter(f => !f.openingSanadId), [fys]);
  const [openFyId, setOpenFyId] = useState('');
  const openFy = fys.find(f => f.id === openFyId) || openTargets[0] || fys[0] || null;
  const openDate = openFy ? openFy.start : newDate;
  const gate = useMemo(() => (openFy && fys.length ? openingGate(data, openDate, closingAcc) : null),
    [openFy?.id, openDate, data.sanads, data.fiscalYears, data.accounts, closingAcc]);
  /* پیش‌نمایش سطرها: از روی اختتامیه سال قبل (گردش کار جدید) یا از مانده‌ها (سازگاری اولین سال/بدون سال مالی) */
  const openingRows = useMemo(() => {
    if (!gate || !gate.ok) return [];
    return gate.prevFy ? (gate.openingRows || []) : sanadRowsOpening(data.sanads, data.accounts);
  }, [gate, data.sanads, data.accounts]);
  const isLegacyOpening = !!(gate && gate.ok && !gate.prevFy);

  const postOpening = () => {
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    if (!gate) return;
    if (!gate.ok) { showToast(gate.error!, 'bad'); return; }
    if (!openingRows.length) { showToast('مانده‌ای برای افتتاحیه وجود ندارد', 'info'); return; }
    const refLabel = gate.prevFy && gate.closeSanad
      ? `افتتاحیه از اختتامیه سند ${gate.closeSanad.no}`
      : 'افتتاحیه سال جدید';
    const desc = gate.prevFy && gate.closeSanad
      ? `سند افتتاحیه ${openFy!.title} — از روی سند اختتامیه شماره ${gate.closeSanad.no} (${gate.prevFy.title})`
      : `سند افتتاحیه ${openFy!.title} — مانده حساب‌های ترازنامه`;
    const auto = addSanadAuto(data, openingRows, openDate, desc, refLabel,
      { locked: false, createdBy: me.userId || undefined });
    patchFy(openFy!.id, { openingSanadId: auto.sanad.id },
      { sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad } });
    audit('create', 'سند افتتاحیه', auto.sanad.id,
      `${openFy!.title} — سند شماره ${auto.sanad.no} — مبدأ: ${gate.prevFy ? `اختتامیه ${gate.prevFy.title}` : 'مانده‌ها (اولین سال)'}`);
    showToast(`سند افتتاحیه شماره ${auto.sanad.no} صادر شد${gate.closeSanad ? ` — از روی اختتامیه سند ${gate.closeSanad.no}` : ''}`);
  };

  const exportPL = () => {
    if (!selFy) return;
    downloadCsv(`سود-و-زیان-${selFy.title}`, ['مؤلفه', 'مبلغ (ریال)'], [
      ['سال مالی', selFy.title], ['بازه', `${selFy.start} تا ${selFy.end}`],
      ['جمع درآمدها', pld.inc], ['جمع هزینه‌ها', pld.exp], ['سود (زیان) خالص', pld.profit],
    ]);
    showToast('گزارش سود و زیان دانلود شد');
  };

  /* ---------- GAP-01: عملیات سال مالی ---------- */
  const createFy = () => {
    if (!canFy) { showToast('پرمیشن مدیریت سال مالی را ندارید', 'bad'); return; }
    if (!fyTitle.trim()) { showToast('عنوان سال مالی الزامی است', 'bad'); return; }
    const chk = validateFiscalYearsForCreate(fys, fyStart, fyEnd);
    if (!chk.ok) { showToast(chk.error!, 'bad'); return; }
    const fy: FiscalYear = { id: uid(), title: fyTitle.trim(), start: fyStart, end: fyEnd, status: 'open', closeStage: 'none' };
    setData({ fiscalYears: [...fys, fy] } as any);
    audit('create', 'سال مالی', fy.id, `ایجاد ${fy.title} (${fy.start} تا ${fy.end})`);
    showToast(`سال مالی «${fy.title}» ایجاد شد — برای کنترل اسناد، آن را «فعال» کنید`);
  };
  const activateFy = (fy: FiscalYear) => {
    if (!canFy) { showToast('پرمیشن مدیریت سال مالی را ندارید', 'bad'); return; }
    if (fy.status !== 'open') { showToast('سال بسته‌شده را نمی‌توان فعال کرد', 'bad'); return; }
    setData({ activeFiscalYearId: fy.id } as any);
    audit('status', 'سال مالی', fy.id, `سال مالی فعال: ${fy.title}`);
    showToast(`سال مالی فعال: «${fy.title}» — اسناد فقط در بازهٔ سال‌های مالی باز ثبت می‌شوند`);
  };
  const closeFy = (fy: FiscalYear) => {
    if (!canFy) { showToast('پرمیشن مدیریت سال مالی را ندارید', 'bad'); return; }
    if (fy.status !== 'open') return;
    if (!window.confirm(`سال مالی «${fy.title}» بسته شود؟ سال بسته‌شده قابل ویرایش/حذف نیست و ثبت سند در آن مسدود می‌شود.\n(برای گردش کار حسابداری کامل، از پنل «گردش کار بستن سال» استفاده کنید)`)) return;
    const next = fys.map(f => (f.id === fy.id ? { ...f, status: 'closed' as const, closedAt: fmtJ(t.jy, t.jm, t.jd) } : f));
    setData({ fiscalYears: next, activeFiscalYearId: data.activeFiscalYearId === fy.id ? '' : data.activeFiscalYearId } as any);
    audit('status', 'سال مالی', fy.id, `بستن ${fy.title} — سال بسته غیرقابل تغییر است`);
    showToast(`سال مالی «${fy.title}» بسته شد`);
  };
  const deleteFy = (fy: FiscalYear) => {
    if (!canFy) { showToast('پرمیشن مدیریت سال مالی را ندارید', 'bad'); return; }
    if (fy.status !== 'open') { showToast('سال بسته‌شده حذف نمی‌شود (حفاظت از سال مالی بسته — بند ۴.۱ فرمان)', 'bad'); return; }
    const c = fiscalDocCounts(data, fy);
    if (c.sanads || c.invoices || c.moves) { showToast('سال مالی دارای سند است — حذف فقط برای سال خالی مجاز است', 'bad'); return; }
    if (!window.confirm(`سال مالی خالی «${fy.title}» حذف شود؟`)) return;
    setData({ fiscalYears: fys.filter(f => f.id !== fy.id), activeFiscalYearId: data.activeFiscalYearId === fy.id ? '' : data.activeFiscalYearId } as any);
    audit('delete', 'سال مالی', fy.id, `حذف سال خالی ${fy.title}`);
    showToast('حذف شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="calendar" title="سال‌های مالی (GAP-01 — کنترل دورهٔ ثبت اسناد)">
        <div className="form-row">
          <Field label="عنوان سال مالی"><TextInput value={fyTitle} onChange={e => setFyTitle(e.target.value)} /></Field>
          <Field label="تاریخ شروع (شمسی)"><DateInput value={fyStart} onChange={setFyStart} /></Field>
          <Field label="تاریخ پایان (شمسی)"><DateInput value={fyEnd} onChange={setFyEnd} /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton icon="plus" variant="gold" onClick={createFy}>ایجاد سال مالی</MetalButton>
          </div>
        </div>
        <table className="table" style={{ marginTop: 10 }}>
          <thead><tr><th>عنوان</th><th>بازه</th><th>وضعیت</th><th>گردش کار بستن</th><th>اسناد/فاکتور/گردش</th><th style={{ width: 210 }}>عملیات</th></tr></thead>
          <tbody>
            {fys.map(fy => {
              const c = fiscalDocCounts(data, fy);
              return (
                <tr key={fy.id}>
                  <td><b>{fy.title}</b>{data.activeFiscalYearId === fy.id && <Badge kind="ok">فعال</Badge>}</td>
                  <td className="mono">{faNum(fy.start)} — {faNum(fy.end)}</td>
                  <td>{fy.status === 'open' ? <Badge kind="info">باز</Badge> : <Badge kind="bad">بسته{fy.closedAt ? ` (${faNum(fy.closedAt)})` : ''}</Badge>}</td>
                  <td>
                    <Badge kind={fy.closeStage === 'final' ? 'ok' : fy.closeStage === 'temporary' ? 'info' : 'dim'}>{STAGE_LABEL[fy.closeStage || 'none']}</Badge>
                    {fy.openingSanadId && <Badge kind="ok">افتتاحیه صادر شد</Badge>}
                  </td>
                  <td className="num">{faNum(c.sanads)} / {faNum(c.invoices)} / {faNum(c.moves)}</td>
                  <td>
                    {fy.status === 'open' && (
                      <>
                        {data.activeFiscalYearId !== fy.id && <MetalButton size="sm" icon="check" variant="green" onClick={() => activateFy(fy)}>فعال‌سازی</MetalButton>}
                        <MetalButton size="sm" icon="lock" onClick={() => closeFy(fy)}>بستن</MetalButton>
                        <MetalButton size="sm" icon="trash" variant="danger" onClick={() => deleteFy(fy)}>حذف</MetalButton>
                      </>
                    )}
                    {fy.status === 'closed' && <span className="muted">قفل — غیرقابل تغییر</span>}
                  </td>
                </tr>
              );
            })}
            {!fys.length && <tr><td colSpan={6} className="muted">سال مالی تعریف نشده — تا زمانی که سالی تعریف نشود کنترل دوره اسناد بی‌اثر است (سازگاری داده‌های فعلی)</td></tr>}
          </tbody>
        </table>
        <div className="hint-box">
          پس از ایجاد سال مالی: هیچ سندی خارج از سال‌های مالی «باز» ثبت نمی‌شود (گارد مرکزی ثبت سند — همهٔ مسیرها).
          سال بسته‌شده غیرقابل ویرایش/حذف است؛ حذف فقط برای سال خالی باز مجاز است.
          گردش کار کامل بستن سال در پنل پایین: بستن موقت‌ها → سند سود و زیان → اختتامیه → افتتاحیه سال جدید از روی اختتامیه.
        </div>
      </Panel>

      <Panel icon="scale" title={`سود و زیان دوره مالی (مختص ${selFy ? selFy.title : 'سال انتخابی'} — بدون نشت بین‌سال)`}>
        <div className="form-row">
          <Field label="سال مالی گزارش">
            <select value={selFy?.id || ''} onChange={e => setSelFyId(e.target.value)} className="input">
              {fys.map(f => <option key={f.id} value={f.id}>{f.title} ({f.start} — {f.end})</option>)}
            </select>
          </Field>
        </div>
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
        <div className="hint-box">
          مبنای گزارش: فقط اسناد قطعی/قفل داخل بازهٔ {selFy ? `${faNum(selFy.start)} تا ${faNum(selFy.end)}` : '—'} — اسناد سال‌های دیگر و پیش‌نویس‌ها دیده نمی‌شوند.
        </div>
      </Panel>

      <Panel icon="lock" title="گردش کار بستن سال مالی (سود و زیان → اختتامیه → افتتاحیه)">
        <div className="form-row">
          <Field label="سال مالی هدف">
            <select value={selFy?.id || ''} onChange={e => setSelFyId(e.target.value)} className="input">
              {fys.map(f => <option key={f.id} value={f.id}>{f.title} — {STAGE_LABEL[f.closeStage || 'none']}</option>)}
            </select>
          </Field>
        </div>
        {selFy && (
          <table className="table" style={{ marginTop: 10 }}>
            <thead><tr><th>گام</th><th>شرح</th><th>سند صادرشده</th><th style={{ width: 240 }}>عملیات</th></tr></thead>
            <tbody>
              <tr>
                <td><b>۱</b></td>
                <td>بستن حساب‌های موقت و صدور سند سود و زیان دوره (درآمد/هزینه فقط داخل بازهٔ همین سال → سود و زیان انباشته 3102)</td>
                <td className="num">{selFy.plSanadId && sanadById.get(selFy.plSanadId) ? `سند ${faNum(sanadById.get(selFy.plSanadId)!.no)} (قفل)` : <span className="muted">—</span>}</td>
                <td>
                  {(selFy.closeStage || 'none') === 'none'
                    ? <MetalButton size="sm" icon="lock" variant="gold" onClick={() => postClose(selFy)}>بستن موقت‌ها + سند سود و زیان</MetalButton>
                    : <Badge kind="ok">انجام شد</Badge>}
                </td>
              </tr>
              <tr>
                <td><b>۲</b></td>
                <td>بستن حساب‌های دائم و صدور سند اختتامیه (همه حساب‌های غیرانتظامی → حساب اختتامیه 3103) — سال بسته می‌شود</td>
                <td className="num">{selFy.closeSanadId && sanadById.get(selFy.closeSanadId) ? `سند ${faNum(sanadById.get(selFy.closeSanadId)!.no)} (قفل)` : <span className="muted">—</span>}</td>
                <td>
                  {(selFy.closeStage || 'none') === 'temporary'
                    ? <MetalButton size="sm" icon="lock" variant="gold" onClick={() => postClosing(selFy)}>صدور سند اختتامیه</MetalButton>
                    : (selFy.closeStage === 'final' ? <Badge kind="ok">انجام شد</Badge> : <span className="muted">پس از گام ۱</span>)}
                </td>
              </tr>
            </tbody>
          </table>
        )}
        <div className="hint-box">
          ترتیب فرمان: ابتدا حساب‌های موقت بسته و سند سود و زیان صادر می‌شود؛ سپس حساب‌های دائم بسته و سند اختتامیه صادر می‌شود.
          پس از اختتامیه، سال «بسته» می‌شود و سند افتتاحیه سال مالی جدید فقط از روی همین سند اختتامیه قابل صدور است.
          اسناد بستن «قفل‌شده» ثبت می‌شوند (قابل بازگشایی فقط با پرمیشن unlock). قبل از بستن، از داده‌ها با «خروجی JSON» پشتیبان بگیرید.
        </div>
      </Panel>

      <Panel icon="docplus" title="سند افتتاحیه سال مالی جدید — فقط از روی سند اختتامیه سال قبل">
        {fys.length > 0 && (
          <div className="form-row">
            <Field label="سال مالی جدید">
              <select value={openFy?.id || ''} onChange={e => setOpenFyId(e.target.value)} className="input">
                {fys.map(f => <option key={f.id} value={f.id}>{f.title}{f.openingSanadId ? ' (افتتاحیه صادر شده)' : ''}</option>)}
              </select>
            </Field>
            <Field label="تاریخ سند افتتاحیه (داخل سال جدید)"><DateInput value={openDate} onChange={setNewDate} /></Field>
          </div>
        )}
        {gate && !gate.ok && (
          <div className="hint-box" style={{ borderColor: 'var(--bad, #c0392b)' }}>
            <b>گارد گردش کار:</b> {gate.error}
          </div>
        )}
        {gate && gate.ok && gate.prevFy && gate.closeSanad && (
          <div className="hint-box">
            مبدأ سند افتتاحیه: <b>سند اختتامیه شماره {faNum(gate.closeSanad.no)}</b> سال «{gate.prevFy.title}» — سطرهای افتتاحیه معکوس دقیق همین سند است (به‌جز حساب اختتامیه).
          </div>
        )}
        {gate && gate.ok && isLegacyOpening && (
          <div className="hint-box">
            {fys.length
              ? 'این اولین سال مالی سیستم است — افتتاحیه از مانده‌های اسناد قطعی محاسبه می‌شود (از سال قبلیِ ثبت‌شده‌ای وجود ندارد).'
              : 'هیچ سال مالی تعریف نشده است — افتتاحیه از مانده‌های اسناد قطعی محاسبه می‌شود (سازگاری داده‌های فعلی).'}
          </div>
        )}
        <div className="toolbar" style={{ marginTop: 8 }}>
          <MetalButton icon="docplus" onClick={postOpening} disabled={!!gate && !gate.ok}>صدور سند افتتاحیه</MetalButton>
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
          گردش کار فرمان: ۱) بستن حساب‌های موقت و صدور سند سود و زیان سال قبل ۲) بستن حساب‌های دائم و صدور سند اختتامیه ۳) صدور سند افتتاحیه سال جدید از روی سند اختتامیه.
          سود/زیان پس از بستن داخل «سود و زیان انباشته» به اختتامیه می‌رود و مانده‌های دارایی/بدهی/سرمایه عیناً به سال جدید منتقل می‌شوند.
        </div>
      </Panel>
    </div>
  );
}
