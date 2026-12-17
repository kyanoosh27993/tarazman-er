'use client';

/* دفتر رخدادها (Audit Trail) — موج ۴ (DEC-18 — رفع بحرانی T-R21-01 + K12: T-R36-1/2)
 * هر ثبت/ویرایش/حذف/تغییر وضعیت مالی کلیدی با کاربر و زمان در data.auditLog ثبت می‌شود
 * (سقف ۲۰۰۰ رکورد اخیر — گارد حجم T-R50-3). این پنجره فقط خواندنی است. */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { AuditAction, AuditEntry } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { fmtJ, gToJ } from '@/lib/jalali';
import { Panel, Badge, Select } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

const ACTION_LABEL: Record<AuditAction, string> = {
  create: 'ایجاد', edit: 'ویرایش', delete: 'حذف', status: 'تغییر وضعیت',
};
const ACTION_KIND: Record<AuditAction, 'ok' | 'warn' | 'bad' | 'info'> = {
  create: 'ok', edit: 'info', delete: 'bad', status: 'warn',
};

export default function AuditLog() {
  const { data } = useStore();
  const [filter, setFilter] = useState<'' | AuditAction>('');

  const rows = useMemo(() => [...(data.auditLog || [])].reverse(), [data.auditLog]); // جدیدترین اول
  const list = rows.filter(e => !filter || e.action === filter);

  const cols = [
    {
      key: 'at', label: 'زمان (شمسی)', width: 150,
      val: (e: AuditEntry) => e.at, // مرتب‌سازی ISO = زمانی درست
      render: (e: AuditEntry) => {
        try {
          const j = gToJ(new Date(e.at));
          return <span className="mono">{fmtJ(j.jy, j.jm, j.jd)} — {faNum(e.at.slice(11, 16))}</span>;
        } catch { return <span className="mono">{e.at}</span>; }
      },
    },
    { key: 'userId', label: 'کاربر', width: 120 },
    { key: 'action', label: 'رخداد', width: 110, val: (e: AuditEntry) => ACTION_LABEL[e.action], render: (e: AuditEntry) => <Badge kind={ACTION_KIND[e.action]}>{ACTION_LABEL[e.action]}</Badge> },
    { key: 'entity', label: 'موضوع', width: 130 },
    { key: 'detail', label: 'شرح' },
  ] as DataCol<AuditEntry>[];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="clock" title="دفتر رخدادها (Audit Trail) — DEC-18">
        <div className="hint-box">
          هر ایجاد/ویرایش/حذف/تغییر وضعیت در هسته مالی (اسناد، فاکتورها، خزانه، حواله انبار، حقوق، تولید)
          با کاربر و زمان همین‌جا ثبت می‌شود — فقط خواندنی؛ حذف رکوردها از این پنجره ممکن نیست.
          حذف سند قطعی/قفل از هیچ مسیری ممکن نیست (گارد موج ۱ — T-R22-01) و حذف پیش‌نویس‌ها اینجا ردپا دارد.
        </div>
        <DataList
          rows={list}
          columns={cols}
          rowKey={e => e.id}
          emptyText="رخدایی ثبت نشده است"
          storageKey="auditlog"
          toolbar={
            <Select value={filter} onChange={v => setFilter(v as any)}
              options={[{ value: '', label: 'همه رخدادها' }, { value: 'create', label: 'ایجاد' }, { value: 'edit', label: 'ویرایش' }, { value: 'delete', label: 'حذف' }, { value: 'status', label: 'تغییر وضعیت' }]} />
          }
        />
      </Panel>
    </div>
  );
}
