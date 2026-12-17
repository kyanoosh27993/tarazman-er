'use client';

import React, { useMemo, useState } from 'react';
import { useStore, accMap, addSanadAuto } from '@/lib/store';
import { sanadRowsPosSettle, TreasuryDoc, uid, sanadRowsTreasury, toRial , assertSanadRemovable, invoiceAllocationSummary } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, NumberInput, DateInput, Select, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

const METHOD_LABEL: Record<string, string> = { cash: 'نقدی — صندوق', bank: 'بانک', pos: 'کارت‌خوان', petty: 'تنخواه‌گردان' };

export default function Treasury({ params }: { params?: any }) {
  const kind: 'receive' | 'pay' = params?.kind === 'pay' ? 'pay' : 'receive';
  const { data, setData, showToast, audit } = useStore();
  const am = accMap(data.accounts);
  const [mode, setMode] = useState<'new' | 'list'>(params?.mode === 'new' ? 'new' : 'list');
  /* موج ۸ — دریل مرحله ۲ از سند تجمیعی روزانه: هایلایت سند خزانه مبدأ */
  const [focusDocId] = useState<string>(params?.focusDocId || params?.editDocId || '');
  const [form, setForm] = useState({
    date: todayStr(),
    method: 'cash',
    treasuryAccId: am.cash,
    counterAccId: '',
    amount: 0,
    desc: '',
    currencyId: '',
    rate: 0,
  });
  const curById = useMemo(() => new Map(data.currencies.map(c => [c.id, c])), [data.currencies]);
  const cur = form.currencyId ? curById.get(form.currencyId) : null;
  const rialAmount = cur && cur.rate > 0 ? toRial(form.amount, cur.rate) : form.amount;

  const leafAccounts = useMemo(() => data.accounts.filter(a => a.isLeaf), [data.accounts]);
  const treasuryOptions = leafAccounts.filter(a => ['1101', '1102', '1103'].some(c => a.code.startsWith(c)));
  const counterOptions = leafAccounts.filter(a => !['1101', '1102', '1103'].some(c => a.code.startsWith(c)));
  const sanadById = useMemo(() => new Map(data.sanads.map(s => [s.id, s])), [data.sanads]);

  const list = data.treasuries.filter(t => t.type === kind).sort((a, b) => b.no - a.no);

  /* ---------- موج ۴ (DEC-19 — رفع T-R25-03/T-R36-3): تسویه دوره کارت‌خوان ----------
     فروش‌های POS در حساب واسط انتظامی ۸۱۰۶ جمع می‌شوند؛ تسویه دوره = واریز خالص به بانک
     + کارمزد ۵۲۰۷ + تسویه ۸۱۰۶ — سند خودکار پیش‌نویس با ارجاع مبدأ (ماده ۳ قانون) */
  const [posForm, setPosForm] = useState({ amount: 0, fee: 0, date: todayStr() });
  /* ---------- موج ۶ (DEC-24 — رفع T-R36-3 بخش تخصیص): تخصیص دریافت/پرداخت به فاکتورها ---------- */
  const [allocs, setAllocs] = useState<{ invoiceId: string; amount: number }[]>([]);
  const openInvoices = useMemo(() =>
    invoiceAllocationSummary(data, kind === 'receive' ? 'sell' : 'buy').filter(r => r.open > 0),
    [data, kind]);
  const allocSum = allocs.reduce((t, a) => t + a.amount, 0);
  const [posOpen, setPosOpen] = useState(false);
  const posTransitBal = useMemo(() => {
    let bal = 0;
    for (const s of data.sanads) {
      if (s.status === 'draft') continue;
      for (const r of s.rows) if (r.accountId === am.posTransit) bal += r.bed - r.bes;
    }
    return bal;
  }, [data.sanads, am.posTransit]);
  const settlePos = () => {
    if (!posForm.amount || posForm.amount <= 0) { showToast('مبلغ تسویه الزامی است', 'bad'); return; }
    if (posForm.amount > posTransitBal) { showToast(`مبلغ از مانده حساب واسط POS بیشتر است (مانده: ${posTransitBal})`, 'bad'); return; }
    const drafts = sanadRowsPosSettle({
      amount: posForm.amount, fee: posForm.fee,
      posAcc: am.posTransit, bankAcc: am.bank, feeAcc: am.posFee || am.adminExp,
      from: undefined, to: posForm.date,
    });
    if (drafts.some(d => !d.accountId)) { showToast('حساب‌های ۸۱۰۶/۵۲۰۷ در کدینگ یافت نشد — کدینگ به‌روز نشده؟', 'bad'); return; }
    const no = data.counters.sanad;
    const auto = addSanadAuto(data, drafts, posForm.date, `تسویه کارت‌خوان (POS) تا ${posForm.date} — واریز به بانک`, `تسویه POS ${no}`,
      { sourceRef: { module: 'treasury', docId: 'pos-settle', label: 'تسویه کارت‌خوان' } });
    setData({ sanads: auto.sanads, counters: auto.counters });
    audit('create', 'تسویه POS', auto.sanad.id, `مبلغ ${posForm.amount} ریال، کارمزد ${posForm.fee}، سند ${auto.sanad.no}`);
    setPosForm({ amount: 0, fee: 0, date: todayStr() });
    setPosOpen(false);
    showToast(`تسویه POS ثبت شد — سند ${auto.sanad.no} صادر شد`);
  };

  const save = () => {
    if (!form.treasuryAccId || !form.counterAccId) { showToast('حساب خزانه و طرف حساب الزامی است', 'bad'); return; }
    if (!form.amount || form.amount <= 0) { showToast('مبلغ باید بزرگ‌تر از صفر باشد', 'bad'); return; }
    const no = data.counters.treasury;
    const doc: TreasuryDoc = {
      id: uid(), no, date: form.date, type: kind,
      method: form.method as TreasuryDoc['method'],
      treasuryAccId: form.treasuryAccId, counterAccId: form.counterAccId,
      amount: rialAmount, desc: form.desc,
      currencyCode: cur?.code, rate: cur && cur.rate > 0 ? cur.rate : undefined,
    };
    /* موج ۸ — ارجاع مستقیم سند خزانه به خود سند خزانه (ماده ۳ قانون) */
    const auto = addSanadAuto(data, sanadRowsTreasury(doc), doc.date, `${kind === 'receive' ? 'دریافت' : 'پرداخت'} شماره ${no} — ${form.desc || ''}`, `${kind === 'receive' ? 'دریافت' : 'پرداخت'} ${no}`,
      { sourceRef: { module: 'treasury', docId: doc.id, label: `${kind === 'receive' ? 'دریافت' : 'پرداخت'} شماره ${no}` } });
    const sanadId = auto.sanad.id;
    if (allocSum > rialAmount) { showToast('جمع تخصیص از مبلغ سند بیشتر است', 'bad'); return; }
    setData({ treasuries: [...data.treasuries, { ...doc, sanadId, allocations: allocs.length ? allocs : undefined }], sanads: auto.sanads, counters: { ...auto.counters, treasury: no + 1 } });
    audit('create', kind === 'receive' ? 'دریافت' : 'پرداخت', doc.id, `شماره ${no} — سند ${auto.sanad.no} — ${faNum(rialAmount)} ریال`);
    showToast(`${kind === 'receive' ? 'دریافت' : 'پرداخت'} شماره ${no} ثبت و سند شماره ${auto.sanad.no} صادر شد`);
    setMode('list');
    setForm({ date: todayStr(), method: 'cash', treasuryAccId: am.cash, counterAccId: '', amount: 0, desc: '', currencyId: '', rate: 0 });
    setAllocs([]);
  };

  const delDoc = (d: TreasuryDoc) => {
    audit('delete', kind === 'receive' ? 'دریافت' : 'پرداخت', d.id, `حذف ${kind === 'receive' ? 'دریافت' : 'پرداخت'} شماره ${d.no} به مبلغ ${d.amount} ریال`);
    /* موج ۱ (رفع بحرانی T-R22-01 — ماده ۶): حذف دریافت/پرداخت فقط با سند پیش‌نویس — قطعی/قفل مسدود */
    const gate = assertSanadRemovable(data.sanads.find(s => s.id === d.sanadId), true);
    if (!gate.ok) { showToast(gate.msg!, 'bad'); return; }
    if (!window.confirm(`${kind === 'receive' ? 'دریافت' : 'پرداخت'} شماره ${d.no} و سند آن حذف شود؟`)) return;
    setData({
      treasuries: data.treasuries.filter(x => x.id !== d.id),
      sanads: data.sanads.filter(s => s.id !== d.sanadId),
    });
    showToast('حذف شد');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="toolbar">
        <MetalButton variant={mode === 'new' ? 'gold' : 'silver'} icon="docplus" onClick={() => setMode('new')}>ثبت {kind === 'receive' ? 'دریافت' : 'پرداخت'} جدید</MetalButton>
        <MetalButton variant={mode === 'list' ? 'gold' : 'silver'} icon="journal" onClick={() => setMode('list')}>فهرست</MetalButton>
      </div>

      {mode === 'new' ? (
        <Panel icon={kind === 'receive' ? 'receive' : 'pay'} title={`سند ${kind === 'receive' ? 'دریافت' : 'پرداخت'} — خزانه‌داری`}>
          <div className="form-row">
            <Field label={`نحوه ${kind === 'receive' ? 'دریافت' : 'پرداخت'}`}>
              <Select value={form.method} onChange={v => {
                /* موج ۴ (DEC-19 — رفع T-R36-3): کارت‌خوان به حساب واسط انتظامی ۸۱۰۶ می‌رود — نه مستقیم بانک */
                const acc = v === 'cash' ? am.cash : v === 'bank' ? am.bank : v === 'petty' ? am.petty : v === 'pos' ? (am.posTransit || am.bank) : am.bank;
                setForm({ ...form, method: v, treasuryAccId: acc });
              }}
                options={Object.entries(METHOD_LABEL).map(([value, label]) => ({ value, label }))} />
            </Field>
            <Field label="حساب خزانه">
              <Select value={form.treasuryAccId} onChange={v => setForm({ ...form, treasuryAccId: v })}
                options={treasuryOptions.map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
            </Field>
            <Field label="طرف حساب">
              <Select value={form.counterAccId} onChange={v => setForm({ ...form, counterAccId: v })}
                options={counterOptions.map(a => ({ value: a.id, label: `${a.code} — ${a.title}` }))} />
            </Field>
          </div>
          <div className="form-row" style={{ marginTop: 12 }}>
            <Field label="ارز">
              <Select value={form.currencyId} onChange={v => {
                const c = curById.get(v);
                setForm({ ...form, currencyId: v, rate: c?.rate || 0 });
              }}
                options={[{ value: '', label: 'ریال' }, ...data.currencies.map(c => ({ value: c.id, label: `${c.code} — ${c.title}` }))]} />
            </Field>
            {cur && (
              <Field label="نرخ ارز (ریال) — نرخ لحظه سند">
                <NumberInput value={form.rate} onChange={v => setForm({ ...form, rate: v })} />
              </Field>
            )}
            <Field label={cur ? 'مبلغ (ارز)' : 'مبلغ (ریال)'}>
              <NumberInput value={form.amount} onChange={v => setForm({ ...form, amount: v })} />
            </Field>
            {cur && <Field label="معادل ریالی (ثبت در سند)"><div className="input mono num" style={{ paddingTop: 8 }}>{faNum(rialAmount)}</div></Field>}
            <Field label="تاریخ">
              <DateInput value={form.date} onChange={v => setForm({ ...form, date: v })} />
            </Field>
            <div style={{ gridColumn: 'span 2' }}>
              <Field label="شرح">
                <TextInput value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })}
                  placeholder={kind === 'receive' ? 'مثال: وصول مطالبات فروشگاه بین‌المللی خودرو' : 'مثال: پرداخت بابت خرید کالا'} />
              </Field>
            </div>
          </div>
          <div className="hint-box">
            پس از ذخیره، سند حسابداری به‌صورت <b>خودکار</b> صادر می‌شود:
            {kind === 'receive' ? ' بدهکار: حساب خزانه / بستانکار: طرف حساب' : ' بدهکار: طرف حساب / بستانکار: حساب خزانه'}
          </div>
          <div style={{ marginTop: 10 }}>
            <b>تخصیص به فاکتورها (اختیاری — موج ۶):</b> باز = کل − برگشت − تخصیص‌های قبلی
            <div className="form-row" style={{ marginTop: 6 }}>
              <Field label="فاکتور باز">
                <select className="select" value={''} onChange={e => {
                  const inv = openInvoices.find(r => r.invoiceId === e.target.value);
                  if (inv) setAllocs([...allocs, { invoiceId: inv.invoiceId, amount: Math.max(0, Math.min(inv.open, rialAmount - allocSum)) }]);
                }}>
                  <option value="">— افزودن فاکتور باز ({faNum(openInvoices.length)}) —</option>
                  {openInvoices.map(r => (
                    <option key={r.invoiceId} value={r.invoiceId}>فاکتور {r.no} — {r.partner} — باز: {r.open}</option>
                  ))}
                </select>
              </Field>
              <div style={{ alignSelf: 'flex-end' }}>
                <span className={`badge ${allocSum > rialAmount ? 'bad' : 'info'}`}>جمع تخصیص: {faNum(allocSum)} / {faNum(rialAmount)}</span>
              </div>
            </div>
            {!!allocs.length && (
              <table className="table" style={{ maxWidth: 560 }}>
                <tbody>
                  {allocs.map((a, i) => {
                    const inv = openInvoices.find(r => r.invoiceId === a.invoiceId) || data.invoices.find(x => x.id === a.invoiceId);
                    return (
                      <tr key={i}>
                        <td>فاکتور شماره {inv?.no}</td>
                        <td className="num">{faNum(a.amount)}</td>
                        <td><MetalButton size="icon" icon="trash" variant="danger" onClick={() => setAllocs(allocs.filter((_, j) => j !== i))} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="toolbar">
            <MetalButton icon="save" variant="gold" size="lg" onClick={save}>ذخیره و صدور سند</MetalButton>
          </div>
        </Panel>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {kind === 'receive' && (
          <Panel icon="wallet" title="تسویه دوره کارت‌خوان (POS) — حساب واسط انتظامی ۸۱۰۶"
            actions={<MetalButton size="sm" icon={posOpen ? 'x' : 'plus'} onClick={() => setPosOpen(o => !o)}>{posOpen ? 'بستن' : 'تسویه جدید'}</MetalButton>}>
            <div className="hint-box">
              فروش‌های کارت‌خوان (روش POS) به حساب واسط ۸۱۰۶ می‌روند؛ مانده فعلی: <b className="mono">{faNum(posTransitBal)}</b> ریال.
              تسویه دوره = واریز خالص به بانک + ثبت کارمزد ۵۲۰۷ (رفع T-R36-3 — کارمزد پوز و بستن دوره).
            </div>
            {posOpen && (
              <div className="form-row" style={{ marginTop: 10 }}>
                <Field label="مبلغ واریز به بانک (ریال)"><NumberInput value={posForm.amount} onChange={v => setPosForm({ ...posForm, amount: v })} /></Field>
                <Field label="کارمزد کارت‌خوان (ریال)"><NumberInput value={posForm.fee} onChange={v => setPosForm({ ...posForm, fee: v })} /></Field>
                <Field label="تاریخ تسویه"><DateInput value={posForm.date} onChange={v => setPosForm({ ...posForm, date: v })} /></Field>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <MetalButton icon="save" variant="gold" onClick={settlePos}>ثبت تسویه و صدور سند</MetalButton>
                </div>
              </div>
            )}
          </Panel>
        )}
        <Panel icon="journal" title={`فهرست ${kind === 'receive' ? 'دریافت‌ها' : 'پرداخت‌ها'}`}>
          {/* موج ۳ (DEC-32 — T-R15-1): مهاجرت به DataList — سرچ/سورت/صفحه‌بندی + هایلایت مبدأ دریل */}
          <DataList
            rows={list}
            columns={[
              { key: 'no', label: 'شماره', kind: 'num', width: 70, render: d => (
                <span className="mono" style={d.id === focusDocId ? { outline: '2px solid var(--accent, #d4a017)', borderRadius: 4, padding: '2px 6px' } : undefined}>{d.no}</span>
              ) },
              { key: 'date', label: 'تاریخ', kind: 'date', width: 110 },
              { key: 'method', label: 'نحوه', width: 120, val: d => METHOD_LABEL[d.method], render: d => METHOD_LABEL[d.method] },
              { key: 'treasuryAccId', label: 'حساب خزانه', val: d => data.accounts.find(a => a.id === d.treasuryAccId)?.title || '', render: d => data.accounts.find(a => a.id === d.treasuryAccId)?.title || '—' },
              { key: 'counterAccId', label: 'طرف حساب', val: d => data.accounts.find(a => a.id === d.counterAccId)?.title || '', render: d => data.accounts.find(a => a.id === d.counterAccId)?.title || '—' },
              { key: 'amount', label: 'مبلغ', kind: 'money', total: true, width: 170, render: d => (
                <span className="num">{faNum(d.amount)}{d.currencyCode && d.rate ? <span className="muted"> ({d.currencyCode} @{faNum(d.rate)})</span> : ''}</span>
              ) },
              { key: 'sanadId', label: 'سند', width: 90, val: d => d.sanadId ? (sanadById.get(d.sanadId)?.no || 0) : 0, render: d => {
                const s = d.sanadId ? sanadById.get(d.sanadId) : null;
                return s ? <Badge kind="info">سند {s.no}</Badge> : '—';
              } },
            ] as DataCol<TreasuryDoc>[]}
            rowKey={d => d.id}
            ranges={[
              { key: 'date', label: 'بازه تاریخ', kind: 'date', get: d => d.date },
              { key: 'no', label: 'بازه شماره', kind: 'num', get: d => d.no },
            ]}
            emptyText="موردی ثبت نشده است"
            storageKey="treasury"
            renderActions={d => (
              <MetalButton size="icon" icon="trash" variant="danger" onClick={() => delDoc(d)} />
            )}
          />
        </Panel>
        </div>
      )}
    </div>
  );
}
