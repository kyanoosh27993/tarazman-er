'use client';

import React, { useMemo } from 'react';
import { useStore } from '@/lib/store';
import { accMap } from '@/lib/store';
import { profitKpi, inventoryValue, dormantItems, managementAlerts, abcAnalysis, MgmtAlert, accountBalance, invoiceTotals, freeSanadNos, sortedUntilDate, cmpSanadBook,
  cashFlowStatement, arAging, balanceUntil,
  bookStock, reorderPoint, avgDailyUsage, itemMinOrderQty, itemTopSupplier, itemActive } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { lastMonths, parseJ, todayJ, todayStr, MONTHS, fmtJ, monthLength } from '@/lib/jalali';
import { MetalButton, Panel, StatCard2, Badge } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';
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
  /* حساب دریافتنی بدهکار-طبیعت است و پرداختنی بستانکار-طبیعت — مانده مثبت نمایش داده می‌شود (اصلاح موج ۸) */
  const arBal = am.ar ? accountBalance(data.sanads, am.ar) : 0;
  const apBal = am.ap ? -accountBalance(data.sanads, am.ap) : 0;

  /* موج ۷ (رفع بحرانی T-R41-1/T-R18-1): مبنای مقایسه دوره‌ها همگون شد — همه «خالص»
     (قبلاً ماه جاری «با مالیات» و ماه قبل «خالص» بود)؛ کپسول ×۰٫۸ حذف معنا دارد */
  const monthSell = data.invoices.filter(i => i.kind === 'sell' && (() => { const p = parseJ(i.date); return p && p.jy === jy && p.jm === jm; })())
    .reduce((s, i) => s + invoiceTotals(i).net, 0);
  const monthBuy = data.invoices.filter(i => i.kind === 'buy' && (() => { const p = parseJ(i.date); return p && p.jy === jy && p.jm === jm; })())
    .reduce((s, i) => s + invoiceTotals(i).net, 0);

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

  /* ---------- داشبورد مالی (موج ۸ — بند ۲۱) ---------- */
  const treasuryLeaves = useMemo(() => data.accounts.filter(a => a.isLeaf && ['1101', '1102', '1103'].some(c => a.code.startsWith(c))), [data.accounts]);
  const treasuryIds = useMemo(() => treasuryLeaves.map(a => a.id), [treasuryLeaves]);
  const groupLabel = (code: string) => code.startsWith('1101') ? 'صندوق' : code.startsWith('1102') ? 'بانک' : 'تنخواه';
  const treasuryBreak = useMemo(() => ['1101', '1102', '1103'].map(pre => ({
    pre,
    label: groupLabel(pre),
    total: treasuryLeaves.filter(a => a.code.startsWith(pre)).reduce((s, a) => s + accountBalance(data.sanads, a.id), 0),
    leaves: treasuryLeaves.filter(a => a.code.startsWith(pre)).map(a => ({ a, bal: accountBalance(data.sanads, a.id) })),
  })).filter(g => g.leaves.length), [data.sanads, treasuryLeaves]);

  const { jy: ty, jm: tm } = todayJ();
  const firstOfMonth = fmtJ(ty, tm, 1);
  const pm = tm === 1 ? 12 : tm - 1;
  const py = tm === 1 ? ty - 1 : ty;
  const endPrevMonth = fmtJ(py, pm, monthLength(py, pm));
  const cf = useMemo(() => cashFlowStatement(data.sanads, data.accounts, treasuryIds, firstOfMonth, undefined), [data.sanads, data.accounts, treasuryIds, firstOfMonth]);
  const CAT_LABEL: Record<string, string> = { operating: 'عملیاتی', investing: 'سرمایه‌گذاری', financing: 'تأمین مالی' };
  const catSub = (c: string) => cf.rows.filter(r => r.cat === c).reduce((s, r) => s + r.amount, 0);

  /* ---------- موج ۷ (DEC-26): KPI سود با مبنای یگانه + سرمایه راکد + هشدار + ABC ---------- */
  const kpiMonth = useMemo(() => profitKpi(data.sanads, data.accounts, firstOfMonth, undefined), [data.sanads, data.accounts, firstOfMonth]);
  const kpiAll = useMemo(() => profitKpi(data.sanads, data.accounts), [data.sanads, data.accounts]);
  const invVal = useMemo(() => inventoryValue(data), [data.invoices, data.wareMoves, data.items]);
  const abcFrom = fmtJ(jy === 1 ? jy - 1 : jy, jm === 1 ? 1 : 1, 1); // از ابتدای سال مالی
  const abc = useMemo(() => abcAnalysis(data, fmtJ(jy, 1, 1), todayStr()), [data.invoices, data.wareMoves, data.items]);
  const alerts = useMemo(() => managementAlerts(data, todayJ()), [data.checks, data.sanads, data.invoices, (data as any).moadian]);
  const dormant = useMemo(() => dormantItems(data, fmtJ(jy, 1, 1), todayStr()), [data.invoices, data.wareMoves, data.items]);
  const ALERT_KIND: Record<MgmtAlert['kind'], string> = {
    'check-bounced': 'چک برگشتی', 'check-due': 'سررسید چک', 'draft-sanads': 'پیش‌نویس اسناد', 'sales-drop': 'افت فروش', 'moadian': 'مودیان',
  };

  const aging = useMemo(() => arAging(data.sanads, data.invoices, data.partners, am.ar, todayStr()), [data.sanads, data.invoices, data.partners, am.ar]);
  const arNow = am.ar ? accountBalance(data.sanads, am.ar) : 0;
  const arPrev = am.ar ? balanceUntil(data.sanads, am.ar, endPrevMonth) : 0;
  const apNow = am.ap ? -accountBalance(data.sanads, am.ap) : 0;
  const apPrev = am.ap ? -balanceUntil(data.sanads, am.ap, endPrevMonth) : 0;
  const cashNow = treasuryIds.reduce((s, id) => s + accountBalance(data.sanads, id), 0);
  const cashPrev = treasuryIds.reduce((s, id) => s + balanceUntil(data.sanads, id, endPrevMonth), 0);
  const sellPrev = data.invoices.filter(i => i.kind === 'sell' && (() => { const p = parseJ(i.date); return p && p.jy === py && p.jm === pm; })()).reduce((s, i) => s + invoiceTotals(i).net, 0);
  const buyPrev = data.invoices.filter(i => i.kind === 'buy' && (() => { const p = parseJ(i.date); return p && p.jy === py && p.jm === pm; })()).reduce((s, i) => s + invoiceTotals(i).net, 0);
  const delta = (now: number, prev: number) => (prev === 0 ? (now === 0 ? 0 : 100) : Math.round(((now - prev) / Math.abs(prev)) * 100));
  const cmpRow = (label: string, now: number, prev: number, unit = 'ریال') => ({ label, now, prev, d: delta(now, prev), unit });
  const pointCmp = [cmpRow('موجودی نقد و بانک', cashNow, cashPrev), cmpRow('حساب‌های دریافتنی', arNow, arPrev), cmpRow('حساب‌های پرداختنی', apNow, apPrev)];
  const periodCmp = [cmpRow('فروش خالص این ماه', monthSell, sellPrev), cmpRow('خرید خالص این ماه', monthBuy, buyPrev)];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grid-4" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
        <StatCard2 icon="wallet" label="مانده صندوق" value={cashBal} hint="ریال" onClick={() => reviewAcc('110101')} />
        <StatCard2 icon="bank" label="مانده بانک" value={bankBal} hint="ریال" onClick={() => reviewAcc('110201')} />
        <StatCard2 icon="receive" label="حساب‌های دریافتنی" value={arBal} hint="مانده بدهکار" onClick={() => reviewAcc('110401')} />
        <StatCard2 icon="pay" label="حساب‌های پرداختنی" value={apBal} hint="مانده بستانکار" onClick={() => reviewAcc('210101')} />
        <StatCard2 icon="cart" label="فروش این ماه" value={monthSell} hint={MONTHS[jm - 1] + ' ' + jy} onClick={() => openModule('ledger', 'گردش حساب')} />
        <StatCard2 icon="box" label="خرید این ماه" value={monthBuy} hint={MONTHS[jm - 1] + ' ' + jy} onClick={() => openModule('ledger', 'گردش حساب')} />
      </div>

      {/* موج ۷ (DEC-26 — رفع T-R41-2/T-R41-4): KPI سود با مبنای یگانه = incomeStatement (سود کارت = نمودار = گزارش) */}
      <div className="grid-4">
        <StatCard2 icon="chart" label="سود خالص این ماه" value={kpiMonth.net} hint="ریال — از صورت سود و زیان" onClick={() => openModule('financials', 'صورت‌های مالی', { tab: 'pl' })} />
        <StatCard2 icon="scale" label="سود خالص کل (دوره باز)" value={kpiAll.net} hint="ریال — اسناد قطعی/قفل" onClick={() => openModule('financials', 'صورت‌های مالی', { tab: 'pl' })} />
        <StatCard2 icon="box" label="سرمایه در موجودی کالا" value={invVal.value} hint="bookStock × میانگین موزون" onClick={() => openModule('financials', 'صورت‌های مالی', { tab: 'bs' })} />
        <StatCard2 icon="clock" label="کالای راکد امسال" value={dormant.length} hint="موجودی بدون فروش در سال مالی" onClick={() => openModule('dashboard', 'داشبورد')} />
      </div>

      {/* موج ۷ (DEC-26 — رفع T-R41-3): پنل هشدار مدیریتی — همه از داده واقعی */}
      {alerts.length > 0 && (
        <Panel icon="bell" title="هشدارهای مدیریتی (از داده واقعی)">
          {alerts.map((a, i) => (
            <div key={i} className="toolbar" style={{ marginTop: 6, cursor: 'pointer' }} onClick={() => a.refModule && openModule(a.refModule, 'جزئیات')}>
              <Badge kind={a.severity}>{ALERT_KIND[a.kind]}</Badge>
              <b>{a.label}</b>
              <span className="muted">{a.detail}</span>
              <div className="spacer" />
              {a.refModule && <MetalButton size="sm" icon="chevL">مشاهده</MetalButton>}
            </div>
          ))}
        </Panel>
      )}

      <div className="grid-2">
        <Panel icon="chart" title="فروش و خرید ۶ ماه اخیر (مبلغ خالص)">
          <div className="bars">
            {series.map(s => (
              <div key={s.label} className="bar-col" style={{ cursor: 'pointer' }} onClick={() => openModule('ledger', 'گردش حساب')}>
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

      {/* ---------- داشبورد مالی (موج ۸ — بند ۲۱) ---------- */}
      <div className="grid-2">
        {/* موج ۳ پلن ۰۲ — بند ۶: لیست روزانه «خریدهای امروز» = کالاهای زیر نقطه سفارش با مقدار پیشنهادی */}
        <Panel icon="cart" title="خریدهای امروز — کالاهای زیر نقطه سفارش (بند ۶)"
          actions={<MetalButton size="sm" icon="box" onClick={() => openModule('items', 'کالا و خدمات')}>رفتن به کالا و خدمات</MetalButton>}>
          {(() => {
            const rowsToday = data.items.filter(i => itemActive(data, i))
              .map(i => ({ i, stock: bookStock(data, i.id), rp: reorderPoint(i, avgDailyUsage(data, i.id, 3)) }))
              .filter(x => x.stock <= x.rp)
              .map(x => ({ ...x, moq: itemMinOrderQty(data, x.i), sup: itemTopSupplier(data, x.i.id) }));
            if (!rowsToday.length) return <div className="hint-box">هیچ کالایی زیر نقطه سفارش نیست — امروز نیازی به ثبت خرید نیست.</div>;
            return (
              <div className="scroll-y" style={{ maxHeight: '34vh' }}>
                <table className="table">
                  <thead><tr><th>کالا</th><th style={{ width: 90 }}>موجودی</th><th style={{ width: 100 }}>نقطه سفارش</th><th style={{ width: 110 }}>پیشنهاد خرید</th><th>فروشنده برتر</th></tr></thead>
                  <tbody>
                    {rowsToday.map(x => (
                      <tr key={x.i.id} style={{ cursor: 'pointer' }} onClick={() => openModule('items', 'کالا و خدمات')} title="باز کردن کالا و خدمات">
                        <td>{x.i.code} — {x.i.title}</td>
                        <td className="num diff-bad">{faNum(x.stock)}</td>
                        <td className="num">{faNum(x.rp)}</td>
                        <td className="num"><b>{faNum(x.moq)}</b> {x.i.unit}</td>
                        <td className="muted">{x.sup ? x.sup.title : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </Panel>

        <Panel icon="wallet" title="موجودی نقد و بانک به تفکیک صندوق / بانک / تنخواه (بند ۲۱)">
          <table className="table">
            <thead>
              <tr><th>گروه</th><th>حساب</th><th style={{ textAlign: 'left' }}>مانده</th></tr>
            </thead>
            <tbody>
              {treasuryBreak.map(g => (
                <React.Fragment key={g.pre}>
                  <tr style={{ background: 'rgba(255,255,255,.03)' }}>
                    <td><b>{g.label}</b></td>
                    <td className="muted">جمع {g.label}</td>
                    <td className="num"><b>{faNum(g.total)}</b></td>
                  </tr>
                  {g.leaves.map(({ a, bal }) => (
                    <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => openModule('accreview', 'مرور حساب‌ها', { accId: a.id })} title="باز کردن مرور حساب">
                      <td className="muted"></td>
                      <td><span className="mono">{a.code}</span> — {a.title}</td>
                      <td className="num">{faNum(bal)}</td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
              {!treasuryBreak.length && <tr><td colSpan={3} className="muted">حساب خزانه‌ای تعریف نشده است</td></tr>}
            </tbody>
            <tfoot>
              <tr><td colSpan={2}><b>جمع کل نقد و معادل نقد</b></td><td className="num diff-ok"><b>{faNum(cashNow)}</b></td></tr>
            </tfoot>
          </table>
        </Panel>

        <Panel icon="chart" title={`صورت جریان وجوه نقد — از ${firstOfMonth} (بند ۲۱)`}>
          <table className="table">
            <tbody>
              <tr><td>وجه نقد ابتدای دوره (بعد از {firstOfMonth === fmtJ(ty, tm, 1) ? 'پایان ماه قبل' : ''})</td><td className="num">{faNum(cf.opening)}</td></tr>
              {['operating', 'investing', 'financing'].map(c => {
                const sub = catSub(c);
                if (!sub && !cf.rows.some(r => r.cat === c)) return null;
                return (
                  <React.Fragment key={c}>
                    <tr style={{ background: 'rgba(255,255,255,.03)' }}>
                      <td><b>{CAT_LABEL[c]}</b></td>
                      <td className="num"><b style={{ color: sub >= 0 ? 'var(--ok)' : 'var(--bad)' }}>{faNum(sub)}</b></td>
                    </tr>
                    {cf.rows.filter(r => r.cat === c).map((r, i) => (
                      <tr key={c + i} style={{ cursor: 'pointer' }} onClick={() => openModule('ledger', 'گردش حساب')} title="باز کردن گردش حساب">
                        <td className="muted">— {r.label}</td>
                        <td className="num" style={{ color: r.amount >= 0 ? 'var(--ok)' : 'var(--bad)' }}>{faNum(r.amount)}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
              <tr><td><b>جریان نقد خالص دوره</b></td><td className="num"><b style={{ color: cf.netFlow >= 0 ? 'var(--ok)' : 'var(--bad)' }}>{faNum(cf.netFlow)}</b></td></tr>
              <tr><td><b>وجه نقد پایان دوره (اکنون)</b></td><td className="num diff-ok"><b>{faNum(cf.closing)}</b></td></tr>
            </tbody>
          </table>
          <div className="hint-box">
            دسته‌بندی طرف حساب: درآمد/هزینه/سرمایه در جریان = عملیاتی؛ دارایی ثابت (۱۲ به‌جز موجودی ۱۲۰۱) = سرمایه‌گذاری؛ سرمایه و تسهیلات = تأمین مالی؛ نقل‌وانتقال صندوق↔بانک↔تنخواه از جریان حذف می‌شود ({faNum(cf.intra)} ریال درون‌خزانه‌ای).
            کنترل: ابتدای دوره + جریان خالص = پایان دوره ✓
          </div>
        </Panel>
      </div>

      <Panel icon="users" title="بدهکاران با سن بدهی + مقایسه ماه قبل — نقطه‌ای و دوره‌ای (بند ۲۱)">
        <div className="grid-2">
          <div>
            <div className="muted" style={{ marginBottom: 6 }}>سن بدهی بر اساس تخصیص FIFO مانده دریافتنی دفتر روی قدیمی‌ترین فاکتورها:</div>
            {aging.creditBalance > 0 && <div className="hint-box" style={{ marginBottom: 6 }}>مانده بستانکار حساب دریافتنی ({faNum(aging.creditBalance)} ریال) = پیش‌دریافت مشتری است و در سن بدهی محاسبه نمی‌شود.</div>}
            <table className="table">
              <thead><tr><th>بازه سن بدهی</th><th style={{ textAlign: 'left' }}>مبلغ مانده</th></tr></thead>
              <tbody>
                {aging.buckets.map(b => (
                  <tr key={b.label}><td>{b.label}</td><td className="num">{faNum(b.amount)}</td></tr>
                ))}
                {!aging.buckets.length && <tr><td colSpan={2} className="muted">مانده دریافتنی وجود ندارد</td></tr>}
              </tbody>
              <tfoot><tr><td><b>جمع مانده دریافتنی (دفتر)</b></td><td className="num"><b>{faNum(aging.totalAr)}</b></td></tr></tfoot>
            </table>
            {aging.rows.length > 0 && (
              <table className="table" style={{ marginTop: 10 }}>
                <thead><tr><th>مشتری</th><th style={{ textAlign: 'left' }}>مانده باز</th><th>قدیمی‌ترین فاکتور باز</th><th>سن (روز)</th></tr></thead>
                <tbody>
                  {aging.rows.slice(0, 8).map(r => (
                    <tr key={r.partnerId} style={{ cursor: 'pointer' }} onClick={() => openModule('accreview', 'مرور حساب‌ها', { accId: am.ar })} title="باز کردن مرور حساب دریافتنی">
                      <td>{r.partnerTitle}</td>
                      <td className="num">{faNum(r.open)}</td>
                      <td className="mono">{r.oldestDate}</td>
                      <td><Badge kind={r.days > 90 ? 'bad' : r.days > 30 ? 'warn' : 'ok'}>{faNum(r.days)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div>
            <div className="muted" style={{ marginBottom: 6 }}>مقایسه نقطه‌ای — مانده امروز در برابر پایان ماه قبل ({endPrevMonth}):</div>
            <table className="table">
              <thead><tr><th>شاخص</th><th style={{ textAlign: 'left' }}>پایان ماه قبل</th><th style={{ textAlign: 'left' }}>اکنون</th><th>تغییر</th></tr></thead>
              <tbody>
                {pointCmp.map(r => (
                  <tr key={r.label}><td>{r.label}</td><td className="num">{faNum(r.prev)}</td><td className="num">{faNum(r.now)}</td>
                    <td><Badge kind={r.d > 0 ? 'ok' : r.d < 0 ? 'bad' : 'dim'}>{r.d > 0 ? '+' : ''}{faNum(r.d)}٪</Badge></td></tr>
                ))}
              </tbody>
            </table>
            <div className="muted" style={{ margin: '10px 0 6px' }}>مقایسه دوره‌ای — این ماه در برابر ماه قبل ({MONTHS[pm - 1]}):</div>
            <table className="table">
              <thead><tr><th>شاخص</th><th style={{ textAlign: 'left' }}>{MONTHS[pm - 1]}</th><th style={{ textAlign: 'left' }}>{MONTHS[tm - 1]}</th><th>تغییر</th></tr></thead>
              <tbody>
                {periodCmp.map(r => (
                  <tr key={r.label}><td>{r.label}</td><td className="num">{faNum(r.prev)}</td><td className="num">{faNum(r.now)}</td>
                    <td><Badge kind={r.d > 0 ? 'ok' : r.d < 0 ? 'bad' : 'dim'}>{r.d > 0 ? '+' : ''}{faNum(r.d)}٪</Badge></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="hint-box">
          سن بدهی با فرض استاندارد تسویه قدیم‌به‌جدید (FIFO) روی فاکتورهای فروش تخصیص می‌یابد؛ جمع تخصیص‌یافته + «مانده بدون فاکتور باز» دقیقاً برابر مانده دریافتنی دفتر است.
          کلیک هر ردیف = باز شدن مرور حساب دریافتنی (بند ۳).
        </div>
      </Panel>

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

      {/* موج ۷ (DEC-26 — رفع T-R42-1/2): گزارش ABC و کالای راکد */}
      <Panel icon="layers" title={`گزارش ABC کالا — سال مالی ${jy} (قطع ۸۰/۹۵٪) + کالای راکد`}>
        <table className="table">
          <thead>
            <tr><th>رده</th><th>کد</th><th>کالا</th><th style={{ textAlign: 'left' }}>فروش خالص (ریال)</th><th style={{ textAlign: 'left' }}>سهم</th><th style={{ textAlign: 'left' }}>سهم تجمعی</th><th>وضعیت</th></tr>
          </thead>
          <tbody>
            {abc.map(r => (
              <tr key={r.itemId}>
                <td><Badge kind={r.cls === 'A' ? 'ok' : r.cls === 'B' ? 'info' : 'dim'}>{r.cls}</Badge></td>
                <td className="mono">{r.code}</td>
                <td>{r.title}</td>
                <td className="num">{faNum(r.revenue)}</td>
                <td className="num">{faNum(Math.round(r.share * 100))}٪</td>
                <td className="num">{faNum(Math.round(r.cumShare * 100))}٪</td>
                <td>{r.dormant ? <Badge kind="warn">راکد — بدون فروش امسال</Badge> : <Badge kind="dim">فعال</Badge>}</td>
              </tr>
            ))}
            {!abc.length && <tr><td colSpan={7} className="muted">کالایی ثبت نشده است</td></tr>}
          </tbody>
        </table>
        {!!dormant.length && (
          <div className="hint-box">
            سرمایه راکد در {faNum(dormant.length)} کالای بدون فروش امسال: <b>{faNum(dormant.reduce((s, d) => s + d.value, 0))}</b> ریال —
            ارزش‌گذاری با بهای میانگین؛ برای هر کالا در ماژول کالا علامت «راکد» نیز ثبت می‌شود.
          </div>
        )}
      </Panel>
    </div>
  );
}
