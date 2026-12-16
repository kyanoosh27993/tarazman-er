'use client';

import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useStore } from '@/lib/store';
import { faNum, faMoney } from '@/lib/format';
import { todayStr, todayJ, parseJ, fmtJDate, fmtJ, monthLength, firstWeekday, MONTHS, WEEK, longDate, toEnDigits, toFaDigits } from '@/lib/jalali';

/* ---------------- MetalButton ---------------- */
export function MetalButton({ children, variant, size, icon, onClick, disabled, title, type }: {
  children?: React.ReactNode;
  variant?: 'silver' | 'gold' | 'dark' | 'danger' | 'green';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  icon?: string;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
  title?: string;
  type?: 'button' | 'submit';
}) {
  const cls = ['metal-btn'];
  if (variant === 'gold') cls.push('metal-gold');
  if (variant === 'dark') cls.push('metal-dark');
  if (variant === 'danger') cls.push('metal-danger');
  if (variant === 'green') cls.push('metal-green');
  if (size === 'sm') cls.push('metal-sm');
  if (size === 'lg') cls.push('metal-lg');
  if (size === 'icon') cls.push('metal-icon');
  return (
    <button type={type || 'button'} className={cls.join(' ')} onClick={onClick} disabled={disabled} title={title}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/* ---------------- basic inputs ---------------- */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="field"><label>{label}</label>{children}</div>;
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />;
}

/** عدد: جداکننده هزارگان فارسی هنگام نمایش، ذخیره لاتین */
export function NumberInput({ value, onChange, placeholder }: {
  value: number; onChange: (n: number) => void; placeholder?: string;
}) {
  const [txt, setTxt] = useState(value ? String(value) : '');
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setTxt(value ? toFaDigits(value.toLocaleString('en-US')) : '');
  }, [value, focus]);
  return (
    <input
      className="input mono"
      style={{ direction: 'ltr', textAlign: 'left' }}
      placeholder={placeholder}
      value={txt}
      onFocus={() => { setFocus(true); setTxt(value ? String(value) : ''); }}
      onBlur={() => { setFocus(false); setTxt(value ? toFaDigits(value.toLocaleString('en-US')) : ''); }}
      onChange={e => {
        const raw = toEnDigits(e.target.value).replace(/[,،\s]/g, '');
        if (raw && !/^\d*\.?\d*$/.test(raw)) return;
        setTxt(raw);
        onChange(raw ? parseFloat(raw) : 0);
      }}
    />
  );
}

export function Select({ value, onChange, options, placeholder, disabled }: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <select className="select" value={value} onChange={e => onChange(e.target.value)} disabled={disabled}>
      <option value="">{placeholder || '— انتخاب کنید —'}</option>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Badge({ kind, children }: { kind: 'ok' | 'warn' | 'bad' | 'info' | 'dim'; children: React.ReactNode }) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

/* ---------------- Jalali DatePicker ---------------- */
export function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const j = value ? parseJ(value) : todayJ();
    return j || todayJ();
  });
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (open && boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const sel = value ? parseJ(value) : null;
  const days = monthLength(view.jy, view.jm);
  const first = firstWeekday(view.jy, view.jm);
  const t = todayJ();
  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          className="input mono"
          style={{ direction: 'ltr', textAlign: 'left', flex: 1 }}
          value={toFaDigits(value)}
          placeholder="۱۴۰۵/۰۹/۲۴"
          onChange={e => onChange(toEnDigits(e.target.value))}
          onFocus={() => { const j = parseJ(value) || todayJ(); setView(j); }}
        />
        <MetalButton size="icon" icon="calendar" onClick={() => setOpen(o => !o)} title="تقویم شمسی" />
      </div>
      {open && (
        <div className="cal-pop glass-strong">
          <div className="cal-head">
            <MetalButton size="sm" icon="chevR" onClick={() => setView(v => (v.jm === 1 ? { jy: v.jy - 1, jm: 12, jd: 1 } : { jy: v.jy, jm: v.jm - 1, jd: 1 }))} />
            <b>{MONTHS[view.jm - 1]} {toFaDigits(view.jy)}</b>
            <MetalButton size="sm" icon="chevL" onClick={() => setView(v => (v.jm === 12 ? { jy: v.jy + 1, jm: 1, jd: 1 } : { jy: v.jy, jm: v.jm + 1, jd: 1 }))} />
          </div>
          <div className="cal-grid">
            {WEEK.map(w => <div key={w} className="cal-dow">{w[0]}</div>)}
            {Array.from({ length: first }).map((_, i) => <div key={'e' + i} className="cal-day empty" />)}
            {Array.from({ length: days }).map((_, i) => {
              const jd = i + 1;
              const isSel = sel && sel.jy === view.jy && sel.jm === view.jm && sel.jd === jd;
              const isToday = t.jy === view.jy && t.jm === view.jm && t.jd === jd;
              return (
                <button
                  key={jd}
                  className={`cal-day${isSel ? ' sel' : ''}${isToday ? ' today' : ''}`}
                  onClick={() => { onChange(fmtJ(view.jy, view.jm, jd)); setOpen(false); }}
                >{toFaDigits(jd)}</button>
              );
            })}
          </div>
          <div style={{ marginTop: 9, display: 'flex', gap: 6 }}>
            <MetalButton size="sm" onClick={() => { onChange(todayStr()); setOpen(false); }}>امروز</MetalButton>
            <MetalButton size="sm" variant="danger" onClick={() => { onChange(''); setOpen(false); }}>پاک</MetalButton>
            <div className="spacer" />
            <span className="muted" style={{ alignSelf: 'center', fontSize: 10.5 }}>{longDate(t)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="modal-back" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal glass-strong" style={wide ? { width: 'min(920px, 96vw)' } : undefined}>
        <div className="panel-head" style={{ marginBottom: 12 }}>
          <Icon name="spark" />
          {title}
          <div className="spacer" />
          <MetalButton size="icon" icon="x" variant="danger" onClick={onClose} title="بستن" />
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- money helpers ---------------- */
export function Money({ v }: { v: number }) {
  return <span className="money">{faNum(v)}</span>;
}

/** دانلود فایل متنی/CSV/JSON از مرورگر */
export function downloadText(name: string, text: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob(['\ufeff' + text], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function MoneyFa({ v }: { v: number }) {
  return <span>{faMoney(v)}</span>;
}

/* ---------------- panel ---------------- */
export function Panel({ icon, title, children, actions }: { icon?: string; title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="panel glass">
      <div className="panel-head">
        {icon && <Icon name={icon} />}
        {title}
        <div className="spacer" />
        {actions}
      </div>
      {children}
    </div>
  );
}

/* ---------------- stat card ---------------- */
/* onClick: کلیک‌پذیری داشبورد (بند ۳) — کلیک کارت → پنجره جزئیات با openMode کاربر */
export function StatCard2({ icon, label, value, hint, onClick, title }: { icon: string; label: string; value: number; hint?: string; onClick?: () => void; title?: string }) {
  return (
    <div className="stat-card glass" onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
      title={title || (onClick ? 'برای جزئیات کلیک کنید' : undefined)}>
      <span className="stat-label">{icon && <Icon name={icon} size={13} />} {label}</span>
      <span className="stat-value">{faNum(value)}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

/* ---------------- confirm hook ---------------- */
export function useConfirm() {
  const showToast = useStore(s => s.showToast);
  return (msg: string) => window.confirm(msg) ? Promise.resolve(true) : Promise.resolve(false);
}
