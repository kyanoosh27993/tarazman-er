'use client';

import React from 'react';
import { useStore } from '@/lib/store';
import { accMap } from '@/lib/store';
import { accountBalance, invoiceTotals, freeSanadNos, sortedUntilDate, cmpSanadBook } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { lastMonths, parseJ, todayJ, MONTHS } from '@/lib/jalali';
import { MetalButton, Panel, StatCard2 } from '@/components/ui';
import Icon from '@/components/Icon';

export default function Dashboard() {
  const { data, openModule } = useStore();
  const am = accMap(data.accounts);
  const { jy, jm } = todayJ();

  /* کلیک‌پذیری کارت‌ها (بند ۳ — الگوی یونیک): هر کارت پنجره جزئیات خودش را باز می‌کند */
  const byCode = (code: string) => data.accounts.find(a => a.code === code)?.id;
  const reviewAcc = (code: string) => openModule('accreview', 'مرور حساب‌ها', { accId: byCode(code) });

  const cashBal = am.cash ? accountBalance(data.sanads, am.cash) : 0;
  const bankBal = am.bank ? accountBalance(data.sanads, am.bank) : 0;
  const arBal = am.ar ? -accountBalance(data.sanads, am.ar) : 0;
  const apBal = am.ap ? accountBalance(data.sanads, am.ap) : 0;

  const monthSell = data.invoices.filter(i => i.kind === 'sell' && (() => { const p = parseJ(i.date); return p && p.jy === jy && p.jm === jm; })())
    .reduce((s, i) => s + invoiceTotals(i).total, 0);
  const monthBuy = data.invoices.filter(i => i.kind === 'buy' && (() => { const p = parseJ(i.date); return p && p.jy === jy && p.jm === jm; })())
    .reduce((s, i) => s + invoiceTotals(i).total, 0);

  const months = lastMonths(6);
  const series = months.map(m => {
    const sell = data.invoices.filter(i => i.kind === 'sell' && (() => { const p = parseJ(i.date); return p && p.jy === m.jy && p.jm === m.jm; })()).reduce((s, i) => s + invoiceTotals(i).net, 0);
    const buy = data.invoices.filter(i => i.kind === 'buy' && (() => { const p = parseJ(i.date); return p && p.jy === m.jy && p.jm === m.jm; })()).reduce((s, i) => s + invoiceTotals(i).net, 0);
    return { ...m, sell, buy };
  });
  const maxV = Math.max(...series.map(s => Math.max(s.sell, s.buy)), 1);

  const recent = [...data.sanads].sort((a, b) => cmpSanadBook(b, a)).slice(0, 6); // ترتیب (تاریخ، عطف) — بند ۶

  const gaps = freeSanadNos(data.sanads);
  const sortedUntil = sortedUntilDate(data.sanads);

  const checksFlow = data.checks.filter(c => c.status === 'flow');
  const checksSum = checksFlow.reduce((s, c) => s + c.amount, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grid-4" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
        <StatCard2 icon="wallet" label="مانده صندوق" value={cashBal} hint="ریال" onClick={() => reviewAcc('110101')} />
        <StatCard2 icon="bank" label="مانده بانک" value={bankBal} hint="ریال" onClick={() => reviewAcc('110201')} />
        <StatCard2 icon="receive" label="حساب‌های دریافتنی" value={arBal} hint="مانده بدهکار" onClick={() => reviewAcc('110401')} />
        <StatCard2 icon="pay" label="حساب‌های پرداختنی" value={apBal} hint="مانده بستانکار" onClick={() => reviewAcc('210101')} />
        <StatCard2 icon="cart" label="فروش این ماه" value={monthSell} hint={MONTHS[jm - 1] + ' ' + jy} onClick={() => openModule('reports', 'گردش حساب', { tab: 'ledger' })} />
        <StatCard2 icon="box" label="خرید این ماه" value={monthBuy} hint={MONTHS[jm - 1] + ' ' + jy} onClick={() => openModule('reports', 'گردش حساب', { tab: 'ledger' })} />
      </div>

      <div className="grid-2">
        <Panel icon="chart" title="فروش و خرید ۶ ماه اخیر (مبلغ خالص)">
          <div className="bars">
            {series.map(s => (
              <div key={s.label} className="bar-col" style={{ cursor: 'pointer' }} onClick={() => openModule('reports', 'گردش حساب', { tab: 'ledger' })}>
                <span className="bar-val">{faNum(s.sell / 1_000_000)}</span>
                <div className="bar" style={{ height: `${Math.max(3, (s.sell / maxV) * 100)}%` }} title={`فروش: ${faNum(s.sell)} — کلیک: گردش حساب`} />
                <div className="bar alt" style={{ height: `${Math.max(3, (s.buy / maxV) * 80)}%` }} title={`خرید: ${faNum(s.buy)} — کلیک: گردش حساب`} />
                <span className="bar-label">{s.label}</span>
              </div>
            ))}
          </div>
          <div className="toolbar muted" style={{ justifyContent: 'center' }}>
            <span><span style={{ color: 'var(--accent)' }}>■</span> فروش</span>
            <span><span style={{ color: 'var(--accent-2)' }}>■</span> خرید</span>
            <span>اعداد بر حسب میلیون ریال</span>
          </div>
        </Panel>

        <Panel icon="check" title="اقدامات سریع">
          <div className="grid-2">
            <MetalButton icon="docplus" variant="gold" onClick={() => openModule('sanad', 'سند دستی', { mode: 'new' })}>سند دستی جدید</MetalButton>
            <MetalButton icon="receive" onClick={() => openModule('treasury', 'دریافت', { kind: 'receive', mode: 'new' })}>ثبت دریافت</MetalButton>
            <MetalButton icon="pay" onClick={() => openModule('treasury', 'پرداخت', { kind: 'pay', mode: 'new' })}>ثبت پرداخت</MetalButton>
            <MetalButton icon="cart" onClick={() => openModule('invoice', 'فاکتور فروش', { kind: 'sell', mode: 'new' })}>فاکتور فروش</MetalButton>
            <MetalButton icon="check" onClick={() => openModule('checks', 'چک‌های دریافتی', { kind: 'incoming', mode: 'new' })}>ثبت چک دریافتی</MetalButton>
            <MetalButton icon="trash" variant="danger" onClick={() => openModule('petty', 'تنخواه', { mode: 'new' })}>تنخواه</MetalButton>
          </div>
          <div className="hint-box">
            چک‌های در جریان وصول: <b>{faNum(checksFlow.length)} فقره</b> به مبلغ <b>{faNum(checksSum)}</b> ریال
            <br />
            نرخ مالیات بر ارزش افزوده فعال: <b>۱۰٪</b> (قانون ۱۴۰۵) — قابل تغییر در تنظیمات
          </div>
        </Panel>
      </div>

      <Panel icon="journal" title="آخرین اسناد حسابداری — کلیک هر ردیف = باز شدن سند (بند ۳)">
        <table className="table">
          <thead>
            <tr><th>شماره</th><th>عطف</th><th>تاریخ</th><th>شرح</th><th style={{ textAlign: 'left' }}>جمع بدهکار</th><th>وضعیت</th></tr>
          </thead>
          <tbody>
            {recent.map(s => (
              <tr key={s.id} style={{ cursor: 'pointer' }} title="باز کردن سند" onClick={() => openModule('sanad', `سند شماره ${s.no}`, { viewSanadId: s.id })}>
                <td className="mono">{s.no}</td>
                <td className="mono muted">{s.aatf}</td>
                <td className="mono">{s.date}</td>
                <td>{s.desc}</td>
                <td className="num">{faNum(s.rows.reduce((x, r) => x + r.bed, 0))}</td>
                <td>
                  <span className={`badge ${s.status === 'locked' ? 'bad' : s.status === 'final' ? 'ok' : 'warn'}`}>
                    {s.status === 'locked' ? 'قفل شده' : s.status === 'final' ? 'قطعی' : 'پیش‌نویس'}
                  </span>
                  {s.auto && <span className="badge dim" style={{ marginInlineStart: 5 }}>خودکار</span>}
                </td>
              </tr>
            ))}
            {!recent.length && <tr><td colSpan={6} className="muted">سندی ثبت نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>

      {gaps.length > 0 && (
        <Panel icon="warn" title="سلامت شماره‌گذاری اسناد — شماره‌های جاافتاده (بند ۸)">
          <div className="hint-box" style={{ marginTop: 0 }}>
            شماره‌های جاافتاده ({faNum(gaps.length)} شماره): <b className="mono">{gaps.slice(0, 15).map(faNum).join('، ')}{gaps.length > 15 ? ' …' : ''}</b>
            {sortedUntil && <> — بازه مرتب‌شده اسناد تا تاریخ <b className="mono">{sortedUntil}</b> بسته است؛ ثبت سند جدید از این تاریخ به بعد مجاز است (بند ۵).</>
            }
            {' '}هنگام ثبت سند جدید می‌توانید یکی از این شماره‌ها را جایگزین شماره پیشنهادی کنید.
          </div>
        </Panel>
      )}
    </div>
  );
}
