'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStore, currentPerms } from '@/lib/store';
import { RATES_1405, SALARY_EXEMPT_MONTHLY } from '@/lib/rules';
import { useStore as useStoreFull } from '@/lib/store';
import { buildBackupPayload } from '@/lib/dataStamp';
import { faNum } from '@/lib/format';
import { MetalButton, Panel, Field, TextInput, NumberInput, Select } from '@/components/ui';
import Icon from '@/components/Icon';

const BGS = [
  { id: 'dark', src: '/bg/dark.png', label: 'شبانه بنفش' },
  { id: 'light', src: '/bg/light.png', label: 'روشن مینیمال' },
  { id: 'emerald', src: '/bg/emerald.png', label: 'زمرد فلزی' },
];
const THEMES = [
  { id: 'dark', css: 'linear-gradient(180deg,#0b1226,#1b2b52)', label: 'شبانه' },
  { id: 'light', css: 'linear-gradient(180deg,#e8eefc,#c6d5f2)', label: 'روشن' },
  { id: 'emerald', css: 'linear-gradient(180deg,#032018,#0a4a37)', label: 'زمرد' },
  { id: 'violet', css: 'linear-gradient(180deg,#1b0f2e,#4a1d7a)', label: 'بنفش شاهانه' },
  { id: 'sunset', css: 'linear-gradient(180deg,#2d1206,#8a3b12)', label: 'غروب مسی' },
];
const ACCENTS = [
  { value: '', label: 'پیش‌فرض (فیروزه‌ای)' },
  { value: '#f59e0b', label: 'طلایی' },
  { value: '#38bdf8', label: 'آبی روشن' },
  { value: '#34d399', label: 'زمردی' },
  { value: '#f472b6', label: 'صورتی' },
];

/* ممیزی v7.1.0 (A-07) — کمکی‌های بازیابی: پشتیبان ایمنی با نام تمیز و await کمکی */
function jsonOfSafety(json: string) { return json; }
async function awaitBridge<T = any>(p: PromiseLike<T>): Promise<T | null> { try { return await p; } catch { return null; } }

export default function Settings() {
  const { settings, setSetting, data, setData, resetData, showToast, audit } = useStore();
  const me = currentPerms({ settings, data });
  const fileRef = useRef<HTMLInputElement>(null);
  const impRef = useRef<HTMLInputElement>(null);
  const [vat, setVat] = useState(settings.vatRate);
  const [comp, setComp] = useState(data.company);

  const pickCustom = (f: File | undefined) => {
    if (!f) return;
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.onload = () => {
      const maxW = 1600;
      const scale = Math.min(1, maxW / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      setSetting({ customBg: dataUrl, bgId: 'custom' });
      URL.revokeObjectURL(url);
      showToast('پس‌زمینه سفارشی ثبت شد');
    };
    img.src = url;
  };

  /* موج ۱ (DEC-09 — رفع T-R47-2/T-R14-02/T-R13-01): فایل پشتیبان دارای مهر نسخه/تاریخ/شمارنده + checksum
     SHA-256 + بدون رازها (کلیدهای ووکامرس/پیامک هرگز وارد فایل نمی‌شوند)
     موج ۲: payload از سازندهٔ مشترک buildBackupPayload (نسخه برنامه از APP_VERSION — هم‌نسخه با پشتیبان خودکار) */
  const exportJson = () => {
    const { json } = buildBackupPayload(settings, data as unknown as Record<string, any>);
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const jy = new Date().toISOString().slice(0, 10);
    a.download = `tarazman-er-backup-${jy}.json`;
    a.click();
    showToast('خروجی گرفته شد — بدون رازهای اتصال + با مهر نسخه');
  };

  /* موج ۱ (DEC-09 — رفع بحرانی T-R47-1/T-R14-01): بازیابی فقط پس از اعتبارسنجی ساختار +
     دیالوگ تأیید دومرحله‌ای با آمار کامل فایل + مهاجرت اجباری از fillMissing + پشتیبان ایمنی از داده فعلی
     ممیزی v7.1.0 (A-07): سقف حجم فایل ۲۵۶MB؛ پشتیبان ایمنی به‌جای localStorage از همان مسیر امن
     پشتیبان خودکار Electron (در مرورگر: localStorage با هشدار صریق شکست)؛ merge قبلی حذف شد —
     فقط داده فایل جایگزین می‌شود (سپس fillMissing مهاجرت را انجام می‌دهد)؛ شمارش همه حوزه‌ها در تأیید. */
  const importJson = (f: File | undefined) => {
    if (!f) return;
    const MAX_BYTES = 256 * 1024 * 1024;
    if (f.size > MAX_BYTES) { showToast('فایل پشتیبان بزرگ‌تر از سقف مجاز (۲۵۶MB) است', 'bad'); return; }
    const r = new FileReader();
    r.onerror = () => showToast('خواندن فایل ناموفق بود', 'bad');
    r.onload = async () => {
      try {
        const j = JSON.parse(String(r.result)) as { app?: string; appVersion?: string; schemaVersion?: number; exportedAt?: string; settings?: any; data?: any };
        if (!j || typeof j !== 'object' || !j.data || typeof j.data !== 'object' || Array.isArray(j.data)) throw new Error('فایل پشتیبان ساختار معتبر ندارد');
        if (j.app && j.app !== 'tarazman-er') throw new Error('این فایل پشتیبان ترازمان نیست');
        if (!j.data.accounts || !Array.isArray(j.data.accounts) || !j.data.accounts.length) throw new Error('حساب‌ها در فایل موجود نیستند');
        if (!Array.isArray(j.data.sanads)) throw new Error('اسناد معتبر نیستند');
        if (Array.isArray(j.data.settings) || typeof j.data.settings === 'function') throw new Error('تنظیمات فایل معتبر نیست');
        /* تأیید دومرحله‌ای با شمارش کامل همه حوزه‌ها (فرمان مرحله ۷ بند بازیابی) */
        const countOf = (x: unknown) => (Array.isArray(x) ? x.length : 0);
        const recCount = countOf(j.data.sanads);
        const stats = `اسناد: ${faNum(countOf(j.data.sanads))} — فاکتورها: ${faNum(countOf(j.data.invoices))} — حساب‌ها: ${faNum(countOf(j.data.accounts))} — کالاها: ${faNum(countOf(j.data.items))} — طرف‌حساب‌ها: ${faNum(countOf(j.data.partners))} — چک‌ها: ${faNum(countOf(j.data.checks))}`;
        const msg = `بازگردانی جایگزین همه داده‌های فعلی می‌شود.
نسخه فایل: ${j.appVersion || 'نامشخص'} — تاریخ: ${j.exportedAt?.slice(0, 10) || 'نامشخص'} — ${recCount} سند
${stats}
ادامه می‌دهید؟`;
        if (!window.confirm(msg)) { showToast('بازگردانی لغو شد — هیچ داده‌ای تغییر نکرد', 'info'); return; }
        if (!window.confirm(`تأیید دومرحله‌ای: این عمل بازگشت ندارد. پیش از جایگزینی، یک نسخه پشتیبان ایمن از داده فعلی در مسیر پشتیبان خودکار ذخیره می‌شود. مطمئنید؟`)) { showToast('بازگردانی لغو شد', 'info'); return; }
        /* پشتیبان ایمنی از داده فعلی پیش از جایگزینی — در Electron به مسیر امن پشتیبان خودکار
           (userData/auto-backups) نوشته می‌شود؛ در مرورگر فقط localStorage با هشدار صریق شکست. */
        const st = useStoreFull.getState();
        const { json: safetyJson } = buildBackupPayload(st.settings, st.data as unknown as Record<string, any>);
        const bridge = (globalThis as any).window?.tarazmanBackup;
        let safetyOk = false;
        if (bridge?.autoSave) {
          const res = await awaitBridge(bridge.autoSave(jsonOfSafety(safetyJson)));
          safetyOk = !!(res && (res as any).ok);
        } else {
          try { localStorage.setItem('tarazman-pre-restore', safetyJson); safetyOk = true; }
          catch { safetyOk = false; }
        }
        if (!safetyOk) { showToast('پشتیبان ایمنی از داده فعلی ممکن نشد — بازگردانی متوقف شد (هیچ داده‌ای تغییر نکرد)', 'bad'); return; }
        /* رازها از فایل قدیمی پاک می‌مانند — کلید اتصال پس از بازیابی باید مجدداً ثبت شود (حفاظت DEC-09) */
        const restored: typeof data = { ...j.data };
        if (restored.wooCfg) restored.wooCfg = { ...restored.wooCfg, key: '', secret: '' };
        if (restored.smsCfg) restored.smsCfg = { ...restored.smsCfg, apiKey: '' };
        if (j.settings && typeof j.settings === 'object' && !Array.isArray(j.settings)) {
          const { currentUserId: _dropped, ...safeSettings } = j.settings;
          setSetting(safeSettings);
        }
        /* جایگزینی کامل (نه merge) — fillMissingِ persist در اولین نوشتن مهاجرت را کامل می‌کند */
        setData(restored);
        audit('create', 'restore', f.name, `بازگردانی از فایل — ${recCount} سند، نسخه ${j.appVersion || 'نامشخص'}`);
        showToast('داده‌ها با اعتبارسنجی و مهاجرت بازگردانی شد — پشتیبان ایمنی پیش از جایگزینی ذخیره شد');
      } catch (e) { showToast(e instanceof Error ? e.message : 'فایل نامعتبر است', 'bad'); }
    };
    r.readAsText(f);
  };

  const canManageSettings = me.perms.includes('*.*') || me.perms.some(p => p.startsWith('update.settings') || p.startsWith('create.settings'));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon="users" title="کاربر فعال — نقش و پرمیشن‌ها">
        {/* ممیزی v7.1.0 (A-08): تغییر کاربر فعال بدون اثبات رمز ممنوع است —
            همان گارِ UsersRoles؛ اینجا فقط کاربر فعال قابل «قفل» است و تعویض هویت
            از ماژول کاربران و نقش‌ها با رمز انجام می‌شود */}
        <div className="toolbar">
          <div style={{ flex: 1, minWidth: 240 }}>
            <Select
              value={settings.currentUserId}
              onChange={v => { if (v !== settings.currentUserId) { showToast('برای تغییر کاربر فعال، از ماژول «کاربران و نقش‌ها» با رمز ورود دهید', 'info'); return; } }}
              options={data.users.map(u => ({ value: u.id, label: `${u.fullName} (${u.username})` }))} />
          </div>
          <BadgeLike>
            نقش: <b>{data.roles.find(r => r.id === data.users.find(u => u.id === settings.currentUserId)?.roleId)?.title || '—'}</b>
          </BadgeLike>
        </div>
        <div className="hint-box">
          پرمیشن‌ها طبق مدل مرجع (docs/15 §9): هر دکمه بر اساس نقش فعال کنترل می‌شود؛ نسخه Own فقط رکوردهای خود کاربر را پوشش می‌دهد.
          مدیریت کامل کاربران در ماژول «کاربران و نقش‌ها».
        </div>
      </Panel>

      <Panel icon="building" title="مشخصات کسب‌وکار — سربرگ خروجی رسمی">
        <div className="form-row">
          <Field label="نام شرکت"><TextInput value={comp.title} onChange={e => setComp({ ...comp, title: e.target.value })} /></Field>
          <Field label="شناسه ملی"><TextInput value={comp.nationalId} onChange={e => setComp({ ...comp, nationalId: e.target.value })} /></Field>
          <Field label="کد اقتصادی"><TextInput value={comp.economicCode} onChange={e => setComp({ ...comp, economicCode: e.target.value })} /></Field>
          <Field label="تلفن"><TextInput value={comp.phone} onChange={e => setComp({ ...comp, phone: e.target.value })} /></Field>
          <Field label="آدرس"><TextInput value={comp.address} onChange={e => setComp({ ...comp, address: e.target.value })} /></Field>
          <Field label="شناسه فروشنده مودیان (اختیاری)"><TextInput value={comp.moadianSellerId} onChange={e => setComp({ ...comp, moadianSellerId: e.target.value })} /></Field>
          <Field label="کدپستی فروشنده (صورتحساب رسمی — بند ۹)"><TextInput className="input mono" value={comp.postalCode || ''} onChange={e => setComp({ ...comp, postalCode: e.target.value })} /></Field>
          <Field label="شناسه یکتای حافظه مالیاتی (۶ کاراکتر — بند ۹)"><TextInput className="input mono" value={comp.taxMemoryId || ''} onChange={e => setComp({ ...comp, taxMemoryId: e.target.value })} placeholder="مثال: B3X7K2" /></Field>
        </div>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <MetalButton icon="save" variant="gold" onClick={() => { setData({ company: comp }); showToast('مشخصات کسب‌وکار ذخیره شد'); }}>ذخیره مشخصات</MetalButton>
          <span className="muted">در خروجی رسمی فاکتور با شماره مالیاتی ماده ۹۶ چاپ می‌شود</span>
        </div>
      </Panel>

      <Panel icon="layers" title="نحوه باز شدن فرم‌ها و منوها">
        <div className="grid-2">
          {[
            { id: 'mdi', title: 'پنجره‌های چندگانه (شبیه ویندوز اکسپلورر)', desc: 'هر کلیک، فرم را در یک ویندوز شیشه‌ای جداگانه داخل برنامه باز می‌کند؛ با دکمه‌های بستن، کوچک‌نمایی و بزرگ‌نمایی؛ ویندوزها کشیدنی و تغییر اندازه هستند.' },
            { id: 'single', title: 'باز شدن در همان فرم قبلی', desc: 'هر کلیک، محتوای فرم قبلی را با فرم جدید جابه‌جا می‌کند — مناسب کار متمرکز و نمایشگرهای کوچک.' },
          ].map(o => (
            <button
              key={o.id}
              onClick={() => setSetting({ openMode: o.id as any })}
              className={`panel glass`}
              style={{ textAlign: 'right', cursor: 'pointer', border: settings.openMode === o.id ? '1.5px solid var(--accent)' : undefined, boxShadow: settings.openMode === o.id ? '0 0 0 3px rgba(110,231,216,.2)' : undefined }}
            >
              <b style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Icon name={o.id === 'mdi' ? 'maximize' : 'doc'} size={15} />
                {o.title}
                {settings.openMode === o.id && <span className="badge ok" style={{ marginInlineStart: 'auto' }}>فعال</span>}
              </b>
              <span className="muted" style={{ lineHeight: 2 }}>{o.desc}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel icon="spark" title="پس‌زمینه برنامه — تغییر تصویر روی شیشه‌ها اثر می‌گذارد">
        <div className="toolbar">
          {BGS.map(b => (
            <button key={b.id} className={`thumb${settings.bgId === b.id ? ' sel' : ''}`} onClick={() => setSetting({ bgId: b.id })} title={b.label}>
              <img src={b.src} alt={b.label} />
            </button>
          ))}
          {settings.customBg && (
            <button className={`thumb${settings.bgId === 'custom' ? ' sel' : ''}`} onClick={() => setSetting({ bgId: 'custom' })} title="تصویر سفارشی">
              <img src={settings.customBg} alt="سفارشی" />
            </button>
          )}
          <MetalButton icon="plus" onClick={() => fileRef.current?.click()}>انتخاب تصویر از دستگاه</MetalButton>
          {settings.customBg && <MetalButton icon="trash" variant="danger" onClick={() => setSetting({ customBg: '', bgId: 'dark' })}>حذف تصویر سفارشی</MetalButton>}
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => pickCustom(e.target.files?.[0])} />
        </div>
        <div className="toolbar">
          <span className="muted">شدت بلور شیشه:</span>
          <input type="range" min={0} max={30} value={settings.blur} onChange={e => setSetting({ blur: +e.target.value })} />
          <span className="mono">{faNum(settings.blur)}px</span>
          <span className="muted" style={{ marginInlineStart: 18 }}>تیرگی پس‌زمینه:</span>
          <input type="range" min={0} max={85} value={Math.round(settings.dim * 100)} onChange={e => setSetting({ dim: +e.target.value / 100 })} />
          <span className="mono">{faNum(Math.round(settings.dim * 100))}٪</span>
        </div>
        <div className="hint-box">تمام فرم‌ها با backdrop-filter شفاف ساخته شده‌اند؛ با تغییر تصویر پس‌زمینه، رنگ و نور شیشه‌ها واقعاً عوض می‌شود — مثل شیشه واقعی جلوی عکس.</div>
      </Panel>

      <div className="grid-2">
        <Panel icon="palette" title="تم برنامه">
          <div className="toolbar">
            {THEMES.map(t => (
              <button key={t.id} className={`theme-chip${settings.theme === t.id ? ' sel' : ''}`} style={{ background: t.css }} onClick={() => setSetting({ theme: t.id as any })} />
            ))}
            <span className="muted">{THEMES.map(t => t.label).join(" / ")}</span>
          </div>
          <div className="toolbar">
            <span className="muted">رنگ اکسنت:</span>
            <Select value={settings.accent} onChange={v => setSetting({ accent: v })}
              options={ACCENTS} />
          </div>
          <div className="toolbar">
            <span className="muted">انیمیشن‌های حرکت موس و باز شدن فرم‌ها:</span>
            <button className={`switch${settings.animations ? ' on' : ''}`} onClick={() => setSetting({ animations: !settings.animations })} aria-label="انیمیشن" />
            <span>{settings.animations ? 'روشن' : 'خاموش'}</span>
          </div>
        </Panel>

        <Panel icon="scale" title="قوانین مالی و افزونه‌های برنامه">
          <div className="form-row">
            <Field label="نرخ پیش‌فرض مالیات ارزش افزوده (٪)">
              <NumberInput value={vat} onChange={v => setVat(v)} />
            </Field>
            <Field label="واحد پول">
              <Select value={settings.currency} onChange={v => setSetting({ currency: v as any })}
                options={[{ value: 'ریال', label: 'ریال' }, { value: 'تومان', label: 'تومان' }]} />
            </Field>
            <Field label="حسابداری ۸ سطحی (تفصیلی دوگانه)">
              <button className={`switch${settings.eightLevel ? ' on' : ''}`} onClick={() => setSetting({ eightLevel: !settings.eightLevel })} aria-label="هشت سطحی" />
            </Field>
            <Field label="قفل اسناد خودکار (LOCK_SANADS)">
              <button className={`switch${settings.lockSanads ? ' on' : ''}`} onClick={() => setSetting({ lockSanads: !settings.lockSanads })} aria-label="قفل اسناد" />
            </Field>
            <Field label="سیستم انبار دائمی (حسابداری معکوس)">
              <button className={`switch${settings.perpetual ? ' on' : ''}`} onClick={() => setSetting({ perpetual: !settings.perpetual })} aria-label="انبار دائمی" />
            </Field>
          </div>
          <div className="toolbar">
            <MetalButton icon="save" variant="gold" size="sm" onClick={() => { setSetting({ vatRate: vat }); showToast('نرخ مالیات ذخیره شد'); }}>ذخیره نرخ</MetalButton>
            <span className="muted">پیش‌فرض قانونی ۱۴۰۵: ۱۰٪ (کالاهای خاص طبق ماده ۲۶: تا ۳۰٪)</span>
          </div>
          <div className="hint-box">
            سقف معافیت مالیات حقوق ۱۴۰۵: ماهانه {faNum(SALARY_EXEMPT_MONTHLY)} ریال — بیمه: سهم کارگر ۷٪، کارفرما ۲۰٪ + ۳٪ بیکاری — حداقل مزد: {faNum(RATES_1405.minMonthWage)} ریال
            <br />۸ سطحی = دو بعد شناور مستقل (مرکز هزینه/پروژه) روی ردیف اسناد — همان افزونه EIGHT_LEVEL_ACCOUNTING مدل مرجع.
            <br />قفل اسناد = افزونه LOCK_SANADS بسته ۴؛ انبار دائمی = بهای تمام‌شده لحظه‌ای (حسابداری معکوس فاکتور فروش).
          </div>
        </Panel>
      </div>

      <Panel icon="save" title="پشتیبان‌گیری داده‌ها">
        <div className="toolbar">
          <MetalButton icon="save" onClick={exportJson}>خروجی JSON</MetalButton>
          <MetalButton icon="doc" onClick={() => impRef.current?.click()}>بازگردانی از فایل</MetalButton>
          <input ref={impRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={e => importJson(e.target.files?.[0])} />
          <div className="spacer" />
          <MetalButton icon="trash" variant="danger" onClick={() => { if (window.confirm('همه داده‌ها پاک شود؟ (تنظیمات می‌ماند)')) { resetData(true); showToast('داده‌ها پاک شد'); } }}>پاک‌سازی کامل</MetalButton>
          <MetalButton icon="spark" variant="dark" onClick={() => { if (window.confirm('بازگشت به داده‌های نمونه اولیه؟')) { resetData(false); showToast('داده‌های نمونه بازنشانی شد'); } }}>بازنشانی به نمونه</MetalButton>
        </div>
        <div className="hint-box">داده‌ها در همین مرورگر ذخیره می‌شوند (localStorage)؛ برای جابه‌جایی بین دستگاه‌ها از خروجی/بازگردانی استفاده کنید.</div>
        <AutoBackupStatus />
      </Panel>
    </div>
  );
}

function BadgeLike({ children }: { children: React.ReactNode }) {
  return <span className="badge info" style={{ alignSelf: 'center' }}>{children}</span>;
}

/* موج ۲ (DEC-10) — وضعیت پشتیبان خودکار دوره‌ای Electron (userData/auto-backups، چرخش ۳۰ نسخه) */
function AutoBackupStatus() {
  const [info, setInfo] = useState<{ count: number; last: string; at: string } | null>(null);
  useEffect(() => {
    const bridge = (globalThis as any).window?.tarazmanBackup;
    if (!bridge?.list) return;
    let alive = true;
    bridge.list().then((r: any) => {
      if (!alive || !r?.ok || !r.files?.length) return;
      const f0 = r.files[0];
      setInfo({ count: r.files.length, last: f0.name, at: f0.at });
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!info) {
    return (
      <div className="hint-box" style={{ marginTop: 8 }}>
        پشتیبان خودکار دوره‌ای (هر ۲۴ ساعت، نگه‌داری ۳۰ نسخه) فقط در نسخهٔ دسکتاپ ویندوز (Electron) فعال است؛
        در مرورگر از «خروجی JSON» دستی استفاده کنید.
      </div>
    );
  }
  return (
    <div className="hint-box" style={{ marginTop: 8 }}>
      پشتیبان خودکار فعال — {faNum(info.count)} نسخه در دادهٔ برنامه ویندوز نگه‌داری می‌شود؛ آخرین: <b>{info.last}</b> ({faNum(info.at.slice(0, 19).replace('T', ' '))})
      <br />نسخه‌های قبلی با «بازگردانی از فایل» و انتخاب همان فایل از مسیر دادهٔ برنامه (userData/auto-backups) بازیابی‌پذیرند.
    </div>
  );
}
