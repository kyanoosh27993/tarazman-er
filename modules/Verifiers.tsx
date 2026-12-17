'use client';

/* تأییدکنندگان خروجی — افزونه FORM_VERIFIERS (بسته قدرتمند)
   صفحه /panel/exportVerifiers: جدول «فرم | نام | سمت»
   تعریف می‌کند خروجی چاپی هر فرم باید توسط چه سمت/نامی تایید شود.
   مأخذ: docs/15-access-control.md §8 + docs/17-forms-accounting.md */

import React, { useState } from 'react';
import { useStore, currentPerms } from '@/lib/store';
import { Verifier, VerifierForm, VERIFIER_FORMS, uid } from '@/lib/rules';
import { MetalButton, Panel, Field, TextInput, Select, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

const FORM_KEYS = Object.keys(VERIFIER_FORMS) as VerifierForm[];

export default function Verifiers() {
  const { data, setData, showToast, settings } = useStore();
  const { perms } = currentPerms({ settings, data });
  const canCreate = perms.includes('*.*') || perms.some(p => p.startsWith('create.'));
  const canDelete = perms.includes('*.*') || perms.some(p => p.startsWith('delete.'));
  const [form, setForm] = useState({ form: 'invoiceSell' as VerifierForm, name: '', position: '' });
  const [filter, setFilter] = useState<'' | VerifierForm>('');

  const add = () => {
    if (!form.name.trim() || !form.position.trim()) { showToast('نام و سمت الزامی است', 'bad'); return; }
    if (!canCreate) { showToast('پرمیشن ایجاد تأییدکننده را ندارید', 'bad'); return; }
    const v: Verifier = { id: uid(), form: form.form, name: form.name.trim(), position: form.position.trim() };
    setData({ verifiers: [...data.verifiers, v] });
    setForm({ ...form, name: '', position: '' });
    showToast('تأییدکننده ثبت شد — در خروجی چاپی نمایش داده می‌شود');
  };

  const del = (id: string) => {
    if (!canDelete) { showToast('پرمیشن حذف تأییدکننده را ندارید', 'bad'); return; }
    setData({ verifiers: data.verifiers.filter(v => v.id !== id) });
    showToast('حذف شد');
  };

  const list = data.verifiers.filter(v => !filter || v.form === filter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="stamp" title="تأییدکنندگان خروجی — افزونه FORM_VERIFIERS (بسته قدرتمند)">
        <div className="hint-box">
          مثل صفحه «تایید کنندگان خروجی» برنامه‌های مالی مرجع (<span className="mono">/panel/exportVerifiers</span>):
          مشخص کنید خروجی چاپی هر فرم باید توسط چه نام/سمتی تایید شود — این اطلاعات به‌صورت
          «مهر دیجیتال» پایین خروجی رسمی فاکتورها، اسناد و لیست حقوق چاپ می‌شود.
        </div>
        <div className="form-row" style={{ marginTop: 10 }}>
          <Field label="فرم">
            <Select value={form.form} onChange={v => setForm({ ...form, form: v as VerifierForm })}
              options={FORM_KEYS.map(k => ({ value: k, label: VERIFIER_FORMS[k] }))} />
          </Field>
          <Field label="نام"><TextInput value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="مثال: واحد حسابداری" /></Field>
          <Field label="سمت"><TextInput value={form.position} onChange={e => setForm({ ...form, position: e.target.value })} placeholder="مثال: مدیر مالی" /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <MetalButton icon="plus" variant="gold" onClick={add}>افزودن</MetalButton>
          </div>
        </div>
      </Panel>

      <Panel icon="users" title="فهرست تأییدکنندگان"
        actions={
          <div className="toolbar">
            <Select value={filter} onChange={v => setFilter(v as any)}
              options={[{ value: '', label: 'همه فرم‌ها' }, ...FORM_KEYS.map(k => ({ value: k, label: VERIFIER_FORMS[k] }))]} />
          </div>
        }
      >
        {/* موج ۳ (DEC-32 — T-R15-1): مهاجرت به DataList — سرچ/سورت/صفحه‌بندی قانونی بند ۱۰ */}
        <DataList
          rows={list}
          columns={[
            { key: 'form', label: 'فرم', width: 190, render: v => <Badge kind="info">{VERIFIER_FORMS[v.form]}</Badge>, val: v => VERIFIER_FORMS[v.form] },
            { key: 'name', label: 'نام' },
            { key: 'position', label: 'سمت', width: 170 },
          ] as DataCol<Verifier>[]}
          rowKey={v => v.id}
          emptyText="تأییدکننده‌ای ثبت نشده است"
          storageKey="verifiers"
          renderActions={v => (
            <MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(v.id)} />
          )}
        />
      </Panel>
    </div>
  );
}
