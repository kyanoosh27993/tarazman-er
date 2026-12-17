'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import { GuaranteeDoc, GUAR_KIND_LABEL, uid, sanadRowsGuarantee, sanadRowsGuaranteeRelease, accountBalance, hasPerm } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge, Modal } from '@/components/ui';
import SearchableSelect from '@/components/SearchableSelect';

/* موج ۵ — بند ۱۸: اسناد تضمینی (چک/سفته/ضمانت‌نامه دریافتی/پرداختی) در حساب‌های انتظامی گروه ۸
   مأخذ §۱-۵: حساب کنترلی/یادداشت بدون اثر بر سود و زیان؛ آزادسازی = سند معکوس */

const TYPE_LABEL = { received: 'دریافتی (دیگران نزد ما)', issued: 'پرداختی (ما نزد دیگران)' } as const;

export default function Guarantees() {
  const { data, setData, settings, showToast } = useStore();
  const am = accMap(data.accounts);
  const me = currentPerms({ settings, data });
  const canCreate = hasPerm(me.perms, 'create', 'guarantee');
  const canDelete = hasPerm(me.perms, 'delete', 'guarantee');
  const canUpdate = hasPerm(me.perms, 'update', 'guarantee');
  const [form, setForm] = useState<{ type: 'received' | 'issued'; kind: GuaranteeDoc['kind']; refNo: string; bank: string; partnerId: string; amount: number; date: string; dueDate: string; desc: string }>(
    { type: 'received', kind: 'cheque', refNo: '', bank: '', partnerId: '', amount: 0, date: todayStr(), dueDate: '', desc: '' });
  const [releaseFor, setReleaseFor] = useState<GuaranteeDoc | null>(null);
  const [releaseNote, setReleaseNote] = useState('');
  const [releaseDate, setReleaseDate] = useState(todayStr());
  const [filterType, setFilterType] = useState<'all' | 'received' | 'issued'>('all');

  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const partnerOptions = data.partners.map(p => ({ value: p.id, label: `${p.code} — ${p.title}` }));
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  /* مانده حساب‌های انتظامی — از اسناد قطعی/قفل و پیش‌نویس (بند ۱۸: کنترلی) */
  const balRecv = accountBalance(data.sanads, am.guarRecv);
  const balIssued = accountBalance(data.sanads, am.guarIssued) * -1; // بستانکار مثبت
  const balCounter = Math.abs(accountBalance(data.sanads, am.guarCounter));

  const list = data.guarantees
    .filter(g => filterType === 'all' ? true : g.type === filterType)
    .sort((a, b) => b.no - a.no);

  const save = () => {
    if (!canCreate) { showToast('پرمیشن ثبت تضمین را ندارید (create.guarantee)', 'bad'); return; }
    if (!form.refNo || !form.partnerId || !form.amount) { showToast('شماره سند تضمینی، طرف حساب و مبلغ الزامی است', 'bad'); return; }
    if (!am.guarRecv || !am.guarIssued || !am.guarCounter) { showToast('حساب‌های انتظامی گروه ۸ یافت نشد — کدینگ حساب‌ها را بررسی کنید', 'bad'); return; }
    const no = data.counters.guar;
    const doc: GuaranteeDoc = {
      id: uid(), no, date: form.date, type: form.type, kind: form.kind, refNo: form.refNo, bank: form.bank,
      partnerId: form.partnerId, amount: form.amount, dueDate: form.dueDate || undefined, desc: form.desc, status: 'held',
    };
    const auto = addSanadAuto(data, sanadRowsGuarantee(doc, am), doc.date, `ثبت ${GUAR_KIND_LABEL[doc.kind]} ${TYPE_LABEL[doc.type].split(' ')[0]} شماره ${doc.refNo} — حساب انتظامی (بند ۱۸)`, `تضمین ${no} — مبدأ: ثبت ${GUAR_KIND_LABEL[doc.kind]} ${doc.refNo}`);
    setData({
      guarantees: [...data.guarantees, { ...doc, sanadId: auto.sanad.id }],
      sanads: auto.sanads,
      counters: { ...auto.counters, guar: no + 1 },
    });
    showToast(`${GUAR_KIND_LABEL[doc.kind]} در حساب انتظامی ثبت شد — سند پیش‌نویس ${auto.sanad.no}`);
    setForm({ ...form, refNo: '', amount: 0, desc: '' });
  };

  /* آزادسازی/برگشت تضمین = سند معکوس (بند ۱۸ — §۱-۵) */
  const doRelease = () => {
    const g = releaseFor;
    if (!g) return;
    if (!canUpdate) { showToast('پرمیشن آزادسازی تضمین را ندارید (update.guarantee)', 'bad'); return; }
    if (!releaseNote.trim()) { showToast('دلیل آزادسازی الزامی است', 'bad'); return; }
    const auto = addSanadAuto(data, sanadRowsGuaranteeRelease(g, am), releaseDate, `آزادسازی ${GUAR_KIND_LABEL[g.kind]} شماره ${g.refNo} — سند معکوس انتظامی (بند ۱۸)`, `تضمین ${g.no} — مبدأ: آزادسازی ${g.refNo}`);
    setData({
      guarantees: data.guarantees.map(x => x.id === g.id ? { ...x, status: 'released' as const, releaseSanadId: auto.sanad.id, releaseDate, releaseNote } : x),
      sanads: auto.sanads, counters: auto.counters,
    });
    showToast(`آزادسازی ثبت شد — سند معکوس پیش‌نویس ${auto.sanad.no}`);
    setReleaseFor(null); setReleaseNote('');
  };

  const del = (g: GuaranteeDoc) => {
    if (!canDelete) { showToast('پرمیشن حذف تضمین را ندارید', 'bad'); return; }
    const used = g.status === 'released';
    if (!window.confirm(`${GUAR_KIND_LABEL[g.kind]} شماره ${g.refNo} و سند${used ? 'ها' : ''} آن حذف شود؟`)) return;
    const delIds = new Set([g.sanadId, g.releaseSanadId].filter(Boolean) as string[]);
    setData({ guarantees: data.guarantees.filter(x => x.id !== g.id), sanads: data.sanads.filter(s => !delIds.has(s.id)) });
    showToast('حذف شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="lock" title="ثبت سند تضمینی در حساب‌های انتظامی (بند ۱۸)">
        <div className="form-row">
          <Field label="نوع تضمین">
            <Select value={form.type} onChange={v => setForm({ ...form, type: v as 'received' | 'issued' })}
              options={[{ value: 'received', label: 'دریافتی — دیگران نزد ما (8101)' }, { value: 'issued', label: 'پرداختی — ما نزد دیگران (8102)' }]} />
          </Field>
          <Field label="جنس سند">
            <Select value={form.kind} onChange={v => setForm({ ...form, kind: v as GuaranteeDoc['kind'] })}
              options={[{ value: 'cheque', label: 'چک تضمینی' }, { value: 'promissory', label: 'سفته' }, { value: 'letter', label: 'ضمانت‌نامه بانکی' }]} />
          </Field>
          <Field label="شماره سند تضمینی">
            <TextInput className="input mono" value={form.refNo} onChange={e => setForm({ ...form, refNo: e.target.value })} />
          </Field>
          <Field label="بانک / صادرکننده">
            <TextInput value={form.bank} onChange={e => setForm({ ...form, bank: e.target.value })} />
          </Field>
        </div>
        <div className="form-row" style={{ marginTop: 12 }}>
          <Field label="طرف حساب (طرف تضمین)">
            <SearchableSelect value={form.partnerId} onChange={v => setForm({ ...form, partnerId: v })} options={partnerOptions} />
          </Field>
          <Field label="مبلغ (ریال)">
            <NumberInput value={form.amount} onChange={v => setForm({ ...form, amount: v })} />
          </Field>
          <Field label="تاریخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          <Field label="سررسید (اختیاری)"><DateInput value={form.dueDate} onChange={v => setForm({ ...form, dueDate: v })} /></Field>
        </div>
        <div className="form-row" style={{ marginTop: 12 }}>
          <div style={{ gridColumn: 'span 4' }}>
            <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
          </div>
        </div>
        <div className="toolbar">
          <MetalButton icon="save" variant="gold" onClick={save}>ثبت در انتظامی و صدور سند پیش‌نویس</MetalButton>
        </div>
      </Panel>

      <Panel icon="layers" title="مانده حساب‌های انتظامی تضمینی (گروه ۸ — بدون اثر بر سود و زیان)">
        <div className="form-row">
          <div className="stat-box"><div className="label">8101 — اسناد تضمینی دریافتی (بدهکار)</div><div className="value num">{faNum(balRecv)}</div></div>
          <div className="stat-box"><div className="label">8102 — اسناد تضمینی پرداختی (بستانکار)</div><div className="value num">{faNum(balIssued)}</div></div>
          <div className="stat-box"><div className="label">8103 — طرف حساب انتظامی</div><div className="value num">{faNum(balCounter)}</div></div>
        </div>
        <div className="hint-box">
          اسناد تضمینی فقط در حساب‌های انتظامی (کنترلی/یادداشت) ثبت می‌شوند و در سود و زیان و صورت وضعیت مالی اثر ندارند (مأخذ §۱-۵).
          آزادسازی هر تضمین «سند معکوس» می‌سازد.
        </div>
      </Panel>

      <Panel icon="journal" title="اسناد تضمینی"
        actions={
          <Select value={filterType} onChange={v => setFilterType(v as any)} options={[
            { value: 'all', label: 'همه' }, { value: 'received', label: 'دریافتی' }, { value: 'issued', label: 'پرداختی' },
          ]} />
        }>
        <table className="table">
          <thead>
            <tr><th>#</th><th>جنس</th><th>شماره سند</th><th>بانک/صادرکننده</th><th>طرف حساب</th><th style={{ width: 110, textAlign: 'left' }}>مبلغ</th><th>تاریخ</th><th>سررسید</th><th>وضعیت</th><th style={{ width: 190 }}>عملیات</th></tr>
          </thead>
          <tbody>
            {list.map(g => {
              const p = partnerById.get(g.partnerId);
              return (
                <tr key={g.id}>
                  <td className="mono">{faNum(g.no)}</td>
                  <td>{GUAR_KIND_LABEL[g.kind]} <Badge kind={g.type === 'received' ? 'info' : 'warn'}>{g.type === 'received' ? 'دریافتی' : 'پرداختی'}</Badge></td>
                  <td className="mono">{g.refNo}</td>
                  <td>{g.bank || '—'}</td>
                  <td>{p?.title || '—'}</td>
                  <td className="num">{faNum(g.amount)}</td>
                  <td className="mono">{g.date}</td>
                  <td className="mono">{g.dueDate || '—'}</td>
                  <td>
                    {g.status === 'held'
                      ? <Badge kind="info">نزد ما</Badge>
                      : <Badge kind="dim">آزادشده {g.releaseDate ? `— ${g.releaseDate}` : ''}</Badge>}
                    {g.status === 'released' && g.releaseNote && <div className="muted" style={{ fontSize: 11 }}>{g.releaseNote}</div>}
                  </td>
                  <td>
                    <div className="toolbar" style={{ gap: 5 }}>
                      {g.status === 'held' && <MetalButton size="sm" variant="gold" onClick={() => { setReleaseFor(g); setReleaseDate(todayStr()); }}>آزادسازی</MetalButton>}
                      {g.sanadId && sanadById.get(g.sanadId) && <Badge kind="dim">سند {sanadById.get(g.sanadId)!.no}</Badge>}
                      {g.releaseSanadId && sanadById.get(g.releaseSanadId) && <Badge kind="dim">معکوس {sanadById.get(g.releaseSanadId)!.no}</Badge>}
                      <MetalButton size="sm" variant="danger" onClick={() => del(g)}>حذف</MetalButton>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={10} className="muted">سند تضمینی ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>

      {releaseFor && (
        <Modal title={`آزادسازی ${GUAR_KIND_LABEL[releaseFor.kind]} شماره ${releaseFor.refNo}`} onClose={() => setReleaseFor(null)}>
          <div className="hint-box">آزادسازی/برگشت تضمین، «سند معکوس» سند ثبت را صادر می‌کند (بند ۱۸). مبلغ: {faNum(releaseFor.amount)} ریال</div>
          <Field label="تاریخ آزادسازی"><DateInput value={releaseDate} onChange={setReleaseDate} /></Field>
          <Field label="دلیل آزادسازی (الزامی)">
            <TextInput value={releaseNote} onChange={e => setReleaseNote(e.target.value)} placeholder="مثلاً: پایان تعهد قرارداد و برگشت چک تضمینی" />
          </Field>
          <div className="toolbar">
            <MetalButton icon="exchange" variant="gold" onClick={doRelease}>صدور سند معکوس و آزادسازی</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
