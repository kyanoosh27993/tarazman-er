'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto } from '@/lib/store';
import { CheckDoc, CheckStatus, uid, sanadRowsCheck } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, parseJ, todayJ, cmpDate } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge } from '@/components/ui';

const STATUS_LABEL: Record<CheckStatus, string> = { flow: 'در جریان وصول', collected: 'وصول شده', bounced: 'برگشتی', spent: 'خرج شده', canceled: 'باطل' };
const STATUS_KIND: Record<CheckStatus, 'info' | 'ok' | 'bad' | 'warn'> = { flow: 'info', collected: 'ok', bounced: 'bad', spent: 'warn', canceled: 'dim' as any };

export default function Checks({ params }: { params?: any }) {
  const kind: 'incoming' | 'outgoing' = params?.kind === 'outgoing' ? 'outgoing' : 'incoming';
  const { data, setData, showToast } = useStore();
  const am = accMap(data.accounts);
  const [form, setForm] = useState({ checkNo: '', bank: '', date: todayStr(), dueDate: todayStr(), partnerId: '', amount: 0, desc: '' });

  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const partnerOptions = data.partners
    .filter(p => p.type === (kind === 'incoming' ? 'customer' : 'supplier') || p.type === 'both')
    .map(p => ({ value: p.id, label: `${p.code} — ${p.title}` }));
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);
  const today = todayJ();

  const list = data.checks.filter(c => c.kind === kind).sort((a, b) => b.no - a.no);

  const save = () => {
    if (!form.checkNo || !form.partnerId || !form.amount) { showToast('شماره چک، طرف حساب و مبلغ الزامی است', 'bad'); return; }
    const no = data.checks.reduce((m, c) => Math.max(m, c.no), 0) + 1;
    const doc: CheckDoc = {
      id: uid(), no, checkNo: form.checkNo, bank: form.bank, date: form.date, dueDate: form.dueDate,
      kind, amount: form.amount, partnerId: form.partnerId, desc: form.desc, status: 'flow',
    };
    const auto = addSanadAuto(data, sanadRowsCheck(doc, 'issue', am), doc.date, `چک ${kind === 'incoming' ? 'دریافتی' : 'پرداختی'} شماره ${doc.checkNo}`, `چک ${no}`);
    const sanadId = auto.sanad.id;
    setData({ checks: [...data.checks, { ...doc, sanadId }], sanads: auto.sanads, counters: auto.counters });
    showToast(`چک ثبت شد و سند شماره ${auto.sanad.no} صادر شد`);
    setForm({ checkNo: '', bank: '', date: todayStr(), dueDate: todayStr(), partnerId: '', amount: 0, desc: '' });
  };

  const changeStatus = (c: CheckDoc, status: CheckStatus) => {
    if (c.status !== 'flow') { showToast('چک‌های نهایی قابل تغییر نیستند', 'bad'); return; }
    if (status === 'collected' && !window.confirm('چک وصول شود و سند وصول صادر شود؟')) return;
    if (status === 'bounced' && !window.confirm('چک برگشت بخورد و سند برگشت صادر شود؟')) return;
    const action = status === 'collected' ? 'collect' : status === 'bounced' ? 'bounce' : null;
    if (action) {
      const auto = addSanadAuto(data, sanadRowsCheck(c, action as any, am), c.date, `${STATUS_LABEL[status]} چک ${c.checkNo}`, `وضعیت چک ${c.no}`);
      setData({ checks: data.checks.map(x => x.id === c.id ? { ...x, status, sanadId: auto.sanad.id } : x), sanads: auto.sanads, counters: auto.counters });
    } else {
      setData({ checks: data.checks.map(x => x.id === c.id ? { ...x, status } : x) });
    }
    showToast(`وضعیت چک: ${STATUS_LABEL[status]}`);
  };

  const isOverdue = (c: CheckDoc) => c.status === 'flow' && (() => { const p = parseJ(c.dueDate); return p && (p.jy < today.jy || (p.jy === today.jy && (p.jm < today.jm || (p.jm === today.jm && p.jd < today.jd)))); })();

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
            <Select value={form.partnerId} onChange={v => setForm({ ...form, partnerId: v })} options={partnerOptions} />
          </Field>
          <Field label="مبلغ (ریال)">
            <NumberInput value={form.amount} onChange={v => setForm({ ...form, amount: v })} />
          </Field>
        </div>
        <div className="form-row" style={{ marginTop: 12 }}>
          <Field label="تاریخ صدور"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          <Field label="تاریخ سررسید"><DateInput value={form.dueDate} onChange={v => setForm({ ...form, dueDate: v })} /></Field>
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
          </div>
        </div>
        <div className="toolbar">
          <MetalButton icon="save" variant="gold" onClick={save}>ذخیره و صدور سند</MetalButton>
        </div>
      </Panel>

      <Panel icon="journal" title={`چک‌های ${kind === 'incoming' ? 'دریافتی' : 'پرداختی'}`}>
        <table className="table">
          <thead>
            <tr><th>شماره چک</th><th>بانک</th><th>طرف حساب</th><th style={{ width: 100, textAlign: 'left' }}>مبلغ</th><th>سررسید</th><th>وضعیت</th><th style={{ width: 210 }}>عملیات</th></tr>
          </thead>
          <tbody>
            {list.map(c => {
              const p = partnerById.get(c.partnerId);
              return (
                <tr key={c.id} style={isOverdue(c) ? { boxShadow: 'inset 3px 0 0 var(--danger)' } : undefined}>
                  <td className="mono">{c.checkNo}</td>
                  <td>{c.bank}</td>
                  <td>{p?.title}</td>
                  <td className="num">{faNum(c.amount)}</td>
                  <td className="mono">{c.dueDate}{isOverdue(c) && <span style={{ color: 'var(--danger)' }}> (سررسید گذشته)</span>}</td>
                  <td><Badge kind={STATUS_KIND[c.status]}>{STATUS_LABEL[c.status]}</Badge></td>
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
                      {c.sanadId && sanadById.get(c.sanadId) && <Badge kind="dim">سند {sanadById.get(c.sanadId)!.no}</Badge>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={7} className="muted">چکی ثبت نشده است</td></tr>}
          </tbody>
        </table>
        <div className="hint-box">
          چرخه وضعیت چک دریافتی: در جریان وصول → وصول شده / برگشتی (هر تغییر سند خودکار دارد).
          چک پرداختی: در جریان → خرج شده / باطل. چک‌های سررسید گذشته با خط قرمز مشخص شده‌اند.
        </div>
      </Panel>
    </div>
  );
}
