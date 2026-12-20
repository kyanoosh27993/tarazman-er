'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, onPersistAlert, PersistAlert } from '@/lib/store';
import { buildBackupPayload } from '@/lib/dataStamp';
import { nextBackupDelayMs, isBackupDue } from '@/lib/backupPolicy';
import { MODULES, MENU } from '@/modules/registry';
import WindowManager from './WindowManager';
import Taskbar from './Taskbar';
import Icon from './Icon';
import { longDate, todayJ } from '@/lib/jalali';
import { verifyPassword, hashPassword, userNeedsPasswordSetup, storageUsage } from '@/lib/rules';
import { faNum } from '@/lib/format';
import { MetalButton, Field } from '@/components/ui';

const BGS: Record<string, string> = {
  dark: '/bg/dark.png',
  light: '/bg/light.png',
  emerald: '/bg/emerald.png',
};

export default function Desktop() {
  const { settings, setSetting, single, setSingle, windows, activeWinId, openModule, toast, locked, setLocked, data, dataLost, setData, showToast,
    stampVerdict, setStampVerdict, storageError, setStorageError } = useStore();
  const [mounted, setMounted] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set(MENU.map(g => g.label)));
  const t = todayJ();

  /* ---------- موج ۱ — قفل برنامه (DEC-01) ----------
     حفاظت پایه محلی (رأی شورا D2): رمز با PBKDF2 هش می‌شود؛ کاربر ناموجود/غیرفعال هویت ندارد
     (fallback مدیر کامل در currentPerms حذف شده) — ادعای امنیت مطلق نمی‌شود؛ سرورمحور در فاز ابری */
  const [loginUserId, setLoginUserId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  /* ممیزی v7.1.0 (B-05): محدودسازی محلی ورود ناموفق — ۵ خطای پیاپی → قفل ۳۰ ثانیه‌ای
     (حفاظت در برابر حدس رمز از UI؛ صادقانه: در برابر دستکاری مستقیم فایل داده محافظت نیست) */
  const [loginLockUntil, setLoginLockUntil] = useState(0);
  const loginFailsRef = useRef<{ count: number; first: number }>({ count: 0, first: 0 });

  const activeUser = data.users.find(u => u.id === settings.currentUserId) || data.users[0];
  const lockTargetId = loginUserId || activeUser?.id || '';

  const noteLoginFail = () => {
    const now = Date.now();
    const f = loginFailsRef.current;
    if (now - f.first > 60_000) { f.count = 0; f.first = now; }
    f.count += 1;
    if (f.count >= 5) { setLoginLockUntil(now + 30_000); f.count = 0; }
  };

  const doLogin = async () => {
    if (Date.now() < loginLockUntil) { setLoginErr('ورود موقتاً قفل است — ۳۰ ثانیه صبر کنید'); return; }
    const u = data.users.find(x => x.id === lockTargetId);
    if (!u || !u.active) { setLoginErr('کاربر ناموجود یا غیرفعال است'); return; }
    if (userNeedsPasswordSetup(u)) { setLoginErr('این کاربر هنوز رمز ندارد — ابتدا رمز بسازید'); return; }
    const ok = await verifyPassword(loginPass, u.passwordHash);
    if (!ok) { noteLoginFail(); setLoginErr('رمز نادرست است'); return; }
    setSetting({ currentUserId: u.id });
    setLocked(false);
    setLoginPass(''); setLoginErr('');
    const us = storageUsage();
    if (us.warn) showToast(`حجم داده نزدیک سقف ذخیره‌سازی است (${faNum(Math.round(us.bytes / 1048576))}MB از ~۵MB) — پشتیبان بگیرید`, 'bad');
  };

  const doFirstSetup = async () => {
    const u = data.users.find(x => x.id === lockTargetId);
    if (!u || !u.active) { setLoginErr('کاربر ناموجود یا غیرفعال است'); return; }
    if (newPass.length < 6) { setLoginErr('رمز باید حداقل ۶ نویسه باشد'); return; }
    if (newPass !== newPass2) { setLoginErr('تکرار رمز مطابقت ندارد'); return; }
    const h = await hashPassword(newPass);
    setData({ users: data.users.map(x => (x.id === u.id ? { ...x, passwordHash: h } : x)) });
    setSetting({ currentUserId: u.id });
    setLocked(false);
    setNewPass(''); setNewPass2(''); setLoginErr('');
    showToast('رمز برنامه ثبت شد — از این پس ورود با رمز الزامی است');
  };

  /* ---------- مودال داده‌گمشده (رفع T-R50-2) ---------- */
  const [lostAck, setLostAck] = useState(false);

  /* ---------- موج ۲ (DEC-15 — رفع T-R01-01) — هشدار دو نمونه / نسخه داده ----------
     لایه ذخیره‌سازی پیش از هر نوشتن مهر حامل را می‌خواند؛ اگر نمونهٔ دیگری داده را
     نوشته باشد یا داده از نسخهٔ جدیدترِ برنامه آمده باشد، از همین مسیر هشدار می‌آید */
  useEffect(() => {
    const fn = (a: PersistAlert) => {
      if (a.kind === 'write') {
        setStorageError(true);
        showToast('ذخیره‌سازی داده ناموفق بود — سقف ذخیره‌سازی پر است یا خطای vault؛ فوراً پشتیبان بگیرید', 'bad');
      } else {
        setStampVerdict(a.kind);
      }
    };
    onPersistAlert(fn);
    return () => onPersistAlert(null);
  }, []);

  /* ---------- ممیزی v7.5.0 فاز ۳ (GAP-01) — گزارش سراسری خطاهای گارد دامنه ----------
     گارد سال مالی مرکزی است (addSanadAuto در store — هیچ فرمی نمی‌تواند دور بزند)؛
     خطای آن به‌صورت هم‌زمان از handlerهای onClick پرتاب می‌شود و این reporter
     همان خطا را به toast قابل‌فهم کاربر تبدیل می‌کند (بدون سرکوب — فقط نمایش). */
  useEffect(() => {
    const isDomainErr = (m: string) => m.includes('سال‌های مالی باز');
    const clean = (m: string) => String(m || '').replace(/^\s*(Uncaught\s+)?(Error:\s*)+/, '');
    const onErr = (e: ErrorEvent) => { const m = String(e.message || ''); if (isDomainErr(m)) showToast(clean(m), 'bad'); };
    const onRej = (e: PromiseRejectionEvent) => {
      const m = String((e.reason && e.reason.message) || e.reason || '');
      if (isDomainErr(m)) showToast(clean(m), 'bad');
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => { window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); };
  }, [showToast]);

  /* ---------- موج ۲ (DEC-10 — رفع T-R50-1) + ممیزی v7.2.0 (P0-02) — پشتیبان خودکار دوره‌ای ----------
     اصلاح v7.2.0: نتیجهٔ bridge.autoSave واقعاً await می‌شود؛ «زمان آخرین موفقیت» فقط با
     result.ok ثبت می‌شود (گزارش موفقیت کاذب حذف شد)؛ اجرای هم‌زمان چند Backup مسدود است؛
     شکست → پیام صریح به کاربر + تلاش مجدد زودتر (۱۵ دقیقه — lib/backupPolicy)؛
     زمان آخرین پشتیبان موفق هنگام شروع از status واقعی Main Process خوانده می‌شود
     (backup:list → status.lastOkAt) و localStorage فقط fallback پشتیبان است. */
  const AUTO_BACKUP_MS = 24 * 60 * 60 * 1000;
  const backupBusyRef = useRef(false);
  const backupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!mounted) return;
    const bridge = (globalThis as any).window?.tarazmanBackup;
    if (!bridge) return;
    const run = async () => {
      if (backupBusyRef.current) return; // جلوگیری از اجرای هم‌زمان چند عملیات Backup
      backupBusyRef.current = true;
      let result: { ok: boolean; error?: string } = { ok: false, error: 'bridge در دسترس نیست' };
      try {
        const st = useStore.getState();
        const { json } = buildBackupPayload(st.settings, st.data as unknown as Record<string, any>);
        const res = await bridge.autoSave(json); // P0-02 — نتیجه واقعی منتظر می‌ماند
        result = { ok: !!(res && res.ok), error: res && !res.ok ? String(res.error || 'نامشخص') : undefined };
      } catch (e: any) {
        result = { ok: false, error: String(e?.message || e) };
      } finally {
        backupBusyRef.current = false;
      }
      if (result.ok) {
        try { localStorage.setItem('tarazman-autobackup-at', new Date().toISOString()); } catch {}
        showToast('پشتیبان خودکار با موفقیت ذخیره شد', 'info');
        scheduleNext(nextBackupDelayMs({ ok: true }));
      } else {
        showToast(`پشتیبان خودکار ناموفق بود (${result.error || 'خطای نامشخص'}) — تلاش مجدد تا ۱۵ دقیقه بعد؛ فوراً از تنظیمات خروجی بگیرید`, 'bad');
        scheduleNext(nextBackupDelayMs({ ok: false })); // شکست → تلاش مجدد زودتر و منطقی
      }
    };
    const scheduleNext = (delayMs: number) => {
      if (backupTimerRef.current) clearTimeout(backupTimerRef.current);
      backupTimerRef.current = setTimeout(() => { void run(); }, Math.max(1000, delayMs));
    };
    /* زمان آخرین پشتیبان «موفق» از status واقعی Main (backup:list) — localStorage فقط fallback */
    (async () => {
      let last = 0;
      try {
        const list = await bridge.list();
        if (list?.ok && list.status?.lastOkAt) last = Date.parse(list.status.lastOkAt) || 0;
      } catch {}
      if (!last) { try { last = Date.parse(localStorage.getItem('tarazman-autobackup-at') || '') || 0; } catch {} }
      /* جبران عقب‌افتادگی: آخرین پشتیبان موفق بیش از ۲۴ ساعت قبل → در شروع، یک نسخه بگیر */
      if (isBackupDue(last, Date.now())) setTimeout(() => { void run(); }, 8000);
      else scheduleNext(Math.max(1000, AUTO_BACKUP_MS - (Date.now() - last)));
    })();
    return () => { if (backupTimerRef.current) clearTimeout(backupTimerRef.current); };
  }, [mounted]);


  useEffect(() => setMounted(true), []);

  // در حالت MDI، هنگام شروع داشبورد به‌صورت خودکار باز شود
  const bootRef = useRef(false);
  useEffect(() => {
    if (mounted && !bootRef.current) {
      bootRef.current = true;
      const st = useStore.getState();
      if (st.settings.openMode === 'mdi' && st.windows.length === 0) {
        st.openModule('dashboard', 'داشبورد');
      }
    }
  }, [mounted]);

  // اعمال تم و انیمیشن روی body
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.style.setProperty('--glass-blur', `${settings.blur}px`);
    document.documentElement.style.setProperty('--bg-dim', String(settings.dim));
    if (settings.accent) document.documentElement.style.setProperty('--accent', settings.accent);
    else document.documentElement.style.removeProperty('--accent');
    document.body.classList.toggle('no-anim', !settings.animations);
  }, [settings.theme, settings.blur, settings.dim, settings.animations, settings.accent]);

  const bgSrc = settings.bgId === 'custom' && settings.customBg ? settings.customBg : (BGS[settings.bgId] || BGS.dark);
  const [prevBg, setPrevBg] = useState<string | null>(null);
  const [curBg, setCurBg] = useState(bgSrc);
  useEffect(() => {
    if (bgSrc !== curBg) { setPrevBg(curBg); setCurBg(bgSrc); setTimeout(() => setPrevBg(null), 900); }
  }, [bgSrc]);

  const singleComp = useMemo(() => {
    const Comp = MODULES[single?.module || 'dashboard'] || MODULES.dashboard;
    return <Comp params={single?.params} />;
  }, [single]);

  if (!mounted) return <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span>در حال بارگذاری ترازمان_ERP...</span></div>;

  /* ---------- پرده قفل برنامه (DEC-01) — قبل از هر چیز ---------- */
  if (locked) {
    const target = data.users.find(u => u.id === lockTargetId);
    const needsSetup = !!target && userNeedsPasswordSetup(target);
    return (
      <div style={{ position: 'relative', height: '100vh', zIndex: 1 }}>
        <div className="bg-layer">
          <img className="bg-img" src={BGS[settings.bgId] || BGS.dark} alt="" style={{ opacity: 1 }} />
          <div className="bg-dim" />
        </div>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="glass-strong" style={{ padding: 26, borderRadius: 16, minWidth: 380 }}>
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              {/* موج ۲ — لوگوی رسمی در پرده قفل */}
              <img src="/logo.png" alt="لوگوی ترازمان" style={{ width: 190, maxWidth: '80%', borderRadius: 10, display: 'block', margin: '0 auto 8px' }} />
              <b style={{ fontSize: 20 }}>ترازمان_ERP</b>
              <div className="muted" style={{ marginTop: 4 }}>برنامه قفل است — ورود با رمز (حفاظت پایه — موج ۱)</div>
            </div>
            <div className="form-row">
              <Field label="کاربر">
                <select className="select" value={lockTargetId} onChange={e => { setLoginUserId(e.target.value); setLoginErr(''); }}>
                  {data.users.filter(u => u.active).map(u => <option key={u.id} value={u.id}>{u.fullName} ({u.username})</option>)}
                </select>
              </Field>
            </div>
            {needsSetup ? (
              <>
                <div className="hint-box">کاربر انتخابی هنوز رمز ندارد — برای حفاظت داده مالی، رمز بسازید (حداقل ۶ نویسه).</div>
                <div className="form-row">
                  <Field label="رمز جدید"><input className="input" type="password" value={newPass} onChange={e => setNewPass(e.target.value)} /></Field>
                  <Field label="تکرار رمز جدید"><input className="input" type="password" value={newPass2} onChange={e => setNewPass2(e.target.value)} /></Field>
                </div>
                <div className="toolbar">
                  <MetalButton icon="lock" variant="gold" size="lg" onClick={doFirstSetup}>ثبت رمز و ورود</MetalButton>
                </div>
              </>
            ) : (
              <>
                <div className="form-row">
                  <Field label="رمز ورود"><input className="input" type="password" value={loginPass} onChange={e => setLoginPass(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') doLogin(); }} /></Field>
                </div>
                <div className="toolbar">
                  <MetalButton icon="unlock" variant="gold" size="lg" onClick={doLogin}>ورود</MetalButton>
                </div>
              </>
            )}
            {loginErr && <div className="hint-box" style={{ color: 'var(--danger)', marginTop: 8 }}>{loginErr}</div>}
            <div className="muted" style={{ fontSize: 10.5, marginTop: 12 }}>
              رمز به‌صورت هش PBKDF2 نگه‌داری می‌شود؛ این قفل حفاظت پایه محلی است (مستند شورا D2) — نه امنیت مطلق.
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- مودال داده‌گمشده (رفع T-R50-2 — داده قبلی یافت نشد) ---------- */
  const lostModal = dataLost && !lostAck ? (
    <div style={{ position: 'fixed', inset: 0, zIndex: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.55)' }}>
      <div className="glass-strong" style={{ padding: 24, borderRadius: 16, maxWidth: 520 }}>
        <b style={{ color: 'var(--danger)' }}>داده پیشین یافت نشد</b>
        <div style={{ marginTop: 10, lineHeight: 2 }}>
          داده‌های ذخیره‌شده قبلی در این دستگاه قابل بازیابی نیست؛ برنامه اکنون با «داده نمونه» اجرا شده است.
          اگر پشتیبان دارید، از تنظیمات «بازگردانی از فایل» استفاده کنید. روی داده نمونه عملیات مالی ثبت نکنید.
        </div>
        <div className="toolbar" style={{ marginTop: 12 }}>
          <MetalButton icon="check" variant="gold" onClick={() => setLostAck(true)}>متوجه شدم — ادامه با داده نمونه</MetalButton>
        </div>
      </div>
    </div>
  ) : null;

  const activeModule = single?.module || 'dashboard';

  return (
    <div style={{ position: 'relative', height: '100vh', overflow: 'hidden', zIndex: 1 }}>
      {/* پس‌زمینه با کراس‌فید */}
      <div className="bg-layer">
        {prevBg && <img className="bg-img" src={prevBg} alt="" style={{ opacity: 0 }} />}
        <img className="bg-img" src={curBg} alt="پس‌زمینه" style={{ opacity: 1 }} />
        <div className="bg-dim" />
        <div className="bg-tint" />
      </div>

      <div style={{ display: 'flex', height: '100%' }}>
        {/* منوی کناری (راست‌چین) */}
          <aside className="sidebar glass">
            <div className="brand">
              {/* موج ۲ — لوگوی رسمی ترازمان (public/logo.png) جایگزین نشان متنی */}
              <img src="/logo.png" alt="لوگوی ترازمان" style={{ width: '100%', maxWidth: 170, borderRadius: 8, display: 'block' }} />
              <b>ترازمان_ERP</b>
              <span>حسابداری ابری — تم شیشه‌ای و متال</span>
            </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {MENU.map(g => (
              <div key={g.label}>
                <div
                  className="menu-group-head"
                  onClick={() => setOpenGroups(s => { const n = new Set(s); n.has(g.label) ? n.delete(g.label) : n.add(g.label); return n; })}
                >
                  <Icon name={g.icon} size={14} />
                  {g.label}
                  <Icon name={openGroups.has(g.label) ? 'chevD' : 'chevL'} size={12} />
                </div>
                {openGroups.has(g.label) && g.items.map(it => {
                  const isActive = it.module === activeModule || windows.some(w => w.module === it.module && activeWinId === w.id);
                  return (
                    <button
                      key={it.label}
                      className={`menu-item${isActive && !it.soon ? ' active' : ''}${it.soon ? ' disabled' : ''}`}
                      onClick={() => openModule(it.module, it.title, it.params)}
                    >
                      <Icon name={it.icon} />
                      <span>{it.label}</span>
                      {it.soon && <span className="soon">به‌زودی</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="sidebar-foot">
            {longDate(t)}
            <br />
            قوانین مالی و مالیاتی ۱۴۰۵ رعایت شده است
          </div>
        </aside>

        {/* ناحیه فرم‌ها */}
        <div id="desktop-area" style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          {settings.openMode === 'mdi' ? (
            <WindowManager />
          ) : (
            <div className="single-pane glass-strong">
              <div className="single-head">
                <Icon name={MENU.flatMap(g => g.items).find(i => i.module === activeModule)?.icon || 'dashboard'} />
                <b>{MENU.flatMap(g => g.items).find(i => i.module === activeModule)?.label || 'داشبورد'}</b>
                <div className="spacer" />
                <button
                  className="metal-btn metal-icon"
                  title="باز کردن در ویندوز جدید (تغییر حالت)"
                  onClick={() => setSetting({ openMode: 'mdi' })}
                >
                  <Icon name="maximize" size={12} />
                </button>
              </div>
              <div className="single-body" key={activeModule + JSON.stringify(single?.params || {})}>
                {singleComp}
              </div>
            </div>
          )}
        </div>
      </div>

      <Taskbar />

      {toast && (
        <div className={`toast glass-strong`} style={{ color: toast.kind === 'bad' ? 'var(--danger)' : toast.kind === 'info' ? 'var(--accent-2)' : 'var(--ok)' }}>
          {toast.msg}
        </div>
      )}
      {lostModal}

      {/* ---------- موج ۲ — بنرهای هشدار ذخیره‌سازی (DEC-15 دو نمونه / DEC-10 شکست نوشتن) ---------- */}
      {stampVerdict !== 'none' && (
        <div style={{ position: 'fixed', bottom: 66, left: 16, right: 'auto', zIndex: 998, maxWidth: 460, direction: 'rtl' }}>
          <div className="glass-strong" style={{ padding: 14, borderRadius: 12, border: '1px solid var(--danger)' }}>
            <b style={{ color: 'var(--danger)' }}>
              {stampVerdict === 'newer-version' ? 'هشدار نسخه داده' : 'هشدار دو نمونه'}
            </b>
            <div style={{ marginTop: 6, lineHeight: 1.9, fontSize: 12.5 }}>
              {stampVerdict === 'newer-version'
                ? 'این داده با نسخهٔ جدیدتری از برنامه ذخیره شده است. ادامهٔ کار با نسخهٔ قدیمی ممکن است تغییرات نسخهٔ جدید را بازنویسی کند.'
                : 'داده توسط نمونهٔ دیگری از برنامه (پنجره/دستگاه دیگر) تغییر کرده است. ادامهٔ کار و ذخیره در همین نمونه می‌تواند تغییرات آن نمونه را از بین ببرد.'}
            </div>
            <div className="toolbar" style={{ marginTop: 8 }}>
              <MetalButton icon="refresh" onClick={() => { try { location.reload(); } catch {} }}>بازخوانی برنامه</MetalButton>
              <MetalButton icon="x" onClick={() => setStampVerdict('none')}>متوجه شدم</MetalButton>
            </div>
          </div>
        </div>
      )}
      {storageError && (
        <div style={{ position: 'fixed', bottom: 66, left: 16, right: 'auto', zIndex: 997, maxWidth: 460, direction: 'rtl' }}>
          <div className="glass-strong" style={{ padding: 14, borderRadius: 12, border: '1px solid var(--danger)' }}>
            <b style={{ color: 'var(--danger)' }}>ذخیره‌سازی ناموفق</b>
            <div style={{ marginTop: 6, lineHeight: 1.9, fontSize: 12.5 }}>
              آخرین تلاش برای ذخیرهٔ داده شکست خورد (سقف حامل داده پر است یا vault در دسترس نیست).
              تغییرات جدید تا رفع مشکل ذخیره نمی‌شوند — از تنظیمات «خروجی پشتیبان» بگیرید و داده‌های کم‌استفاده (لاگ پیامک/پس‌زمینه سفارشی) را پاک کنید.
            </div>
            <div className="toolbar" style={{ marginTop: 8 }}>
              <MetalButton icon="check" onClick={() => setStorageError(false)}>متوجه شدم</MetalButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
