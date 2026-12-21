'use client';

/* بستن سال مالی — زنجیرهٔ سخت‌گیرانهٔ پایان سال (مأموریت v8.2.0 — پرامپت مالک):
   گام ۱) ثبت سال مالی قبل و سال مالی جدید (هر سال در دیتابیس مجزا — SQLite)
   گام ۲) بستن حساب‌های موقت → صدور سند سود و زیان سال قبل (3102)
   گام ۳) بستن حساب‌های دائم → صدور سند اختتامیه سال قبل — فقط پس از گام ۲
   گام ۴) سند افتتاحیه سال جدید — فقط بر اساس سند اختتامیه سال قبل — فقط پس از گام ۳
   ترتیب گام‌ها با fiscalWorkflowState کنترل می‌شود؛ هیچ گامی قابل پرش نیست.
   گزارش سود و زیان دوره از اسناد قطعی سال قبل نمایش داده می‌شود. */

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import {
  sanadRowsCloseYear, sanadRowsClosingPermanent, sanadRowsOpeningFromClosing,
  fiscalWorkflowState, validateFiscalYearsForCreate, openFiscalYearOfDate, fiscalDocCounts,
  FY_REF_PL, FY_REF_CLOSING, FY_REF_OPENING, FiscalYear, uid, hasPerm,
} from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayJ, monthLength, fmtJ, cmpDate } from '@/lib/jalali';
import { MetalButton, Panel, Field, DateInput, TextInput, Badge, Select } from '@/components/ui';
import { downloadCsv } from '@/lib/export';

/* برچسب گام‌های زنجیره — با وضعیت هر گام */
type StepStatus = 'done' | 'ready' | 'blocked';

export default function YearEnd() {
  const { data, setData, showToast, settings, audit } = useStore();
  const me = currentPerms({ settings, data });
  const t = todayJ();

  /* ---------- GAP-01: سال‌های مالی ---------- */
  const fys = useMemo(() =>
    [...(data.fiscalYears || [])].sort((a, b) => cmpDate(a.start, b.start)), [data.fiscalYears]);
  const [fyTitle, setFyTitle] = useState(`سال مالی ${t.jy}`);
  const [fyStart, setFyStart] = useState(fmtJ(t.jy, 1, 1));
  const [fyEnd, setFyEnd] = useState(fmtJ(t.jy, 12, monthLength(t.jy, 12)));
  const canFy = me.perms.includes('*.*') || me.perms.some(p => p.startsWith('create.company') || p.startsWith('update.company') || p.startsWith('define.company'));

  /* سال هدف زنجیره (سال مالی جدید) — پیش‌فرض: آخرین سال ثبت‌شده */
  const [targetFyId, setTargetFyId] = useState('');
  const targetFy = fys.find(f => f.id === targetFyId) || fys[fys.length - 1] || null;

  /* وضعیت زنجیرهٔ پایان سال برای سال هدف */
  const wf = useMemo(() => fiscalWorkflowState({ sanads: data.sanads, fys, newFy: targetFy }),
    [data.sanads, fys, targetFy]);

  const acc3102 = useMemo(() => data.accounts.find(a => a.code.startsWith('3102') && a.isLeaf)?.id || '', [data.accounts]);

  /* سود و زیان سال قبل تا تاریخ بستن (از اسناد قطعی/قفل — بدون اسناد ماشین‌کاری بستن) */
  const pld = useMemo(() => {
    const byId = new Map(data.accounts.map(a => [a.id, a]));
    let inc = 0, exp = 0;
    const end = wf.prevFy?.end;
    for (const s of data.sanads) {
      if (s.status !== 'final' && s.status !== 'locked') continue;
      if (s.ref === FY_REF_PL || s.ref === FY_REF_CLOSING || s.ref === FY_REF_OPENING) continue;
      if (wf.prevFy && !(cmpDate(s.date, wf.prevFy.start) >= 0 && cmpDate(s.date, end!) <= 0)) continue;
      for (const r of s.rows) {
        const a = byId.get(r.accountId);
        if (!a) continue;
        if (a.group === 'income') inc += r.bes - r.bed;
        if (a.group === 'expense') exp += r.bed - r.bes;
      }
    }
    return { inc: Math.max(0, inc), exp: Math.max(0, exp), profit: inc - exp };
  }, [data, wf.prevFy]);

  /* پیش‌نمایش ردیف‌های اختتامیه و افتتاحیه (آینهٔ اختتامیه) */
  const closingPreview = useMemo(() => (
    wf.prevFy && acc3102 ? sanadRowsClosingPermanent(data.sanads, data.accounts, acc3102, wf.prevFy.end) : []
  ), [data.sanads, data.accounts, acc3102, wf.prevFy]);
  const openingPreview = useMemo(() => (
    wf.closingVoucher ? sanadRowsOpeningFromClosing(wf.closingVoucher) : []
  ), [wf.closingVoucher]);

  /* ---------- گام ۲: سند سود و زیان (بستن حساب‌های موقت) ---------- */
  const postPL = () => {
    if (!wf.canCloseTemp) { showToast(wf.canCloseTempReason || 'گام قابل انجام نیست', 'bad'); return; }
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    if (!acc3102) { showToast('حساب سود و زیان انباشته (3102) در کدینگ یافت نشد', 'bad'); return; }
    const closeDate = wf.prevFy!.end;
    const rows = sanadRowsCloseYear(data.sanads, data.accounts, acc3102, closeDate);
    if (!rows.length) { showToast('حساب‌های موقتی گردشی ندارند — سند سود و زیان لازم نیست؛ به گام اختتامیه بروید', 'info'); return; }
    /* موج ۱ (رفع T-R26-02 — DEC-04): سند بستن «قفل‌شده» ثبت می‌شود — زنجیره فقط از اسناد قطعی/قفل می‌گذرد */
    const auto = addSanadAuto(data, rows, closeDate, 'بستن حساب‌های موقت سال مالی — انتقال به سود و زیان انباشته (سند سود و زیان)', FY_REF_PL,
      { locked: true, createdBy: me.userId || undefined });
    setData({ sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad } });
    audit('create', 'سند سود و زیان', auto.sanad.id, `${FY_REF_PL} ${wf.prevFy!.title} — سند ${auto.sanad.no}`);
    showToast(`سند سود و زیان شماره ${auto.sanad.no} ثبت شد${pld.profit >= 0 ? ` — سود دوره: ${faNum(pld.profit)}` : ` — زیان دوره: ${faNum(-pld.profit)}`}`, pld.profit >= 0 ? 'ok' : 'bad');
  };

  /* ---------- گام ۳: سند اختتامیه (بستن حساب‌های دائم) ---------- */
  const postClosing = () => {
    if (!wf.canClosePermanent) { showToast(wf.canClosePermanentReason || 'گام قابل انجام نیست', 'bad'); return; }
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    if (!acc3102) { showToast('حساب سود و زیان انباشته (3102) در کدینگ یافت نشد', 'bad'); return; }
    const closeDate = wf.prevFy!.end;
    const rows = sanadRowsClosingPermanent(data.sanads, data.accounts, acc3102, closeDate);
    if (!rows.length) { showToast('حساب دائمی با مانده یافت نشد — سند اختتامیه لازم نیست', 'info'); return; }
    const auto = addSanadAuto(data, rows, closeDate, 'بستن حساب‌های دائم سال مالی — صفرشدن مانده‌های ترازنامه (سند اختتامیه)', FY_REF_CLOSING,
      { locked: true, createdBy: me.userId || undefined });
    setData({ sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad } });
    audit('create', 'سند اختتامیه', auto.sanad.id, `${FY_REF_CLOSING} ${wf.prevFy!.title} — سند ${auto.sanad.no} — ${rows.length} ردیف`);
    showToast(`سند اختتامیه شماره ${auto.sanad.no} ثبت شد — مانده‌های دائمی صفر شد (${faNum(rows.length)} ردیف)`);
  };

  /* ---------- گام ۴: سند افتتاحیه از اختتامیهٔ سال قبل ---------- */
  const postOpening = () => {
    if (!wf.canPostOpening) { showToast(wf.canPostOpeningReason || 'گام قابل انجام نیست', 'bad'); return; }
    if (!hasPerm(me.perms, 'define', 'sanad')) { showToast('پرمیشن قطعی کردن سند را ندارید', 'bad'); return; }
    const rows = sanadRowsOpeningFromClosing(wf.closingVoucher!);
    if (!rows.length) { showToast('سند اختتامیه ردیفی ندارد — افتتاحیه قابل صدور نیست', 'bad'); return; }
    const openDate = targetFy!.start;
    const auto = addSanadAuto(data, rows, openDate, `سند افتتاحیه سال مالی ${targetFy!.title} — آینهٔ سند اختتامیه سال قبل`, FY_REF_OPENING,
      { locked: true, createdBy: me.userId || undefined });
    setData({ sanads: auto.sanads, counters: { ...auto.counters, sanad: auto.counters.sanad } });
    audit('create', 'سند افتتاحیه', auto.sanad.id, `${FY_REF_OPENING} ${targetFy!.title} — بر اساس اختتامیه سند ${wf.closingVoucher!.no}`);
    showToast(`سند افتتاحیه شماره ${auto.sanad.no} بر اساس اختتامیهٔ سند ${wf.closingVoucher!.no} ثبت شد — مانده‌ها به سال جدید منتقل شد`);
  };

  const exportPL = () => {
    downloadCsv(`سود-و-زیان-${wf.prevFy?.title || 'سال'}`, ['مؤلفه', 'مبلغ (ریال)'], [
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
    const fy: FiscalYear = { id: uid(), title: fyTitle.trim(), start: fyStart, end: fyEnd, status: 'open' };
    setData({ fiscalYears: [...(data.fiscalYears || []), fy] } as any);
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
    /* زنجیرهٔ پیشنهادی: پیش از بستن سال، سند سود و زیان و سند اختتامیه صادر شده باشند */
    const chainDone = wf.prevFy?.id !== fy.id || (wf.plVoucher && wf.closingVoucher);
    const msg = chainDone === true
      ? `سال مالی «${fy.title}» بسته شود؟ سال بسته‌شده قابل ویرایش/حذف نیست و ثبت سند در آن مسدود می‌شود.`
      : `«${fy.title}» هنوز سند سود و زیان و سند اختتامیه ندارد. توصیه: ابتدا زنجیرهٔ بستن را کامل کنید. با این حال سال بسته شود؟`;
    if (!window.confirm(msg)) return;
    const next = (data.fiscalYears || []).map(f => (f.id === fy.id ? { ...f, status: 'closed' as const, closedAt: fmtJ(t.jy, t.jm, t.jd) } : f));
    setData({ fiscalYears: next, activeFiscalYearId: data.activeFiscalYearId === fy.id ? '' : data.activeFiscalYearId } as any);
    audit('status', 'سال مالی', fy.id, `بستن ${fy.title} — سال بسته غیرقابل تغییر است${chainDone === true ? '' : ' — بدون زنجیرهٔ کامل'}`);
    showToast(`سال مالی «${fy.title}» بسته شد`);
  };
  const deleteFy = (fy: FiscalYear) => {
    if (!canFy) { showToast('پرمیشن مدیریت سال مالی را ندارید', 'bad'); return; }
    if (fy.status !== 'open') { showToast('سال بسته‌شده حذف نمی‌شود (حفاظت از سال مالی بسته — بند ۴.۱ فرمان)', 'bad'); return; }
    const c = fiscalDocCounts(data, fy);
    if (c.sanads || c.invoices || c.moves) { showToast('سال مالی دارای سند است — حذف فقط برای سال خالی مجاز است', 'bad'); return; }
    if (!window.confirm(`سال مالی خالی «${fy.title}» حذف شود؟`)) return;
    setData({ fiscalYears: (data.fiscalYears || []).filter(f => f.id !== fy.id), activeFiscalYearId: data.activeFiscalYearId === fy.id ? '' : data.activeFiscalYearId } as any);
    audit('delete', 'سال مالی', fy.id, `حذف سال خالی ${fy.title}`);
    showToast('حذف شد');
  };

  /* ---------- وضعیت نمایشی گام‌ها ---------- */
  const step1: StepStatus = wf.prevFy ? 'done' : 'blocked';
  const step2: StepStatus = wf.plVoucher ? 'done' : (wf.canCloseTemp ? 'ready' : 'blocked');
  const step3: StepStatus = wf.closingVoucher ? 'done' : (wf.canClosePermanent ? 'ready' : 'blocked');
  const step4: StepStatus = wf.openingVoucher ? 'done' : (wf.canPostOpening ? 'ready' : 'blocked');
  const stepBadge = (st: StepStatus) => st === 'done' ? <Badge kind="ok">انجام شد</Badge>
    : st === 'ready' ? <Badge kind="info">آماده اجرا</Badge>
      : <Badge kind="warn">مسدود</Badge>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="calendar" title="سال‌های مالی (هر سال در دیتابیس به‌صورت مجزا ذخیره می‌شود)">
        <div className="form-row">
          <Field label="عنوان سال مالی"><TextInput value={fyTitle} onChange={e => setFyTitle(e.target.value)} /></Field>
          <Field label="تاریخ شروع (شمسی)"><DateInput value={fyStart} onChange={setFyStart} /></Field>
          <Field label="تاریخ پایان (شمسی)"><DateInput value={fyEnd} onChange={setFyEnd} /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton icon="plus" variant="gold" onClick={createFy}>ایجاد سال مالی</MetalButton>
          </div>
        </div>
        <table className="table" style={{ marginTop: 10 }}>
          <thead><tr><th>عنوان</th><th>بازه</th><th>وضعیت</th><th>اسناد/فاکتور/گردش</th><th style={{ width: 210 }}>عملیات</th></tr></thead>
          <tbody>
            {fys.map(fy => {
              const c = fiscalDocCounts(data, fy);
              return (
                <tr key={fy.id}>
                  <td><b>{fy.title}</b>{data.activeFiscalYearId === fy.id && <Badge kind="ok">فعال</Badge>}</td>
                  <td className="mono">{faNum(fy.start)} — {faNum(fy.end)}</td>
                  <td>{fy.status === 'open' ? <Badge kind="info">باز</Badge> : <Badge kind="bad">بسته{fy.closedAt ? ` (${faNum(fy.closedAt)})` : ''}</Badge>}</td>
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
            {!fys.length && <tr><td colSpan={5} className="muted">سال مالی تعریف نشده — تا زمانی که سالی تعریف نشود کنترل دوره اسناد بی‌اثر است (سازگاری داده‌های فعلی)</td></tr>}
          </tbody>
        </table>
        <div className="hint-box">
          پس از ایجاد سال مالی: هیچ سندی خارج از سال‌های مالی «باز» ثبت نمی‌شود (گارد مرکزی ثبت سند — همهٔ مسیرها).
          سال بسته‌شده غیرقابل ویرایش/حذف است؛ حذف فقط برای سال خالی باز مجاز است. زنجیرهٔ بستن سال در پنل پایین است.
        </div>
      </Panel>

      <Panel icon="exchange" title="زنجیرهٔ بستن سال مالی — گام‌به‌گام (ترتیب اجباری)">
        <div className="form-row">
          <Field label="سال مالی جدید (هدف افتتاحیه)">
            <Select
              value={targetFy?.id || ''}
              onChange={v => setTargetFyId(v)}
              options={fys.map(f => ({ value: f.id, label: `${f.title} (${f.start} تا ${f.end})` }))}
              placeholder="سال مالی را انتخاب کنید"
            />
          </Field>
        </div>
        {!targetFy && <div className="hint-box">ابتدا از پنل بالا حداقل یک سال مالی ثبت کنید تا زنجیرهٔ بستن فعال شود.</div>}
        {targetFy && (
          <>
            <table className="table" style={{ marginTop: 10 }}>
              <thead><tr><th style={{ width: 40 }}>#</th><th>گام</th><th>وضعیت</th><th>توضیح کنترل</th><th style={{ width: 230 }}>عملیات</th></tr></thead>
              <tbody>
                <tr>
                  <td>۱</td>
                  <td><b>ثبت سال مالی قبل و سال مالی جدید</b>{wf.prevFy && <> — سال قبل: «{wf.prevFy.title}»</>}</td>
                  <td>{stepBadge(step1)}</td>
                  <td className="muted">{step1 === 'done' ? `«${wf.prevFy!.title}» (${wf.prevFy!.start} تا ${wf.prevFy!.end}) ثبت شده است` : 'سال مالی قبلِ سال هدف ثبت نشده — زنجیره شروع نمی‌شود'}</td>
                  <td><span className="muted">از پنل «سال‌های مالی» بالا</span></td>
                </tr>
                <tr>
                  <td>۲</td>
                  <td><b>بستن حساب‌های موقت — سند سود و زیان سال قبل</b></td>
                  <td>{stepBadge(step2)}</td>
                  <td className="muted">{wf.canCloseTemp ? `تاریخ سند: ${wf.prevFy!.end} — درآمد/هزینه در برابر 3102 بسته می‌شود` : (wf.canCloseTempReason || '')}</td>
                  <td>
                    {wf.plVoucher
                      ? <span className="muted">سند #{faNum(wf.plVoucher.no)} — {faNum(wf.plVoucher.date)}</span>
                      : <MetalButton size="sm" icon="lock" variant="gold" disabled={step2 !== 'ready'} onClick={postPL}>ثبت سند سود و زیان</MetalButton>}
                  </td>
                </tr>
                <tr>
                  <td>۳</td>
                  <td><b>بستن حساب‌های دائم — سند اختتامیه سال قبل</b></td>
                  <td>{stepBadge(step3)}</td>
                  <td className="muted">{wf.canClosePermanent ? `تاریخ سند: ${wf.prevFy!.end} — ${faNum(closingPreview.length)} ردیف (مانده‌های ترازنامه صفر می‌شود)` : (wf.canClosePermanentReason || '')}</td>
                  <td>
                    {wf.closingVoucher
                      ? <span className="muted">سند #{faNum(wf.closingVoucher.no)} — {faNum(wf.closingVoucher.date)}</span>
                      : <MetalButton size="sm" icon="lock" variant="gold" disabled={step3 !== 'ready'} onClick={postClosing}>ثبت سند اختتامیه</MetalButton>}
                  </td>
                </tr>
                <tr>
                  <td>۴</td>
                  <td><b>سند افتتاحیه سال جدید — بر اساس سند اختتامیه سال قبل</b></td>
                  <td>{stepBadge(step4)}</td>
                  <td className="muted">{wf.canPostOpening ? `تاریخ سند: ${targetFy.start} — ${faNum(openingPreview.length)} ردیف از آینهٔ اختتامیه` : (wf.canPostOpeningReason || '')}</td>
                  <td>
                    {wf.openingVoucher
                      ? <span className="muted">سند #{faNum(wf.openingVoucher.no)} — {faNum(wf.openingVoucher.date)}</span>
                      : <MetalButton size="sm" icon="docplus" variant="green" disabled={step4 !== 'ready'} onClick={postOpening}>ثبت سند افتتاحیه</MetalButton>}
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="hint-box">
              ترتیب اجباری: سند اختتامیه فقط پس از سند سود و زیان و سند افتتاحیه فقط پس از سند اختتامیهٔ سال قبل صادر می‌شود.
              هر سه سند «قفل‌شده» ثبت می‌شوند و پس از اختتامیه، مانده‌های دارایی/بدهی/سرمایه از طریق افتتاحیه به سال جدید می‌آیند.
              پیش از بستن سال، از داده‌ها با «خروجی JSON» تنظیمات پشتیبان بگیرید.
            </div>
          </>
        )}
      </Panel>

      <Panel icon="scale" title={`سود و زیان سال قبل (${wf.prevFy?.title || 'سال مالی قبل'}) — از اسناد قطعی`}>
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

      {wf.closingVoucher && openingPreview.length > 0 && (
        <Panel icon="docplus" title={`پیش‌نمایش سند افتتاحیه ${targetFy?.title || ''} — آینهٔ اختتامیه (سند #${faNum(wf.closingVoucher.no)})`}>
          <table className="table" style={{ marginTop: 6 }}>
            <thead><tr><th>حساب</th><th style={{ width: 160, textAlign: 'left' }}>بدهکار</th><th style={{ width: 160, textAlign: 'left' }}>بستانکار</th></tr></thead>
            <tbody>
              {openingPreview.map((r, i) => {
                const a = data.accounts.find(x => x.id === r.accountId);
                return <tr key={i}><td>{a?.code} — {a?.title}</td><td className="num">{r.bed ? faNum(r.bed) : '—'}</td><td className="num">{r.bes ? faNum(r.bes) : '—'}</td></tr>;
              })}
            </tbody>
          </table>
          <div className="hint-box">این پیش‌نمایش دقیقاً همان ردیف‌هایی است که با «ثبت سند افتتاحیه» در گام ۴ صادر می‌شود (برگرفته از سند اختتامیه سال قبل).</div>
        </Panel>
      )}
    </div>
  );
}
