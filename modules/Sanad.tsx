'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useStore, currentPerms } from '@/lib/store';
import { Sanad, SanadRow, SanadStatus, uid, newSanadNo, hasPerm, FloatAccount,
  newAatf, cmpSanadBook, freeSanadNos, sortSanads, canCreateSanadOnDate } from '@/lib/rules';
import { saveTablePdf } from '@/lib/pdf';
import { faNum } from '@/lib/format';
import { parseJ, fmtJDate, todayStr, longDate, cmpDate } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, DateInput, Select, Badge, Modal } from '@/components/ui';
import Icon from '@/components/Icon';

const STATUS_LABEL: Record<SanadStatus, string> = { draft: 'پیش‌نویس', final: 'قطعی', locked: 'قفل شده' };
const STATUS_KIND: Record<SanadStatus, 'warn' | 'ok' | 'bad'> = { draft: 'warn', final: 'ok', locked: 'bad' };

type Draft = { id: string; accountId: string; desc: string; bed: number; bes: number; float1Id?: string; float2Id?: string };

export default function SanadModule({ params }: { params?: any }) {
  const { data, setData, showToast, settings, openModule, audit } = useStore();
  const me = currentPerms({ settings, data });
  const canCreate = hasPerm(me.perms, 'create', 'sanad');
  const canUpdate = hasPerm(me.perms, 'update', 'sanad');
  const canDelete = hasPerm(me.perms, 'delete', 'sanad');
  const canDefine = hasPerm(me.perms, 'define', 'sanad');
  const canLock = hasPerm(me.perms, 'lock', 'sanad');
  const canUnlock = hasPerm(me.perms, 'unlock', 'sanad'); // بند ۹ — بازگشت قطعی/قفل به پیش‌نویس
  const showFloats = settings.eightLevel && data.floatGroups.length > 0;

  const [editing, setEditing] = useState<Sanad | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [head, setHead] = useState({ date: todayStr(), desc: '' });
  const [filter, setFilter] = useState('');
  const [viewSanad, setViewSanad] = useState<Sanad | null>(null);
  const [sortDlg, setSortDlg] = useState<{ mode: 'date' | 'no'; value: string } | null>(null);

  const gaps = useMemo(() => freeSanadNos(data.sanads), [data.sanads]);

  const leafAccounts = useMemo(() => data.accounts.filter(a => a.isLeaf), [data.accounts]);
  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);
  const floatById = useMemo(() => new Map(data.floats.map((f: FloatAccount) => [f.id, f])), [data.floats]);
  const group1Floats = useMemo(() => data.floats.filter(f => f.groupId === data.floatGroups[0]?.id), [data.floats, data.floatGroups]);
  const group2Floats = useMemo(() => data.floats.filter(f => f.groupId === data.floatGroups[1]?.id), [data.floats, data.floatGroups]);

  /* باز کردن سند از ماژول دیگر (مثلاً فاکتور) */
  useEffect(() => {
    if (params?.viewSanadId) {
      const s = data.sanads.find(x => x.id === params.viewSanadId);
      if (s) setViewSanad(s);
    }
  }, [params?.viewSanadId]);

  const startNew = () => {
    setEditing({ id: '', no: newSanadNo(data.sanads), date: todayStr(), desc: '', rows: [], status: 'draft', auto: false, aatf: newAatf(data.sanads) });
    setDrafts([
      { id: uid(), accountId: '', desc: '', bed: 0, bes: 0 },
      { id: uid(), accountId: '', desc: '', bed: 0, bes: 0 },
    ]);
    setHead({ date: todayStr(), desc: '' });
  };
  const startEdit = (s: Sanad) => {
    if (s.status !== 'draft') { showToast('فقط پیش‌نویس قابل ویرایش است — برای بازگشت سند قطعی/قفل به پیش‌نویس، دکمه «بازگشت به پیش‌نویس» را بزنید (بند ۹)', 'bad'); return; }
    if (s.auto) { showToast('سند خودکار قابل ویرایش نیست — مبدأ آن را ویرایش کنید', 'bad'); return; }
    if (!canUpdate) { showToast('پرمیشن ویرایش سند را ندارید', 'bad'); return; }
    setEditing(s);
    setDrafts(s.rows.map(r => ({ ...r })));
    setHead({ date: s.date, desc: s.desc });
  };

  const totals = () => {
    const bed = drafts.reduce((s, r) => s + r.bed, 0);
    const bes = drafts.reduce((s, r) => s + r.bes, 0);
    return { bed, bes, diff: bed - bes };
  };
  const t = totals();

  const validate = () => {
    if (!head.desc.trim()) { showToast('شرح سند الزامی است', 'bad'); return false; }
    const j = parseJ(head.date);
    if (!j) { showToast('تاریخ نامعتبر است (نمونه: ۱۴۰۵/۰۹/۲۴)', 'bad'); return false; }
    const valid = drafts.filter(r => (r.bed || r.bes) && r.accountId);
    if (valid.length < 2) { showToast('حداقل دو ردیف با حساب و مبلغ لازم است', 'bad'); return false; }
    if (valid.some(r => r.bed && r.bes)) { showToast('در هر ردیف فقط بدهکار یا بستانکار مجاز است', 'bad'); return false; }
    if (t.diff !== 0) { showToast(`سند تراز نیست — اختلاف: ${faNum(t.diff)} ریال`, 'bad'); return false; }
    return true;
  };

  const save = (status: SanadStatus) => {
    if (!canCreate && !editing?.id) { showToast('پرمیشن ایجاد سند را ندارید', 'bad'); return; }
    if (editing?.id && !canUpdate) { showToast('پرمیشن ویرایش سند را ندارید', 'bad'); return; }
    if (!validate()) return;
    if (!editing?.id && !canCreateSanadOnDate(data.sanads, head.date)) {
      showToast('این تاریخ داخل بازه مرتب‌شده اسناد است — سند جدید فقط از تاریخ آخرین سند قطعی به بعد ثبت می‌شود (بند ۵)', 'bad'); return;
    }
    const rows: SanadRow[] = drafts.filter(r => (r.bed || r.bes) && r.accountId)
      .map(r => ({ id: r.id || uid(), accountId: r.accountId, desc: r.desc, bed: r.bed, bes: r.bes, float1Id: r.float1Id, float2Id: r.float2Id }));
    if (editing?.id) {
      setData({ sanads: data.sanads.map(s => s.id === editing.id ? { ...s, date: head.date, desc: head.desc, rows, status } : s) });
      audit('edit', 'سند', editing.id, `ویرایش سند شماره ${faNum(editing.no)} — وضعیت ${status === 'draft' ? 'پیش‌نویس' : status === 'final' ? 'قطعی' : 'قفل'} — ${faNum(rows.reduce((t, r) => t + (r.bed || 0), 0))} ریال`);
      showToast('سند ویرایش شد');
    } else {
      const proposed = newSanadNo(data.sanads);
      const no = Number.isFinite(editing!.no) && editing!.no > 0 ? editing!.no : proposed;
      if (data.sanads.some(s => s.no === no)) { showToast(`شماره سند ${faNum(no)} قبلاً استفاده شده — شماره دیگری انتخاب کنید یا از شماره‌های جاافتاده استفاده کنید`, 'bad'); return; }
      const s: Sanad = { id: uid(), no, date: head.date, desc: head.desc, rows, status, auto: false, aatf: newAatf(data.sanads), createdBy: me.userId || undefined };
      setData({ sanads: [...data.sanads, s], counters: { ...data.counters, sanad: no + 1 } });
      showToast(`سند شماره ${faNum(no)} با عطف ${faNum(s.aatf)} ثبت شد`);
    }
    setEditing(null);
  };

  const setStatus = (s: Sanad, status: SanadStatus) => {
    if (status === 'locked') {
      if (!canLock) { showToast('پرمیشن قفل کردن سند را ندارید (lock)', 'bad'); return; }
      if (!window.confirm('سند قفل شود؟ پس از قفل، هیچ ویرایشی ممکن نیست.')) return;
    }
    if (status === 'final' && !canDefine) { showToast('پرمیشن قطعی کردن سند را ندارید (define)', 'bad'); return; }
    setData({ sanads: data.sanads.map(x => x.id === s.id ? { ...x, status } : x) });
    showToast(status === 'locked' ? 'سند قفل شد (قفل اسناد)' : 'سند قطعی شد');
    if (viewSanad?.id === s.id) setViewSanad({ ...s, status });
  };

  const unsortSanad = (s: Sanad) => {
    if (!canUnlock) { showToast('پرمیشن بازگشت سند را ندارید (unlock.sanad)', 'bad'); return; }
    if (!window.confirm(`سند شماره ${faNum(s.no)} به پیش‌نویس بازگردد؟ بازه مرتب‌سازی به قبل از تاریخ این سند کوچک می‌شود (بند ۹).`)) return;
    setData({ sanads: data.sanads.map(x => x.id === s.id ? { ...x, status: 'draft' as SanadStatus } : x) });
    showToast('سند به پیش‌نویس بازگشت — بازه مرتب‌شده به قبل از تاریخ آن کوچک شد');
    if (viewSanad?.id === s.id) setViewSanad({ ...s, status: 'draft' });
  };

  const runSort = () => {
    if (!canDefine) { showToast('پرمیشن مرتب‌سازی اسناد را ندارید (define)', 'bad'); return; }
    if (!sortDlg) return;
    const v = sortDlg.value.trim();
    if (!v) { showToast('مقدار بازه مرتب‌سازی را وارد کنید', 'bad'); return; }
    if (sortDlg.mode === 'date' && !parseJ(v)) { showToast('تاریخ نامعتبر است (نمونه: ۱۴۰۵/۰۹/۲۴)', 'bad'); return; }
    const range = sortDlg.mode === 'date' ? { untilDate: v } : { untilNo: parseInt(v, 10) };
    if (sortDlg.mode === 'no' && (!Number.isFinite(range.untilNo) || range.untilNo! < 1)) { showToast('شماره نامعتبر است', 'bad'); return; }
    if (!window.confirm('شماره‌گذاری مجدد اسناد پیش‌نویس این بازه بر اساس (تاریخ ثبت، عطف) انجام شود؟ اسناد مرتب‌شده قطعی می‌شوند و ویرایش/حذف آن‌ها تنها با بازگشت به پیش‌نویس ممکن است.')) return;
    const res = sortSanads(data.sanads, range);
    if (!res.count) { showToast('در این بازه سند پیش‌نویس برای مرتب‌سازی نیست', 'bad'); return; }
    setData({ sanads: res.sanads });
    showToast(`${faNum(res.count)} سند بر اساس (تاریخ، عطف) مرتب و قطعی شد — شماره‌های ثابت مانده‌ها حفظ شد`);
    setSortDlg(null);
  };

  const printSanad = (s: Sanad) => {
    const rows = s.rows.map(r => {
      const a = accById.get(r.accountId);
      const base = [a?.code || '', a?.title || '', r.desc];
      if (showFloats) {
        const f1 = floatById.get(r.float1Id || ''), f2 = floatById.get(r.float2Id || '');
        base.push(f1 ? `${f1.code} — ${f1.title}` : '', f2 ? `${f2.code} — ${f2.title}` : '');
      }
      base.push(r.bed ? faNum(r.bed) : '', r.bes ? faNum(r.bes) : '');
      return base;
    });
    const bed = s.rows.reduce((x, r) => x + r.bed, 0), bes = s.rows.reduce((x, r) => x + r.bes, 0);
    rows.push(['', '', 'جمع', ...(showFloats ? ['', ''] : []), faNum(bed), faNum(bes)]);
    const headers = ['کد حساب', 'عنوان حساب', 'شرح ردیف', ...(showFloats ? [data.floatGroups[0]?.title || '', data.floatGroups[1]?.title || ''] : []), 'بدهکار', 'بستانکار'];
    /* بند ۱۳ — چاپ PDF با انتخاب محل ذخیره */
    saveTablePdf({
      title: s.status === 'draft' ? 'پیش‌نویس سند حسابداری' : 'سند حسابداری',
      subtitle: `شماره سند: ${faNum(s.no)} — شماره عطف: ${faNum(s.aatf)} — تاریخ: ${s.date} — وضعیت: ${STATUS_LABEL[s.status]}`,
      headers, rows: rows as any,
      headerLines: [`شرکت: ${data.company?.title || ''} — شناسه ملی: ${data.company?.nationalId || ''}`],
      logoDataUrl: data.company?.logo, // ممیزی v7.5.0 فاز ۳ (GAP-02)
      filename: `سند-${faNum(s.no)}`,
    }).then(res => {
      if (res === 'saved') showToast('PDF سند ذخیره شد — محل ذخیره از شما پرسیده شد (بند ۱۳)');
      else if (res === 'printed') showToast('پنجره چاپ باز شد — «ذخیره به‌صورت PDF» را انتخاب کنید (بند ۱۳)');
    }).catch(err => showToast(String(err?.message || 'چاپ سند ناموفق بود'), 'bad'));
  };

  const delSanad = (s: Sanad) => {
    if (s.auto) { showToast(s.sourceRef ? `سند خودکار — حذف فقط با حذف رکورد مبدأ؛ از دکمه «مبدأ: ${s.sourceRef.label}» در همین پنجره باز کنید (بند ۲۰)` : 'سند خودکار — حذف آن فقط با حذف سند مبدأ امکان‌پذیر است', 'bad'); return; }
    if (s.status !== 'draft') { showToast('سند قطعی/قفل حذف نمی‌شود — ابتدا با پرمیشن unlock به پیش‌نویس بازگردانید (بند ۹)', 'bad'); return; }
    if (!canDelete) { showToast('پرمیشن حذف سند را ندارید', 'bad'); return; }
    if (!window.confirm(`سند شماره ${faNum(s.no)} حذف شود؟ عطف ${faNum(s.aatf)} نیز با حذف سند حذف می‌شود.`)) return;
    setData({ sanads: data.sanads.filter(x => x.id !== s.id) });
    audit('delete', 'سند', s.id, `حذف سند پیش‌نویس شماره ${faNum(s.no)} — عطف ${faNum(s.aatf)}`);
    showToast('سند حذف شد');
  };

  const list = useMemo(() => {
    const f = filter.trim();
    let arr = [...data.sanads].sort((a, b) => cmpSanadBook(b, a)); // جدیدترین ورود بالا — ترتیب (تاریخ، عطف)
    if (f) arr = arr.filter(s => s.desc.includes(f) || String(s.no).includes(f) || s.date.includes(f) || String(s.aatf).includes(f));
    return arr;
  }, [data.sanads, filter]);

  /* ---------- لیست اسناد ---------- */
  if (!editing) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Panel
          icon="doc"
          title="اسناد حسابداری"
          actions={
            <div className="toolbar">
              <input className="input" style={{ width: 180 }} placeholder="جستجو..." value={filter} onChange={e => setFilter(e.target.value)} />
              {canDefine && <MetalButton icon="sort" onClick={() => setSortDlg({ mode: 'date', value: '' })}>مرتب‌سازی اسناد</MetalButton>}
              {canCreate && <MetalButton icon="docplus" variant="gold" onClick={startNew}>سند جدید</MetalButton>}
            </div>
          }
        >
          <div className="scroll-y" style={{ maxHeight: '56vh' }}>
            <table className="table">
              <thead>
                <tr><th style={{ width: 60 }}>شماره</th><th style={{ width: 70 }}>عطف</th><th style={{ width: 100 }}>تاریخ</th><th>شرح</th><th style={{ width: 130, textAlign: 'left' }}>جمع بدهکار</th><th style={{ width: 90 }}>وضعیت</th><th style={{ width: 150 }}>عملیات</th></tr>
              </thead>
              <tbody>
                {list.map(s => (
                  <tr key={s.id}>
                    <td className="mono">{s.no}</td>
                    <td className="mono muted" title="شماره عطف — اختصاص سیستمی، غیرقابل تغییر">{s.aatf}</td>
                    <td className="mono">{s.date}</td>
                    <td>{s.desc} {s.auto && <Badge kind="info">خودکار — {s.ref}</Badge>}</td>
                    <td className="num">{faNum(s.rows.reduce((x, r) => x + r.bed, 0))}</td>
                    <td><Badge kind={STATUS_KIND[s.status]}>{STATUS_LABEL[s.status]}</Badge></td>
                    <td>
                      <div className="toolbar" style={{ gap: 5 }}>
                        <MetalButton size="icon" icon="search" title="مشاهده و چاپ" onClick={() => setViewSanad(s)} />
                        {!s.auto && canUpdate && s.status === 'draft' && <MetalButton size="icon" icon="edit" title="ویرایش" onClick={() => startEdit(s)} />}
                        {s.status === 'draft' && canDefine && <MetalButton size="sm" variant="green" onClick={() => setStatus(s, 'final')}>قطعی</MetalButton>}
                        {s.status === 'final' && canLock && <MetalButton size="sm" icon="lock" title="قفل سند (LOCK_SANADS)" onClick={() => setStatus(s, 'locked')} />}
                        {s.status !== 'draft' && canUnlock && <MetalButton size="sm" icon="undo" title="بازگشت به پیش‌نویس (بند ۹ — پرمیشن unlock.sanad)" onClick={() => unsortSanad(s)}>بازگشت</MetalButton>}
                        {!s.auto && s.status === 'draft' && canDelete && <MetalButton size="icon" icon="trash" variant="danger" title="حذف" onClick={() => delSanad(s)} />}
                      </div>
                    </td>
                  </tr>
                ))}
                {!list.length && <tr><td colSpan={7} className="muted">سندی یافت نشد</td></tr>}
              </tbody>
            </table>
          </div>
          {gaps.length > 0 && <div className="hint-box">شماره‌های جاافتاده اسناد (بند ۸): {gaps.slice(0, 10).map(faNum).join('، ')}{gaps.length > 10 ? ` … (جمعاً ${faNum(gaps.length)} شماره)` : ''} — هنگام ثبت سند جدید می‌توانید از آن‌ها استفاده کنید.</div>}
          {settings.lockSanads && <div className="hint-box">افزونه LOCK_SANADS فعال است — اسناد خودکار پس از صدور، «قفل‌شده» ثبت می‌شوند و فقط با حذف مبدأ حذف می‌شوند.</div>}
        </Panel>

        {sortDlg && (
          <Modal title="مرتب‌سازی اسناد (بندهای ۵ و ۶)" onClose={() => setSortDlg(null)}>
            <div className="muted" style={{ marginBottom: 10 }}>
              اسناد پیش‌نویسِ بازه انتخابی، بر اساس کلید (تاریخ ثبت، شماره عطف) شماره‌گذاری مجدد می‌شوند؛ شماره اسناد قطعی/قفل ثابت می‌ماند و شماره‌گذاری مجدد فقط در شماره‌های آزاد انجام می‌شود. اسناد مرتب‌شده قطعی می‌شوند.
            </div>
            <div className="form-row">
              <Field label="نوع بازه">
                <Select value={sortDlg.mode} onChange={v => setSortDlg({ ...sortDlg, mode: v as 'date' | 'no' })}
                  options={[{ value: 'date', label: 'تا تاریخ ثبت' }, { value: 'no', label: 'تا شماره سند' }]} />
              </Field>
              <Field label={sortDlg.mode === 'date' ? 'تاریخ (نمونه: ۱۴۰۵/۰۹/۲۴)' : 'شماره سند'}>
                <TextInput value={sortDlg.value} onChange={e => setSortDlg({ ...sortDlg, value: e.target.value })} />
              </Field>
            </div>
            <div className="toolbar" style={{ marginTop: 12 }}>
              <MetalButton variant="green" icon="check" onClick={runSort}>اجرای مرتب‌سازی</MetalButton>
              <MetalButton variant="dark" icon="x" onClick={() => setSortDlg(null)}>انصراف</MetalButton>
            </div>
          </Modal>
        )}

        {viewSanad && (
          <Modal title={`سند شماره ${viewSanad.no}`} onClose={() => setViewSanad(null)} wide>
            <div className="muted" style={{ marginBottom: 8 }}>
              {longDate(parseJ(viewSanad.date)!)} — عطف: {viewSanad.aatf} — {STATUS_LABEL[viewSanad.status]} {viewSanad.auto ? '— سند خودکار از ' + (viewSanad.ref || '') : ''}
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th>کد حساب</th><th>عنوان حساب</th><th>شرح ردیف</th>
                  {showFloats && <th style={{ width: 130 }}>{data.floatGroups[0]?.title}</th>}
                  {showFloats && <th style={{ width: 130 }}>{data.floatGroups[1]?.title}</th>}
                  <th style={{ textAlign: 'left' }}>بدهکار</th><th style={{ textAlign: 'left' }}>بستانکار</th>
                </tr>
              </thead>
              <tbody>
                {viewSanad.rows.map(r => {
                  const a = accById.get(r.accountId);
                  const f1 = floatById.get(r.float1Id || '');
                  const f2 = floatById.get(r.float2Id || '');
                  return (
                    <tr key={r.id}>
                      <td className="mono">{a?.code}</td>
                      <td>{a?.title}</td>
                      <td>{r.desc}</td>
                      {showFloats && <td className="muted">{f1 ? `${f1.code} — ${f1.title}` : ''}</td>}
                      {showFloats && <td className="muted">{f2 ? `${f2.code} — ${f2.title}` : ''}</td>}
                      <td className="num">{r.bed ? faNum(r.bed) : ''}</td>
                      <td className="num">{r.bes ? faNum(r.bes) : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={showFloats ? 5 : 3}>جمع</td>
                  <td className="num">{faNum(viewSanad.rows.reduce((x, r) => x + r.bed, 0))}</td>
                  <td className="num">{faNum(viewSanad.rows.reduce((x, r) => x + r.bes, 0))}</td>
                </tr>
              </tfoot>
            </table>
            <div className="toolbar" style={{ marginTop: 12 }}>
              {viewSanad.sourceRef && (
                <MetalButton icon="search" title="باز کردن رکورد مبدأ برای ویرایش/حذف (بند ۲۰)"
                  onClick={() => { const sr = viewSanad.sourceRef!; setViewSanad(null); openModule(sr.module, sr.label, { editDocId: sr.docId }); }}>
                  مبدأ: {viewSanad.sourceRef.label}
                </MetalButton>
              )}
              <MetalButton icon="print" onClick={() => printSanad(viewSanad)}>{viewSanad.status === 'draft' ? 'چاپ با سربرگ پیش‌نویس' : 'چاپ سند'}</MetalButton>
              {viewSanad.status === 'draft' && <MetalButton variant="green" icon="check" onClick={() => setStatus(viewSanad, 'final')}>ثبت قطعی</MetalButton>}
              {viewSanad.status === 'final' && <MetalButton variant="dark" icon="lock" onClick={() => setStatus(viewSanad, 'locked')}>قفل سند</MetalButton>}
              {viewSanad.status !== 'draft' && canUnlock && <MetalButton icon="undo" onClick={() => unsortSanad(viewSanad)}>بازگشت به پیش‌نویس</MetalButton>}
            </div>
          </Modal>
        )}
      </div>
    );
  }

  /* ---------- ویرایشگر سند ---------- */
  return (
    <Panel icon="docplus" title={`سند حسابداری — شماره ${editing.no}`}>
      <div className="form-row">
        <Field label="شماره سند (پیشنهاد برنامه — قابل تغییر)">
          <TextInput className="input mono" value={String(editing.no)} disabled={!!editing.id}
            onChange={e => { const v = parseInt(e.target.value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))), 10); setEditing({ ...editing, no: Number.isFinite(v) ? v : 0 }); }} />
        </Field>
        <Field label="شماره عطف (اختصاص سیستمی — غیرقابل تغییر)">
          <TextInput className="input mono" value={String(editing.aatf)} disabled style={{ background: 'rgba(255,255,255,.04)' }} />
        </Field>
        <Field label="تاریخ سند">
          <DateInput value={head.date} onChange={v => setHead({ ...head, date: v })} />
        </Field>
        <div style={{ gridColumn: 'span 2' }}>
          <Field label="شرح سند">
            <TextInput value={head.desc} onChange={e => setHead({ ...head, desc: e.target.value })} placeholder="مثال: پرداخت حقوق آبان ۱۴۰۵" />
          </Field>
        </div>
      </div>
      {!editing.id && gaps.length > 0 && (
        <div className="hint-box">پیشنهاد (بند ۸): می‌توانید به‌جای شماره پیشنهادی، یکی از شماره‌های جاافتاده را وارد کنید: {gaps.slice(0, 8).map(faNum).join('، ')}{gaps.length > 8 ? ' …' : ''}</div>
      )}

      <table className="table">
        <thead>
          <tr>
            <th style={{ width: 40 }}>#</th>
            <th style={{ width: 240 }}>حساب (کد — عنوان)</th>
            <th>شرح ردیف</th>
            {showFloats && <th style={{ width: 140 }}>{data.floatGroups[0]?.title}{data.floatGroups[0]?.isCostCenter ? ' (مرکز هزینه)' : ''}</th>}
            {showFloats && <th style={{ width: 140 }}>{data.floatGroups[1]?.title}{data.floatGroups[1]?.isCostCenter ? ' (مرکز هزینه)' : ''}</th>}
            <th style={{ width: 140, textAlign: 'left' }}>بدهکار</th>
            <th style={{ width: 140, textAlign: 'left' }}>بستانکار</th>
            <th style={{ width: 40 }}></th>
          </tr>
        </thead>
        <tbody>
          {drafts.map((r, i) => (
            <tr key={r.id}>
              <td className="muted">{i + 1}</td>
              <td>
                <Select value={r.accountId} onChange={v => setDrafts(ds => ds.map(x => x.id === r.id ? { ...x, accountId: v } : x))}
                  options={leafAccounts.map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
              </td>
              <td>
                <TextInput value={r.desc} onChange={e => setDrafts(ds => ds.map(x => x.id === r.id ? { ...x, desc: e.target.value } : x))} />
              </td>
              {showFloats && (
                <td>
                  <Select value={r.float1Id || ''} onChange={v => setDrafts(ds => ds.map(x => x.id === r.id ? { ...x, float1Id: v || undefined } : x))}
                    options={group1Floats.map(f => ({ value: f.id, label: `${f.code} — ${f.title}` }))} />
                </td>
              )}
              {showFloats && (
                <td>
                  <Select value={r.float2Id || ''} onChange={v => setDrafts(ds => ds.map(x => x.id === r.id ? { ...x, float2Id: v || undefined } : x))}
                    options={group2Floats.map(f => ({ value: f.id, label: `${f.code} — ${f.title}` }))} />
                </td>
              )}
              <td>
                <NumberCell value={r.bed} other={r.bes} side="bed" onChange={v => setDrafts(ds => ds.map(x => x.id === r.id ? { ...x, bed: v, bes: v ? 0 : x.bes } : x))} />
              </td>
              <td>
                <NumberCell value={r.bes} other={r.bed} side="bes" onChange={v => setDrafts(ds => ds.map(x => x.id === r.id ? { ...x, bes: v, bed: v ? 0 : x.bed } : x))} />
              </td>
              <td>
                {drafts.length > 2 && <MetalButton size="icon" icon="x" variant="danger" onClick={() => setDrafts(ds => ds.filter(x => x.id !== r.id))} />}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={showFloats ? 5 : 3}>جمع کل</td>
            <td className="num">{faNum(t.bed)}</td>
            <td className="num">{faNum(t.bes)}</td>
            <td />
          </tr>
          <tr>
            <td colSpan={showFloats ? 5 : 3}>اختلاف (باید صفر باشد)</td>
            <td colSpan={2} className={t.diff === 0 ? 'diff-ok' : 'diff-bad'} style={{ textAlign: 'left', direction: 'ltr' }}>
              {faNum(t.diff)} {t.diff === 0 ? '— تراز است' : '— تراز نیست'}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>

      <div className="toolbar">
        <MetalButton icon="plus" onClick={() => setDrafts(ds => [...ds, { id: uid(), accountId: '', desc: '', bed: 0, bes: 0 }])}>افزودن ردیف</MetalButton>
        <div className="spacer" />
        <MetalButton icon="save" variant="green" onClick={() => save('final')}>ذخیره و ثبت قطعی</MetalButton>
        <MetalButton icon="save" onClick={() => save('draft')}>ثبت (پیش‌نویس)</MetalButton>
        <MetalButton icon="x" variant="dark" onClick={() => setEditing(null)}>انصراف</MetalButton>
      </div>
      {showFloats && (
        <div className="hint-box">
          <Icon name="spark" size={12} /> حسابداری ۸ سطحی: هر ردیف علاوه بر حساب تفصیلی می‌تواند دو بعد شناور داشته باشد
          ({data.floatGroups[0]?.title} + {data.floatGroups[1]?.title}) — یکی از گروه‌ها می‌تواند مرکز هزینه باشد.
        </div>
      )}
    </Panel>
  );
}

function NumberCell({ value, other, side, onChange }: { value: number; other: number; side: 'bed' | 'bes'; onChange: (v: number) => void }) {
  const [txt, setTxt] = useState('');
  const [focus, setFocus] = useState(false);
  return (
    <input
      className="input mono"
      style={{ direction: 'ltr', textAlign: 'left', background: focus ? 'rgba(255,255,255,.12)' : undefined }}
      placeholder="0"
      value={focus ? txt : (value ? faNum(value) : '')}
      onFocus={() => { setFocus(true); setTxt(value ? String(value) : ''); }}
      onBlur={() => setFocus(false)}
      onChange={e => {
        const raw = e.target.value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[,،\s]/g, '');
        if (raw && !/^\d*\.?\d*$/.test(raw)) return;
        setTxt(raw);
        onChange(raw ? parseFloat(raw) : 0);
      }}
      disabled={!!other}
    />
  );
}
