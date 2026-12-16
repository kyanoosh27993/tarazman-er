'use client';

import React, { useMemo, useState } from 'react';
import { useStore, SmsMsg } from '@/lib/store';
import { uid, SMS_PROVIDER_LABEL, smsRealSend } from '@/lib/rules';
import { faNum, faNumOpt } from '@/lib/format';
import { todayStr } from '@/lib/jalali';
import { MetalButton, Panel, Field, Badge, Select, TextInput } from '@/components/ui';

const CREDIT_TOTAL = 500;

export default function Sms() {
  const { data, setData, showToast } = useStore();

  const targets = data.partners.filter(p => /^09\d{9}$/.test(p.phone));
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [text, setText] = useState('آقای/خانم {نام} عزیز، لیست حساب شما آماده است. ترازمان_ERP');

  const selectedCount = Object.values(sel).filter(Boolean).length;
  const credit = Math.max(0, CREDIT_TOTAL - data.smsLog.length);
  const charCount = text.length;
  const smsCount = Math.max(1, Math.ceil(charCount / 70)); // هر ۷۰ کاراکتر = ۱ پیامک

  const [busy, setBusy] = useState(false);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfg, setCfg] = useState(data.smsCfg);

  /** ارسال — با وب‌سرویس واقعی (کاوه‌نگار/ملی‌پیامک) یا شبیه‌ساز داخلی */
  const send = async () => {
    if (!selectedCount) { showToast('حداقل یک مخاطب انتخاب کنید', 'bad'); return; }
    if (!text.trim()) { showToast('متن پیام خالی است', 'bad'); return; }
    if (cfg.provider !== 'sim' && !cfg.apiKey) { showToast('کلید وب‌سرویس تنظیم نشده — از پنل اتصال تنظیم کنید', 'bad'); return; }
    setBusy(true);
    const msgs: SmsMsg[] = [];
    for (const p of targets) {
      if (!sel[p.id]) continue;
      const body = text.replace(/\{نام\}/g, p.title);
      if (cfg.provider === 'sim') {
        msgs.push({ id: uid(), date: todayStr(), phone: p.phone, text: body, ok: true });
      } else {
        const res = await smsRealSend(cfg, p.phone, body);
        msgs.push({ id: uid(), date: todayStr(), phone: p.phone, text: body, ok: res.ok });
        if (!res.ok) showToast(`خطای ارسال به ${p.phone}: ${res.detail}`, 'bad');
      }
    }
    setData({ smsLog: [...data.smsLog, ...msgs], smsCfg: cfg });
    setBusy(false);
    showToast(`${faNum(msgs.filter(m => m.ok).length)} پیامک از ${faNum(msgs.length)} ارسال شد`);
    setSel({});
  };

  const log = data.smsLog.slice().reverse().slice(0, 50);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="toolbar">
        <Badge kind={credit > 50 ? 'ok' : 'warn'}>اعتبار: {faNum(credit)} پیامک از {faNum(CREDIT_TOTAL)}</Badge>
        <MetalButton size="sm" icon="plug" onClick={() => setCfgOpen(o => !o)}>{cfgOpen ? 'بستن اتصال' : 'اتصال وب‌سرویس'}</MetalButton>
        <Badge kind={data.smsCfg.provider === 'sim' ? 'info' : 'ok'}>{SMS_PROVIDER_LABEL[data.smsCfg.provider]}</Badge>
        <span className="muted">در حالت وب‌سرویس واقعی، ارسال مستقیم از مرورگر ممکن است به CORS بخورد — کلید خط خدماتی را از پنل تنظیم کنید</span>
      </div>

      {cfgOpen && (
        <Panel icon="plug" title="اتصال وب‌سرویس پیامک">
          <div className="form-row">
            <Field label="سرویس‌دهنده">
              <Select value={cfg.provider} onChange={v => setCfg({ ...cfg, provider: v as any })}
                options={Object.entries(SMS_PROVIDER_LABEL).map(([value, label]) => ({ value, label }))} />
            </Field>
            <Field label={cfg.provider === 'melipayamak' ? 'نام کاربری:رمز عبور' : 'کلید API'}>
              <TextInput value={cfg.apiKey} onChange={e => setCfg({ ...cfg, apiKey: e.target.value })} />
            </Field>
            <Field label="خط ارسال (اختیاری)">
              <TextInput value={cfg.sender} onChange={e => setCfg({ ...cfg, sender: e.target.value })} />
            </Field>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <MetalButton icon="save" variant="gold" onClick={() => { setData({ smsCfg: cfg }); showToast('تنظیمات وب‌سرویس ذخیره شد'); }}>ذخیره اتصال</MetalButton>
            </div>
          </div>
        </Panel>
      )}

      <Panel icon="sms" title="ارسال گروهی پیامک">
        <div className="form-row">
          <div style={{ gridColumn: 'span 3' }}>
            <Field label="متن پیام (از {نام} برای جایگذاری نام مخاطب استفاده کنید)">
              <textarea className="input" rows={3} value={text} onChange={e => setText(e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="muted" style={{ fontSize: 11 }}>طول: {faNum(charCount)} کاراکتر — {faNum(smsCount)} نرخ پیامک برای هر مخاطب</div>

        <table className="table" style={{ marginTop: 12 }}>
          <thead>
            <tr><th style={{ width: 44 }} /> <th>کد</th><th>نام</th><th>شماره همراه</th><th>انتخاب</th></tr>
          </thead>
          <tbody>
            {targets.map(p => (
              <tr key={p.id} className="row-hover">
                <td>
                  <input type="checkbox" checked={!!sel[p.id]} onChange={e => setSel(s => ({ ...s, [p.id]: e.target.checked }))} />
                </td>
                <td className="mono">{p.code}</td>
                <td><b>{p.title}</b></td>
                <td className="mono">{faNumOpt(p.phone)}</td>
                <td><Badge kind={sel[p.id] ? 'ok' : 'dim'}>{sel[p.id] ? 'انتخاب‌شده' : '—'}</Badge></td>
              </tr>
            ))}
            {!targets.length && <tr><td colSpan={5} className="muted">هیچ طرف‌حسابی با شماره همراه معتبر (۰۹xxxxxxxxx) وجود ندارد</td></tr>}
          </tbody>
        </table>

        <div className="toolbar" style={{ marginTop: 12 }}>
          <MetalButton icon="send" variant="gold" onClick={send} disabled={busy}>{busy ? 'در حال ارسال...' : `ارسال به ${faNum(selectedCount)} مخاطب`}</MetalButton>
          <MetalButton icon="check" variant="dark" onClick={() => setSel(Object.fromEntries(targets.map(p => [p.id, true])))}>انتخاب همه</MetalButton>
          <MetalButton icon="x" variant="dark" onClick={() => setSel({})}>لغو انتخاب</MetalButton>
        </div>
      </Panel>

      <Panel icon="journal" title="لاگ ارسال (آخرین ۵۰)">
        <table className="table">
          <thead>
            <tr><th>تاریخ</th><th>شماره</th><th>متن</th><th>وضعیت</th></tr>
          </thead>
          <tbody>
            {log.map(m => (
              <tr key={m.id}>
                <td className="mono">{m.date}</td>
                <td className="mono">{faNumOpt(m.phone)}</td>
                <td style={{ fontSize: 11 }}>{m.text}</td>
                <td><Badge kind={m.ok ? 'ok' : 'bad'}>{m.ok ? 'ارسال شد' : 'خطا'}</Badge></td>
              </tr>
            ))}
            {!log.length && <tr><td colSpan={4} className="muted">پیامکی ارسال نشده است</td></tr>}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
