'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '@/lib/store';
import { MODULES, MENU } from '@/modules/registry';
import WindowManager from './WindowManager';
import Taskbar from './Taskbar';
import Icon from './Icon';
import { longDate, todayJ } from '@/lib/jalali';

const BGS: Record<string, string> = {
  dark: '/bg/dark.png',
  light: '/bg/light.png',
  emerald: '/bg/emerald.png',
};

export default function Desktop() {
  const { settings, setSetting, single, setSingle, windows, activeWinId, openModule, toast } = useStore();
  const [mounted, setMounted] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set(MENU.map(g => g.label)));
  const t = todayJ();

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

  if (!mounted) return <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span>در حال بارگذاری ترازمان بزار_ER...</span></div>;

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
            <b>ترازمان بزار_ER</b>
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
    </div>
  );
}
