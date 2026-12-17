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
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
