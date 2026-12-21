'use client';

import React from 'react';
import Dashboard from './Dashboard';
import ChartOfAccounts from './ChartOfAccounts';
import SanadModule from './Sanad';
import Treasury from './Treasury';
import Checks from './Checks';
import PettyCash from './PettyCash';
import Items from './Items';
import Partners from './Partners';
import Invoices from './Invoices';
import Proforma from './Proforma';
import Payroll from './Payroll';
import Moadian from './Moadian';
import InventoryCount from './InventoryCount';
import Reminders from './Reminders';
import Sms from './Sms';
import Woo from './Woo';
import Reports from './Reports';
import Settings from './Settings';
import Verifiers from './Verifiers';
import UsersRoles from './UsersRoles';
import Warehouses from './Warehouses';
import Production from './Production';
import Currencies from './Currencies';
import YearEnd from './YearEnd';
import YearCompare from './YearCompare';
import AccountReview from './AccountReview';
import Ledger from './Ledger';
import FloatReport from './FloatReport';
import Guarantees from './Guarantees';
import Checkbooks from './Checkbooks';
import DailyConsolidated from './DailyConsolidated';
import ComingSoon from './ComingSoon';
import Financials from './Financials';
import AuditLog from './AuditLog';
import TaxCenter from './TaxCenter';
import Hr from './Hr';
import BankRecon from './BankRecon';
import Purchasing from './Purchasing';
import Smart from './Smart';

export type ModuleComp = (props: { params?: any }) => React.ReactNode;

export const MODULES: Record<string, ModuleComp> = {
  dashboard: () => <Dashboard />,
  accounts: () => <ChartOfAccounts />,
  sanad: (p) => <SanadModule params={p?.params} />,
  dailyconsol: () => <DailyConsolidated />,
  treasury: (p) => <Treasury params={p?.params} />,
  checks: (p) => <Checks params={p?.params} />,
  petty: (p) => <PettyCash params={p?.params} />,
  items: () => <Items />,
  partners: () => <Partners />,
  invoice: (p) => <Invoices params={p?.params} />,
  proforma: (p) => <Proforma params={p?.params} />,
  payroll: () => <Payroll />,
  moadian: () => <Moadian />,
  invcount: () => <InventoryCount />,
  reminders: () => <Reminders />,
  sms: () => <Sms />,
  woo: () => <Woo />,
  reports: (p) => <Reports params={p?.params} />,
  financials: () => <Financials />,
  auditlog: () => <AuditLog />,
  tax: () => <TaxCenter />,
  hr: () => <Hr />,
  bankrecon: () => <BankRecon />,
  purchasing: () => <Purchasing />,
  smart: () => <Smart />,
  ledger: (p) => <Ledger params={p?.params} />,
  floatrep: (p) => <FloatReport />,
  accreview: (p) => <AccountReview params={p?.params} />,
  guarantees: () => <Guarantees />,
  checkbooks: (p) => <Checkbooks params={p?.params} />,
  verifiers: () => <Verifiers />,
  users: () => <UsersRoles />,
  warehouses: (p) => <Warehouses params={p?.params} />,
  production: (p) => <Production params={p?.params} />,
  currencies: () => <Currencies />,
  yearend: () => <YearEnd />,
  yearcompare: () => <YearCompare />,
  settings: () => <Settings />,
  soon: (p) => <ComingSoon params={p?.params} />,
};

export type MenuItem = { label: string; module: string; title: string; icon: string; params?: any; soon?: boolean };
export type MenuGroup = { label: string; icon: string; items: MenuItem[] };

export const MENU: MenuGroup[] = [
  {
    label: 'میز کار', icon: 'dashboard',
    items: [
      { label: 'داشبورد', module: 'dashboard', title: 'داشبورد', icon: 'dashboard' },
      { label: 'یادآوری', module: 'reminders', title: 'یادآوری', icon: 'bell' },
      { label: 'دفتر رخدادها (Audit)', module: 'auditlog', title: 'دفتر رخدادها — Audit Trail', icon: 'clock' },
      { label: 'منابع انسانی (HR)', module: 'hr', title: 'لایه HR — پرونده/تسویه/بیمه', icon: 'users' },
    ],
  },
  {
    label: 'حسابداری', icon: 'doc',
    items: [
      { label: 'کدینگ حساب‌ها', module: 'accounts', title: 'کدینگ حساب‌ها', icon: 'tree' },
      { label: 'مرور حساب‌ها', module: 'accreview', title: 'مرور حساب‌ها', icon: 'search' },
      { label: 'سند دستی', module: 'sanad', title: 'سند دستی', icon: 'doc' },
      { label: 'سند تجمیعی روزانه', module: 'dailyconsol', title: 'سند تجمیعی روزانه (موج ۸)', icon: 'journal' },
      { label: 'دفتر روزنامه', module: 'reports', title: 'دفتر روزنامه', icon: 'journal', params: { tab: 'journal' } },
      { label: 'تراز آزمایشی', module: 'reports', title: 'تراز آزمایشی', icon: 'scale', params: { tab: 'trial' } },
      { label: 'صورت‌های مالی (ترازنامه/سود و زیان)', module: 'financials', title: 'صورت‌های مالی استاندارد', icon: 'chart' },
      { label: 'بستن سال مالی', module: 'yearend', title: 'بستن سال مالی — زنجیرهٔ سود و زیان/اختتامیه/افتتاحیه', icon: 'exchange' },
      { label: 'مقایسه سال‌های مالی', module: 'yearcompare', title: 'گزارش مقایسه‌ای بین سال‌های مالی', icon: 'chart' },
      { label: 'مرکز مالیات', module: 'tax', title: 'مرکز مالیات — چک‌لیست/۱۰۴/جرایم', icon: 'stamp' },
      { label: 'مغایرت‌گیری بانکی', module: 'bankrecon', title: 'مغایرت‌گیری بانکی', icon: 'bank' },
      { label: 'خرید و تدارکات', module: 'purchasing', title: 'درخواست خرید و مقایسه فروشندگان', icon: 'cart' },
      { label: 'هوشمندسازی', module: 'smart', title: 'هوشمندسازی — ناهنجاری/پیشنهاد خرید/تکراری‌ها', icon: 'spark' },
    ],
  },
  {
    label: 'خزانه‌داری', icon: 'wallet',
    items: [
      { label: 'دریافت', module: 'treasury', title: 'دریافت', icon: 'receive', params: { kind: 'receive' } },
      { label: 'پرداخت', module: 'treasury', title: 'پرداخت', icon: 'pay', params: { kind: 'pay' } },
      { label: 'چک‌های دریافتی', module: 'checks', title: 'چک‌های دریافتی', icon: 'check', params: { kind: 'incoming' } },
      { label: 'چک‌های پرداختی', module: 'checks', title: 'چک‌های پرداختی', icon: 'check', params: { kind: 'outgoing' } },
      { label: 'دسته‌چک‌ها', module: 'checkbooks', title: 'دسته‌چک‌ها', icon: 'box' },
      { label: 'اسناد تضمینی', module: 'guarantees', title: 'اسناد تضمینی (انتظامی)', icon: 'lock' },
      { label: 'تنخواه', module: 'petty', title: 'تنخواه', icon: 'wallet' },
    ],
  },
  {
    label: 'خرید و فروش', icon: 'cart',
    items: [
      { label: 'کالا و خدمات', module: 'items', title: 'کالا و خدمات', icon: 'box' },
      { label: 'انبارها و حواله', module: 'warehouses', title: 'انبارها و حواله انبار', icon: 'warehouse' },
      { label: 'تولید و ریسیپی', module: 'production', title: 'تولید و ریسیپی (بند ۲۲)', icon: 'spark' },
      { label: 'طرف حساب‌ها', module: 'partners', title: 'طرف حساب‌ها', icon: 'users' },
      { label: 'فاکتور فروش', module: 'invoice', title: 'فاکتور فروش', icon: 'cart', params: { kind: 'sell' } },
      { label: 'فاکتور خرید', module: 'invoice', title: 'فاکتور خرید', icon: 'box', params: { kind: 'buy' } },
      { label: 'پیش‌فاکتور فروش', module: 'proforma', title: 'پیش‌فاکتور فروش', icon: 'doc', params: { kind: 'sell' } },
      { label: 'پیش‌فاکتور خرید', module: 'proforma', title: 'پیش‌فاکتور خرید', icon: 'doc', params: { kind: 'buy' } },
    ],
  },
  {
    label: 'گزارش‌ها', icon: 'chart',
    items: [
      { label: 'گردش حساب', module: 'ledger', title: 'گردش حساب', icon: 'tree' },
      { label: 'تراز تفصیلی دوگانه', module: 'floatrep', title: 'تراز تفصیلی دوگانه', icon: 'layers' },
      { label: 'گزارش کامل چک‌ها', module: 'checkbooks', title: 'گزارش کامل چک‌ها', icon: 'check', params: { tab: 'report' } },
    ],
  },
  {
    label: 'ماژول‌های سطح قدرتمند', icon: 'spark',
    items: [
      { label: 'حقوق و دستمزد', module: 'payroll', title: 'حقوق و دستمزد', icon: 'building' },
      { label: 'سامانه مودیان', module: 'moadian', title: 'سامانه مودیان', icon: 'globe' },
      { label: 'انبارگردانی', module: 'invcount', title: 'انبارگردانی', icon: 'layers' },
      { label: 'پیامک', module: 'sms', title: 'پیامک', icon: 'sms' },
      { label: 'ووکامرس', module: 'woo', title: 'ووکامرس', icon: 'plug' },
    ],
  },
  {
    label: 'سیستم', icon: 'gear',
    items: [
      { label: 'ارز و ثبات ارزی', module: 'currencies', title: 'ارز و ثبات ارزی', icon: 'coins' },
      { label: 'تأییدکنندگان خروجی', module: 'verifiers', title: 'تأییدکنندگان خروجی', icon: 'stamp' },
      { label: 'کاربران و نقش‌ها', module: 'users', title: 'کاربران و نقش‌ها', icon: 'users' },
      { label: 'تنظیمات', module: 'settings', title: 'تنظیمات', icon: 'gear' },
    ],
  },
];
