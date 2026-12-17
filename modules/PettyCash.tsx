'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto, currentPerms } from '@/lib/store';
import { PettyDoc, SanadRow, uid, sanadRowsPetty, pettyLedger, hasPerm, PettyLedgerRow } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge } from '@/components/ui';
import SearchableSelect from '@/components/SearchableSelect';

const TYPE_LABEL: Record<string, string> = { allocate: 'تخصیص تنخواه', spend: 'هزینه از تنخواه', settle: 'تسویه / برگشت مابقی' };

const EMPTY_FORM = { type: 'allocate', date: todayStr(), accountId: '', amount: 0, desc: '' };

export default function PettyCash({ params }: { params?: any }) {
  const { data, setData, showToast, openModule, settings } = useStore();
  const me = currentPerms({ settings, data });
  const canDelete = hasPerm(me.perms, 'delete', 'sanad'); // حذف رکورد مبدأ = حذف سند خودکار آن
  const am = accMap(data.accounts);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [editing, setEditing] = useState<PettyDoc | null>(null); // ویرایش رکورد مبدأ (بند ۲۰)

  const leafAccounts = useMemo(() => data.accounts.filter(a => a.isLeaf), [data.accounts]);
  const expenseOptions = useMemo(() => leafAccounts
    .filter(a => a.group === 'expense' && !a.code.startsWith('5101'))
    .map(a => ({ value: a.id, label: `${a.code} — ${a.title}`, keywords: [a.code, a.title] })), [leafAccounts]);
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  /* لیست گردش قانون‌مند (بند ۲۰): ترتیب (تاریخ، عطف) + مانده لحظه‌ای + قانون‌مندی */
  const ledger = useMemo(() => pettyLedger(data.petty, data.sanads), [data.petty, data.sanads]);
  const bal = data.sanads.reduce((acc, s) => {
    for (const r of s.rows) if (r.accountId === am.petty) acc += r.bed - r.bes;
    return acc;
  }, 0);
  const unlawfulCount = ledger.filter(r => !r.lawful).length;

  /* مانده بدون اثر رکورد در حال ویرایش — مبنای اعتبارسنجی قانون‌مند در ویرایش */
  const balForValidation = useMemo(() => {
    if (!editing) return bal;
    const eff = editing.type === 'allocate' ? editing.amount : -editing.amount;
    return bal - eff;
  }, [bal, editing]);

  const startEdit = (d: PettyDoc) => {
    setEditing(d);
    setForm({ type: d.type, date: d.date, accountId: d.type === 'spend' ? d.accountId : '', amount: d.amount, desc: d.desc });
  };
  const cancelEdit = () => { setEditing(null); setForm({ ...EMPTY_FORM }); };

  /* باز کردن مستقیم رکورد مبدأ از پنجره سند (ارجاع مستقیم — بند ۲۰) */
  useEffect(() => {
    const id = params?.editDocId as string | undefined;
    if (!id) return;
    const d = data.petty.find(p => p.id === id);
    if (d) startEdit(d);
    // فقط واکنش به تغییر deep-link؛ نه به هر تغییر داده
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.editDocId]);

  const openSanad = (row: PettyLedgerRow) => {
    if (!row.sanad) { showToast('سند مبدأ یافت نشد', 'bad'); return; }
    openModule('sanad', `سند شماره ${row.sanad.no}`, { viewSanadId: row.sanad.id });
  };

  /* ---------- ثبت / ویرایش رکورد تنخواه ---------- */
  const save = () => {
    if (!form.amount || form.amount <= 0) { showToast('مبلغ الزامی است (بزرگ‌تر از صفر)', 'bad'); return; }
    if (form.type === 'spend' && !form.accountId) { showToast('برای هزینه، حساب هزینه الزامی است', 'bad'); return; }
    /* اعتبارسنجی روال قانون‌مند (بند ۲۰): هزینه/تسویه بیش از مانده تنخواه ممنوع */
    if (form.type !== 'allocate' && form.amount > balForValidation) {
      showToast(`خلاف روال تنخواه: ${TYPE_LABEL[form.type]} به مبلغ ${faNum(form.amount)} ریال بیش از مانده تنخواه (${faNum(Math.max(0, balForValidation))} ریال) است — ابتدا تخصیص ثبت کنید`, 'bad');
      return;
    }
    const upd: PettyDoc = {
      id: editing?.id || uid(),
      no: editing?.no ?? data.counters.petty,
      date: form.date,
      type: form.type as PettyDoc['type'],
      accountId: form.accountId || am.petty,
      amount: form.amount,
      desc: form.desc,
    };
    const rowsOf = (d: PettyDoc) => sanadRowsPetty(d, am).filter(x => x.bed || x.bes)
      .map(x => ({ id: uid(), accountId: x.accountId, desc: x.desc, bed: x.bed || 0, bes: x.bes || 0 }) as SanadRow);

    if (editing) {
      const s = editing.sanadId ? sanadById.get(editing.sanadId) : undefined;
      if (s && s.status !== 'draft') { showToast('سند قطعی/قفل — ویرایش رکورد مبدأ ممکن نیست؛ ابتدا با پرمیشن unlock به پیش‌نویس بازگردانید (بند ۹)', 'bad'); return; }
      const updated = { ...upd, sanadId: editing.sanadId };
      let sanads = data.sanads;
      if (s) {
        const rebuilt: typeof s = {
          ...s, date: updated.date,
          desc: `${TYPE_LABEL[updated.type]} شماره ${updated.no}`,
          rows: rowsOf(updated),
        };
        sanads = data.sanads.map(x => x.id === s.id ? rebuilt : x);
      }
      setData({ petty: data.petty.map(p => p.id === updated.id ? updated : p), sanads });
      showToast(`تنخواه شماره ${faNum(updated.no)} ویرایش شد${s ? ` — سند شماره ${faNum(s.no)} همگام بازسازی شد` : ''}`);
    } else {
      const doc = { ...upd };
      /* سند خودکار «پیش‌نویس» با ارجاع مستقیم به رکورد مبدأ (بندهای ۱۹/۲۰ + بخش ۴ پلن) */
      const auto = addSanadAuto(data, sanadRowsPetty(doc, am), doc.date, `${TYPE_LABEL[doc.type]} شماره ${doc.no}`,
        `تنخواه شماره ${doc.no} (بند ۲۰)`, { sourceRef: { module: 'petty', docId: doc.id, label: `تنخواه شماره ${doc.no}` } });
      setData({ petty: [...data.petty, { ...doc, sanadId: auto.sanad.id }], sanads: auto.sanads, counters: { ...auto.counters, petty: doc.no + 1 } });
      showToast(`${TYPE_LABEL[doc.type]} ثبت شد — سند شماره ${faNum(auto.sanad.no)} با عطف ${faNum(auto.sanad.aatf)} (پیش‌نویس)`);
    }
    cancelEdit();
  };

  /* ---------- حذف رکورد مبدأ = حذف سند خودکار (بند ۲۰) ---------- */
  const del = (row: PettyLedgerRow) => {
    const doc = row.doc;
    const s = doc.sanadId ? sanadById.get(doc.sanadId) : undefined;
    if (s && s.status !== 'draft') { showToast('سند قطعی/قفل — حذف رکورد مبدأ ممکن نیست؛ ابتدا با پرمیشن unlock به پیش‌نویس بازگردانید (بند ۹)', 'bad'); return; }
    if (!canDelete) { showToast('پرمیشن حذف سند را ندارید', 'bad'); return; }
    if (!window.confirm(`رکورد تنخواه شماره ${faNum(doc.no)} و سند خودکار آن${s ? ` (سند ${faNum(s.no)}، عطف ${faNum(s.aatf)})` : ''} حذف شود؟ با حذف سند، عطف آن نیز حذف می‌شود (بند ۴).`)) return;
    setData({
      petty: data.petty.filter(p => p.id !== doc.id),
      sanads: doc.sanadId ? data.sanads.filter(x => x.id !== doc.sanadId) : data.sanads,
    });
    if (editing?.id === doc.id) cancelEdit();
    showToast(`تنخواه شماره ${faNum(doc.no)} و سند خودکار آن حذف شد`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="wallet" title={editing ? `ویرایش رکورد تنخواه شماره ${editing.no} (بند ۲۰)` : 'تنخواه‌گردان — بند ۲۰'}>
        <div className="hint-box">
          مانده تنخواه‌گردان فعلی: <b style={{ color: 'var(--accent)' }}>{faNum(bal)}</b> ریال (بدهکار یعنی در اختیار تنخواه‌دار)
          {unlawfulCount > 0 && <> — <b style={{ color: 'var(--bad)' }}>{faNum(unlawfulCount)} ردیف خلاف روال</b> در گردش ثبت شده است</>}
          <br />روال قانون‌مند: تخصیص از صندوق → هزینه از تنخواه → تسویه/برگشت مابقی؛ هزینه یا برگشت بیش از مانده ممنوع است.
          <br />سند خودکار این ماژول «پیش‌نویس» صادر می‌شود و با ارجاع مستقیم به همین رکورد، ویرایش/حذف رکورد = ویرایش/حذف سند.
        </div>
        <div className="form-row">
          <Field label="نوع عملیات">
            <Select value={form.type} onChange={v => setForm({ ...form, type: v })}
              options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
          </Field>
          {form.type === 'spend' ? (
            <Field label="حساب هزینه (با جستجو)">
              <SearchableSelect value={form.accountId} onChange={v => setForm({ ...form, accountId: v })} options={expenseOptions} placeholder="جستجوی کد یا عنوان حساب…" />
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
          {editing && <MetalButton icon="x" variant="dark" onClick={cancelEdit}>انصراف از ویرایش</MetalButton>}
          <MetalButton icon="save" variant="gold" onClick={save}>{editing ? 'ذخیره ویرایش' : 'ثبت'}</MetalButton>
        </div>
      </Panel>

      <Panel icon="journal" title="لیست گردش قانون‌مند تنخواه (بند ۲۰)">
        <div className="muted" style={{ marginBottom: 8 }}>
          ترتیب گردش بر اساس کلید قانونی (تاریخ ثبت سند، شماره عطف) — بند ۶. کلیک روی سند، پنجره سند را باز می‌کند؛ از پنجره سند هم دکمه «مبدأ» همین رکورد را باز می‌کند.
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>شماره</th><th>تاریخ</th><th>عطف سند</th><th>نوع</th>
              <th style={{ width: 130, textAlign: 'left' }}>مبلغ</th>
              <th style={{ width: 130, textAlign: 'left' }}>مانده پس از ردیف</th>
              <th>شرح</th><th>وضعیت قانون‌مند</th><th>سند</th><th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            {ledger.map(row => {
              const d = row.doc;
              const s = row.sanad;
              return (
                <tr key={d.id}>
                  <td className="mono">{d.no}</td>
                  <td className="mono">{d.date}</td>
                  <td className="mono">{s ? s.aatf : '—'}</td>
                  <td>{TYPE_LABEL[d.type]}</td>
                  <td className="num">{faNum(d.amount)}</td>
                  <td className="num" style={{ color: row.run < 0 ? 'var(--bad)' : undefined }}>{faNum(row.run)}</td>
                  <td>{d.desc}</td>
                  <td>
                    {row.lawful
                      ? <Badge kind="ok">قانون‌مند</Badge>
                      : <span title={row.reason}><Badge kind="bad">خلاف روال</Badge></span>}
                  </td>
                  <td>
                    {s ? <MetalButton size="icon" icon="search" title={`باز کردن سند شماره ${s.no}`} onClick={() => openSanad(row)} /> : <span className="muted">—</span>}
                    {s && <span style={{ marginRight: 6 }} className="mono">سند {s.no}</span>}
                  </td>
                  <td>
                    <MetalButton size="icon" icon="edit" title="ویرایش رکورد مبدأ (و سند خودکار)" onClick={() => startEdit(d)} />
                    <MetalButton size="icon" icon="trash" variant="danger" title="حذف رکورد مبدأ و سند خودکار" onClick={() => del(row)} />
                  </td>
                </tr>
              );
            })}
            {!ledger.length && <tr><td colSpan={10} className="muted">موردی ثبت نشده است</td></tr>}
          </tbody>
          {ledger.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={5}>مانده نهایی تنخواه‌گردان</td>
                <td className="num">{faNum(ledger[ledger.length - 1].run)}</td>
                <td colSpan={4}></td>
              </tr>
            </tfoot>
          )}
        </table>
      </Panel>
    </div>
  );
}
