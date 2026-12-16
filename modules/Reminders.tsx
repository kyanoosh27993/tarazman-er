'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Reminder, autoReminders, uid } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, parseJ, jToG, gToJ, longDate } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, DateInput, Badge } from '@/components/ui';

const REF_TITLE: Record<string, string> = {
  checks: 'چک‌ها', invoice: 'فاکتور فروش', reports: 'گزارش‌ها', payroll: 'حقوق و دستمزد',
};

export default function Reminders() {
  const { data, setData, showToast, openModule } = useStore();
  const today = todayStr();

  const auto = useMemo(() => autoReminders(data, { jy: parseJ(today)!.jy, jm: parseJ(today)!.jm, jd: parseJ(today)!.jd }), [data, today]);

  const [form, setForm] = useState({ title: '', date: '', note: '' });

  const addCustom = () => {
    if (!form.title.trim()) { showToast('عنوان یادآوری الزامی است', 'bad'); return; }
    if (!form.date) { showToast('تاریخ یادآوری الزامی است', 'bad'); return; }
    const r: Reminder = { id: uid(), title: form.title.trim(), date: form.date, note: form.note, source: 'custom', done: false };
    setData({ reminders: [...data.reminders, r] });
    showToast('یادآوری اضافه شد');
    setForm({ title: '', date: '', note: '' });
  };

  const toggleDone = (r: Reminder) => {
    setData({ reminders: data.reminders.map(x => (x.id === r.id ? { ...x, done: !x.done } : x)) });
  };

  const del = (r: Reminder) => {
    setData({ reminders: data.reminders.filter(x => x.id !== r.id) });
    showToast('حذف شد');
  };

  /** تفکیک: گذشته / امروز و نزدیک / آینده */
  const group = (list: Reminder[]) => ({
    late: list.filter(r => r.date < today && !r.done),
    soon: list.filter(r => r.date >= today && r.date <= addDays(today, 7) && !r.done),
    future: list.filter(r => r.date > addDays(today, 7) && !r.done),
    done: list.filter(r => r.done),
  });
  const addDays = (d: string, n: number) => {
    const p = parseJ(d); if (!p) return d;
    const g = jToG(p.jy, p.jm, p.jd); g.setDate(g.getDate() + n);
    return fmt(g);
  };
  const fmt = (g: Date) => {
    const j = gToJ(g);
    return `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
  };

  const all = [...auto, ...data.reminders];
  const g = group(all);

  const row = (r: Reminder, idx: number, kind: 'late' | 'soon' | 'future' | 'done') => (
    <tr key={r.source + r.id + idx} className="row-hover">
      <td className={`mono${kind === 'late' && !r.done ? ' diff-bad' : ''}`}>{r.date}</td>
      <td>
        <b>{r.title}</b>
        {r.note && <div className="muted" style={{ fontSize: 10.5 }}>{r.note}</div>}
      </td>
      <td>{r.source === 'auto' ? <Badge kind="info">خودکار</Badge> : <Badge kind="dim">دلخواه</Badge>}</td>
      <td>
        {kind === 'late' && !r.done ? <Badge kind="bad">سررسید گذشته</Badge>
          : kind === 'soon' && !r.done ? <Badge kind="warn">نزدیک</Badge>
          : kind === 'done' ? <Badge kind="ok">انجام شد</Badge>
          : <Badge kind="dim">آینده</Badge>}
      </td>
      <td>
        {r.refModule && (
          <MetalButton size="sm" onClick={() => openModule(r.refModule!, REF_TITLE[r.refModule!] || 'ماژول')}>{REF_TITLE[r.refModule!] || 'مشاهده'}</MetalButton>
        )}
        {r.source === 'custom' && (
          <>
            <MetalButton size="sm" icon="check" variant={r.done ? 'dark' : 'green'} onClick={() => toggleDone(r)}>{r.done ? 'برگردان' : 'انجام شد'}</MetalButton>
            <MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(r)} />
          </>
        )}
      </td>
    </tr>
  );

  const Section = ({ title, rows, kind }: { title: string; rows: Reminder[]; kind: 'late' | 'soon' | 'future' | 'done' }) => (
    <>
      <tr><td colSpan={5} style={{ background: 'rgba(255,255,255,.06)', fontWeight: 700, fontSize: 12 }}>{title} ({faNum(rows.length)})</td></tr>
      {rows.map((r, i) => row(r, i, kind))}
    </>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="bell" title="یادآوری خودکار — مهلت‌های قانونی و سررسیدها">
        <div className="hint-box">
          این فهرست به‌صورت خودکار از داده‌های برنامه ساخته می‌شود: سررسید چک‌های در جریان (۱۰ روز مانده یا گذشته)،
          انقضای پیش‌فاکتورها (۷ روز)، اظهارنامه ارزش افزوده فصلی (تا ۱۵ روز پس از پایان فصل)،
          مالیات حقوق و لیست بیمه ماه قبل (تا پایان ماه جاری، ماده ۸۶ و قانون تامین اجتماعی)،
          اظهارنامه عملکردی (سه ماه پس از پایان سال مالی، ماده ۱۱۰).
        </div>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <Field label="عنوان یادآوری دلخواه"><TextInput value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="مثال: جلسه با حسابدار" /></Field>
          <Field label="تاریخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
          <Field label="یادداشت"><TextInput value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></Field>
          <div style={{ alignSelf: 'flex-end' }}>
            <MetalButton icon="plus" variant="gold" onClick={addCustom}>افزودن یادآوری</MetalButton>
          </div>
        </div>
      </Panel>

      <Panel icon="clock" title={`فهرست یادآوری‌ها — امروز: ${longDate(parseJ(today)!)}`}>
        <table className="table">
          <thead>
            <tr><th style={{ width: 110 }}>تاریخ</th><th>عنوان و یادداشت</th><th style={{ width: 90 }}>منبع</th><th style={{ width: 110 }}>وضعیت</th><th style={{ width: 200 }} /></tr>
          </thead>
          <tbody>
            {!!g.late.length && <Section title="سررسید گذشته" rows={g.late} kind="late" />}
            {!!g.soon.length && <Section title="۷ روز آینده" rows={g.soon} kind="soon" />}
            {!!g.future.length && <Section title="آینده" rows={g.future} kind="future" />}
            {!!g.done.length && <Section title="انجام‌شده" rows={g.done} kind="done" />}
            {!all.length && <tr><td colSpan={5} className="muted">یادآوری‌ای وجود ندارد</td></tr>}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
