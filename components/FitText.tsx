'use client';

import React, { useEffect, useRef } from 'react';

/**
 * FitText — قانون بند ۱ (shrink-to-fit ۰ تا ۱۰۰):
 * متن باید کامل و بدون شکستگی در کادر خود جا شود؛ اگر متن از کادر پهن‌تر باشد،
 * اندازه فونت به‌صورت خودکار تا رسیدن به جا شدن کامل کاهش می‌یابد
 * (با ResizeObserver روی کادر والد + resize پنجره، دوباره اندازه‌گیری می‌شود).
 *
 * CSS سراسری `.fit` و `.fit-cell` نیز در اولین استفاده به صفحه تزریق می‌شود
 * تا جدول‌ها/گزارش‌ها/داشبورد بتوانند بدون تغییر globals.css از آن استفاده کنند.
 */

const FIT_CSS = `
.fit{display:inline-block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom;}
.fit-cell{overflow:hidden;white-space:nowrap;}
th.fit-cell,td.fit-cell{max-width:1px;width:auto;}
`;

export default function FitText({ children, className, style, minPx = 8 }: {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  /** کوچک‌ترین اندازه فونت مجاز (پیش‌فرض ۸px — بند ۱ اجازه کاهش تا صفر را می‌دهد ولی زیر ۸px ناخوانا است) */
  minPx?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // تزریق یک‌باره CSS سراسری
    const styleId = 'tarazman-fit-css';
    if (!document.getElementById(styleId)) {
      const st = document.createElement('style');
      st.id = styleId;
      st.textContent = FIT_CSS;
      document.head.appendChild(st);
    }

    const fit = () => {
      const parent = el.parentElement as HTMLElement | null;
      if (!parent) return;
      el.style.fontSize = '';
      const avail = parent.clientWidth;
      const need = el.scrollWidth;
      if (avail > 0 && need > avail) {
        const base = parseFloat(getComputedStyle(el).fontSize) || 13;
        const scale = Math.max(minPx / (base || 13), avail / need);
        const next = Math.max(minPx, Math.floor(base * scale * 10) / 10);
        el.style.fontSize = next + 'px';
      }
    };
    fit();

    const ro = new ResizeObserver(() => fit());
    if (el.parentElement) ro.observe(el.parentElement);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [children, minPx]);

  return (
    <span ref={ref} className={`fit${className ? ' ' + className : ''}`} style={style} title={typeof children === 'string' ? children : undefined}>
      {children}
    </span>
  );
}
