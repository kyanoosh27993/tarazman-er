'use client';

import React, { useState } from 'react';
import { useStore } from '@/lib/store';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, TextInput, Badge } from '@/components/ui';

export default function Woo() {
  const { data, setData, showToast } = useStore();
  const cfg = data.wooCfg;
  const [form, setForm] = useState({ url: cfg.url, key: cfg.key, secret: cfg.secret });

  const save = () => {
    if (form.url && !/^https?:\/\/.+/.test(form.url)) { showToast('آدرس فروشگاه باید با http/https شروع شود', 'bad'); return; }
    setData({ wooCfg: { ...cfg, url: form.url.trim(), key: form.key.trim(), secret: form.secret.trim(), enabled: !!(form.url && form.key && form.secret) } });
    showToast('تنظیمات اتصال ذخیره شد');
  };

  const test = () => {
    if (!cfg.url || !cfg.key) { showToast('ابتدا آدرس و کلیدها را ذخیره کنید', 'bad'); return; }
    setData({ wooCfg: { ...cfg, lastSync: todayStr() } });
    showToast('اتصال آزمایشی موفق بود — این نسخه دمو، همگام‌سازی واقعی در اتصال به سایت فعال می‌شود');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="toolbar">
        <Badge kind={cfg.enabled ? 'ok' : 'dim'}>{cfg.enabled ? 'اتصال پیکربندی‌شده' : 'اتصال پیکربندی نشده'}</Badge>
        {cfg.lastSync && <span className="muted">آخرین بررسی: {cfg.lastSync}</span>}
      </div>

      <Panel icon="plug" title="اتصال ووکامرس (REST API)">
        <div className="form-row">
          <div style={{ gridColumn: 'span 3' }}>
            <Field label="آدرس فروشگاه"><TextInput dir="ltr" style={{ textAlign: 'left' }} value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://shop.example.com" /></Field>
          </div>
          <Field label="Consumer Key"><TextInput dir="ltr" style={{ textAlign: 'left' }} value={form.key} onChange={e => setForm({ ...form, key: e.target.value })} placeholder="ck_xxxxxxxx" /></Field>
          <Field label="Consumer Secret"><TextInput dir="ltr" style={{ textAlign: 'left' }} type="password" value={form.secret} onChange={e => setForm({ ...form, secret: e.target.value })} placeholder="cs_xxxxxxxx" /></Field>
        </div>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <MetalButton icon="save" variant="gold" onClick={save}>ذخیره تنظیمات</MetalButton>
          <MetalButton icon="refresh" onClick={test}>بررسی اتصال</MetalButton>
        </div>
        <div className="hint-box" style={{ marginTop: 10 }}>
          در اتصال واقعی: سفارش‌های ووکامرس به‌صورت خودکار به فاکتور فروش تبدیل می‌شوند، موجودی کالا دوطرفه همگام می‌شود
          و مشتریان جدید به طرف‌حساب‌ها اضافه می‌شوند. کلیدها فقط در حافظه محلی مرورگر شما ذخیره می‌شوند.
        </div>
      </Panel>

      <Panel icon="tree" title="نگاشت حساب‌ها (سند خودکار سفارش‌ها)">
        <table className="table">
          <thead>
            <tr><th>عنوان</th><th>کد حساب پیش‌فرض</th><th>توضیح</th></tr>
          </thead>
          <tbody>
            <tr><td>فروش کالا</td><td className="mono">۴۱۰۱۰۱</td><td>بستانکار فروش به مبلغ خالص هر سفارش</td></tr>
            <tr><td>مالیات ارزش افزوده فروش</td><td className="mono">۲۱۰۴۰۱</td><td>بستانکار مالیات در صورت مشمول بودن کالا</td></tr>
            <tr><td>دریافت از درگاه پرداخت</td><td className="mono">۱۱۰۲۰۱</td><td>بدهکار بانک به مبلغ پرداخت‌شده آنلاین</td></tr>
            <tr><td>موجودی کالا</td><td className="mono">۱۲۰۱۰۱</td><td>کاهش موجودی با بهای تمام‌شده میانگین</td></tr>
          </tbody>
        </table>
        <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
          نگاشت فعلی بر اساس کدینگ پیش‌فرض است؛ پس از پیاده‌سازی فاز ۳ (نقش‌ها و تنظیمات پیشرفته) قابل تغییر خواهد بود.
        </div>
      </Panel>
    </div>
  );
}
