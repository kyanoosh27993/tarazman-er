'use client';

/* سند تجمیعی روزانه لحظه‌ای — موج ۸ پلن ۰۲ (خواسته مستقیم کارفرما)
   - در پایان هر روز برای هر نوع (خرید/فروش/برگشتی‌ها/انبار/خزانه/چک/تنخواه/تولید) یک سند تجمیعی
   - ثبت لحظه‌ای: تجمیع زنده از سندهای مالی مبدأها (ماده ۵ قانون — بدون همگام‌سازی)
   - شرح هر سطر شماره اسناد مبدأ تجمیع‌شده را می‌گوید
   - دریل دومرحله‌ای: کلیک سطر ← لیست مبدأها؛ کلیک مبدأ ← پنجره خود سند/حواله برای اصلاح
   - تائید روز با امضا؛ تغییر مبدأها پس از تائید = هشدار «نیاز به تائید مجدد» */

import React, { useMemo, useState } from 'react';
import { useStore, currentPerms } from '@/lib/store';
import {
  dailyConsolidation, consolOriginSig, CONSOL_KIND_LABEL,
  type ConsolGroup, type ConsolOrigin,
} from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, fmtJ, todayJ } from '@/lib/jalali';
import { MetalButton, Panel, Field, DateInput, Badge } from '@/components/ui';
import { uid } from '@/lib/rules';

export default function DailyConsolidated() {
  const { data, setData, showToast, settings, openModule } = useStore();
  const me = currentPerms({ settings, data });
  const canConfirm = me.perms.includes('*.*') || me.perms.some(p => p.startsWith('define.sanad') || p.startsWith('update.sanad'));

  const [date, setDate] = useState(todayStr());
  const [openOrigins, setOpenOrigins] = useState<{ key: string; group: ConsolGroup; rowAccountId?: string } | null>(null);

  const groups = useMemo(() => dailyConsolidation(data, date), [data, date]);
  const accById = useMemo(() => new Map(data.accounts.map(a => [a.id, a])), [data.accounts]);

  const confirmOf = (kind: string) => data.dayConfirms.find(c => c.date === date && c.kind === kind);
  const stale = (g: ConsolGroup) => {
    const c = confirmOf(g.kind);
    return c ? c.sig !== consolOriginSig(g.origins) : false;
  };

  const confirmDay = (g: ConsolGroup) => {
    if (!canConfirm) { showToast('پرمیشن تائید روز را ندارید', 'bad'); return; }
    const { jy, jm, jd } = todayJ();
    const rec = { id: uid(), date, kind: g.kind, sig: consolOriginSig(g.origins), at: `${fmtJ(jy, jm, jd)}`, by: me.fullName };
    setData({ dayConfirms: [...data.dayConfirms.filter(c => !(c.date === date && c.kind === g.kind)), rec] });
    showToast(`سند تجمیعی ${g.label} مورخ ${date} تائید شد (امضا: ${me.fullName})`);
  };

  const unconfirmDay = (g: ConsolGroup) => {
    if (!canConfirm) { showToast('پرمیشن لازم را ندارید', 'bad'); return; }
    setData({ dayConfirms: data.dayConfirms.filter(c => !(c.date === date && c.kind === g.kind)) });
    showToast('تائید روز برداشته شد');
  };

  /* دریل مرحله ۲ — کلیک هر مبدأ: پنجره خود سند/حواله برای اصلاح (ماده ۳ قانون) */
  const openOrigin = (o: ConsolOrigin) => {
    if (o.module === 'invoice') {
      const inv = data.invoices.find(i => i.id === o.docId);
      openModule('invoice', o.label, { kind: inv?.kind || 'sell', focusInvoiceId: o.docId });
    } else if (o.module === 'warehouses') {
      openModule('warehouses', o.label, { focusMoveId: o.docId });
    } else if (o.module === 'treasury') {
      const t = data.treasuries.find(x => x.id === o.docId);
      openModule('treasury', o.label, { kind: t?.type || 'receive', focusDocId: o.docId });
    } else if (o.module === 'checks') {
      const c = data.checks.find(x => x.id === o.docId);
      openModule('checks', o.label, { kind: c?.kind || 'incoming', focusDocId: o.docId });
    } else if (o.module === 'petty') {
      openModule('petty', o.label, { editDocId: o.docId });
    } else if (o.module === 'production') {
      openModule('production', o.label, { editDocId: o.docId });
    }
  };

  const totalBed = groups.reduce((t, g) => t + g.bedTotal, 0);
  const totalBes = groups.reduce((t, g) => t + g.besTotal, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="journal" title="سند تجمیعی روزانه لحظه‌ای (موج ۸ پلن ۰۲ — خواسته کارفرما)"
        actions={
          <Field label="تاریخ">
            <DateInput value={date} onChange={v => { setDate(v); setOpenOrigins(null); }} />
          </Field>
        }
      >
        <div className="hint-box">
          برای هر نوع عملیات در پایان روز <b>یک سند تجمیعی</b> ساخته می‌شود؛ تجمیع <b>لحظه‌ای</b> است (هر تغییر مبدأ بلافاصله در همین سند دیده می‌شود — ماده ۵ قانون یکپارچگی).
          شرح هر سطر شماره اسناد مبدأ تجمیع‌شده را می‌گوید؛ <b>کلیک هر سطر ← لیست مبدأها</b>؛ <b>کلیک هر مبدأ ← پنجره خود سند/حواله</b> برای اصلاح (دریل دومرحله‌ای).
          حواله‌های نمایشی فاکتورها و حواله‌های تولید در گروه خودشان تجمیع می‌شوند تا هیچ چیز دوبار شمرده نشود (ماده ۴).
        </div>
        {groups.length ? (
          <table className="table" style={{ marginTop: 10 }}>
            <thead><tr><th>نوع سند تجمیعی</th><th style={{ width: 90 }}>تعداد مبدأ</th><th style={{ width: 150, textAlign: 'left' }}>جمع بدهکار</th><th style={{ width: 150, textAlign: 'left' }}>جمع بستانکار</th><th>وضعیت</th><th style={{ width: 130 }}>تائید روز</th></tr></thead>
            <tbody>
              {groups.map(g => {
                const c = confirmOf(g.kind);
                const isStale = stale(g);
                return (
                  <tr key={g.kind}>
                    <td><b>{g.label}</b>{!g.balanced && <Badge kind="bad">ناتوازن</Badge>}</td>
                    <td className="num">{faNum(g.origins.length)}</td>
                    <td className="num">{faNum(g.bedTotal)}</td>
                    <td className="num">{faNum(g.besTotal)}</td>
                    <td>
                      {c ? (isStale
                        ? <Badge kind="warn">تائید شده — بعد از تائید تغییر کرده (نیاز به تائید مجدد)</Badge>
                        : <Badge kind="ok">تائید شده — {c.by}</Badge>)
                        : <Badge kind="dim">تائید نشده</Badge>}
                    </td>
                    <td>
                      {c
                        ? <MetalButton size="sm" variant="dark" onClick={() => unconfirmDay(g)} title="برداشتن تائید">لغو تائید</MetalButton>
                        : <MetalButton size="sm" variant="green" onClick={() => confirmDay(g)} disabled={!canConfirm}>تائید روز</MetalButton>}
                    </td>
                  </tr>
                );
              })}
              <tr><td><b>جمع کل روز</b></td><td /><td className="num"><b>{faNum(totalBed)}</b></td><td className="num"><b>{faNum(totalBes)}</b></td><td colSpan={2} /></tr>
            </tbody>
          </table>
        ) : <div className="muted" style={{ marginTop: 8 }}>در این تاریخ مبدأ تجمیع‌شدنی ثبت نشده است</div>}
      </Panel>

      {groups.map(g => (
        <Panel key={g.kind} icon="doc" title={`سند تجمیعی ${g.label} — ${date} (${faNum(g.origins.length)} مبدأ)`}
          actions={
            g.balanced
              ? <Badge kind="ok">متوازن: {faNum(g.bedTotal)} = {faNum(g.besTotal)}</Badge>
              : <Badge kind="bad">ناتوازن</Badge>
          }
        >
          <div className="scroll-y" style={{ maxHeight: '42vh' }}>
            <table className="table">
              <thead><tr><th style={{ width: 90 }}>کد حساب</th><th>حساب</th><th style={{ width: 140, textAlign: 'left' }}>بدهکار</th><th style={{ width: 140, textAlign: 'left' }}>بستانکار</th><th>شرح تجمیعی — اسناد مبدأ</th><th style={{ width: 90 }} /></tr></thead>
              <tbody>
                {g.rows.map(r => (
                  <tr key={r.accountId}>
                    <td className="mono">{r.code}</td>
                    <td>{r.title}</td>
                    <td className="num">{r.bed ? faNum(r.bed) : '—'}</td>
                    <td className="num">{r.bes ? faNum(r.bes) : '—'}</td>
                    <td className="muted">{r.origins.map(o => o.label).join(' + ')}</td>
                    <td>
                      <MetalButton size="sm" title="دریل مرحله ۱ — لیست مبدأهای این سطر" onClick={() => setOpenOrigins({ key: `${g.kind}:${r.accountId}`, group: g, rowAccountId: r.accountId })}>
                        مبدأها ({faNum(r.origins.length)})
                      </MetalButton>
                    </td>
                  </tr>
                ))}
                {!g.rows.length && <tr><td colSpan={6} className="muted">سطری برای تجمیع نیست</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>
      ))}

      {/* دریل مرحله ۱ — لیست مبدأهای سطر انتخاب‌شده */}
      {openOrigins && (() => {
        const row = openOrigins.group.rows.find(r => r.accountId === openOrigins.rowAccountId);
        if (!row) return null;
        return (
          <Panel icon="layers" title={`مبدأهای سطر «${accById.get(row.accountId)?.title || '—'}» در سند تجمیعی ${openOrigins.group.label} — کلیک هر مبدأ = باز شدن پنجره خود آن`}
            actions={<MetalButton size="sm" icon="x" variant="dark" onClick={() => setOpenOrigins(null)}>بستن</MetalButton>}
          >
            <table className="table">
              <thead><tr><th style={{ width: 70 }}>شماره</th><th>سند مبدأ</th><th style={{ width: 160, textAlign: 'left' }}>مبلغ سند مبدأ</th><th style={{ width: 110 }}>پنجره مبدأ</th></tr></thead>
              <tbody>
                {row.origins.map(o => (
                  <tr key={o.docId}>
                    <td className="mono">{faNum(o.no)}</td>
                    <td>{o.label}</td>
                    <td className="num">{faNum(o.amount)}</td>
                    <td>
                      <MetalButton size="sm" variant="gold" title="دریل مرحله ۲ — باز کردن پنجره خود سند/حواله برای اصلاح (ماده ۳ قانون)" onClick={() => openOrigin(o)}>
                        باز کردن
                      </MetalButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        );
      })()}
    </div>
  );
}
