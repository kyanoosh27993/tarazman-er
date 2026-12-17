'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toEnDigits } from '@/lib/jalali';

/**
 * SearchableSelect — قانون بند ۲:
 * هر لیست کشویی برنامه باید جستجوی زیررشته‌ای «از هر جای متن» داشته باشد
 * (یافتن مشتری از بین هزار مورد با بخشی از نام/کد/تلفن).
 *
 * این کامپوننت با همان کلاس `.select` رندر می‌شود تا ابعاد و ظاهر فرم‌ها
 * دقیقاً مثل Select عادی بماند (طراحی فرم‌ها به هم نمی‌ریزد) و جستجو در
 * label + فیلدهای فرعی (keywords: کد، تلفن، آدرس و…) انجام می‌شود.
 */

export type SearchOption = {
  value: string;
  label: string;
  /** فیلدهای فرعی قابل جستجو (کد، تلفن، شناسه ملی، آدرس و…) */
  keywords?: string[];
};

export default function SearchableSelect({ value, onChange, options, placeholder, disabled }: {
  value: string;
  onChange: (v: string) => void;
  options: SearchOption[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = options.find(o => o.value === value);

  // بستن با کلیک بیرون
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (open && boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  /* ریشه‌کنی مشکل پوشیده‌شدن دراپ‌داون (اصلاح موج ۶):
     هر پنل .glass با backdrop-filter یک stacking context مستقل می‌سازد و پنلِ بعدیِ DOM
     روی دراپ‌داونِ پنلِ قبلی نقاشی می‌شود (حتی با z-index 80). راه‌حل: هنگام باز بودن
     لیست، پنل میزبان بالاتر از پنل‌های مجاور قرار می‌گیرد و با بستن برمی‌گردد. */
  useEffect(() => {
    const host = boxRef.current?.closest('.panel.glass') as HTMLElement | null;
    if (!host) return;
    const prevZ = host.style.zIndex, prevPos = host.style.position;
    if (open) { host.style.zIndex = '30'; host.style.position = 'relative'; }
    return () => { host.style.zIndex = prevZ; host.style.position = prevPos; };
  }, [open]);

  const filtered = useMemo(() => {
    const nq = toEnDigits(q).toLowerCase().trim();
    if (!nq) return options;
    return options.filter(o =>
      (o.label + ' ' + (o.keywords || []).join(' ')).toLowerCase().includes(nq)
    );
  }, [options, q]);

  // اسکرول خودکار به مورد هایلایت‌شده
  useEffect(() => {
    if (open && listRef.current && listRef.current.children[hi]) {
      (listRef.current.children[hi] as HTMLElement).scrollIntoView({ block: 'nearest' });
    }
  }, [hi, open]);

  const openList = () => {
    if (disabled) return;
    setOpen(true);
    setQ('');
    setHi(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const commit = (v: string) => { onChange(v); setOpen(false); };

  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="select"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={placeholder || 'انتخاب'}
        style={{
          width: '100%', textAlign: 'right', cursor: disabled ? 'default' : 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6,
        }}
      >
        <span style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
          {selected ? selected.label : (placeholder || '— انتخاب کنید —')}
        </span>
        <span style={{ opacity: 0.55, fontSize: 10, flexShrink: 0 }}>▼</span>
      </button>

      {open && (
        <div
          className="glass-strong"
          style={{
            position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 80,
            borderRadius: 12, padding: 8, boxShadow: '0 18px 40px rgba(0,0,0,.35)',
          }}
        >
          <input
            ref={inputRef}
            className="input"
            placeholder="جستجو در همه فیلدها…"
            value={q}
            onChange={e => { setQ(e.target.value); setHi(0); }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, Math.max(filtered.length - 1, 0))); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
              else if (e.key === 'Enter') { e.preventDefault(); if (filtered[hi]) commit(filtered[hi].value); }
              else if (e.key === 'Escape') { setOpen(false); }
            }}
            style={{ marginBottom: 6 }}
          />
          <div ref={listRef} role="listbox" aria-label="گزینه‌ها" style={{ maxHeight: 220, overflowY: 'auto' }}>
            {filtered.length === 0 && (
              <div className="muted" style={{ padding: '8px 6px' }}>موردی یافت نشد</div>
            )}
            {filtered.map((o, i) => (
              <div
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                onMouseEnter={() => setHi(i)}
                onClick={() => commit(o.value)}
                style={{
                  padding: '7px 9px', borderRadius: 9, cursor: 'pointer',
                  background: i === hi ? 'rgba(255,255,255,.10)' : 'transparent',
                  fontWeight: o.value === value ? 700 : 400,
                }}
              >
                {o.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
