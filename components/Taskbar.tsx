'use client';

import React, { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { MENU, MODULES } from '@/modules/registry';
import Icon from './Icon';
import { toFaDigits, longDate, todayJ, WEEK } from '@/lib/jalali';

function findIcon(module: string): string {
  for (const g of MENU) {
    const it = g.items.find(i => i.module === module);
    if (it) return it.icon;
  }
  return 'doc';
}

export default function Taskbar() {
  const { windows, activeWinId, focusWindow, minimize, openModule, settings, single } = useStore();
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const t = todayJ();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return (
    <div className="taskbar glass-strong">
      {settings.openMode === 'mdi' ? (
        <>
          {windows.map(w => (
            <button
              key={w.id}
              className={`task-chip${activeWinId === w.id ? ' active' : ''}${w.min ? ' hidden-win' : ''}`}
              onClick={() => (activeWinId === w.id && !w.min ? minimize(w.id) : focusWindow(w.id))}
              title={w.title}
            >
              <Icon name={findIcon(w.module)} />
              <span>{w.title}</span>
            </button>
          ))}
          {!windows.length && <span className="muted" style={{ padding: '0 8px' }}>فرمی باز نیست — از منو انتخاب کنید</span>}
        </>
      ) : (
        <span className="task-chip active" style={{ cursor: 'default' }}>
          <Icon name={single?.module ? (MENU.flatMap(g => g.items).find(i => i.module === single.module)?.icon || 'doc') : 'dashboard'} />
          <span>{MENU.flatMap(g => g.items).find(i => i.module === single?.module)?.label || 'داشبورد'}</span>
        </span>
      )}
      <div className="spacer" />
      <button className="task-chip" onClick={() => openModule('settings', 'تنظیمات')} title="تنظیمات">
        <Icon name="gear" />
      </button>
      <div className="clock">
        <b>{toFaDigits(timeStr)}</b>
        <span>{longDate(t)}</span>
      </div>
    </div>
  );
}
