'use client';

import React, { useState } from 'react';
import { useStore } from '@/lib/store';
import { Partner, uid } from '@/lib/rules';
import { faNumOpt } from '@/lib/format';
import { MetalButton, Panel, Field, TextInput, Select, Badge, Modal } from '@/components/ui';

const TYPE_LABEL: Record<string, string> = { customer: 'مشتری', supplier: 'تأمین‌کننده', both: 'مشتری و تأمین‌کننده' };

export default function Partners() {
  const { data, setData, showToast } = useStore();
  const [editing, setEditing] = useState<Partner | null>(null);
  const [form, setForm] = useState({ code: '', title: '', type: 'customer', phone: '', nationalId: '' });

  const startNew = () => {
    const code = `P-${String(data.partners.length + 1).padStart(2, '0')}`;
    setForm({ code, title: '', type: 'customer', phone: '', nationalId: '' });
    setEditing({ id: '', code, title: '', type: 'customer', phone: '', nationalId: '' });
  };
  const startEdit = (p: Partner) => {
    setForm({ code: p.code, title: p.title, type: p.type, phone: p.phone, nationalId: p.nationalId });
    setEditing(p);
  };
  const save = () => {
    if (!form.title.trim()) { showToast('عنوان شخص/شرکت الزامی است', 'bad'); return; }
    if (editing?.id) {
      setData({ partners: data.partners.map(x => x.id === editing.id ? { ...x, ...form, type: form.type as Partner['type'] } : x) });
      showToast('طرف حساب ویرایش شد');
    } else {
      setData({ partners: [...data.partners, { id: uid(), ...form, type: form.type as Partner['type'] }] });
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
        <table className="table">
          <thead>
            <tr><th>کد</th><th>عنوان</th><th>نوع</th><th>تلفن</th><th>شناسه ملی / کد ملی</th><th style={{ width: 100 }}>عملیات</th></tr>
          </thead>
          <tbody>
            {data.partners.map(p => (
              <tr key={p.id}>
                <td className="mono">{p.code}</td>
                <td>{p.title}</td>
                <td><Badge kind={p.type === 'customer' ? 'info' : p.type === 'supplier' ? 'warn' : 'ok'}>{TYPE_LABEL[p.type]}</Badge></td>
                <td className="mono">{p.phone && faNumOpt(p.phone)}</td>
                <td className="mono">{p.nationalId && faNumOpt(p.nationalId)}</td>
                <td>
                  <div className="toolbar" style={{ gap: 5 }}>
                    <MetalButton size="icon" icon="edit" onClick={() => startEdit(p)} />
                    <MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(p)} />
                  </div>
                </td>
              </tr>
            ))}
            {!data.partners.length && <tr><td colSpan={6} className="muted">طرف حسابی ثبت نشده است</td></tr>}
          </tbody>
        </table>
        <div className="hint-box">این اطلاعات همان فیلدهای صورتحساب نوع اول سامانه مودیان است (شناسه ملی، کد ملی/کد پستی، تلفن) و در ماژول مودیان مستقیماً استفاده می‌شود.</div>
      </Panel>

      {editing && (
        <Modal title={editing.id ? 'ویرایش طرف حساب' : 'طرف حساب جدید'} onClose={() => setEditing(null)}>
          <div className="grid-2">
            <Field label="کد"><TextInput className="input mono" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="عنوان شخص / شرکت"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="نوع">
              <Select value={form.type} onChange={v => setForm({ ...form, type: v })}
                options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
            </Field>
            <Field label="تلفن"><TextInput className="input mono" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="۰۲۱۳۳۴۴۵۵۶۶" /></Field>
            <Field label="شناسه ملی / کد ملی"><TextInput className="input mono" value={form.nationalId} onChange={e => setForm({ ...form, nationalId: e.target.value })} /></Field>
          </div>
          <div className="toolbar" style={{ marginTop: 14 }}>
            <MetalButton icon="save" variant="gold" onClick={save}>ذخیره</MetalButton>
            <MetalButton icon="x" variant="dark" onClick={() => setEditing(null)}>انصراف</MetalButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
