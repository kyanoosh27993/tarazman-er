'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useStore, WinState } from '@/lib/store';
import { MODULES, MENU } from '@/modules/registry';
import { MetalButton } from './ui';
import Icon from './Icon';

function findIcon(module: string): string {
  for (const g of MENU) {
    const it = g.items.find(i => i.module === module);
    if (it) return it.icon;
  }
  return 'doc';
}

function Window({ w, active }: { w: WinState; active: boolean }) {
  const { focusWindow, closeWindow, minimize, toggleMax, moveWindow, resizeWindow, settings } = useStore();
  const [closing, setClosing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const resizeRef = useRef<{ sx: number; sy: number; w: number; h: number } | null>(null);

  const Comp = MODULES[w.module] || MODULES.soon;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (dragRef.current) {
        const container = document.getElementById('desktop-area');
        const rect = container?.getBoundingClientRect();
        const maxX = (rect?.width || window.innerWidth) - 120;
        const maxY = (rect?.height || window.innerHeight) - 60;
        moveWindow(w.id, Math.max(6, Math.min(maxX, e.clientX - dragRef.current.dx)), Math.max(6, Math.min(maxY, e.clientY - dragRef.current.dy)));
      }
      if (resizeRef.current) {
        const r = resizeRef.current;
        resizeWindow(w.id, Math.max(380, r.w + (e.clientX - r.sx)), Math.max(240, r.h + (e.clientY - r.sy)));
      }
    };
    const onUp = () => {
      if (dragRef.current) { dragRef.current = null; setDragging(false); }
      resizeRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [w.id, moveWindow, resizeWindow]);

  const startDrag = (e: React.PointerEvent) => {
    if (w.max) return;
    focusWindow(w.id);
    dragRef.current = { dx: e.clientX - w.x, dy: e.clientY - w.y };
    setDragging(true);
  };
  const startResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (w.max) return;
    focusWindow(w.id);
    resizeRef.current = { sx: e.clientX, sy: e.clientY, w: w.w, h: w.h };
  };
  const doClose = () => {
    if (!settings.animations) { closeWindow(w.id); return; }
    setClosing(true);
    setTimeout(() => closeWindow(w.id), 210);
  };

  const rect = w.max ? { x: 0, y: 0, w: undefined as any, h: undefined as any } : { x: w.x, y: w.y, w: w.w, h: w.h };

  return (
    <div
      className={`win glass-strong ${closing ? 'win-out' : 'win-in'} ${w.min ? 'minimized' : ''} ${dragging ? 'dragging' : ''}`}
      style={{
        left: rect.x, top: rect.y,
        width: w.max ? '100%' : rect.w,
        height: w.max ? '100%' : rect.h,
        zIndex: w.z,
        opacity: active ? 1 : 0.94,
      }}
      onPointerDown={() => !active && focusWindow(w.id)}
    >
      <div className="win-head" onPointerDown={startDrag} onDoubleClick={() => toggleMax(w.id)}>
        <Icon name={findIcon(w.module)} />
        <span className="win-title">{w.title}</span>
        <div className="win-controls" onPointerDown={e => e.stopPropagation()}>
          <MetalButton size="icon" icon="minus" title="کوچک‌نمایی" onClick={() => minimize(w.id)} />
          <MetalButton size="icon" icon={w.max ? 'restore' : 'maximize'} title={w.max ? 'بازگردانی اندازه' : 'بزرگ‌نمایی'} onClick={() => toggleMax(w.id)} />
          <MetalButton size="icon" icon="x" variant="danger" title="بستن" onClick={doClose} />
        </div>
      </div>
      <div className="win-body">
        <Comp params={w.params} />
      </div>
      {!w.max && (
        <div
          onPointerDown={startResize}
          style={{ position: 'absolute', bottom: 0, left: 0, width: 18, height: 18, cursor: 'nwse-resize', zIndex: 5 }}
          title="تغییر اندازه"
        >
          <svg width="16" height="16" style={{ position: 'absolute', bottom: 1, left: 1 }} viewBox="0 0 16 16" stroke="rgba(255,255,255,.5)" strokeWidth="1.5">
            <path d="M14 6L6 14M14 10l-4 4" fill="none" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}

export default function WindowManager() {
  const windows = useStore(s => s.windows);
  const activeWinId = useStore(s => s.activeWinId);
  return (
    <>
      {windows.map(w => <Window key={w.id} w={w} active={activeWinId === w.id} />)}
    </>
  );
}
