'use client';

import React from 'react';
import { MetalButton, Panel } from '@/components/ui';
import Icon from '@/components/Icon';

export default function ComingSoon({ params }: { params?: any }) {
  const m = params || {};
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel icon={m.icon || 'clock'} title={m.title || 'ماژول در دست ساخت'}>
        <div className="hint-box" style={{ fontSize: 13, lineHeight: 2.2 }}>
          این ماژول طبق نقشه راه <b>ماژول به ماژول</b> ساخته می‌شود. مستندات کامل فرم‌ها، فیلدها و محاسبات آن از مطالعه مستندات فنی هر ماژول
          در مخزن GitHub (پوشه docs) آماده است و در نسخه بعدی برنامه پیاده‌سازی می‌شود.
        </div>
        {m.bullets && (
          <ul style={{ lineHeight: 2.2, fontSize: 13 }}>
            {m.bullets.map((b: string, i: number) => <li key={i}>{b}</li>)}
          </ul>
        )}
        <div className="toolbar">
          <MetalButton icon="info" variant="dark">نسخه بعدی</MetalButton>
        </div>
      </Panel>
    </div>
  );
}
