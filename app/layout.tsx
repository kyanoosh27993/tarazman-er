import type { Metadata } from 'next';
import './globals.css';
import 'vazirmatn/Vazirmatn-font-face.css';

export const metadata: Metadata = {
  title: 'ترازمان_ERP — حسابداری و مالی یکپارچه',
  description: 'نرم‌افزار حسابداری با تم شیشه‌ای و متال، تقویم هجری شمسی و قوانین مالی ۱۴۰۵',
  /* لوگوی رسمی ترازمان — نشان بین‌هایت (موج ۲) */
  icons: {
    icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/logo.png', type: 'image/png', sizes: '512x512' }],
    apple: [{ url: '/logo.png' }],
  },
  /* ممیزی v7.1.0 (A-04) — CSP برای static export + Electron (app://local):
     - همه‌چیز از self (فایل‌های هم‌origin)؛ بدون unsafe-eval
     - img: self + data: (پس‌زمینه سفارشی data-URL از Settings) + blob: (FileReader)
     - connect-src 'self' — برنامه آفلاین است؛ هیچ فراخوانی شبکه‌ای مجاز نیست
     - frame-ancestors/object-src/base-uri/form-action قفل کامل
     اسکریپت‌های inline هاییدریشن Next با هش SHA-256 پس از build اضافه می‌شوند
     (scripts/csp-inline-hash.mjs — wired به npm run build)؛ بدون unsafe-inline/unsafe-eval.
     style-src بدون unsafe-inline — استایل‌های inline React attribute هستند و CSP شامل‌شان نیست. */
  other: {
    'Content-Security-Policy': [
      "default-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "worker-src 'self' blob:",
    ].join('; '),
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
