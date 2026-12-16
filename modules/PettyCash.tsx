'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto } from '@/lib/store';
import { PettyDoc, uid, sanadRowsPetty } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge } from '@/components/ui';

const TYPE_LABEL: Record<string, string> = { allocate: 'تخصیص تنخواه', spend: 'هزینه از تنخواه', settle: 'تسویه / برگشت مابقی' };

export default function PettyCash({ params }: { params?: any }) {
  const { data, setData, showToast } = useStore();
  const am = accMap(data.accounts);
  const [form, setForm] = useState({ type: 'allocate', date: todayStr(), accountId: '', amount: 0, desc: '' });

  const leafAccounts = useMemo(() => data.accounts.filter(a => a.isLeaf), [data.accounts]);
  const expenseOptions = leafAccounts.filter(a => a.group === 'expense' && !a.code.startsWith('5101'));
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  const list = [...data.petty].sort((a, b) => b.no - a.no);
  const pettyBalance = am.petty ? leafAccounts.length && 0 : 0;
  const bal = data.sanads.reduce((acc, s) => {
    for (const r of s.rows) {
      if (r.accountId === am.petty) acc += r.bed - r.bes;
    }
    return acc;
  }, 0);

  const save = () => {
    if (!form.amount) { showToast('مبلغ الزامی است', 'bad'); return; }
    if (form.type === 'spend' && !form.accountId) { showToast('برای هزینه، حساب هزینه الزامی است', 'bad'); return; }
    const no = data.counters.petty;
    const doc: PettyDoc = { id: uid(), no, date: form.date, type: form.type as PettyDoc['type'], accountId: form.accountId || am.petty, amount: form.amount, desc: form.desc };
    const auto = addSanadAuto(data, sanadRowsPetty(doc, am), doc.date, `${TYPE_LABEL[form.type]} شماره ${no}`, `تنخواه ${no}`);
    const sanadId = auto.sanad.id;
    setData({ petty: [...data.petty, { ...doc, sanadId }], sanads: auto.sanads, counters: { ...auto.counters, petty: no + 1 } });
    showToast(`${TYPE_LABEL[form.type]} ثبت شد — سند شماره ${auto.sanad.no}`);
    setForm({ type: form.type, date: todayStr(), accountId: '', amount: 0, desc: '' });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="wallet" title="تنخواه‌گردان">
        <div className="hint-box">
          مانده تنخواه‌گردان فعلی: <b style={{ color: 'var(--accent)' }}>{faNum(bal)}</b> ریال (بدهکار یعنی در اختیار تنخواه‌دار).
          <br />روال استاندارد تنخواه: تخصیص از صندوق → هزینه از تنخواه → تسویه/برگشت مابقی به صندوق.
        </div>
        <div className="form-row">
          <Field label="نوع عملیات">
            <Select value={form.type} onChange={v => setForm({ ...form, type: v })}
              options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
          </Field>
          {form.type === 'spend' ? (
            <Field label="حساب هزینه">
              <Select value={form.accountId} onChange={v => setForm({ ...form, accountId: v })} options={expenseOptions.map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
            </Field>
          ) : (
            <Field label="تنخواه‌گردان">
              <Select disabled value={am.petty} onChange={() => {}} options={leafAccounts.filter(a => a.id === am.petty).map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
            </Field>
          )}
          <Field label="مبلغ (ریال)">
            <NumberInput value={form.amount} onChange={v => setForm({ ...form, amount: v })} />
          </Field>
          <Field label="تاریخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
        </div>
        <div className="toolbar" style={{ marginTop: 12 }}>
          <div style={{ flex: 1 }}>
            <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
          </div>
          <MetalButton icon="save" variant="gold" onClick={save}>ثبت</MetalButton>
        </div>
      </Panel>

      <Panel icon="journal" title="گردش تنخواه">
        <table className="table">
          <thead>
            <tr><th>شماره</th><th>تاریخ</th><th>نوع</th><th style={{ width: 130, textAlign: 'left' }}>مبلغ</th><th>شرح</th><th>سند</th></tr>
          </thead>
          <tbody>
            {list.map(d => (
              <tr key={d.id}>
                <td className="mono">{d.no}</td>
                <td className="mono">{d.date}</td>
                <td>{TYPE_LABEL[d.type]}</td>
                <td className="num">{faNum(d.amount)}</td>
                <td>{d.desc}</td>
                <td>{d.sanadId && sanadById.get(d.sanadId) ? <Badge kind="info">سند {sanadById.get(d.sanadId)!.no}</Badge> : '—'}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={6} className="muted">موردی ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
