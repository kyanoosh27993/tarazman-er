'use client';

/* خروجی رسمی فاکتور — سربرگ کسب‌وکار + شماره مالیاتی (ماده ۹۶ الگوی ۷.۹)
   + مبلغ به حروف + تأییدکنندگان خروجی (FORM_VERIFIERS)
   چاپ با window.print و استایل @media print در globals.css */

import React, { useMemo } from 'react';
import { useStore, currentPerms } from '@/lib/store';
import { Invoice, invoiceTotals, rowCalc, invoiceTaxNo, verifiersOf } from '@/lib/rules';
import { amountToWords } from '@/lib/words';
import { faNum, faNumOpt } from '@/lib/format';
import { parseJ, longDate } from '@/lib/jalali';
import { MetalButton } from '@/components/ui';

export default function PrintInvoice({ invoiceId, onClose }: { invoiceId: string; onClose: () => void }) {
  const { data, settings, showToast } = useStore();
  const inv = data.invoices.find(i => i.id === invoiceId);
  const { fullName } = currentPerms({ settings, data });

  const itemsById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
  const partner = data.partners.find(p => p.id === inv?.partnerId);
  const verifiers = useMemo(() => verifiersOf(data.verifiers, inv?.kind === 'sell' ? 'invoiceSell' : 'invoiceBuy'), [data.verifiers, inv?.kind]);
  const totals = inv ? invoiceTotals(inv) : null;
  const taxNo = inv ? invoiceTaxNo(data.company, inv) : '';

  if (!inv || !totals) {
    return <div className="muted">فاکتور یافت نشد</div>;
  }

  const print = () => {
    showToast('پنجره چاپ باز شد — مقصد: Save as PDF یا چاپگر');
    setTimeout(() => window.print(), 150);
  };

  const isSell = inv.kind === 'sell';

  return (
    <div>
      <div className="toolbar no-print" style={{ marginBottom: 10 }}>
        <MetalButton icon="print" variant="gold" onClick={print}>چاپ / ذخیره PDF</MetalButton>
        <span className="muted">شماره مالیاتی (پیش‌نویس ماده ۹۶): <b className="mono">{faNumOpt(taxNo)}</b></span>
        <div className="spacer" />
        <MetalButton icon="x" variant="dark" onClick={onClose}>بستن</MetalButton>
      </div>

      <div id="print-area" className="print-doc" dir="rtl">
        {/* سربرگ */}
        <div className="print-head">
          <div className="ph-title">{data.company.title || 'شرکت —'}</div>
          <div className="ph-sub">
            شناسه ملی: {faNumOpt(data.company.nationalId || '—')} &nbsp;|&nbsp;
            کد اقتصادی: {faNumOpt(data.company.economicCode || '—')} &nbsp;|&nbsp;
            تلفن: {faNumOpt(data.company.phone || '—')}
          </div>
          <div className="ph-sub">{data.company.address}</div>
          <div className="ph-doc-line">
            <b>{isSell ? 'صورتحساب فروش کالا و خدمات' : 'صورتحساب خرید کالا و خدمات'}</b>
          </div>
        </div>

        {/* مشخصات فاکتور */}
        <table className="print-meta">
          <tbody>
            <tr>
              <td>شماره فاکتور: <b>{faNum(inv.no)}</b></td>
              <td>تاریخ: <b>{longDate(parseJ(inv.date)!)}</b></td>
              <td>شماره مالیاتی: <b className="mono">{faNumOpt(taxNo)}</b></td>
            </tr>
            <tr>
              <td colSpan={3}>
                {isSell ? 'مشخصات خریدار' : 'مشخصات فروشنده'}: <b>{partner?.title}</b>
                {partner?.nationalId && <> — شناسه ملی: {faNumOpt(partner.nationalId)}</>}
                {partner?.phone && <> — تلفن: {faNumOpt(partner.phone)}</>}
              </td>
            </tr>
          </tbody>
        </table>

        {/* ردیف‌های کالا */}
        <table className="print-table">
          <thead>
            <tr>
              <th>#</th><th>شرح کالا/خدمت</th><th>مقدار</th><th>مبلغ واحد (ریال)</th>
              <th>تخفیف</th><th>مالیات٪</th><th>جمع (ریال)</th>
            </tr>
          </thead>
          <tbody>
            {inv.rows.map((r, i) => {
              const c = rowCalc(r);
              const it = itemsById.get(r.itemId);
              return (
                <tr key={r.id}>
                  <td>{faNum(i + 1)}</td>
                  <td>{it?.title || '—'}</td>
                  <td>{faNum(r.qty)} {it?.unit}</td>
                  <td>{faNum(r.price)}</td>
                  <td>{faNum(r.discount)}</td>
                  <td>{r.vatable ? faNumOpt(r.vatRate) : 'معاف'}</td>
                  <td>{faNum(c.total)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td colSpan={4}>جمع کل</td><td colSpan={3}>{faNum(totals.gross)}</td></tr>
            <tr><td colSpan={4}>تخفیف</td><td colSpan={3}>{faNum(totals.discount)}</td></tr>
            <tr><td colSpan={4}>مالیات و عوارض ارزش افزوده</td><td colSpan={3}>{faNum(totals.vat)}</td></tr>
            <tr className="strong"><td colSpan={4}>مبلغ کل قابل پرداخت</td><td colSpan={3}>{faNum(totals.total)} ریال</td></tr>
          </tfoot>
        </table>

        {/* مبلغ به حروف */}
        <div className="print-words">
          مبلغ به حروف: <b>{amountToWords(totals.total, settings.currency || 'ریال')}</b>
        </div>
        {inv.desc && <div className="print-desc">شرح: {inv.desc}</div>}

        {/* امضاها */}
        <div className="print-signs">
          <div className="ps-cell">
            <div className="ps-head">مهر و امضای {isSell ? 'فروشنده' : 'خریدار'}</div>
            <div className="ps-space" />
            <div className="ps-name">{data.company.title}</div>
          </div>
          {verifiers.map((v, i) => (
            <div className="ps-cell" key={v.id}>
              <div className="ps-head">{v.position}</div>
              <div className="ps-space" />
              <div className="ps-name">{v.name}</div>
            </div>
          ))}
          <div className="ps-cell">
            <div className="ps-head">تاریخ و امضای صادرکننده</div>
            <div className="ps-space" />
            <div className="ps-name">{fullName}</div>
          </div>
        </div>
        <div className="print-foot">
          این صورتحساب طبق ماده ۱۶۹ قانون مالیات‌های مستقیم و نظام صورتحساب الکترونیکی صادر شده است.
        </div>
      </div>
    </div>
  );
}
