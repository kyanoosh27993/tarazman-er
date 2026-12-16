import type { Metadata } from 'next';
import './globals.css';
import 'vazirmatn/Vazirmatn-font-face.css';

export const metadata: Metadata = {
  title: 'ترازمان_ERP — حسابداری و مالی یکپارچه',
  description: 'نرم‌افزار حسابداری با تم شیشه‌ای و متال، تقویم هجری شمسی و قوانین مالی ۱۴۰۵',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
