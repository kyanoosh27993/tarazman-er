'use client';

/* خروجی رسمی صورتحساب — موج ۵ پلن ۰۲ (بند ۹)
 * بازطراحی کامل مطابق ساختار «صورتحساب فروش کالا و خدمات» مورد قبول سازمان امور مالیاتی:
 *   سربرگ رسمی (عنوان قانونی + شناسه یکتای حافظه مالیاتی + شماره مالیاتی ماده ۹۶)
 *   مشخصات کامل فروشنده و خریدار (نوع شخص، شناسه ملی، کد اقتصادی، نشانی، کدپستی، تلفن)
 *   جدول ردیف‌ها: ردیف / شرح کالا-خدمت / شناسه مالیاتی کالا / مقدار / واحد / مبلغ واحد /
 *     مبلغ ردیف / تخفیف / مبلغ پس از تخفیف / نرخ مالیات / مبلغ مالیات و عوارض / جمع کل ردیف
 *   جمع‌های قانونی + مبلغ به حروف + امضاها
 * حالت پیش‌فاکتور: عنوان «پیش فاکتور فروش کالا و خدمات» (بند ۹)
 * چاپ با window.print و استایل @media print در globals.css
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useStore, currentPerms } from '@/lib/store';
import { Invoice, invoiceTotals, rowCalc, invoiceTaxNo, verifiersOf } from '@/lib/rules';
import { amountToWords } from '@/lib/words';
import { faNum, faNumOpt, amountForCurrency } from '@/lib/format';
import { parseJ, longDate } from '@/lib/jalali';
import { MetalButton } from '@/components/ui';

export default function PrintInvoice({ invoiceId, onClose, preFactor = false }: {
  invoiceId: string; onClose: () => void; preFactor?: boolean;
}) {
  const { data, settings, showToast } = useStore();
  const inv = data.invoices.find(i => i.id === invoiceId);
  const { fullName } = currentPerms({ settings, data });

  const itemsById = useMemo(() => new Map(data.items.map(i => [i.id, i])), [data.items]);
  const partner = data.partners.find(p => p.id === inv?.partnerId);
  const verifiers = useMemo(() => verifiersOf(data.verifiers, inv?.kind === 'sell' ? 'invoiceSell' : 'invoiceBuy'), [data.verifiers, inv?.kind]);
  const totals = inv ? invoiceTotals(inv) : null;
  const taxNo = inv ? invoiceTaxNo(data.company, inv) : '';
  const comp = data.company;

  /* موج ۳ (DEC-17 — رفع T-R19-3): چرخش A4 برای جدول‌های عریض — صورتحساب رسمی ۱۲ ستونه
     در حالت افقی کامل جا می‌شود؛ @page در Chromium/Electron با تزریق استایل پویا عوض می‌شود.
     (هوک‌ها پیش از بازگشت شرطی — قواعد React) */
  const [landscape, setLandscape] = useState(true);
  useEffect(() => {
    let el = document.getElementById('print-page-style') as HTMLStyleElement | null;
    if (!el) { el = document.createElement('style'); el.id = 'print-page-style'; document.head.appendChild(el); }
    el.textContent = `@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 8mm; }`;
    return () => { el!.textContent = ''; };
  }, [landscape]);

  /* موج ۳ (DEC-17 — رفع T-R48-1): واحد پول چاپ = تنظیمات کاربر (ریال/تومان) — نه همیشه ریال */
  const cur = settings.currency || 'ریال';
  const money = (r: number) => `${faNum(amountForCurrency(r, cur))} ${cur}`;

  if (!inv || !totals) {
    return <div className="muted">فاکتور یافت نشد</div>;
  }

  const print = () => {
    showToast('پنجره چاپ باز شد — مقصد: Save as PDF یا چاپگر');
    setTimeout(() => window.print(), 150);
  };

  const isSell = inv.kind === 'sell';
  /* عنوان قانونی دقیق (بند ۹): صورتحساب / پیش فاکتور فروش کالا و خدمات */
  const docTitle = preFactor
    ? `پیش فاکتور ${isSell ? 'فروش' : 'خرید'} کالا و خدمات`
    : `صورتحساب ${isSell ? 'فروش' : 'خرید'} کالا و خدمات`;

  /* فروشنده/خریدار — در فاکتور فروش، فروشنده = شرکت و خریدار = طرف حساب؛ در خرید برعکس */
  const seller = isSell ? { ...comp } : {
    title: partner?.title || '', nationalId: partner?.nationalId || '', economicCode: partner?.economicCode || '',
    address: partner?.address || '', phone: partner?.phone || '', postalCode: partner?.postalCode || '',
    personType: partner?.personType,
  };
  const buyer = isSell ? {
    title: partner?.title || '', nationalId: partner?.nationalId || '', economicCode: partner?.economicCode || '',
    address: partner?.address || '', phone: partner?.phone || '', postalCode: partner?.postalCode || '',
    personType: partner?.personType,
  } : { ...comp, personType: 'legal' as const };

  const infoRow = (label: string, value: string, mono = false) => (
    <tr><td className="pi-label">{label}:</td><td className={mono ? 'mono' : ''}>{value || '—'}</td></tr>
  );

  return (
    <div>
      <div className="toolbar no-print" style={{ marginBottom: 10 }}>
        <MetalButton icon="print" variant="gold" onClick={print}>چاپ / ذخیره PDF</MetalButton>
        <MetalButton icon="maximize" variant={landscape ? 'green' : 'dark'} onClick={() => setLandscape(l => !l)}>
          {landscape ? 'A4 افقی (جدول عریض)' : 'A4 عمودی'}
        </MetalButton>
        <span className="muted">شماره مالیاتی (پیش‌نویس ماده ۹۶): <b className="mono">{faNumOpt(taxNo)}</b></span>
        <div className="spacer" />
        <MetalButton icon="x" variant="dark" onClick={onClose}>بستن</MetalButton>
      </div>

      <div id="print-area" className="print-doc" dir="rtl">
        {/* ===== سربرگ رسمی ===== */}
        <div className="print-head">
          {/* ممیزی v7.5.0 فاز ۳ (GAP-02) — لوگوی رسمی در سربرگ (data-URL — CSP img-src data:) */}
          {comp.logo && <img src={comp.logo} alt="لوگو" style={{ maxHeight: 64, maxWidth: 180, objectFit: 'contain', verticalAlign: 'middle', marginBottom: 6 }} />}
          <div className="ph-title">{comp.title || 'شرکت —'}</div>
          <div className="ph-doc-line" style={{ fontSize: 16 }}><b>{docTitle}</b></div>
          <div className="ph-sub">صورتحساب صادره بر اساس ماده ۱۶۹ قانون مالیات‌های مستقیم و نظام صورتحساب الکترونیکی</div>
        </div>

        {/* ===== مشخصات سند ===== */}
        <table className="print-meta">
          <tbody>
            <tr>
              <td>شماره {preFactor ? 'پیش‌فاکتور' : 'صورتحساب'}: <b>{faNum(inv.no)}</b></td>
              <td>تاریخ صدور: <b>{longDate(parseJ(inv.date)!)}</b></td>
              <td>شماره مالیاتی: <b className="mono">{faNumOpt(taxNo)}</b></td>
            </tr>
          </tbody>
        </table>

        {/* ===== مشخصات طرفین (بند ۹) ===== */}
        <table className="pi-parties">
          <tbody>
            <tr>
              <th style={{ width: '50%' }}>مشخصات فروشنده</th>
              <th>مشخصات خریدار</th>
            </tr>
            <tr>
              <td>
                <table className="pi-info">
                  <tbody>
                    {infoRow('نام فروشنده', seller.title)}
                    {infoRow('نوع شخص', (seller as any).personType === 'legal' ? 'حقوقی' : 'حقیقی')}
                    {infoRow('شناسه ملی / کد ملی', seller.nationalId, true)}
                    {infoRow('کد اقتصادی', seller.economicCode, true)}
                    {infoRow('نشانی', seller.address)}
                    {infoRow('کدپستی', seller.postalCode, true)}
                    {infoRow('تلفن', seller.phone, true)}
                    {comp.taxMemoryId && infoRow('شناسه یکتای حافظه مالیاتی', comp.taxMemoryId, true)}
                  </tbody>
                </table>
              </td>
              <td>
                <table className="pi-info">
                  <tbody>
                    {infoRow('نام خریدار', buyer.title)}
                    {infoRow('نوع شخص', (buyer as any).personType === 'legal' ? 'حقوقی' : 'حقیقی')}
                    {infoRow('شناسه ملی / کد ملی', buyer.nationalId, true)}
                    {infoRow('کد اقتصادی', buyer.economicCode, true)}
                    {infoRow('نشانی', buyer.address)}
                    {infoRow('کدپستی', buyer.postalCode, true)}
                    {infoRow('تلفن', buyer.phone, true)}
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>

        {/* ===== ردیف‌های کالا و خدمات — ساختار صورتحساب رسمی ===== */}
        <table className="print-table pi-table">
          <thead>
            <tr>
              <th>#</th>
              <th>شرح کالا / خدمت</th>
              <th>شناسه مالیاتی کالا</th>
              <th>مقدار</th>
              <th>واحد</th>
              <th>مبلغ واحد ({cur})</th>
              <th>مبلغ ردیف ({cur})</th>
              <th>تخفیف ({cur})</th>
              <th>مبلغ پس از تخفیف</th>
              <th>نرخ مالیات ٪</th>
              <th>مالیات و عوارض</th>
              <th>جمع کل ردیف</th>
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
                  <td className="mono">{it?.itemTaxId ? faNumOpt(it.itemTaxId) : '—'}</td>
                  <td>{faNum(r.qty)}</td>
                  <td>{it?.unit}</td>
                  <td>{faNum(r.price)}</td>
                  <td>{faNum(r.qty * r.price)}</td>
                  <td>{faNum(r.discount)}</td>
                  <td>{faNum(c.net)}</td>
                  <td>{r.vatable ? faNumOpt(r.vatRate) : 'معاف'}</td>
                  <td>{faNum(c.vat)}</td>
                  <td>{faNum(c.total)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td colSpan={6}>جمع کل (قبل از تخفیف)</td><td colSpan={6}>{money(totals.gross)}</td></tr>
            <tr><td colSpan={6}>جمع تخفیفات</td><td colSpan={6}>{money(totals.discount)}</td></tr>
            <tr><td colSpan={6}>جمع مبلغ پس از تخفیف</td><td colSpan={6}>{money(totals.net)}</td></tr>
            <tr><td colSpan={6}>جمع مالیات و عوارض ارزش افزوده</td><td colSpan={6}>{money(totals.vat)}</td></tr>
            <tr className="strong"><td colSpan={6}>مبلغ کل قابل پرداخت</td><td colSpan={6}>{money(totals.total)}</td></tr>
          </tfoot>
        </table>

        {/* مبلغ به حروف */}
        <div className="print-words">
          مبلغ به حروف: <b>{amountToWords(amountForCurrency(totals.total, cur), cur)}</b>
          {cur === 'تومان' && <span className="muted" style={{ marginRight: 8 }}>(معادل {faNum(totals.total)} ریال)</span>}
        </div>
        {inv.desc && <div className="print-desc">توضیحات: {inv.desc}</div>}

        {/* امضاها */}
        <div className="print-signs">
          <div className="ps-cell">
            <div className="ps-head">مهر و امضای فروشنده</div>
            <div className="ps-space" />
            <div className="ps-name">{isSell ? comp.title : partner?.title}</div>
          </div>
          <div className="ps-cell">
            <div className="ps-head">امضای خریدار</div>
            <div className="ps-space" />
            <div className="ps-name">{isSell ? partner?.title : comp.title}</div>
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
          این صورتحساب مطابق ماده ۱۶۹ قانون مالیات‌های مستقیم و ساختار صورتحساب الکترونیکی سامانه مودیان طراحی شده است.
        </div>
      </div>
    </div>
  );
}
