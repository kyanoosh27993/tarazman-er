'use client';

/* هوشمندسازی پایه — موج ۸ (DEC-28 — رفع T-R44-1 و T-R42-3/T-R44-3)
 * طبق رأی اصلاح‌شده شورا: «موج ۸ فقط داده پایه و هشدار ساده» — همه پنل‌ها فقط خواندنی
 *   تب ۱: ناهنجاری قیمت خرید (MAD — robust-z > 3.5)
 *   تب ۲: پیشنهاد خرید قانون‌مند (پوشش ۶۰ روز − موجودی؛ سقف نگهداری ۹۰ روز؛ هشدار نقدینگی)
 *   تب ۳: طرف‌حساب‌های احتمالاً تکراری (عنوان نرمال‌شده / کد ملی یکسان) */

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { buyPriceAnomalies, purchaseSuggestion, fuzzyPartnerDuplicates, PriceAnomaly, PurchaseSuggestion, PartnerCluster } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { todayStr, todayJ, fmtJ, monthLength } from '@/lib/jalali';
import { MetalButton, Panel, Badge, Field } from '@/components/ui';
import DataList, { DataCol } from '@/components/DataList';

type Tab = 'anomaly' | 'suggest' | 'dup';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'anomaly', label: 'ناهنجاری قیمت خرید', icon: 'warn' },
  { id: 'suggest', label: 'پیشنهاد خرید', icon: 'cart' },
  { id: 'dup', label: 'طرف‌حساب مشابه', icon: 'users' },
];

export default function Smart() {
  const { data, showToast } = useStore();
  const [tab, setTab] = useState<Tab>('anomaly');
  const t = todayJ();
  const yearStart = fmtJ(t.jy, 1, 1);

  const anomalies = useMemo(() => buyPriceAnomalies(data, yearStart, todayStr()), [data.invoices, data.items]);
  const anomalyCols = [
    { key: 'invoiceNo', label: 'فاکتور', kind: 'num', width: 80 },
    { key: 'date', label: 'تاریخ', kind: 'date', width: 110 },
    { key: 'code', label: 'کد کالا', width: 100 },
    { key: 'title', label: 'کالا' },
    { key: 'price', label: 'قیمت ردیف', kind: 'money', width: 150 },
    { key: 'medianPrice', label: 'میانه تاریخی', kind: 'money', width: 150 },
    { key: 'robustZ', label: 'امتیاز z مقاوم', width: 120, val: (a: PriceAnomaly) => Math.abs(a.robustZ), render: (a: PriceAnomaly) => (
      <Badge kind={a.robustZ > 0 ? 'bad' : 'warn'}>{faNum(a.robustZ)}</Badge>
    ) },
  ] as DataCol<PriceAnomaly>[];

  const suggestions = useMemo(() =>
    data.items.filter(i => (i as any).active !== false)
      .map(i => purchaseSuggestion(data, i.id))
      .filter((x): x is PurchaseSuggestion => !!x && x.suggestedQty > 0),
    [data.items, data.invoices, data.wareMoves]);
  const suggestCols = [
    { key: 'code', label: 'کد', width: 100 },
    { key: 'title', label: 'کالا' },
    { key: 'avgDaily', label: 'مصرف روزانه', kind: 'num', width: 110 },
    { key: 'stock', label: 'موجودی دفتری', kind: 'num', width: 120 },
    { key: 'reorderPoint', label: 'نقطه سفارش', kind: 'num', width: 110 },
    { key: 'suggestedQty', label: 'پیشنهاد خرید', kind: 'num', width: 120 },
    { key: 'estimatedCost', label: 'هزینه تخمینی (ریال)', kind: 'money', total: true, width: 170 },
    { key: 'liquidityOk', label: 'نقدینگی', width: 130, val: (s: PurchaseSuggestion) => (s.liquidityOk === null ? 'نامشخص' : s.liquidityOk ? 'کافی' : 'هشدار'), render: (s: PurchaseSuggestion) => (
      s.liquidityOk === null ? <Badge kind="dim">نامشخص</Badge> : s.liquidityOk ? <Badge kind="ok">کافی</Badge> : <Badge kind="bad">کمتر از هزینه</Badge>
    ) },
    { key: 'cappedForHolding', label: 'سقف نگهداری', width: 130, val: (s: PurchaseSuggestion) => s.cappedForHolding, render: (s: PurchaseSuggestion) => (
      s.cappedForHolding ? <Badge kind="warn">محدود به ۹۰ روز</Badge> : <Badge kind="dim">—</Badge>
    ) },
  ] as DataCol<PurchaseSuggestion>[];

  const clusters = useMemo(() => fuzzyPartnerDuplicates(data.partners), [data.partners]);
  const partnerById = useMemo(() => new Map(data.partners.map(p => [p.id, p])), [data.partners]);
  const dupCols = [
    { key: 'key', label: 'نشانه یکسان', width: 220, val: (c: PartnerCluster) => c.key, render: (c: PartnerCluster) => (
      c.sameNationalId ? <Badge kind="bad">کد ملی یکسان</Badge> : <Badge kind="warn">عنوان یکسان</Badge>
    ) },
    { key: 'titles', label: 'عناوین مشابه', val: (c: PartnerCluster) => c.titles.join(' ↔ ') },
    { key: 'count', label: 'تعداد', kind: 'num', width: 90, val: (c: PartnerCluster) => c.partnerIds.length },
  ] as DataCol<PartnerCluster>[];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabbar">
        {TABS.map(x => <button key={x.id} className={`tab${tab === x.id ? ' active' : ''}`} onClick={() => setTab(x.id)}>{x.label}</button>)}
      </div>

      {tab === 'anomaly' && (
        <Panel icon="warn" title="ناهنجاری قیمت خرید — MAD (رفع بحرانی T-R44-1)">
          <div className="hint-box">
            برای هر ردیف خرید امسال، قیمت با «میانه» تاریخی همان کالا مقایسه و امتیاز z مقاوم = ۰٫۶۷۴۵×(x−میانه)/MAD
            محاسبه می‌شود؛ امتیاز بیش از ۳٫۵ (مثبت=گران، منفی=ارزان مشکوک) هشدار می‌دهد.
            با کمتر از ۴ داده تاریخی قضاوت نمی‌کنیم — تصمیم نهایی با کاربر است (هشدار ساده طبق رأی شورا).
          </div>
          <DataList rows={anomalies} columns={anomalyCols} rowKey={(a, i?) => a.invoiceId + a.itemId + (i ?? '')}
            ranges={[{ key: 'date', label: 'بازه تاریخ', kind: 'date', get: a => a.date }]}
            emptyText="ناهنجاری یافت نشد — یا داده تاریخی کافی نیست" storageKey="smart-anomaly" />
        </Panel>
      )}

      {tab === 'suggest' && (
        <Panel icon="cart" title="پیشنهاد خرید قانون‌مند (رفع T-R42-3) — پوشش هدف ۶۰ روز، سقف نگهداری ۹۰ روز">
          <div className="hint-box">
            پیشنهاد = مصرف میانگین روزانه ۳ ماه × ۶۰ روز − موجودی دفتری؛ محدود به سقف ۹۰ روز (هزینه نگهداری).
            «نقدینگی» هشداری است: هزینه تخمینی در برابر مانده صندوق+بانک. درخواست خرید نهایی از ماژول «خرید و تدارکات».
          </div>
          <DataList rows={suggestions} columns={suggestCols} rowKey={s => s.itemId}
            emptyText="کالایی نیاز به خرید فوری ندارد" storageKey="smart-suggest" />
        </Panel>
      )}

      {tab === 'dup' && (
        <Panel icon="users" title="طرف‌حساب‌های احتمالاً تکراری (رفع T-R44-3)">
          <div className="hint-box">
            تطبیق فازی: عنوان پس از حذف فاصله/علائم و یونیفای عرب→فارسی یکسان، یا کد ملی یکسان.
            ادغام دستی از ماژول طرف‌حساب‌ها انجام شود — این پنجره فقط هشدار می‌دهد.
          </div>
          <DataList rows={clusters} columns={dupCols} rowKey={c => c.key} emptyText="خوشه تکراری یافت نشد" storageKey="smart-dup" />
        </Panel>
      )}
    </div>
  );
}
