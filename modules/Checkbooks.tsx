'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, currentPerms } from '@/lib/store';
import { CheckbookDoc, CheckDoc, CheckStatus, SayadStatus, SAYAD_STATUS_LABEL, makeCheckbookLeaves, checkbookLeafCount, leafSummary, bankAccountsOf, hasPerm } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge, Modal, downloadText } from '@/components/ui';
import SearchableSelect from '@/components/SearchableSelect';
import { saveTablePdf } from '@/lib/pdf';

/* موج ۵ — بند ۱۹: دسته‌چک (بانک، سری، از-تا، تعداد برگ) + وضعیت هر برگ +
   گزارش کامل چک‌های دریافتنی/پرداختنی + چرخه مالی چک با سند خودکار پیش‌نویس با ارجاع به مبدأ */

const STATUS_LABEL: Record<CheckStatus, string> = { flow: 'در جریان وصول', collected: 'وصول شده', bounced: 'برگشتی', spent: 'خرج شده', canceled: 'باطل' };
const LEAF_LABEL: Record<'unused' | 'used' | 'void', string> = { unused: 'استفاده‌نشده', used: 'استفاده‌شده', void: 'باطل‌شده' };
const LEAF_KIND: Record<'unused' | 'used' | 'void', 'info' | 'ok' | 'dim'> = { unused: 'info', used: 'ok', void: 'dim' };

export default function Checkbooks({ params }: { params?: any }) {
  const tab: 'books' | 'report' = params?.tab === 'report' ? 'report' : 'books';
  return tab === 'report' ? <ChecksReport /> : <Books />;
}

/* ---------------- تب دسته‌چک‌ها ---------------- */

function Books() {
  const { data, setData, settings, showToast } = useStore();
  const am = accMap(data.accounts);
  const me = currentPerms({ settings, data });
  const canCreate = hasPerm(me.perms, 'create', 'checkbook');
  const canDelete = hasPerm(me.perms, 'delete', 'checkbook');
  const canUpdate = hasPerm(me.perms, 'update', 'checkbook');
  const [form, setForm] = useState({ date: todayStr(), bankAccId: '', bankName: '', series: '', fromNo: '', toNo: '', desc: '' });
  const [leafFor, setLeafFor] = useState<CheckbookDoc | null>(null);

  const bankOptions = useMemo(() => bankAccountsOf(data.accounts).map(a => ({ value: a.id, label: `${a.code} — ${a.title}` })), [data.accounts]);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  const leafCount = checkbookLeafCount(form.fromNo, form.toNo);

  const save = () => {
    if (!canCreate) { showToast('پرمیشن ثبت دسته‌چک را ندارید (create.checkbook)', 'bad'); return; }
    if (!form.bankAccId || !form.series || !form.fromNo || !form.toNo) { showToast('بانک، سری و بازه شماره برگ‌ها الزامی است', 'bad'); return; }
    if (!leafCount) { showToast('بازه شماره‌ها نامعتبر است (تا شماره باید بزرگ‌تر یا مساوی از شماره باشد)', 'bad'); return; }
    if (leafCount > 5000) { showToast('حداکثر ۵۰۰۰ برگ در هر دسته‌چک', 'bad'); return; }
    /* تداخل بازه با دسته‌چک‌های موجود همان بانک ممنوع است */
    const dup = data.checkbooks.some(cb => cb.bankAccId === form.bankAccId && !(parseInt(form.toNo, 10) < parseInt(cb.fromNo, 10) || parseInt(form.fromNo, 10) > parseInt(cb.toNo, 10)));
    if (dup) { showToast('بازه شماره‌ها با دسته‌چک موجود همان بانک تداخل دارد', 'bad'); return; }
    const no = data.counters.checkbook;
    const bankAcc = data.accounts.find(a => a.id === form.bankAccId);
    const doc: CheckbookDoc = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), no, date: form.date,
      bankAccId: form.bankAccId, bankName: form.bankName || bankAcc?.title || '', series: form.series,
      fromNo: form.fromNo, toNo: form.toNo, leaves: makeCheckbookLeaves(form.fromNo, form.toNo), desc: form.desc,
    };
    setData({ checkbooks: [...data.checkbooks, doc], counters: { ...data.counters, checkbook: no + 1 } });
    showToast(`دسته‌چک با ${faNum(leafCount)} برگ ثبت شد`);
    setForm({ ...form, series: '', fromNo: '', toNo: '', desc: '' });
  };

  const setLeaf = (cb: CheckbookDoc, leafNo: string, st: 'unused' | 'used' | 'void') => {
    if (!canUpdate) { showToast('پرمیشن تغییر وضعیت برگ را ندارید (update.checkbook)', 'bad'); return; }
    setData({
      checkbooks: data.checkbooks.map(x => x.id === cb.id
        ? { ...x, leaves: x.leaves.map(l => l.no === leafNo ? { ...l, status: st } : l) } : x),
    });
    showToast(`برگ ${faNum(leafNo)} → ${LEAF_LABEL[st]}`);
  };

  const del = (cb: CheckbookDoc) => {
    if (!canDelete) { showToast('پرمیشن حذف دسته‌چک را ندارید', 'bad'); return; }
    const used = cb.leaves.filter(l => l.status !== 'unused').length;
    if (!window.confirm(`دسته‌چک سری ${cb.series} (${faNum(cb.leaves.length)} برگ — ${faNum(used)} برگ وضعیت‌دار) حذف شود؟`)) return;
    setData({ checkbooks: data.checkbooks.filter(x => x.id !== cb.id) });
    showToast('حذف شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="box" title="ثبت دسته‌چک (بند ۱۹ — بانک، سری، از-تا، تعداد برگ)">
        <div className="form-row">
          <Field label="حساب بانک (تفصیلی بانک)">
            <SearchableSelect value={form.bankAccId} onChange={v => setForm({ ...form, bankAccId: v })} options={bankOptions} />
          </Field>
          <Field label="نام بانک (اختیاری — پیش‌فرض از حساب)">
            <TextInput value={form.bankName} onChange={e => setForm({ ...form, bankName: e.target.value })} />
          </Field>
          <Field label="سری دسته‌چک">
            <TextInput className="input mono" value={form.series} onChange={e => setForm({ ...form, series: e.target.value })} />
          </Field>
          <Field label="تاریخ"><DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} /></Field>
        </div>
        <div className="form-row" style={{ marginTop: 12 }}>
          <Field label="از شماره برگ">
            <TextInput className="input mono" value={form.fromNo} onChange={e => setForm({ ...form, fromNo: e.target.value.replace(/\D/g, '') })} />
          </Field>
          <Field label="تا شماره برگ">
            <TextInput className="input mono" value={form.toNo} onChange={e => setForm({ ...form, toNo: e.target.value.replace(/\D/g, '') })} />
          </Field>
          <Field label="تعداد برگ (خودکار)">
            <NumberInput value={leafCount} onChange={() => {}} />
          </Field>
          <Field label="شرح"><TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} /></Field>
        </div>
        <div className="toolbar">
          <MetalButton icon="save" variant="gold" onClick={save}>ذخیره دسته‌چک</MetalButton>
          {leafCount > 0 && <Badge kind="info">{faNum(leafCount)} برگ ساخته خواهد شد</Badge>}
        </div>
      </Panel>

      <Panel icon="journal" title="دسته‌چک‌ها و وضعیت برگ‌ها">
        {data.checkbooks.map(cb => {
          const s = leafSummary(cb);
          return (
            <div key={cb.id} className="hint-box" style={{ marginBottom: 10 }}>
              <b>سری {cb.series}</b> — {cb.bankName} — از {faNum(cb.fromNo)} تا {faNum(cb.toNo)} — {faNum(cb.leaves.length)} برگ
              <div className="toolbar" style={{ gap: 6, marginTop: 6 }}>
                <Badge kind="info">استفاده‌نشده: {faNum(s.unused)}</Badge>
                <Badge kind="ok">استفاده‌شده: {faNum(s.used)}</Badge>
                <Badge kind="dim">باطل: {faNum(s.void)}</Badge>
                <MetalButton size="sm" onClick={() => setLeafFor(cb)}>مدیریت برگ‌ها</MetalButton>
                <MetalButton size="sm" variant="danger" onClick={() => del(cb)}>حذف</MetalButton>
                {cb.desc && <span className="muted">{cb.desc}</span>}
              </div>
            </div>
          );
        })}
        {!data.checkbooks.length && <div className="muted">دسته‌چکی ثبت نشده است</div>}
        <div className="hint-box">
          همگامی خودکار (بند ۱۹): ثبت چک در ماژول چک‌ها با شماره داخل بازه، همان برگ را «استفاده‌شده» می‌کند.
          ابطال برگ فقط وضعیت انباری دارد و سند مالی نمی‌سازد (سند خودکار پیش‌نویس مخصوص تغییرات وضعیت مالی چک است).
        </div>
      </Panel>

      {leafFor && (
        <Modal title={`برگ‌های دسته‌چک سری ${leafFor.series} — ${leafFor.bankName}`} onClose={() => setLeafFor(null)} wide>
          <table className="table">
            <thead><tr><th>شماره برگ</th><th>وضعیت</th><th style={{ width: 260 }}>عملیات</th></tr></thead>
            <tbody>
              {leafFor.leaves.slice(0, 400).map(l => (
                <tr key={l.no}>
                  <td className="mono">{faNum(l.no)}</td>
                  <td><Badge kind={LEAF_KIND[l.status]}>{LEAF_LABEL[l.status]}</Badge></td>
                  <td>
                    <div className="toolbar" style={{ gap: 5 }}>
                      {l.status !== 'used' && <MetalButton size="sm" variant="green" onClick={() => { setLeaf(leafFor, l.no, 'used'); setLeafFor({ ...leafFor, leaves: leafFor.leaves.map(x => x.no === l.no ? { ...x, status: 'used' as const } : x) }); }}>استفاده‌شده</MetalButton>}
                      {l.status !== 'void' && <MetalButton size="sm" variant="danger" onClick={() => { setLeaf(leafFor, l.no, 'void'); setLeafFor({ ...leafFor, leaves: leafFor.leaves.map(x => x.no === l.no ? { ...x, status: 'void' as const } : x) }); }}>ابطال برگ</MetalButton>}
                      {l.status !== 'unused' && <MetalButton size="sm" onClick={() => { setLeaf(leafFor, l.no, 'unused'); setLeafFor({ ...leafFor, leaves: leafFor.leaves.map(x => x.no === l.no ? { ...x, status: 'unused' as const } : x) }); }}>بازگردانی</MetalButton>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {leafFor.leaves.length > 400 && <div className="hint-box">نمایش ۴۰۰ برگ اول — کل: {faNum(leafFor.leaves.length)} برگ</div>}
        </Modal>
      )}
    </div>
  );
}

/* ---------------- تب گزارش کامل چک‌ها (بند ۱۹) ---------------- */

function ChecksReport() {
  const { data } = useStore();
  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);
  const [kind, setKind] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [st, setSt] = useState<'all' | CheckStatus>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [onlySayad, setOnlySayad] = useState(false);

  const rows = useMemo(() => data.checks
    .filter(c => kind === 'all' ? true : c.kind === kind)
    .filter(c => st === 'all' ? true : c.status === st)
    .filter(c => !onlySayad || !!c.sayadId)
    .filter(c => (!fromDate || c.date >= fromDate) && (!toDate || c.date <= toDate))
    .sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no), [data.checks, kind, st, fromDate, toDate, onlySayad]);

  const total = rows.reduce((s, c) => s + c.amount, 0);
  const totalIn = rows.filter(c => c.kind === 'incoming').reduce((s, c) => s + c.amount, 0);
  const totalOut = rows.filter(c => c.kind === 'outgoing').reduce((s, c) => s + c.amount, 0);

  const pdf = async () => {
    await saveTablePdf({
      title: 'گزارش کامل چک‌های دریافتنی و پرداختنی',
      subtitle: `تاریخ گزارش: ${todayStr()} — واحد: ریال — تعداد: ${faNum(rows.length)} چک (بند ۱۹)`,
      headers: ['نوع', 'شماره چک', 'شناسه صیادی', 'بانک', 'طرف حساب', 'صدور', 'سررسید', 'وضعیت مالی', 'وضعیت صیاد', 'مبلغ'],
      rows: rows.map(c => [
        c.kind === 'incoming' ? 'دریافتی' : 'پرداختی',
        c.checkNo,
        c.sayadId || '—',
        c.bank || '—',
        partnerById.get(c.partnerId)?.title || '—',
        c.date, c.dueDate,
        STATUS_LABEL[c.status],
        c.sayadStatus ? SAYAD_STATUS_LABEL[c.sayadStatus] : '—',
        faNum(c.amount),
      ]),
      foot: [{ label: 'جمع دریافتی', value: faNum(totalIn) }, { label: 'جمع پرداختی', value: faNum(totalOut) }],
      filename: 'گزارش-کامل-چک‌ها',
    });
  };

  const csv = () => {
    const header = 'نوع,شماره چک,شناسه صیادی,بانک,طرف حساب,صدور,سررسید,وضعیت مالی,وضعیت صیاد,مبلغ';
    const body = rows.map(c => [
      c.kind === 'incoming' ? 'دریافتی' : 'پرداختی', c.checkNo, c.sayadId || '', c.bank || '',
      partnerById.get(c.partnerId)?.title || '', c.date, c.dueDate, STATUS_LABEL[c.status],
      c.sayadStatus ? SAYAD_STATUS_LABEL[c.sayadStatus] : '', String(c.amount),
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadText('گزارش-کامل-چک‌ها.csv', '\uFEFF' + header + '\n' + body, 'text/csv;charset=utf-8');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="journal" title="گزارش کامل چک‌های دریافتنی/پرداختنی (بند ۱۹)"
        actions={
          <div className="toolbar" style={{ gap: 6 }}>
            <MetalButton size="sm" icon="print" onClick={pdf}>چاپ PDF</MetalButton>
            <MetalButton size="sm" icon="download" onClick={csv}>خروجی CSV</MetalButton>
          </div>
        }>
        <div className="form-row">
          <Field label="نوع">
            <Select value={kind} onChange={v => setKind(v as any)} options={[{ value: 'all', label: 'همه' }, { value: 'incoming', label: 'دریافتی' }, { value: 'outgoing', label: 'پرداختی' }]} />
          </Field>
          <Field label="وضعیت مالی">
            <Select value={st} onChange={v => setSt(v as any)} options={[{ value: 'all', label: 'همه' }, ...(['flow', 'collected', 'bounced', 'spent', 'canceled'] as CheckStatus[]).map(s => ({ value: s, label: STATUS_LABEL[s] }))]} />
          </Field>
          <Field label="از تاریخ"><DateInput value={fromDate} onChange={setFromDate} /></Field>
          <Field label="تا تاریخ"><DateInput value={toDate} onChange={setToDate} /></Field>
        </div>
        <div className="toolbar">
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={onlySayad} onChange={e => setOnlySayad(e.target.checked)} />
            فقط چک‌های دارای شناسه صیادی
          </label>
        </div>
        <table className="table" style={{ marginTop: 10 }}>
          <thead>
            <tr><th>نوع</th><th>شماره چک</th><th>شناسه صیادی</th><th>بانک</th><th>طرف حساب</th><th>صدور</th><th>سررسید</th><th>وضعیت مالی</th><th>وضعیت صیاد</th><th style={{ textAlign: 'left' }}>مبلغ</th><th>سند</th></tr>
          </thead>
          <tbody>
            {rows.map(c => (
              <tr key={c.id}>
                <td><Badge kind={c.kind === 'incoming' ? 'info' : 'warn'}>{c.kind === 'incoming' ? 'دریافتی' : 'پرداختی'}</Badge></td>
                <td className="mono">{c.checkNo}</td>
                <td className="mono muted" style={{ fontSize: 11 }}>{c.sayadId || '—'}</td>
                <td>{c.bank || '—'}</td>
                <td>{partnerById.get(c.partnerId)?.title || '—'}</td>
                <td className="mono">{c.date}</td>
                <td className="mono">{c.dueDate}</td>
                <td><Badge kind={c.status === 'collected' || c.status === 'spent' ? 'ok' : c.status === 'bounced' ? 'bad' : c.status === 'canceled' ? 'dim' : 'info'}>{STATUS_LABEL[c.status]}</Badge></td>
                <td>{c.sayadStatus ? <Badge kind="info">{SAYAD_STATUS_LABEL[c.sayadStatus]}</Badge> : '—'}</td>
                <td className="num">{faNum(c.amount)}</td>
                <td>{c.sanadId && sanadById.get(c.sanadId) ? <Badge kind="dim">{faNum(sanadById.get(c.sanadId)!.no)}</Badge> : '—'}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={11} className="muted">چکی با این فیلترها یافت نشد</td></tr>}
          </tbody>
        </table>
        <div className="form-row" style={{ marginTop: 10 }}>
          <div className="stat-box"><div className="label">تعداد چک‌ها</div><div className="value num">{faNum(rows.length)}</div></div>
          <div className="stat-box"><div className="label">جمع دریافتی</div><div className="value num">{faNum(totalIn)}</div></div>
          <div className="stat-box"><div className="label">جمع پرداختی</div><div className="value num">{faNum(totalOut)}</div></div>
          <div className="stat-box"><div className="label">جمع کل</div><div className="value num">{faNum(total)}</div></div>
        </div>
      </Panel>
    </div>
  );
}
