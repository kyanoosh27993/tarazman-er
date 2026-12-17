'use client';

import React, { useState } from 'react';
import { useStore } from '@/lib/store';
import { Partner, uid } from '@/lib/rules';
import { faNumOpt } from '@/lib/format';
import { MetalButton, Panel, Field, TextInput, Select, Badge, Modal } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
import SearchableSelect from '@/components/SearchableSelect';

const TYPE_LABEL: Record<string, string> = { customer: 'مشتری', supplier: 'تأمین‌کننده', both: 'مشتری و تأمین‌کننده' };

/* ستون‌های استاندارد قانون لیست‌ها (بند ۱۰) */
const COLS: DataCol<Partner>[] = [
  { key: 'code', label: 'کد', width: 90, render: p => <span className="mono">{p.code}</span> },
  { key: 'title', label: 'عنوان' },
  {
    key: 'type', label: 'نوع', width: 150,
    render: p => <Badge kind={p.type === 'customer' ? 'info' : p.type === 'supplier' ? 'warn' : 'ok'}>{TYPE_LABEL[p.type]}</Badge>,
    val: p => TYPE_LABEL[p.type],
  },
  { key: 'phone', label: 'تلفن', width: 130, render: p => (p.phone ? <span className="mono">{faNumOpt(p.phone)}</span> : ''), val: p => p.phone },
  { key: 'nationalId', label: 'شناسه ملی / کد ملی', width: 150, render: p => (p.nationalId ? <span className="mono">{faNumOpt(p.nationalId)}</span> : ''), val: p => p.nationalId },
  { key: 'personType', label: 'نوع شخص (بند ۹)', width: 100, render: p => (p.personType ? <Badge kind={p.personType === 'legal' ? 'info' : 'dim'}>{p.personType === 'legal' ? 'حقوقی' : 'حقیقی'}</Badge> : <span className="muted">—</span>), val: p => (p.personType === 'legal' ? 'حقوقی' : p.personType === 'real' ? 'حقیقی' : '') },
  { key: 'economicCode', label: 'کد اقتصادی (بند ۹)', width: 140, render: p => (p.economicCode ? <span className="mono">{faNumOpt(p.economicCode)}</span> : ''), val: p => p.economicCode || '' },
];

export default function Partners() {
  const { data, setData, showToast } = useStore();
  const [editing, setEditing] = useState<Partner | null>(null);
  const [form, setForm] = useState({ code: '', title: '', type: 'customer', phone: '', nationalId: '', personType: 'real', economicCode: '', address: '', postalCode: '' });

  const startNew = () => {
    const code = `P-${String(data.partners.length + 1).padStart(2, '0')}`;
    setForm({ code, title: '', type: 'customer', phone: '', nationalId: '', personType: 'real', economicCode: '', address: '', postalCode: '' });
    setEditing({ id: '', code, title: '', type: 'customer', phone: '', nationalId: '' });
  };
  const startEdit = (p: Partner) => {
    setForm({ code: p.code, title: p.title, type: p.type, phone: p.phone, nationalId: p.nationalId, personType: p.personType || 'real', economicCode: p.economicCode || '', address: p.address || '', postalCode: p.postalCode || '' });
    setEditing(p);
  };
  const save = () => {
    if (!form.title.trim()) { showToast('عنوان شخص/شرکت الزامی است', 'bad'); return; }
    if (editing?.id) {
      setData({ partners: data.partners.map(x => x.id === editing.id ? { ...x, ...form, type: form.type as Partner['type'], personType: form.personType as Partner['personType'] } : x) });
      showToast('طرف حساب ویرایش شد');
    } else {
      setData({ partners: [...data.partners, { id: uid(), ...form, type: form.type as Partner['type'], personType: form.personType as Partner['personType'] }] });
      showToast('طرف حساب ثبت شد');
    }
    setEditing(null);
  };
  const del = (p: Partner) => {
    if (data.invoices.some(i => i.partnerId === p.id) || data.checks.some(c => c.partnerId === p.id)) {
      showToast('در اسناد استفاده شده و قابل حذف نیست', 'bad'); return;
    }
    if (!window.confirm(`«${p.title}» حذف شود؟`)) return;
    setData({ partners: data.partners.filter(x => x.id !== p.id) });
    showToast('حذف شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel
        icon="users"
        title="طرف حساب‌ها (مشتریان و تأمین‌کنندگان)"
        actions={<MetalButton icon="plus" variant="gold" onClick={startNew}>طرف حساب جدید</MetalButton>}
      >
        <DataList
          rows={data.partners}
          rowKey={p => p.id}
          columns={COLS}
          storageKey="partners"
          emptyText="طرف حسابی ثبت نشده است"
          renderActions={p => (
            <div className="toolbar" style={{ gap: 5 }}>
              <MetalButton size="icon" icon="edit" onClick={() => startEdit(p)} title="ویرایش" />
              <MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(p)} title="حذف" />
            </div>
          )}
        />
        <div className="hint-box">این اطلاعات همان فیلدهای صورتحساب نوع اول سامانه مودیان است (شناسه ملی، کد ملی/کد پستی، تلفن) و در ماژول مودیان مستقیماً استفاده می‌شود. این لیست طبق «قانون لیست‌ها» (بند ۱۰) ساخته شده است.</div>
      </Panel>

      {editing && (
        <Modal title={editing.id ? 'ویرایش طرف حساب' : 'طرف حساب جدید'} onClose={() => setEditing(null)}>
          <div className="grid-2">
            <Field label="کد"><TextInput className="input mono" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="عنوان شخص / شرکت"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="نوع">
              <SearchableSelect
                value={form.type}
                onChange={v => setForm({ ...form, type: v })}
                options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label, keywords: [value] }))}
              />
            </Field>
            <Field label="تلفن"><TextInput className="input mono" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="۰۲۱۳۳۴۴۵۵۶۶" /></Field>
            <Field label="شناسه ملی / کد ملی"><TextInput className="input mono" value={form.nationalId} onChange={e => setForm({ ...form, nationalId: e.target.value })} /></Field>
            <Field label="نوع شخص (صورتحساب رسمی — بند ۹)">
              <Select value={form.personType} onChange={v => setForm({ ...form, personType: v })}
                options={[{ value: 'real', label: 'شخص حقیقی' }, { value: 'legal', label: 'شخص حقوقی' }]} />
            </Field>
            <Field label="کد اقتصادی (در صورتحساب رسمی برای اشخاص حقوقی و صاحبان مشاغل)">
              <TextInput className="input mono" value={form.economicCode} onChange={e => setForm({ ...form, economicCode: e.target.value })} />
            </Field>
            <div style={{ gridColumn: 'span 2' }}>
              <Field label="نشانی کامل (صورتحساب رسمی — بند ۹)">
                <TextInput value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
              </Field>
            </div>
            <Field label="کدپستی"><TextInput className="input mono" value={form.postalCode} onChange={e => setForm({ ...form, postalCode: e.target.value })} /></Field>
          </div>
          <div className="hint-box">این فیلدها همان مشخصات الزامی صورتحساب رسمی مورد قبول اداره دارایی و سامانه مودیان است (بند ۹ پلن ۰۲): نوع شخص، کد اقتصادی، نشانی و کدپستی.</div>
          <div className="toolbar" style={{ marginTop: 14 }}>
            <MetalButton icon="save" variant="gold" onClick={save}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setEditing(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
