'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Reminder, autoReminders, uid } from '@/lib/rules';
import { todayStr, parseJ, jToG, gToJ, longDate } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, DateInput, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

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

  /* موج ۳ (DEC-32 — T-R15-1): مهاجرت به DataList — گروه‌بندی به ستون «وضعیت» تبدیل شد
     تا سرچ/سورت/صفحه‌بندی قانونی بند ۱۰ روی همه یادآوری‌ها کار کند (ترتیب: گذشته → نزدیک → آینده → انجام‌شده) */
  type RemRow = Reminder & { st: 'late' | 'soon' | 'future' | 'done' };
  const ST_LABEL: Record<RemRow['st'], string> = {
    late: 'سررسید گذشته', soon: '۷ روز آینده', future: 'آینده', done: 'انجام شد',
  };
  const remRows: RemRow[] = [
    ...g.late.map(r => ({ ...r, st: 'late' as const })),
    ...g.soon.map(r => ({ ...r, st: 'soon' as const })),
    ...g.future.map(r => ({ ...r, st: 'future' as const })),
    ...g.done.map(r => ({ ...r, st: 'done' as const })),
  ];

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
        <DataList
          rows={remRows}
          columns={[
            { key: 'date', label: 'تاریخ', kind: 'date', width: 110, render: r => <span className={`mono${r.st === 'late' && !r.done ? ' diff-bad' : ''}`}>{r.date}</span> },
            { key: 'title', label: 'عنوان و یادداشت', render: r => (
              <><b>{r.title}</b>{r.note && <div className="muted" style={{ fontSize: 10.5 }}>{r.note}</div>}</>
            ) },
            { key: 'source', label: 'منبع', width: 90, val: r => (r.source === 'auto' ? 'خودکار' : 'دلخواه'), render: r => (r.source === 'auto' ? <Badge kind="info">خودکار</Badge> : <Badge kind="dim">دلخواه</Badge>) },
            { key: 'st', label: 'وضعیت', width: 130, val: r => ST_LABEL[r.st], render: r => (
              r.st === 'late' && !r.done ? <Badge kind="bad">سررسید گذشته</Badge>
                : r.st === 'soon' && !r.done ? <Badge kind="warn">نزدیک</Badge>
                : r.st === 'done' ? <Badge kind="ok">انجام شد</Badge>
                : <Badge kind="dim">آینده</Badge>
            ) },
          ] as DataCol<RemRow>[]}
          rowKey={r => r.source + r.id}
          ranges={[{ key: 'date', label: 'بازه تاریخ سررسید', kind: 'date', get: r => r.date }]}
          emptyText="یادآوری‌ای وجود ندارد"
          storageKey="reminders"
          renderActions={r => (
            <>
              {r.refModule && (
                <MetalButton size="sm" onClick={() => openModule(r.refModule!, REF_TITLE[r.refModule!] || 'ماژول')}>{REF_TITLE[r.refModule!] || 'مشاهده'}</MetalButton>
              )}
              {r.source === 'custom' && (
                <>
                  <MetalButton size="sm" icon="check" variant={r.done ? 'dark' : 'green'} onClick={() => toggleDone(r)}>{r.done ? 'برگردان' : 'انجام شد'}</MetalButton>
                  <MetalButton size="icon" icon="trash" variant="danger" onClick={() => del(r)} />
                </>
              )}
            </>
          )}
        />
      </Panel>
    </div>
  );
}
