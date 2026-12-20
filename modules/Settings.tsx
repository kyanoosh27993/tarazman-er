'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStore, currentPerms, fillMissing, type Store } from '@/lib/store';
import { RATES_1405, SALARY_EXEMPT_MONTHLY, validateCompanyLogo } from '@/lib/rules';
import { useStore as useStoreFull } from '@/lib/store';
import { buildBackupPayload } from '@/lib/dataStamp';
import {
  validateRestorePayload, sanitizeRestoredSettings, restoreStatsMessage,
} from '@/lib/restoreValidate';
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

/* ممیزی v7.2.0 (P0-01/P1-04) — جریان بازیابی مشترک (فایل دستی یا پشتیبان خودکار):
   ۱) اعتبارسنجی کامل (validateRestorePayload — ساختار/آرایه‌ها/ID تکراری/ارتباط‌ها/نقش‌ها/schema)
   ۲) دیالوگ دومرحله‌ای با آمار کامل + وضعیت رمزنگاری منبع
   ۳) پشتیبان ایمنی از دادهٔ فعلی (await واقعی — فقط ok ادامه می‌دهد)
   ۴) پاک‌سازی رازها + whitelist تنظیمات + مهاجرت فوری fillMissing
   ۵) جایگزینی اتمیک با restoreAll (یک نوشتن persist — P1-04)
   هر شکست در هر مرحله = هیچ داده‌ای تغییر نمی‌کند. */
type RestoreCtx = { showToast: (m: string, k?: 'ok' | 'bad' | 'info') => void; audit: Store['audit'] };
async function performRestoreFlow(parsed: unknown, sourceLabel: string, encrypted: boolean, ctx: RestoreCtx): Promise<boolean> {
  const v = validateRestorePayload(parsed);
  if (v.ok === false) {
    ctx.showToast(`بازیابی متوقف شد — هیچ داده‌ای تغییر نکرد: ${v.errors.join(' — ')}`, 'bad');
    return false;
  }
  const confirmMsg = `بازگردانی جایگزین همهٔ داده‌های فعلی می‌شود.\n${restoreStatsMessage(v, encrypted, sourceLabel)}\nادامه می‌دهید؟`;
  if (!window.confirm(confirmMsg)) { ctx.showToast('بازگردانی لغو شد — هیچ داده‌ای تغییر نکرد', 'info'); return false; }
  if (!window.confirm('تأیید دومرحله‌ای: این عمل بازگشت ندارد. پیش از جایگزینی، یک نسخه پشتیبان ایمن از داده فعلی در مسیر پشتیبان خودکار ذخیره می‌شود. مطمئنید؟')) { ctx.showToast('بازگردانی لغو شد', 'info'); return false; }
  const st = useStoreFull.getState();
  const { json: safetyJson } = buildBackupPayload(st.settings, st.data as unknown as Record<string, any>);
  const bridge = (globalThis as any).window?.tarazmanBackup;
  let safetyOk = false;
  if (bridge?.autoSave) {
    try { const res = await bridge.autoSave(safetyJson); safetyOk = !!(res && res.ok); } catch { safetyOk = false; }
  } else {
    try { localStorage.setItem('tarazman-pre-restore', safetyJson); safetyOk = true; } catch { safetyOk = false; }
  }
  if (!safetyOk) { ctx.showToast('پشتیبان ایمنی از داده فعلی ممکن نشد — بازگردانی متوقف شد (هیچ داده‌ای تغییر نکرد)', 'bad'); return false; }
  /* رازها هرگز از فایل وارد نمی‌شوند — کلید اتصال پس از بازیابی باید مجدداً ثبت شود (حفاظت DEC-09) */
  const restored: Record<string, any> = { ...(v.data as Record<string, any>) };
  if (restored.wooCfg) restored.wooCfg = { ...restored.wooCfg, key: '', secret: '' };
  if (restored.smsCfg) restored.smsCfg = { ...restored.smsCfg, apiKey: '' };
  /* تنظیمات با whitelist پاک می‌شود (کلید ناشناس/حساس/هویت فعال حذف — P1-04) */
  const { settings: safeSettings, dropped } = sanitizeRestoredSettings(v.rawSettings);
  if (dropped.length) ctx.showToast(`${faNum(dropped.length)} کلید تنظیمات نامعتبر/ناشناس از فایل حذف شد`, 'info');
  /* مهاجرت فوری داده قدیمی + اطمینان از هش رمز کاربران (هم‌راستا با migrate persist) */
  const migrated = fillMissing(restored as any);
  migrated.users = (migrated.users || []).map(u => ({ ...u, passwordHash: (u as any).passwordHash || '' }));
  /* جایگزینی اتمیک — تنظیمات و داده در یک نوشتن persist (P1-04) */
  useStoreFull.getState().restoreAll(safeSettings as any, migrated);
  /* ممیزی v7.5.0 (BUG-750-03): همهٔ پنجره‌های باز به data کهنه اشاره می‌کنند — بستن اجباری؛
     کاربر پس از جایگزینی، پنجره‌ها را تازه باز می‌کند (حالت بی‌صدای فرم‌های کهنه حذف می‌شود) */
  useStoreFull.getState().closeAllWindows();
  /* ممیزی v7.5.0 (BUG-750-03 — ریشهٔ قطعی): کاربر فعال متعلق به پایگاه کاربرِ «قبل» است و در
     پایگاه جدید یتیم می‌شود (ممیزی v7.1.0: کاربر ناموجود = صفر پرمیشن). امن‌ترین و درست‌ترین
     راه: قفل اجباری — هویت باید علیه پایگاه کاربرِ «بازیابی‌شده» دوباره احراز شود (بدون جعل هویت). */
  useStoreFull.getState().setLocked(true);
  ctx.audit('create', 'restore', sourceLabel, `بازگردانی — اسناد ${faNum(v.stats.sanads)}، نسخه ${(parsed as any)?.appVersion || 'نامشخص'}`);
  ctx.showToast('داده‌ها با اعتبارسنجی کامل و مهاجرت بازگردانی شد — پشتیبان ایمنی ذخیره شد؛ برای ادامه دوباره وارد شوید (هویت پس از جایگزینی باید احراز شود)');
  return true;
}

export default function Settings() {
  const { settings, setSetting, data, setData, resetData, showToast, audit } = useStore();
  const me = currentPerms({ settings, data });
  const fileRef = useRef<HTMLInputElement>(null);
  const impRef = useRef<HTMLInputElement>(null);
  const [vat, setVat] = useState(settings.vatRate);
  const [comp, setComp] = useState(data.company);

  /* ممیزی v7.5.0 فاز ۳ (GAP-02) — انتخاب/اعتبارسنجی لوگو: فرمت whitelist، سقف ۴۰۰KB، ابعاد ≤۲۰۰۰px؛
     SVG ناشناس هرگز پذیرفته نمی‌شود (فرمان بخش ۴.۲)؛ پیش‌نمایش فوری + ذخیره با «ذخیره مشخصات» */
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const onLogoFile = (f: File | undefined) => {
    if (!f) return;
    const r = new FileReader();
    r.onerror = () => showToast('خواندن فایل لوگو ناموفق بود', 'bad');
    r.onload = () => {
      const dataUrl = String(r.result || '');
      const chk = validateCompanyLogo(dataUrl);
      if (!chk.ok) { showToast(chk.error!, 'bad'); return; }
      const img = new Image();
      img.onload = () => {
        if (img.width > 2000 || img.height > 2000) { showToast(`ابعاد لوگو بیش از ۲۰۰۰px است (${img.width}×${img.height})`, 'bad'); return; }
        setComp({ ...comp, logo: dataUrl });
        showToast('لوگو آماده شد — «ذخیره مشخصات» را بزنید');
      };
      img.onerror = () => showToast('فایل انتخابی تصویر معتبر نیست', 'bad');
      img.src = dataUrl;
    };
    r.readAsDataURL(f);
  };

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
    /* QA-01 (مأموریت QA v7.2.0): anchor باید به DOM متصل باشد — detached anchor
       مسیر دانلود (will-download در Main) را فعال نمی‌کرد و فایل تولید نمی‌شد */
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch {} }, 15000);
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
      let parsed: unknown;
      try { parsed = JSON.parse(String(r.result)); }
      catch { showToast('فایل JSON معتبر نیست — بازیابی متوقف شد (هیچ داده‌ای تغییر نکرد)', 'bad'); return; }
      /* ممیزی v7.2.0 (P1-04) — اعتبارسنجی/تأیید/پشتیبان ایمنی/جایگزینی اتمیک همه در performRestoreFlow */
      await performRestoreFlow(parsed, `فایل «${f.name}»`, false, { showToast, audit });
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
          {/* ممیزی v7.5.0 فاز ۳ (GAP-02) — لوگوی رسمی: انتخاب فایل + پیش‌نمایش + حذف +
              اعتبارسنجی فرمت/حجم/ابعاد؛ data-URL در company ذخیره و در سربرگ چاپ استفاده می‌شود */}
          <Field label="لوگوی رسمی (PNG/JPEG/WebP — تا ۴۰۰KB و ۲۰۰۰px)">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                style={{ display: 'none' }}
                onChange={e => onLogoFile(e.target.files?.[0])}
              />
              {comp.logo
                ? <img src={comp.logo} alt="لوگوی شرکت" style={{ maxHeight: 52, maxWidth: 140, borderRadius: 8, border: '1px solid rgba(255,255,255,.18)' }} />
                : <span className="muted">لوگو ثبت نشده</span>}
              <MetalButton size="sm" icon="upload" onClick={() => logoInputRef.current?.click()}>انتخاب تصویر</MetalButton>
              {comp.logo && <MetalButton size="sm" icon="trash" variant="danger" onClick={() => { setComp({ ...comp, logo: undefined }); showToast('لوگو حذف شد — برای پایداری «ذخیره مشخصات» را بزنید'); }}>حذف</MetalButton>}
            </div>
          </Field>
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
            {/* ممیزی v7.5.0 (فاز ۱ — P0/QA-04): ممنوعیت موجودی منفی — پیش‌فرض امن خاموش.
                فعال‌سازی فقط با تصمیم صریح مدیر سیستم؛ هر ثبت/حذفِ به زیر صفر با این مجوز،
                هشدار می‌دهد و در Audit Log ثبت می‌شود (بند ۲.۳ فرمان مأموریت). */}
            <Field label="ممنوعیت موجودی منفی (پیشنهاد: خاموش نگه داشتن)">
              <button className={`switch${!settings.allowNegativeStock ? ' on' : ''}`} onClick={() => {
                const next = !settings.allowNegativeStock;
                setSetting({ allowNegativeStock: next });
                showToast(next
                  ? 'هشدار: اجازهٔ موجودی منفی فعال شد — هر ثبت به زیر صفر در Audit Log ثبت می‌شود'
                  : 'ممنوعیت موجودی منفی فعال است (پیش‌فرض امن)', next ? 'bad' : 'ok');
              }} aria-label="ممنوعیت موجودی منفی" />
              <span className="muted" style={{ fontSize: 11 }}>
                {settings.allowNegativeStock ? '⚠ فعال — فروش/مصرف/انتقال بیش از موجودی با هشدار و ثبت Audit مجاز می‌شود' : '✓ فعال است — فروش، مصرف، انتقال، برگشت خرید و اصلاحیه انبارگردانی بیش از موجودی رد می‌شود'}
              </span>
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

/* ممیزی v7.2.0 (P0-01/P1-03) — پنل پشتیبان خودکار و وضعیت امنیت ذخیره‌سازی:
   - فهرست نسخه‌های پشتیبان با نشان رمزنگاری هر فایل و دکمهٔ «بازیابی» مستقیم
   - بازیابی با IPC امن backup:read (رمزگشایی DPAPI در Main + گارد نام/مسیر/حجم/JSON)
   - وضعیت رمزنگاری Vault (vault:status — بدون افشای محتوا) + هشدار صریح plaintext
   - عدم دسترسی به DPAPI هرگز پنهان نمی‌شود؛ plaintext هرگز «رمزنگاری‌شده» گزارش نمی‌شود */
function AutoBackupStatus() {
  const { showToast, audit } = useStore();
  type BackupFile = { name: string; bytes: number; at: string; encrypted: boolean };
  const [list, setList] = useState<{ dir: string; files: BackupFile[]; status: any } | null>(null);
  const [vault, setVault] = useState<{ ok: boolean; hasData?: boolean; encrypted?: boolean; dpapi?: boolean; error?: string } | null>(null);
  /* موج ۱۰ (v8.0.0) — وضعیت دیتابیس ردیفی: نوع ذخیره‌ساز + وضعیت مهاجرت، صادقانه */
  const [db, setDb] = useState<{ active?: boolean; path?: string; bytes?: number; walBytes?: number; reason?: string; migratedFromVault?: { at?: string; renamed?: boolean } | null } | null>(null);
  const [busyName, setBusyName] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const load = React.useCallback(async () => {
    const bridge = (globalThis as any).window?.tarazmanBackup;
    if (!bridge?.list) return;
    try {
      const r = await bridge.list();
      if (r?.ok) setList({ dir: r.dir || '', files: r.files || [], status: r.status || {} });
      else setList({ dir: '', files: [], status: {} });
    } catch { setList({ dir: '', files: [], status: {} }); }
    const vb = (globalThis as any).window?.tarazmanVault;
    if (vb?.status) {
      try { const s = await vb.status(); setVault(s); } catch { setVault({ ok: false, error: 'خطای IPC' }); }
    }
    const dbb = (globalThis as any).window?.tarazmanDB;
    if (dbb?.status) {
      try { const s = await dbb.status(); setDb(s); } catch { setDb({ active: false, reason: 'خطای IPC' }); }
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  /* P0-01 — بازیابی مستقیم از فهرست: خواندن امن → اعتبارسنجی کامل → جریان مشترک بازیابی */
  const restoreFromBackup = async (f: BackupFile) => {
    if (restoring) return;
    setRestoring(true);
    setBusyName(f.name);
    try {
      const bridge = (globalThis as any).window?.tarazmanBackup;
      const res = await bridge?.read?.(f.name);
      if (!res || !res.ok) {
        /* بازیابی ناموفق نباید دادهٔ فعلی را تغییر دهد — فقط پیام خطا */
        showToast(`خواندن پشتیبان ناموفق بود — هیچ داده‌ای تغییر نکرد: ${res?.error || 'bridge در دسترس نیست'}`, 'bad');
        return;
      }
      let parsed: unknown;
      try { parsed = JSON.parse(res.json); }
      catch { showToast('محتوای پشتیبان JSON معتبر نیست — هیچ داده‌ای تغییر نکرد', 'bad'); return; }
      await performRestoreFlow(parsed, `پشتیبان خودکار «${f.name}»`, !!res.encrypted, { showToast, audit });
      await load();
    } finally {
      setRestoring(false);
      setBusyName(null);
    }
  };

  if (!list) {
    return (
      <div className="hint-box" style={{ marginTop: 8 }}>
        پشتیبان خودکار دوره‌ای (هر ۲۴ ساعت، نگه‌داری ۳۰ نسخه) فقط در نسخهٔ دسکتاپ ویندوز (Electron) فعال است؛
        در مرورگر از «خروجی JSON» دستی استفاده کنید.
      </div>
    );
  }

  const lastEnc = list.status?.encrypted;
  const dpapiOff = vault ? vault.dpapi === false : null; // null = اطلاعات در دسترس نیست

  return (
    <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* ---------- موج ۱۰ — نوع ذخیره‌ساز + وضعیت مهاجرت (بند ۶ سند موج) ---------- */}
      {db && (
        <div className="hint-box" style={{ borderColor: db.active ? 'var(--ok)' : 'var(--danger)' }}>
          <b>نوع ذخیره‌ساز</b>
          <div style={{ marginTop: 6, lineHeight: 2 }}>
            {db.active ? (
              <>
                <span style={{ color: 'var(--ok)' }}><b>SQLite (WAL) — ثبت ردیفی write-through ✓</b></span>
                {' '}- هزینهٔ ثبت هر رکورد ثابت است و به اندازهٔ داده وابسته نیست.
                <br />
                مهاجرت از حامل JSON: {db.migratedFromVault
                  ? <span style={{ color: 'var(--ok)' }}>انجام شد ✓ (حامل قبلی با پسوند .migrated-v7 حفظ شده — بازگشت ممکن است)</span>
                  : 'بدون نیاز (دیتابیس از قبل موجود بود)'}
                <br />
                حجم پایگاه‌داده: {Math.max(1, Math.round((db.bytes || 0) / 1024))}KB{db.walBytes ? ` + WAL ${Math.max(1, Math.round(db.walBytes / 1024))}KB` : ''}
              </>
            ) : (
              <span style={{ color: 'var(--danger)' }}>
                <b>JSON vault (مسیر قدیمی)</b> — SQLite فعال نشد: {db.reason || 'پل دیتابیس در دسترس نیست'} — این وضعیت پنهان نمی‌شود؛ داده از حامل قدیمی امن است
              </span>
            )}
          </div>
        </div>
      )}
      {/* ---------- P1-03 — وضعیت رمزنگاری، صادقانه ---------- */}
      <div className="hint-box" style={{ borderColor: 'var(--ok)' }}>
        <b>وضعیت رمزنگاری ذخیره‌سازی</b>
        <div style={{ marginTop: 6, lineHeight: 2 }}>
          {vault && vault.ok ? (
            <>
              Vault دادهٔ اصلی: {vault.hasData ? (vault.encrypted
                ? <span style={{ color: 'var(--ok)' }}><b>رمزنگاری‌شده (DPAPI ویندوز) ✓</b></span>
                : <span style={{ color: 'var(--danger)' }}><b>بدون رمزنگاری — plaintext ⚠</b> (DPAPI در این دستگاه در دسترس نیست؛ دادهٔ مالی به‌صورت خوانا ذخیره می‌شود)</span>)
                : '— خالی (هنوز داده‌ای ذخیره نشده)'}
              <br />
              DPAPI ویندوز: {vault.dpapi
                ? <span style={{ color: 'var(--ok)' }}>در دسترس ✓</span>
                : <span style={{ color: 'var(--danger)' }}><b>در دسترس نیست — پشتیبان و vault بدون رمزنگاری ذخیره می‌شوند ⚠</b></span>}
            </>
          ) : vault ? (
            <span style={{ color: 'var(--danger)' }}>خواندن وضعیت vault ناموفق بود ({vault.error}) — این خطا پنهان نمی‌شود</span>
          ) : (
            <>وضعیت vault فقط در نسخهٔ دسکتاپ ویندوز در دسترس است.</>
          )}
          {lastEnc !== undefined && (
            <>
              <br />
              آخرین پشتیبان خودکار: {lastEnc
                ? <span style={{ color: 'var(--ok)' }}>رمزنگاری‌شده ✓</span>
                : <span style={{ color: 'var(--danger)' }}><b>بدون رمزنگاری ⚠</b></span>}
            </>
          )}
          {dpapiOff === true && (
            <>
              <br />
              <b style={{ color: 'var(--danger)' }}>هشدار: بدون DPAPI، هیچ‌گاه ذخیره plaintext به‌عنوان رمزنگاری‌شده گزارش نمی‌شود — وضعیت بالا صادقانه است.</b>
            </>
          )}
        </div>
      </div>

      {/* ---------- P0-01 — فهرست نسخه‌ها با بازیابی مستقیم ---------- */}
      <div className="hint-box">
        {list.files.length
          ? <>پشتیبان خودکار فعال — {faNum(list.files.length)} نسخه در <span className="mono">{list.dir}</span> نگه‌داری می‌شود (چرخش ۳۰ نسخه).<br />
             بازیابی مستقیم: دکمهٔ «بازیابی» هر نسخه، فایل را از Main رمزگشایی و پس از اعتبارسنجی کامل و پشتیبان ایمنی جایگزین می‌کند.</>
          : <>هنوز نسخهٔ پشتیبان خودکاری ساخته نشده — اولین نسخه حداکثر تا ۸ ثانیه پس از شروع برنامه (اگر بیش از ۲۴ ساعت از آخرین پشتیبان گذشته باشد) ذخیره می‌شود.</>}
      </div>
      {list.files.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="table" style={{ fontSize: 12.5 }}>
            <thead>
              <tr><th>نام فایل</th><th>حجم</th><th>زمان</th><th>رمزنگاری</th><th></th></tr>
            </thead>
            <tbody>
              {list.files.map(f => (
                <tr key={f.name}>
                  <td className="mono" style={{ fontSize: 11.5 }}>{f.name}</td>
                  <td>{faNum(Math.round(f.bytes / 1024))}KB</td>
                  <td>{faNum(f.at.slice(0, 19).replace('T', ' '))}</td>
                  <td>{f.encrypted
                    ? <span className="badge ok">DPAPI ✓</span>
                    : <span className="badge" style={{ background: 'rgba(220,38,38,.14)', color: 'var(--danger)' }}>plaintext ⚠</span>}</td>
                  <td>
                    <MetalButton icon="refresh" size="sm" disabled={restoring} onClick={() => void restoreFromBackup(f)}>
                      {busyName === f.name ? 'در حال بازیابی…' : 'بازیابی'}
                    </MetalButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="toolbar">
        <MetalButton icon="refresh" size="sm" onClick={() => void load()}>بازخوانی فهرست</MetalButton>
        {restoring && <span className="muted">بازیابی در جریان است…</span>}
      </div>
    </div>
  );
}
