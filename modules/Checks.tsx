'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import { CheckDoc, CheckStatus, SayadStatus, SayadEvent, SAYAD_STATUS_LABEL, SAYAD_STATUS_KIND,
  SAYAD_TRANSITIONS, sayadFinancialEffect, validSayadId, uid, sanadRowsCheck, markLeafUsed } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, parseJ, todayJ, cmpDate } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge, Modal } from '@/components/ui';
import SearchableSelect from '@/components/SearchableSelect';

const STATUS_LABEL: Record<CheckStatus, string> = { flow: 'در جریان وصول', collected: 'وصول شده', bounced: 'برگشتی', spent: 'خرج شده', canceled: 'باطل' };
const STATUS_KIND: Record<CheckStatus, 'info' | 'ok' | 'bad' | 'warn'> = { flow: 'info', collected: 'ok', bounced: 'bad', spent: 'warn', canceled: 'dim' as any };

/* موج ۵ — بند ۱۷ (صیاد: شناسه ۱۶ رقمی + وضعیت‌های ۸گانه + تاریخچه) و
   بند ۱۹ (هر تغییر وضعیت مالی → سند خودکار «پیش‌نویس» با ارجاع به مبدأ + همگامی برگ دسته‌چک) */

export default function Checks({ params }: { params?: any }) {
  const kind: 'incoming' | 'outgoing' = params?.kind === 'outgoing' ? 'outgoing' : 'incoming';
  const { data, setData, settings, showToast } = useStore();
  const am = accMap(data.accounts);
  const me = currentPerms({ settings, data });
  const [form, setForm] = useState({ checkNo: '', bank: '', date: todayStr(), dueDate: todayStr(), partnerId: '', amount: 0, desc: '', sayadId: '', counterAccId: '' });
  /* موج ۸ — دریل مرحله ۲ از سند تجمیعی روزانه: هایلایت چک مبدأ */
  const [focusDocId] = useState<string>(params?.focusDocId || params?.editDocId || '');
  const [sayadFor, setSayadFor] = useState<CheckDoc | null>(null);   // چکِ در حال تغییر وضعیت صیاد
  const [histFor, setHistFor] = useState<CheckDoc | null>(null);     // چکِ در حال نمایش تاریخچه

  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const partnerOptions = data.partners
    .filter(p => p.type === (kind === 'incoming' ? 'customer' : 'supplier') || p.type === 'both')
    .map(p => ({ value: p.id, label: `${p.code} — ${p.title}` }));
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);
  const today = todayJ();

  const list = data.checks.filter(c => c.kind === kind).sort((a, b) => b.no - a.no);

  const save = () => {
    if (!form.checkNo || !form.partnerId || !form.amount) { showToast('شماره چک، طرف حساب و مبلغ الزامی است', 'bad'); return; }
    if (form.sayadId && !validSayadId(form.sayadId)) { showToast('شناسه صیادی باید دقیقاً ۱۶ رقم عددی باشد (بند ۱۷)', 'bad'); return; }
    const no = data.checks.reduce((m, c) => Math.max(m, c.no), 0) + 1;
    const doc: CheckDoc = {
      id: uid(), no, checkNo: form.checkNo, bank: form.bank, date: form.date, dueDate: form.dueDate,
      kind, amount: form.amount, partnerId: form.partnerId, desc: form.desc, status: 'flow',
      /* موج ۱ (رفع T-R23-04): حساب طرف سند چک — اختیاری؛ پیش‌فرض ۱۱۰۴/۲۱۰۱ تجاری */
      ...(form.counterAccId ? { counterAccId: form.counterAccId } : {}),
    };
    if (form.sayadId) {
      doc.sayadId = form.sayadId;
      doc.sayadStatus = 'registered';
      doc.sayadHistory = [{ id: uid(), date: form.date, status: 'registered', note: 'ثبت در سامانه صیاد همراه ثبت چک', byUser: me.fullName }];
    }
    /* موج ۸ — ارجاع مستقیم سند چک به خود چک (ماده ۳ قانون) */
    const auto = addSanadAuto(data, sanadRowsCheck(doc, 'issue', am), doc.date, `چک ${kind === 'incoming' ? 'دریافتی' : 'پرداختی'} شماره ${doc.checkNo}`, `چک ${no} — مبدأ: ثبت چک (بند ۱۹)`,
      { sourceRef: { module: 'checks', docId: doc.id, label: `چک ${kind === 'incoming' ? 'دریافتی' : 'پرداختی'} شماره ${doc.checkNo}` } });
    const sanadId = auto.sanad.id;
    /* همگامی برگ دسته‌چک: برگ متناظر «استفاده‌شده» می‌شود (بند ۱۹) */
    const checkbooks = markLeafUsed(data.checkbooks, doc.checkNo);
    setData({ checks: [...data.checks, { ...doc, sanadId }], sanads: auto.sanads, counters: auto.counters, checkbooks });
    showToast(`چک ثبت شد — سند پیش‌نویس شماره ${auto.sanad.no} صادر شد (چرخه تائید — بند ۱۹)`);
    setForm({ checkNo: '', bank: '', date: todayStr(), dueDate: todayStr(), partnerId: '', amount: 0, desc: '', sayadId: '', counterAccId: '' });
  };

  /* تغییر وضعیت مالی (دکمه‌های کلاسیک وصول/برگشت/خرج/باطل) — سند پیش‌نویس با ارجاع به مبدأ */
  const changeStatus = (c: CheckDoc, status: CheckStatus) => {
    if (c.status !== 'flow') { showToast('چک‌های نهایی قابل تغییر نیستند', 'bad'); return; }
    if (status === 'collected' && !window.confirm('چک وصول شود و سند وصول صادر شود؟')) return;
    if (status === 'bounced' && !window.confirm('چک برگشت بخورد و سند برگشت صادر شود؟')) return;
    const action = status === 'collected' ? 'collect' : status === 'bounced' ? 'bounce' : null;
    if (action) {
      const auto = addSanadAuto(data, sanadRowsCheck(c, action as any, am), c.date, `${STATUS_LABEL[status]} چک ${c.checkNo}`, `چک ${c.no} — مبدأ: تغییر وضعیت چک ${c.checkNo} (بند ۱۹)`);
      /* همگام‌سازی وضعیت صیاد در گذارهای مالی (بند ۱۷) */
      const sayadMap: Partial<Record<CheckStatus, SayadStatus>> = { collected: 'collected', bounced: 'bounced', canceled: 'canceled' };
      const newSayad: SayadStatus | undefined = c.sayadStatus && sayadMap[status] ? sayadMap[status] : c.sayadStatus;
      const history: SayadEvent[] | undefined = c.sayadStatus && newSayad && newSayad !== c.sayadStatus
        ? [...(c.sayadHistory || []), { id: uid(), date: todayStr(), status: newSayad, note: `${STATUS_LABEL[status]} — همگام با چرخه مالی (بند ۱۹)`, byUser: me.fullName }]
        : c.sayadHistory;
      setData({
        checks: data.checks.map(x => x.id === c.id ? { ...x, status, sanadId: auto.sanad.id, sayadStatus: newSayad, sayadHistory: history } : x),
        sanads: auto.sanads, counters: auto.counters,
      });
    } else {
      const newSayad: SayadStatus | undefined = status === 'canceled' && c.sayadStatus ? 'canceled' : c.sayadStatus;
      const history: SayadEvent[] | undefined = c.sayadStatus && newSayad && newSayad !== c.sayadStatus
        ? [...(c.sayadHistory || []), { id: uid(), date: todayStr(), status: newSayad, note: `${STATUS_LABEL[status]} چک`, byUser: me.fullName }]
        : c.sayadHistory;
      const auto = addSanadAuto(data, sanadRowsCheck(c, 'cancel', am), c.date, `ابطال چک ${c.checkNo}`, `چک ${c.no} — مبدأ: ابطال چک (بند ۱۹)`);
      setData({
        checks: data.checks.map(x => x.id === c.id ? { ...x, status, sayadStatus: newSayad, sayadHistory: history, sanadId: auto.sanad.id } : x),
        sanads: auto.sanads, counters: auto.counters,
      });
    }
    showToast(`وضعیت چک: ${STATUS_LABEL[status]}`);
  };

  /* گذار وضعیت صیاد (بند ۱۷): ثبت در تاریخچه + اثر مالی → سند پیش‌نویس با ارجاع به مبدأ */
  const applySayad = (c: CheckDoc, st: SayadStatus, note: string) => {
    const allowed = SAYAD_TRANSITIONS[c.sayadStatus || 'registered'];
    if (!allowed.includes(st)) { showToast('این گذار در روند صیاد مجاز نیست', 'bad'); return; }
    if (!note.trim()) { showToast('توضیح تغییر وضعیت الزامی است (تاریخچه صیاد)', 'bad'); return; }
    const effect = sayadFinancialEffect(c.kind, st);
    let checks = data.checks;
    let sanads = data.sanads;
    let counters = data.counters;
    let sanadNo = 0;
    if (effect && c.status === 'flow') {
      const auto = addSanadAuto(data, sanadRowsCheck(c, effect.action, am), todayStr(), `${SAYAD_STATUS_LABEL[st]} چک ${c.checkNo} — اثر مالی صیاد`, `چک ${c.no} — مبدأ: وضعیت صیاد ${c.sayadId || ''} (بندهای ۱۷ و ۱۹)`);
      sanads = auto.sanads; counters = auto.counters; sanadNo = auto.sanad.no;
      checks = data.checks.map(x => x.id === c.id ? { ...x, status: effect.fin, sanadId: auto.sanad.id } : x);
    } else if (effect) {
      showToast('چک از نظر مالی نهایی است — فقط وضعیت صیاد ثبت شد', 'info');
    }
    const ev: SayadEvent = { id: uid(), date: todayStr(), status: st, note, byUser: me.fullName };
    checks = checks.map(x => x.id === c.id ? { ...x, sayadStatus: st, sayadHistory: [...(x.sayadHistory || []), ev] } : x);
    setData({ checks, sanads, counters });
    showToast(sanadNo ? `${SAYAD_STATUS_LABEL[st]} — سند پیش‌نویس ${sanadNo} صادر شد` : `${SAYAD_STATUS_LABEL[st]} — در تاریخچه صیاد ثبت شد`);
    setSayadFor(null);
  };

  const isOverdue = (c: CheckDoc) => c.status === 'flow' && (() => { const p = parseJ(c.dueDate); return p && (p.jy < today.jy || (p.jy === today.jy && (p.jm < today.jm || (p.jm === today.jm && p.jd < today.jd)))); })();

  const sayadNext = (c: CheckDoc) => SAYAD_TRANSITIONS[c.sayadStatus || 'registered'] || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="check" title={`ثبت چک ${kind === 'incoming' ? 'دریافتی' : 'پرداختی'}`}>
        <div className="form-row">
          <Field label="شماره چک">
            <TextInput className="input mono" value={form.checkNo} onChange={e => setForm({ ...form, checkNo: e.target.value })} />
          </Field>
          <Field label="بانک">
            <Select value={form.bank} onChange={v => setForm({ ...form, bank: v })}
              options={['ملی','ملت','صادرات','تجارت','پارسیان','پاسارگاد','سپه','رفاه','کشاورزی','مسکن','توسعه صادرات','سامان','سینا','رسالت'].map(b => ({ value: b, label: b }))} />
          </Field>
          <Field label={kind === 'incoming' ? 'پرداخت‌کننده (مشتری)' : 'دریافت‌کننده (تأمین‌کننده)'}>
            <SearchableSelect value={form.partnerId} onChange={v => setForm({ ...form, partnerId: v })} options={partnerOptions} />
          </Field>
          <Field label="مبلغ (ریال)">
            <NumberInput value={form.amount} onChange={v => setForm({ ...form, amount: v })} />
          </Field>
        </div>
        <div className="form-row" style={{ marginTop: 12 }}>
          <Field label="تاریخ صدور"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          <Field label="تاریخ سررسید"><DateInput value={form.dueDate} onChange={v => setForm({ ...form, dueDate: v })} /></Field>
          <Field label="شناسه صیادی ۱۶ رقمی (بند ۱۷ — اختیاری)">
            <TextInput className="input mono" value={form.sayadId} onChange={e => setForm({ ...form, sayadId: e.target.value.replace(/[^\d\u06F0-\u06F9]/g, '').slice(0, 16) })} placeholder="۱۶ رقم از بالای برگ چک" />
          </Field>
          <div style={{ gridColumn: 'span 1' }}>
            <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
          </div>
        </div>
        <div className="toolbar">
          <MetalButton icon="save" variant="gold" onClick={save}>ذخیره و صدور سند پیش‌نویس</MetalButton>
          {!!form.sayadId && form.sayadId.length !== 16 && <Badge kind="warn">شناسه صیادی هنوز ۱۶ رقم نیست ({faNum(form.sayadId.length)}/۱۶)</Badge>}
        </div>
      </Panel>

      <Panel icon="journal" title={`چک‌های ${kind === 'incoming' ? 'دریافتی' : 'پرداختی'}`}>
        <table className="table">
          <thead>
            <tr><th>شماره چک</th><th>بانک</th><th>طرف حساب</th><th style={{ width: 100, textAlign: 'left' }}>مبلغ</th><th>سررسید</th><th>وضعیت مالی</th><th>وضعیت صیاد</th><th style={{ width: 250 }}>عملیات</th></tr>
          </thead>
          <tbody>
            {list.map(c => {
              const p = partnerById.get(c.partnerId);
              return (
                <tr key={c.id} style={{ ...(isOverdue(c) ? { boxShadow: 'inset 3px 0 0 var(--danger)' } : {}), ...(c.id === focusDocId ? { outline: '2px solid var(--accent, #d4a017)' } : {}) }}>
                  <td className="mono">{c.checkNo}</td>
                  <td>{c.bank}</td>
                  <td>{p?.title}</td>
                  <td className="num">{faNum(c.amount)}</td>
                  <td className="mono">{c.dueDate}{isOverdue(c) && <span style={{ color: 'var(--danger)' }}> (سررسید گذشته)</span>}</td>
                  <td><Badge kind={STATUS_KIND[c.status]}>{STATUS_LABEL[c.status]}</Badge></td>
                  <td>
                    {c.sayadStatus
                      ? <Badge kind={SAYAD_STATUS_KIND[c.sayadStatus]}>{SAYAD_STATUS_LABEL[c.sayadStatus]}</Badge>
                      : <Badge kind="dim">بدون صیاد</Badge>}
                    {c.sayadId && <div className="mono muted" style={{ fontSize: 10 }}>{c.sayadId}</div>}
                  </td>
                  <td>
                    <div className="toolbar" style={{ gap: 5 }}>
                      {c.status === 'flow' && kind === 'incoming' && (
                        <>
                          <MetalButton size="sm" variant="green" onClick={() => changeStatus(c, 'collected')}>وصول</MetalButton>
                          <MetalButton size="sm" variant="danger" onClick={() => changeStatus(c, 'bounced')}>برگشت</MetalButton>
                        </>
                      )}
                      {c.status === 'flow' && kind === 'outgoing' && (
                        <>
                          <MetalButton size="sm" variant="green" onClick={() => changeStatus(c, 'spent')}>خرج/پرداخت</MetalButton>
                          <MetalButton size="sm" variant="danger" onClick={() => changeStatus(c, 'canceled')}>باطل</MetalButton>
                        </>
                      )}
                      {c.sayadStatus && c.status === 'flow' && !!sayadNext(c).length && <MetalButton size="sm" onClick={() => setSayadFor(c)}>صیاد</MetalButton>}
                      {c.sayadHistory && !!c.sayadHistory.length && <MetalButton size="sm" onClick={() => setHistFor(c)}>تاریخچه</MetalButton>}
                      {c.sanadId && sanadById.get(c.sanadId) && <Badge kind="dim">سند {sanadById.get(c.sanadId)!.no}</Badge>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={8} className="muted">چکی ثبت نشده است</td></tr>}
          </tbody>
        </table>
        <div className="hint-box">
          چرخه مالی چک (بند ۱۹): ثبت → وصول/برگشت/خرج/ابطال — هر تغییر وضعیت مالی «سند خودکار پیش‌نویس» با ارجاع به مبدأ صادر می‌کند و پس از مرتب‌سازی/تائید قطعی می‌شود.
          وضعیت صیاد (بند ۱۷) جدا از وضعیت مالی است و گذارهای مالی آن هم سند می‌سازند؛ چک‌های سررسید گذشته با خط قرمز مشخص شده‌اند.
        </div>
      </Panel>

      {/* گذار وضعیت صیاد — بند ۱۷ */}
      {sayadFor && (
        <Modal title={`وضعیت صیاد — چک ${sayadFor.checkNo}`} onClose={() => setSayadFor(null)}>
          <SayadChangeForm c={sayadFor} onNext={sayadNext(sayadFor)} onApply={applySayad} />
        </Modal>
      )}

      {/* تاریخچه صیاد — بند ۱۷ */}
      {histFor && (
        <Modal title={`تاریخچه صیاد — چک ${histFor.checkNo}`} onClose={() => setHistFor(null)}>
          <table className="table">
            <thead><tr><th>تاریخ</th><th>وضعیت</th><th>توضیح</th><th>ثبت‌کننده</th></tr></thead>
            <tbody>
              {(histFor.sayadHistory || []).map(h => (
                <tr key={h.id}>
                  <td className="mono">{h.date}</td>
                  <td><Badge kind={SAYAD_STATUS_KIND[h.status]}>{SAYAD_STATUS_LABEL[h.status]}</Badge></td>
                  <td>{h.note}</td>
                  <td>{h.byUser || '—'}</td>
                </tr>
              ))}
              {!(histFor.sayadHistory || []).length && <tr><td colSpan={4} className="muted">رخدادی ثبت نشده است</td></tr>}
            </tbody>
          </table>
          {histFor.sayadId && <div className="hint-box">شناسه صیادی: <b className="mono">{histFor.sayadId}</b></div>}
        </Modal>
      )}
    </div>
  );
}

/** فرم تغییر وضعیت صیاد — انتخاب وضعیت مجاز بعدی + توضیح الزامی */
function SayadChangeForm({ c, onNext, onApply }: {
  c: CheckDoc;
  onNext: SayadStatus[];
  onApply: (c: CheckDoc, st: SayadStatus, note: string) => void;
}) {
  const [st, setSt] = useState<SayadStatus>('' as SayadStatus);
  const [note, setNote] = useState('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="hint-box">
        روند صیاد (§۱-۴): صادرکننده ثبت می‌کند ← گیرنده تأیید یا رد می‌کند ← انتقال به غیر ممکن است ← در سررسید ارائه برای وصول.
        وضعیت فعلی: <Badge kind={c.sayadStatus ? SAYAD_STATUS_KIND[c.sayadStatus] : 'dim'}>{c.sayadStatus ? SAYAD_STATUS_LABEL[c.sayadStatus] : 'ثبت‌نشده'}</Badge>
        — گذارهای مالی سند پیش‌نویس می‌سازند.
      </div>
      <Field label="وضعیت بعدی (فقط گذارهای مجاز)">
        <Select value={st} onChange={v => setSt(v as SayadStatus)} options={onNext.map(s => ({ value: s, label: SAYAD_STATUS_LABEL[s] }))} placeholder="انتخاب کنید…" />
      </Field>
      <Field label="توضیح (در تاریخچه صیاد ذخیره می‌شود)">
        <TextInput value={note} onChange={e => setNote(e.target.value)} placeholder="مثلاً: تأیید خریدار در کارپوشه صیاد" />
      </Field>
      <div className="toolbar">
        <MetalButton icon="stamp" variant="gold" disabled={!st} onClick={() => st && onApply(c, st, note)}>ثبت وضعیت صیاد</MetalButton>
      </div>
    </div>
  );
}
