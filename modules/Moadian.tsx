'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import {
  MoadianDoc, MoadianKind, MoadianSubject, MoadianStatus,
  MOADIAN_LABELS, draftTaxNo, moadianJson, invoiceTotals, uid, moadianSimResponse,
} from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr, todayJ, parseJ, jToG } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, DateInput, Select, Badge, Modal, downloadText } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

const KIND_OPTIONS: { value: MoadianKind; label: string }[] = [
  { value: 'first', label: MOADIAN_LABELS.kind.first },
  { value: 'second', label: MOADIAN_LABELS.kind.second },
  { value: 'third', label: MOADIAN_LABELS.kind.third },
];
const SUBJECT_OPTIONS: { value: MoadianSubject; label: string }[] = [
  { value: 'main', label: 'اصلی' }, { value: 'edit', label: 'اصلاحی' },
  { value: 'cancel', label: 'ابطالی' }, { value: 'return', label: 'برگشت از فروش' },
];
const STATUS_KIND: Record<MoadianStatus, 'ok' | 'warn' | 'bad' | 'info' | 'dim'> = {
  draft: 'dim', sent: 'info', pending: 'warn', accepted: 'ok', rejected: 'bad', canceled: 'dim',
};

export default function Moadian() {
  const { data, setData, showToast, openModule } = useStore();
  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const invById = useMemo(() => new Map(data.invoices.map(i => [i.id, i])), [data.invoices]);
  const t = todayJ();

  const sellInvoices = data.invoices.filter(i => i.kind === 'sell').sort((a, b) => b.no - a.no);

  const [form, setForm] = useState<{ invoiceId: string; kind: MoadianKind; subject: MoadianSubject; date: string; note: string }>(
    { invoiceId: '', kind: 'second', subject: 'main', date: todayStr(), note: '' });
  const [jsonView, setJsonView] = useState<{ doc: MoadianDoc; text: string } | null>(null);

  const issue = () => {
    const inv = invById.get(form.invoiceId);
    if (!inv) { showToast('فاکتور فروش را انتخاب کنید', 'bad'); return; }
    const no = data.counters.moadian;
    const doc: MoadianDoc = {
      id: uid(), no, invoiceId: inv.id, kind: form.kind, subject: form.subject,
      date: form.date, status: 'draft', note: form.note,
    };
    setData({ moadian: [...data.moadian, doc], counters: { ...data.counters, moadian: no + 1 } });
    showToast(`صورتحساب الکترونیکی شماره ${no} به‌صورت پیش‌نویس ثبت شد`);
    setForm({ invoiceId: '', kind: 'second', subject: 'main', date: todayStr(), note: '' });
  };

  /** ارسال به سامانه: صدور شماره مالیاتی پیش‌نویس و انتظار واکنش خریدار */
  const send = (d: MoadianDoc) => {
    const inv = invById.get(d.invoiceId);
    const p = inv ? partnerById.get(inv.partnerId) : undefined;
    const taxNo = draftTaxNo(p?.nationalId || '', t.jy, d.no);
    setData({
      moadian: data.moadian.map(x => (x.id === d.id
        ? { ...x, status: 'pending' as MoadianStatus, taxNo, sentAt: todayStr() }
        : x)),
    });
    showToast(`صورتحساب ${d.no} ارسال شد — شماره مالیاتی پیش‌نویس صادر شد`);
  };

  /** ثبت دستی واکنش خریدار در شبیه‌ساز — با پرچم simulated تا در گزارش/پشتیبان از واقعی تمیز داده شود (رفع T-R46-2) */
  const respond = (d: MoadianDoc, status: MoadianStatus) => {
    setData({ moadian: data.moadian.map(x => (x.id === d.id ? { ...x, status, buyerRespAt: todayStr(), simulated: true } : x)) });
    showToast(`وضعیت کارپوشه (شبیه‌ساز): ${MOADIAN_LABELS.status[status]}`, status === 'rejected' ? 'bad' : 'ok');
  };

  /** استعلام کارپوشه — موج ۱ (رفع T-R46-2، DEC-11): بدون شبکه واقعی، وضعیت با Math.random قطعی نمی‌شود؛
     پیام صریح داده می‌شود و وضعیت هیچ صورتحسابی تغییر نمی‌کند. ثبت واکنش خریدار فقط دستی با برچسب شبیه‌ساز. */
  const inquireAll = () => {
    const pending = data.moadian.filter(d => d.status === 'pending');
    if (!pending.length) { showToast('صورتحسابی در انتظار نیست', 'info'); return; }
    const sim = moadianSimResponse(pending[0]);
    showToast(sim.note, 'info');
  };

  const showJson = (d: MoadianDoc) => {
    const inv = invById.get(d.invoiceId);
    if (!inv) { showToast('فاکتور یافت نشد', 'bad'); return; }
    const text = JSON.stringify(moadianJson(d, inv, partnerById.get(inv.partnerId), invoiceTotals(inv), data.company, data.items), null, 2);
    setJsonView({ doc: d, text });
  };

  const downloadJson = (d: MoadianDoc) => {
    const inv = invById.get(d.invoiceId);
    if (!inv) return;
    downloadText(`moadian-${d.no}.json`, JSON.stringify(moadianJson(d, inv, partnerById.get(inv.partnerId), invoiceTotals(inv), data.company, data.items), null, 2), 'application/json');
    showToast('فایل JSON دانلود شد');
  };

  const del = (d: MoadianDoc) => {
    if (!window.confirm(`صورتحساب الکترونیکی شماره ${d.no} حذف شود؟`)) return;
    setData({ moadian: data.moadian.filter(x => x.id !== d.id) });
    showToast('حذف شد');
  };

  /** روزهای باقی‌مانده تا پایان مهلت ۳۰ روزه واکنش خریدار */
  const daysLeft = (d: MoadianDoc): number | null => {
    if (d.status !== 'pending' || !d.sentAt) return null;
    const p = parseJ(d.sentAt);
    if (!p) return null;
    const sent = jToG(p.jy, p.jm, p.jd);
    const today = jToG(t.jy, t.jm, t.jd);
    const diff = Math.round((today.getTime() - sent.getTime()) / 86400000);
    return 30 - diff;
  };

  const list = data.moadian.slice().sort((a, b) => b.no - a.no);
  const stats = {
    draft: data.moadian.filter(d => d.status === 'draft').length,
    pending: data.moadian.filter(d => d.status === 'pending').length,
    accepted: data.moadian.filter(d => d.status === 'accepted').length,
    rejected: data.moadian.filter(d => d.status === 'rejected').length,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="toolbar">
        <span className="muted">
          پیش‌نویس: {faNum(stats.draft)} — در انتظار خریدار: {faNum(stats.pending)} — تأییدشده: {faNum(stats.accepted)} — ردشده: {faNum(stats.rejected)}
        </span>
      </div>

      <Panel icon="plug" title="اتصال ابری به سامانه مودیان (شبیه‌ساز سرور مرکز مودیان)">
        <div className="toolbar">
          <MetalButton icon="refresh" variant="gold" onClick={inquireAll}
            disabled={!data.moadian.some(d => d.status === 'pending')}>استعلام وضعیت همه در انتظار</MetalButton>
          <span className="muted">شبیه‌ساز: پاسخ سامانه (تأیید/رد خریدار + قطعی شدن شماره مالیاتی) طبق رفتار کارپوشه واقعی؛ در اتصال واقعی، این دکمه به API سامانه وصل می‌شود.</span>
        </div>
        <div className="hint-box">جریان ابری: ارسال ← شماره مالیاتی پیش‌نویس (ماده ۹۶ الگوی ۷.۹) ← ورود به کارپوشه خریدار ← استعلام ← تأیید/رد. خروجی JSON همان اسکیمای سامانه است.</div>
      </Panel>

      <Panel icon="globe" title="صدور صورتحساب الکترونیکی (ماده ۱۷ قانون پایانه‌های فروشگاهی)">
        <div className="form-row">
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="فاکتور فروش">
              <Select value={form.invoiceId} onChange={v => setForm({ ...form, invoiceId: v })}
                options={sellInvoices.map(i => {
                  const p = partnerById.get(i.partnerId);
                  return { value: i.id, label: `فاکتور ${i.no} — ${p?.title || ''} — ${faNum(invoiceTotals(i).total)} ریال` };
                })} />
            </Field>
          </div>
          <Field label="نوع صورتحساب">
            <Select value={form.kind} onChange={v => setForm({ ...form, kind: v as MoadianKind })} options={KIND_OPTIONS} />
          </Field>
          <Field label="موضوع">
            <Select value={form.subject} onChange={v => setForm({ ...form, subject: v as MoadianSubject })} options={SUBJECT_OPTIONS} />
          </Field>
          <Field label="تاریخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="یادداشت (اختیاری)"><TextInput value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></Field>
          </div>
        </div>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <MetalButton icon="plus" variant="gold" onClick={issue}>ثبت پیش‌نویس صورتحساب</MetalButton>
        </div>
        <div className="hint-box" style={{ marginTop: 10 }}>
          چرخه کارپوشه: پیش‌نویس ← ارسال به سامانه (شماره مالیاتی پیش‌نویس با الگوی ۷.۹ ماده ۹۶) ← خریدار ۳۰ روز فرصت واکنش دارد
          (تأیید / رد)؛ پس از آن صورتحساب بدون واکنش، تأیید‌شده تلقی می‌شود. صورتحساب اصلاحی به صورت اصلی مرتبط می‌شود و ابطالی کل مبلغ را صفر می‌کند.
          <br />در این نسخه اتصال واقعی به سرور سامانه مودیان شبیه‌سازی شده است؛ خروجی JSON طبق اسکیمای سامانه برای ارسال دستی آماده می‌شود.
        </div>
      </Panel>

      <Panel icon="journal" title="صورتحساب‌های الکترونیکی">
        {/* موج ۳ (DEC-32 — T-R15-1): مهاجرت به DataList — سرچ/سورت/صفحه‌بندی قانونی */}
        <DataList
          rows={list}
          columns={[
            { key: 'no', label: 'شماره', kind: 'num', width: 70 },
            { key: 'invoiceId', label: 'فاکتور', width: 120, val: d => invById.get(d.invoiceId)?.no || 0, render: d => {
              const inv = invById.get(d.invoiceId);
              return inv ? (
                <MetalButton size="sm" onClick={() => openModule('sanad', 'سند دستی', { viewSanadId: inv.sanadId })}>
                  فاکتور {inv.no}
                </MetalButton>
              ) : '—';
            } },
            { key: 'kind', label: 'نوع', width: 90, val: d => d.kind, render: d => (d.kind === 'first' ? 'نوع اول' : d.kind === 'second' ? 'نوع دوم' : 'نوع سوم') },
            { key: 'subject', label: 'موضوع', width: 110, val: d => MOADIAN_LABELS.subject[d.subject] },
            { key: 'date', label: 'تاریخ', kind: 'date', width: 110 },
            { key: 'taxNo', label: 'شماره مالیاتی', width: 150, val: d => d.taxNo || '', render: d => <span className="mono" style={{ fontSize: 10 }}>{d.taxNo ? faNumOpt(d.taxNo) : '—'}</span> },
            { key: 'status', label: 'وضعیت کارپوشه', width: 170, val: d => MOADIAN_LABELS.status[d.status], render: d => (
              <>
                <Badge kind={STATUS_KIND[d.status]}>{MOADIAN_LABELS.status[d.status]}</Badge>
                {d.simulated && <Badge kind="warn">شبیه‌سازی‌شده</Badge>}
              </>
            ) },
            { key: 'daysLeft', label: 'مهلت خریدار', width: 120, val: d => (daysLeft(d) === null ? -1 : daysLeft(d)!), render: d => {
              const dl = daysLeft(d);
              return dl === null ? '—' : dl < 0
                ? <Badge kind="ok">پایان مهلت</Badge>
                : <Badge kind={dl <= 7 ? 'warn' : 'info'}>{faNum(dl)} روز باقی</Badge>;
            } },
          ] as DataCol<MoadianDoc>[]}
          rowKey={d => d.id}
          ranges={[{ key: 'date', label: 'بازه تاریخ', kind: 'date', get: d => d.date }]}
          emptyText="صورتحسابی ثبت نشده است — از فاکتورهای فروش شروع کنید"
          storageKey="moadian"
          renderActions={d => (
            <>
              {d.status === 'draft' && <MetalButton size="sm" icon="send" variant="gold" onClick={() => send(d)}>ارسال</MetalButton>}
              {d.status === 'pending' && <MetalButton size="sm" icon="check" variant="green" title="ثبت دستی واکنش خریدار در شبیه‌ساز" onClick={() => respond(d, 'accepted')}>تأیید خریدار (شبیه‌ساز)</MetalButton>}
              {d.status === 'pending' && <MetalButton size="sm" icon="x" variant="danger" title="ثبت دستی واکنش خریدار در شبیه‌ساز" onClick={() => respond(d, 'rejected')}>رد خریدار (شبیه‌ساز)</MetalButton>}
              <MetalButton size="sm" icon="download" title="خروجی JSON" onClick={() => downloadJson(d)}>JSON</MetalButton>
              <MetalButton size="sm" icon="search" title="نمایش JSON" onClick={() => showJson(d)} />
              <MetalButton size="icon" icon="trash" variant="danger" title="حذف" onClick={() => del(d)} />
            </>
          )}
        />
      </Panel>

      {jsonView && (
        <Modal title={`JSON صورتحساب شماره ${jsonView.doc.no} (اسکیمای سامانه مودیان)`} onClose={() => setJsonView(null)} wide>
          <pre dir="ltr" style={{ textAlign: 'left', maxHeight: 420, overflow: 'auto', fontSize: 11.5, background: 'rgba(0,0,0,.35)', borderRadius: 10, padding: 12 }}>
            {jsonView.text}
          </pre>
          <div className="toolbar" style={{ marginTop: 10 }}>
            <MetalButton icon="download" variant="gold" onClick={() => downloadJson(jsonView.doc)}>دانلود فایل JSON</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setJsonView(null)}>بستن</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
