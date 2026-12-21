'use client';

import { create } from 'zustand';
import { persist, PersistStorage } from 'zustand/middleware';
import { createDebouncedWriter, PERSIST_DEBOUNCE_MS } from './persistDebounce';
import {
  Account, Sanad, TreasuryDoc, Item, Partner, Invoice, CheckDoc, PettyDoc,
  Employee, PayrollRun, Proforma, InvCount, MoadianDoc, Reminder,
  FloatGroup, FloatAccount, Verifier, Role, User, CompanyInfo,
  Warehouse, WareMove, CurrencyRate, SmsCfg, GuaranteeDoc, CheckbookDoc, ProductionDoc,
  ItemGroup, ItemSub, ItemCat,
  FiscalYear,
  uid, newSanadNo, sanadFromDraft, RowDraft, AccMap, DEFAULT_CODES, findAccByCode, AuditEntry, logAudit,
  PurchaseRequest,
  newAatf, ensureAatf, itemChain, nextItemCode, assertSanadBalanced, AttDay, hashPassword,
  openFiscalYearOfDate,
} from './rules';
import { todayStr, todayJ, fmtJ } from './jalali';
import {
  APP_VERSION, DataStamp, makeDataStamp, extractStamp, decideStampConflict,
  injectStamp, semverGreater, persistPartialize, PERSIST_UI_KEYS, StampVerdict, SCHEMA_VERSION,
} from './dataStamp';
import { EntityCache, buildDataFromRows } from './dbSchema';

export type Settings = {
  openMode: 'mdi' | 'single';
  theme: 'dark' | 'light' | 'emerald' | 'violet' | 'sunset';
  bgId: string;
  customBg: string;
  blur: number;
  dim: number;
  animations: boolean;
  vatRate: number;
  eightLevel: boolean;
  lockSanads: boolean;   // افزونه LOCK_SANADS بسته ۴ — قفل خودکار اسناد خودکار
  perpetual: boolean;    // سیستم انبار دائمی — حسابداری معکوس فاکتور فروش
  currentUserId: string; // کاربر فعال (مدل نقش‌ها و پرمیشن‌ها)
  accent: string;        // رنگ اکستن قابل شخصی‌سازی
  currency: 'ریال' | 'تومان';
  cogsMethod: 'avg' | 'last'; // میانگین موزون یا آخرین بهای خرید
  allowNegativeStock: boolean; // ممیزی v7.5.0 (فاز ۱ — P0/QA-04): ممنوعیت موجودی منفی — پیش‌فرض امن false؛ فعال‌سازی فقط با مدیر + ثبت Audit (بند ۲.۳ فرمان)
};

export type WinState = {
  id: string; module: string; title: string; params?: any;
  x: number; y: number; w: number; h: number;
  min: boolean; max: boolean; z: number;
  prev?: { x: number; y: number; w: number; h: number };
};

export type SmsMsg = { id: string; date: string; phone: string; text: string; ok: boolean };
export type WooCfg = { url: string; key: string; secret: string; enabled: boolean; lastSync: string };
export type SmsMsgBase = { id: string; date: string; phone: string; text: string; ok: boolean };

export type Data = {
  accounts: Account[];
  sanads: Sanad[];
  treasuries: TreasuryDoc[];
  items: Item[];
  partners: Partner[];
  invoices: Invoice[];
  checks: CheckDoc[];
  petty: PettyDoc[];
  employees: Employee[];
  payrolls: PayrollRun[];
  proformas: Proforma[];
  invCounts: InvCount[];
  moadian: MoadianDoc[];
  reminders: Reminder[];
  smsLog: SmsMsg[];
  wooCfg: WooCfg;
  /* فاز ۳ */
  floatGroups: FloatGroup[];   // گروه‌های تفصیلی دوگانه
  floats: FloatAccount[];      // تفصیلی‌های شناور (ابعاد ۵ تا ۸)
  verifiers: Verifier[];       // تأییدکنندگان خروجی (FORM_VERIFIERS)
  roles: Role[];               // نقش‌ها (ROLES)
  users: User[];               // کاربران
  company: CompanyInfo;        // مشخصات کسب‌وکار برای سربرگ خروجی رسمی
  /* فاز ۴ */
  warehouses: Warehouse[];     // انبارهای متعدد
  wareMoves: WareMove[];       // رسید/حواله مصرفی/انتقال انبار
  currencies: CurrencyRate[];  // نرخ ارزها (ثبات ارزی)
  smsCfg: SmsCfg;              // تنظیمات وب‌سرویس پیامک
  /* موج ۵ — بندهای ۱۷/۱۸/۱۹ */
  guarantees: GuaranteeDoc[];  // اسناد تضمینی (چک/سفته/ضمانت‌نامه) در انتظامی
  checkbooks: CheckbookDoc[];  // دسته‌چک‌ها و وضعیت برگ‌ها
  /* موج ۹ — بند ۲۲ بخش دوم */
  productions: ProductionDoc[]; // دستورات تولید (حواله مواد + رسید محصول + سند خودکار)
  /* موج ۲ پلن ۰۲ — کدینگ سه‌سطحی کالا و خدمات */
  itemGroups: ItemGroup[];      // گروه‌های کالا و خدمات (مثل حساب کل)
  itemSubs: ItemSub[];          // زیرگروه‌ها (مثل کل)
  itemCats: ItemCat[];          // دسته‌ها با سرفصل‌های مالی (مثل معین)
  auditLog: AuditEntry[];       // موج ۴ (DEC-18 — رفع T-R21-01): دفتر رخدادها (کی/چه‌زمانی/چه کرد)
  purchaseRequests: PurchaseRequest[]; // موج ۶ (DEC-25): درخواست خرید و استعلام فروشندگان
  /* ممیزی v7.5.0 فاز ۳ (GAP-01): سال‌های مالی + سال مالی فعال — با fillMissing سازگار */
  fiscalYears: FiscalYear[];
  activeFiscalYearId: string;
  /* موج ۸ پلن ۰۲ — تائید روز اسناد تجمیعی */
  dayConfirms: { id: string; date: string; kind: string; sig: string; at: string; by: string }[];
  /* موج ۱ — حضور حداقلی (DEC-33 جزء؛ رفع T-R35-003): مبنای اشتقاق روز کارکرد لیست حقوق */
  attendance: AttDay[];
  counters: { sanad: number; sell: number; buy: number; sellRet: number; buyRet: number; treasury: number; petty: number; proforma: number; invCount: number; moadian: number; sms: number; ware: number; guar: number; checkbook: number; production: number };
};

export type Toast = { msg: string; kind: 'ok' | 'bad' | 'info' } | null;

export type Store = {
  ready: boolean;
  /** موج ۱ (DEC-01): وضعیت قفل برنامه — هنگام هر بارگذاری قفل است؛ با رمز باز می‌شود (حفاظت پایه محلی — رأی D2) */
  locked: boolean;
  /** موج ۱ (رفع T-R50-2): داده قبلی یافت نشد اما نشانه‌های استفاده قبلی وجود داشت — مودال بازیابی */
  dataLost: boolean;
  /** موج ۲ (DEC-15 — رفع T-R01-01): نمونهٔ دیگری از برنامه داده را نوشته است — هشدار دو نمونه */
  stampVerdict: StampVerdict;
  /** موج ۲ (DEC-10 — رفع T-R50-3): نوشتن حامل داده ناموفق بوده (پر شدن سقف/خطای vault) — هشدار صریح */
  storageError: boolean;
  settings: Settings;
  data: Data;
  windows: WinState[];
  zTop: number;
  activeWinId: string | null;
  single: { module: string; params?: any } | null;
  toast: Toast;
  setSetting: (k: Partial<Settings>) => void;
  setLocked: (locked: boolean) => void;
  setStampVerdict: (v: StampVerdict) => void;
  setStorageError: (v: boolean) => void;
  /** موج ۴ (DEC-18 — رفع T-R21-01): ثبت رخداد در دفتر audit — کی/چه‌زمانی/چه کرد */
  audit: (action: 'create' | 'edit' | 'delete' | 'status', entity: string, entityId: string, detail?: string) => void;
  showToast: (msg: string, kind?: 'ok' | 'bad' | 'info') => void;
  openModule: (module: string, title: string, params?: any) => void;
  closeWindow: (id: string) => void;
  /** ممیزی v7.5.0 (BUG-750-03): بستن همهٔ پنجره‌ها پس از جایگزینی اتمیک داده (restore) —
      فرم‌های باز به data کهنه اشاره می‌کنند؛ بستن اجباری = شروع تمیز، بدون حالت بی‌صدا */
  closeAllWindows: () => void;
  focusWindow: (id: string) => void;
  minimize: (id: string) => void;
  toggleMax: (id: string) => void;
  moveWindow: (id: string, x: number, y: number) => void;
  resizeWindow: (id: string, w: number, h: number) => void;
  setSingle: (module: string, params?: any) => void;
  setData: (d: Partial<Data>) => void;
  /** ممیزی v7.2.0 (P1-04) — جایگزینی اتمیک داده+تنظیمات در یک نوشتن persist؛
   *  بسته‌شدن برنامه بین دو تغییر باعث نیمه‌کاره ماندن Restore نمی‌شود */
  restoreAll: (nextSettings: Partial<Settings> | null, nextData: Data) => void;
  resetData: (empty: boolean) => void;
};

/* ---------- seed ---------- */

function acc(id: string, code: string, title: string, level: number, parentId: string | null, group: Account['group'], kind: Account['kind'] = 'both'): Account {
  return { id, code, title, level, parentId, group, kind, isLeaf: level >= 4 };
}

export function seedAccounts(): Account[] {
  // گروه‌ها (سطح ۱) و کل‌ها (سطح ۲) مطابق کدینگ استاندارد گروه/کل
  const a = (id: string, code: string, title: string, level: number, parentId: string | null, group: Account['group'], kind: Account['kind'] = 'both') =>
    ({ id, code, title, level, parentId, group, kind, isLeaf: false } as Account);
  const g1 = a('g1', '1', 'دارایی‌ها', 1, null, 'asset', 'debtor');
  const g2 = a('g2', '2', 'بدهی‌ها', 1, null, 'liability', 'creditor');
  const g3 = a('g3', '3', 'حقوق صاحبان سرمایه', 1, null, 'equity', 'creditor');
  const g4 = a('g4', '4', 'درآمدها', 1, null, 'income', 'creditor');
  const g5 = a('g5', '5', 'هزینه‌ها', 1, null, 'expense', 'debtor');
  const k11 = a('k11', '11', 'دارایی‌های جاری', 2, 'g1', 'asset', 'debtor');
  const k12 = a('k12', '12', 'دارایی‌های غیرجاری', 2, 'g1', 'asset', 'debtor');
  const k21 = a('k21', '21', 'بدهی‌های جاری', 2, 'g2', 'liability', 'creditor');
  const k31 = a('k31', '31', 'سرمایه', 2, 'g3', 'equity', 'creditor');
  const k41 = a('k41', '41', 'درآمدهای عملیاتی', 2, 'g4', 'income', 'creditor');
  const k51 = a('k51', '51', 'بهای تمام شده و هزینه‌های عملیاتی', 2, 'g5', 'expense', 'debtor');
  const m = (id: string, code: string, title: string, pid: string, group: Account['group'], kind: Account['kind']) =>
    ({ id, code, title, level: 3, parentId: pid, group, kind, isLeaf: false } as Account);
  const m1101 = m('m1101', '1101', 'صندوق', 'k11', 'asset', 'debtor');
  const m1102 = m('m1102', '1102', 'بانک', 'k11', 'asset', 'debtor');
  const m1103 = m('m1103', '1103', 'تنخواه‌گردان', 'k11', 'asset', 'debtor');
  const m1104 = m('m1104', '1104', 'حساب‌های دریافتنی تجاری', 'k11', 'asset', 'debtor');
  const m1106 = m('m1106', '1106', 'سایر دریافتنی‌ها', 'k11', 'asset', 'debtor');
  const m1105 = m('m1105', '1105', 'اسناد دریافتنی (چک‌های دریافتی)', 'k11', 'asset', 'debtor');
  const m1201 = m('m1201', '1201', 'موجودی کالا', 'k11', 'asset', 'debtor');
  const m2101 = m('m2101', '2101', 'حساب‌های پرداختنی تجاری', 'k21', 'liability', 'creditor');
  const m2102 = m('m2102', '2102', 'اسناد پرداختنی (چک‌های پرداختی)', 'k21', 'liability', 'creditor');
  const m2103 = m('m2103', '2103', 'مالیات و عوارض ارزش افزوده خرید', 'k21', 'liability', 'creditor');
  const m2104 = m('m2104', '2104', 'مالیات و عوارض ارزش افزوده فروش', 'k21', 'liability', 'creditor');
  const m2105 = m('m2105', '2105', 'مالیات حقوق پرداختنی', 'k21', 'liability', 'creditor');
  const m2106 = m('m2106', '2106', 'بیمه پرداختنی', 'k21', 'liability', 'creditor');
  const m2107 = m('m2107', '2107', 'سایر کسورات پرداختنی (مساعده/وام کارکنان)', 'k21', 'liability', 'creditor');
  const m3101 = m('m3101', '3101', 'سرمایه', 'k31', 'equity', 'creditor');
  const m3102 = m('m3102', '3102', 'سود و زیان انباشته', 'k31', 'equity', 'creditor');
  /* v8.1.1 — حساب اختتامیه: طرف حساب سند بستن حساب‌های دائم؛ مبنای صدور افتتاحیه سال بعد */
  const m3103 = m('m3103', '3103', 'حساب اختتامیه', 'k31', 'equity', 'creditor');
  const m4101 = m('m4101', '4101', 'فروش کالا و خدمات', 'k41', 'income', 'creditor');
  const m5101 = m('m5101', '5101', 'خرید کالا', 'k51', 'expense', 'debtor');
  const m5102 = m('m5102', '5102', 'بهای تمام شده کالای فروش رفته', 'k51', 'expense', 'debtor');
  const m5201 = m('m5201', '5201', 'حقوق و دستمزد', 'k51', 'expense', 'debtor');
  const m5202 = m('m5202', '5202', 'بیمه تامین اجتماعی', 'k51', 'expense', 'debtor');
  const m5203 = m('m5203', '5203', 'هزینه‌های اداری و عمومی', 'k51', 'expense', 'debtor');
  /* گروه ۸ — حساب‌های انتظامی (بند ۱۸ — مأخذ §۱-۵): کنترلی/یادداشت، بدون اثر بر سود و زیان */
  const g8 = a('g8', '8', 'حساب‌های انتظامی', 1, null, 'memo', 'both');
  const k81 = a('k81', '81', 'حساب‌های انتظامی تضمینی', 2, 'g8', 'memo', 'both');
  const m8101 = m('m8101', '8101', 'اسناد تضمینی دریافتی (دیگران نزد ما)', 'k81', 'memo', 'debtor');
  const m8102 = m('m8102', '8102', 'اسناد تضمینی پرداختی (ما نزد دیگران)', 'k81', 'memo', 'creditor');
  const m8103 = m('m8103', '8103', 'طرف حساب انتظامی تضمین‌ها', 'k81', 'memo', 'both');
  /* موج ۶ پلن ۰۲ — انتقال بین انبارها (انتظامی) + اختلاف بهای تبدیل کالا */
  const m8104 = m('m8104', '8104', 'انتقال بین انبارها — مبدأ (بستانکار)', 'k81', 'memo', 'creditor');
  const m8105 = m('m8105', '8105', 'انتقال بین انبارها — مقصد (بدهکار)', 'k81', 'memo', 'debtor');
  const m5206 = m('m5206', '5206', 'اختلاف بهای تبدیل کالا', 'k51', 'expense', 'debtor');
  /* موج ۴ (DEC-19 — رفع T-R36-3): حساب واسط کارت‌خوان + کارمزد پوز */
  const m8106 = m('m8106', '8106', 'در انتظار تسویه کارت‌خوان (POS)', 'k81', 'memo', 'debtor');
  const m5207 = m('m5207', '5207', 'کارمزد بانکی و کارت‌خوان', 'k51', 'expense', 'debtor');
  const leaf = (id: string, code: string, title: string, pid: string, group: Account['group'], kind: Account['kind']) =>
    ({ id, code, title, level: 4, parentId: pid, group, kind, isLeaf: true } as Account);
  const L: Account[] = [
    leaf('l1101', '110101', 'صندوق شماره ۱', 'm1101', 'asset', 'debtor'),
    leaf('l1102', '110201', 'بانک ملی — جاری ۱', 'm1102', 'asset', 'debtor'),
    leaf('l1102b', '110202', 'بانک ملت — جاری ۲', 'm1102', 'asset', 'debtor'),
    leaf('l1103', '110301', 'تنخواه‌گردان مرکزی', 'm1103', 'asset', 'debtor'),
    leaf('l1104', '110401', 'حساب دریافتنی تجاری', 'm1104', 'asset', 'debtor'),
    leaf('l1105', '110501', 'چک‌های دریافتی در جریان وصول', 'm1105', 'asset', 'debtor'),
    leaf('l1201', '120101', 'موجودی کالای انبار مرکزی', 'm1201', 'asset', 'debtor'),
    leaf('l2101', '210101', 'حساب پرداختنی تجاری', 'm2101', 'liability', 'creditor'),
    leaf('l2102', '210201', 'چک‌های پرداختی در جریان', 'm2102', 'liability', 'creditor'),
    leaf('l2103', '210301', 'اعتبار مالیاتی ارزش افزوده', 'm2103', 'liability', 'creditor'),
    leaf('l2104', '210401', 'مالیات فروش پرداختنی', 'm2104', 'liability', 'creditor'),
    leaf('l2105', '210501', 'مالیات حقوق پرداختنی', 'm2105', 'liability', 'creditor'),
    leaf('l2106', '210601', 'بیمه پرداختنی', 'm2106', 'liability', 'creditor'),
    leaf('l2107', '210701', 'سایر کسورات پرداختنی (مساعده/وام کارکنان)', 'm2107', 'liability', 'creditor'),
    leaf('l3101', '310101', 'سرمایه ثبت شده', 'm3101', 'equity', 'creditor'),
    leaf('l3102', '310201', 'سود و زیان انباشته', 'm3102', 'equity', 'creditor'),
    leaf('l3103', '310301', 'حساب اختتامیه سال مالی', 'm3103', 'equity', 'creditor'),
    leaf('l4101', '410101', 'فروش کالا', 'm4101', 'income', 'creditor'),
    leaf('l5101', '510101', 'خرید کالا', 'm5101', 'expense', 'debtor'),
    leaf('l5102', '510201', 'بهای تمام شده کالای فروش رفته و خدمات ارائه شده', 'm5102', 'expense', 'debtor'),
    leaf('l5201', '520101', 'حقوق و دستمزد', 'm5201', 'expense', 'debtor'),
    leaf('l5202', '520201', 'بیمه تامین اجتماعی', 'm5202', 'expense', 'debtor'),
    leaf('l5203', '520301', 'هزینه‌های اداری', 'm5203', 'expense', 'debtor'),
    leaf('l8101', '810101', 'اسناد تضمینی دریافتی', 'm8101', 'memo', 'debtor'),
    leaf('l8104', '810401', 'انتقال بین انبارها — مبدأ', 'm8104', 'memo', 'creditor'),
    leaf('l8105', '810501', 'انتقال بین انبارها — مقصد', 'm8105', 'memo', 'debtor'),
    leaf('l8106', '810601', 'در انتظار تسویه کارت‌خوان (POS)', 'm8106', 'memo', 'debtor'),
    leaf('l5207', '520701', 'کارمزد بانکی و کارت‌خوان', 'm5207', 'expense', 'debtor'),
    leaf('l5206', '520601', 'اختلاف بهای تبدیل کالا', 'm5206', 'expense', 'debtor'),
    leaf('l8102', '810201', 'اسناد تضمینی پرداختی', 'm8102', 'memo', 'creditor'),
    leaf('l8103', '810301', 'طرف حساب انتظامی تضمین‌ها', 'm8103', 'memo', 'both'),
  ];
  return [g1, g2, g3, g4, g5, k11, k12, k21, k31, k41, k51, g8, k81,
    m1101, m1102, m1103, m1104, m1105, m1106, m1201, m2101, m2102, m2103, m2104, m2105, m2106, m2107, m3101, m3102, m3103, m4101, m5101, m5102, m5201, m5202, m5203, m8101, m8102, m8103, m8104, m8105, m8106, m5206, m5207, ...L];
}

export function seedData(): Data {
  const accounts = seedAccounts();
  const { jy, jm, jd } = todayJ();
  const d1 = fmtJ(jy, jm, Math.max(1, jd - 4));
  const d2 = fmtJ(jy, jm, Math.max(1, jd - 2));
  const today = fmtJ(jy, jm, jd);
  /* موج ۲ پلن ۰۲ — کدینگ سه‌سطحی کالا و خدمات: گروه‌ها طبق بند ۳ (۰۱ خدمات، ۰۲ کالای غیرغذایی، ۰۳ کالای غذایی) */
  const g1 = uid(), g2 = uid(), g3 = uid();
  const itemGroups: ItemGroup[] = [
    { id: g1, code: '01', title: 'خدمات', active: true },
    { id: g2, code: '02', title: 'کالای غیرغذایی', active: true },
    { id: g3, code: '03', title: 'کالای غذایی', active: true },
  ];
  const s11 = uid(), s21 = uid();
  const itemSubs: ItemSub[] = [
    { id: s11, code: '01', title: 'خدمات عمومی', groupId: g1, active: true },
    { id: s21, code: '01', title: 'قطعات و لوازم', groupId: g2, active: true },
  ];
  const c11 = uid(), c21 = uid();
  const itemCats: ItemCat[] = [
    { id: c11, code: '01', title: 'خدمات تعمیر و نگهداری', subId: s11, active: true },
    { id: c21, code: '01', title: 'قطعات خودرو', subId: s21, active: true },
  ];
  /* کد ساختاری کالا (GGSSCC-NNN) توسط برنامه و به‌ترتیب تفضیلی هر دسته ساخته می‌شود (بند ۶) */
  const items: Item[] = [];
  const mkItem = (catId: string, base: Omit<Item, 'id' | 'code' | 'catId' | 'active'>) => {
    const code = nextItemCode({ items, itemGroups, itemSubs, itemCats }, catId);
    const it: Item = { id: uid(), code, catId, active: true, ...base };
    items.push(it);
    return it.id;
  };
  const k101 = mkItem(c21, { title: 'روغن موتور ۴ لیتری', unit: 'عدد', buyPrice: 1_800_000, sellPrice: 2_100_000, vatable: true, barcode: '6260000101001', unit2: 'کارتن', unit2Coef: 12, vatRate: 10 });
  const k102 = mkItem(c21, { title: 'فیلتر هوا', unit: 'عدد', buyPrice: 350_000, sellPrice: 450_000, vatable: true, barcode: '6260000102008', vatRate: 10 });
  mkItem(c11, { title: 'خدمات سرویس دوره‌ای', unit: 'خدمت', buyPrice: 0, sellPrice: 3_500_000, vatable: false, vatRate: 0 });
  /* محصول تولیدی نمونه با ریسیپی (موج ۹ — بند ۲۲ بخش دوم) */
  mkItem(c21, {
    title: 'بسته سرویس کامل روغن و فیلتر', unit: 'بسته', buyPrice: 0, sellPrice: 3_200_000,
    vatable: true, vatRate: 10, barcode: '6260000104015',
    recipe: [{ itemId: k101, qty: 1, wastePct: 10 }, { itemId: k102, qty: 2, wastePct: 0 }],
    overheadPct: 15, targetMargin: 25, leadDays: 7, safetyQty: 5,
  });
  const partners: Partner[] = [
    { id: uid(), code: 'P-01', title: 'شرکت پخش البرز', type: 'supplier', phone: '02133445566', nationalId: '10101234567' },
    { id: uid(), code: 'P-02', title: 'تعمیرگاه مرکزی رضایی', type: 'customer', phone: '09121112233', nationalId: '14009876543' },
    { id: uid(), code: 'P-03', title: 'فروشگاه بین‌المللی خودرو', type: 'both', phone: '03133557799', nationalId: '10502233445' },
  ];
  const employees: Employee[] = [
    { id: uid(), code: 'E-01', title: 'علی محمدی', nationalId: '0079123456', personnelNo: '۱۰۱', baseSalary: 220_000_000, kids: 1, married: true, shiftType: 'none', accountNo: 'IR120190000012345678901', active: true },
    { id: uid(), code: 'E-02', title: 'سارا کریمی', nationalId: '4870123459', personnelNo: '۱۰۲', baseSalary: 180_000_000, kids: 0, married: false, shiftType: 'me', accountNo: 'IR580190000098765432102', active: true },
  ];
  // سند افتتاحیه: سرمایه اولیه ۵ میلیارد ریال به بانک
  const capital = accounts.find(a => a.code === '310101')!;
  const bank = accounts.find(a => a.code === '110201')!;
  const sanads: Sanad[] = [
    sanadFromDraft(1, d1, 'سند افتتاحیه — سرمایه اولیه', [
      { accountId: bank.id, desc: 'ورود سرمایه به بانک', bed: 5_000_000_000 },
      { accountId: capital.id, desc: 'سرمایه ثبت شده', bes: 5_000_000_000 },
    ], false, undefined, { aatf: 1 }),
  ];
  /* فاز ۳: تفصیلی دوگانه، نقش‌ها، کاربران، شرکت، تأییدکنندگان خروجی */
  const floatGroups: FloatGroup[] = [
    { id: uid(), title: 'مرکز هزینه', isCostCenter: true },
    { id: uid(), title: 'پروژه / شعبه', isCostCenter: false },
  ];
  const floats: FloatAccount[] = [
    { id: uid(), groupId: floatGroups[0].id, code: '1', title: 'هزینه‌های فروش و بازاریابی' },
    { id: uid(), groupId: floatGroups[0].id, code: '2', title: 'هزینه‌های اداری و ستادی' },
    { id: uid(), groupId: floatGroups[0].id, code: '3', title: 'تولید و خدمات' },
    { id: uid(), groupId: floatGroups[1].id, code: '01', title: 'شعبه مرکزی' },
    { id: uid(), groupId: floatGroups[1].id, code: '02', title: 'پروژه فروشگاه بین‌المللی' },
  ];
  const roles: Role[] = [
    { id: uid(), title: 'مدیر سیستم', perms: ['*.*'] },
    { id: uid(), title: 'حسابدار', perms: ['get.*', 'create.sanad', 'update.sanad', 'define.sanad', 'create.invoice', 'update.invoice', 'create.proforma', 'update.proforma', 'convert.proforma', 'create.treasury', 'update.treasury', 'create.checks', 'update.checks', 'create.items', 'update.items', 'create.partners', 'update.partners'] },
    { id: uid(), title: 'کاربر مشاهده‌گر', perms: ['get.*'] },
  ];
  /* موج ۱ (DEC-01): کاربران بدون رمز ساخته می‌شوند؛ قفل اول برنامه «تنظیم رمز» را الزامی می‌کند —
     رمز به‌صورت هش PBKDF2 در passwordHash نگه‌داری می‌شود (هیچ رمز پیش‌فرضی از سمت برنامه — بدون حدس) */
  const users: User[] = [
    { id: uid(), username: 'admin', fullName: 'مدیر سیستم', roleId: roles[0].id, active: true, passwordHash: '' },
    { id: uid(), username: 'hesabdar', fullName: 'حسابدار شرکت', roleId: roles[1].id, active: true, passwordHash: '' },
  ];
  const company: CompanyInfo = {
    title: 'شرکت نمونه ترازمان', nationalId: '14005556677', economicCode: '411223344',
    address: 'تهران، خیابان ولیعصر، پلاک ۱۰۰', phone: '02188776655', moadianSellerId: '',
  };
  const verifiers: Verifier[] = [
    { id: uid(), form: 'sanad', name: 'واحد حسابداری', position: 'حسابدار' },
    { id: uid(), form: 'sanad', name: 'مدیریت مالی', position: 'مدیر مالی' },
    { id: uid(), form: 'invoiceSell', name: 'واحد فروش', position: 'کارشناس فروش' },
    { id: uid(), form: 'invoiceSell', name: 'مدیریت مالی', position: 'مدیر مالی' },
  ];
  const warehouses: Warehouse[] = [
    { id: uid(), code: 'W1', title: 'انبار مرکزی', keeper: 'انباردار مرکزی' },
  ];
  const currencies: CurrencyRate[] = [
    { id: uid(), code: 'USD', title: 'دلار آمریکا', rate: 0, date: today },
    { id: uid(), code: 'EUR', title: 'یورو', rate: 0, date: today },
    { id: uid(), code: 'AED', title: 'درهم امارات', rate: 0, date: today },
  ];
  return { accounts, sanads, treasuries: [], items, partners, invoices: [], checks: [], petty: [],
    employees, payrolls: [], proformas: [], invCounts: [], moadian: [], reminders: [],
    smsLog: [], wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
    floatGroups, floats, verifiers, roles, users, company,
    warehouses, wareMoves: [], currencies, fiscalYears: [], activeFiscalYearId: '', smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
    itemGroups, itemSubs, itemCats,
    guarantees: [], checkbooks: [], productions: [], dayConfirms: [], auditLog: [], purchaseRequests: [],
    attendance: [],
    counters: { sanad: 2, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 1, guar: 1, checkbook: 1, production: 1 } };
}

const defaultSettings: Settings = {
  openMode: 'mdi', theme: 'dark', bgId: 'dark', customBg: '',
  blur: 16, dim: 0.5, animations: true, vatRate: 10, eightLevel: false,
  /* موج ۱ (DEC-07 — رفع T-R24-01 بخش پیش‌فرض): انبار دائمی + میانگین موزون به‌عنوان پیش‌فرض نصب؛
     خاموش‌کردن آن در تنظیمات با هشدار «غیرحسابداری برای کسب‌وکار انباردار» همراه است (رأی D3) */
  lockSanads: false, perpetual: true, currentUserId: '', accent: '', currency: 'ریال', cogsMethod: 'avg', allowNegativeStock: false,
};

const emptyData: Data = { accounts: [], sanads: [], treasuries: [], items: [], partners: [], invoices: [], checks: [], petty: [],
  employees: [], payrolls: [], proformas: [], invCounts: [], moadian: [], reminders: [],
  smsLog: [], wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
  floatGroups: [], floats: [], verifiers: [], roles: [], users: [],
  company: { title: '', nationalId: '', economicCode: '', address: '', phone: '', moadianSellerId: '' },
  warehouses: [], wareMoves: [], currencies: [], smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
  /* ممیزی v7.5.0 فاز ۳ (GAP-01) */
  fiscalYears: [], activeFiscalYearId: '',
  guarantees: [], checkbooks: [], productions: [], dayConfirms: [],
  itemGroups: [], itemSubs: [], auditLog: [], purchaseRequests: [], itemCats: [],
  attendance: [],
  counters: { sanad: 1, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 1, guar: 1, checkbook: 1, production: 1 } };

/** پرکردن فیلدهای جدید داده برای نسخه‌های ذخیره‌شده قبلی */
/* ممیزی v7.2.0 (P1-04) — exported برای جریان بازیابی اتمیک Settings (مهاجرت فوری داده قدیمی) */
export function fillMissing(d: Partial<Data> | undefined): Data {
  const base = JSON.parse(JSON.stringify(emptyData)) as Data;
  if (!d) return base;
  const out = {
    ...base, ...d,
    counters: { ...base.counters, ware: 1, guar: 1, checkbook: 1, production: 1, sellRet: 1, buyRet: 1, ...(d.counters || {}) },
    wooCfg: { ...base.wooCfg, ...(d.wooCfg || {}) },
    company: { ...base.company, ...(d.company || {}) },
    floatGroups: d.floatGroups || [],
    floats: d.floats || [],
    verifiers: d.verifiers || [],
    roles: d.roles || [],
    users: d.users || [],
    warehouses: d.warehouses?.length ? d.warehouses : [{ id: 'wh-main', code: 'W1', title: 'انبار مرکزی', keeper: '' }],
    wareMoves: d.wareMoves || [],
    currencies: d.currencies?.length ? d.currencies : base.currencies,
    smsCfg: { ...base.smsCfg, ...(d.smsCfg || {}) },
    guarantees: d.guarantees || [],       // بند ۱۸ (موج ۵)
    checkbooks: d.checkbooks || [],       // بند ۱۹ (موج ۵)
    auditLog: d.auditLog || [],           // موج ۴ (DEC-18)
    purchaseRequests: d.purchaseRequests || [], // موج ۶ (DEC-25)
    productions: d.productions || [],     // بند ۲۲ (موج ۹)
    dayConfirms: d.dayConfirms || [],     // موج ۸ پلن ۰۲ — تائید روز اسناد تجمیعی
    itemGroups: d.itemGroups || [],       // موج ۲ پلن ۰۲ — کدینگ سه‌سطحی کالا
    itemSubs: d.itemSubs || [],
    itemCats: d.itemCats || [],
    attendance: d.attendance || [],       // موج ۱ — حضور حداقلی (DEC-33 جزء)
    fiscalYears: d.fiscalYears || [],     // ممیزی v7.5.0 فاز ۳ (GAP-01)
  } as Data;
  out.activeFiscalYearId = d.activeFiscalYearId || '';
  out.accounts = ensureDefaultAccounts(out.accounts);
  out.sanads = ensureAatf(out.sanads || []); // مهاجرت شماره عطف (موج ۲ — بند ۴)
  out.counters = { ...out.counters, production: out.counters?.production || 1 }; // مهاجرت شمارنده تولید (موج ۹)
  /* موج ۲ پلن ۰۲ — مهاجرت کدینگ سه‌سطحی کالا و خدمات:
     اگر ساختار گروه/زیرگروه/دسته خالی است، سه‌گانه پیش‌فرض «۰۱ کالای عمومی» ساخته می‌شود
     و کالاهای بدون دسته به آن مهاجرت می‌کنند: کد قبلی در legacyCode و کد ساختاری جدید GGSSCC-NNN */
  if (!out.itemGroups.length) {
    out.itemGroups = [{ id: 'ig-def', code: '01', title: 'کالای عمومی', active: true }];
    out.itemSubs = [{ id: 'is-def', code: '01', title: 'عمومی', groupId: 'ig-def', active: true }];
    out.itemCats = [{ id: 'ic-def', code: '01', title: 'کالای عمومی', subId: 'is-def', active: true }];
  }
  const defCat = out.itemCats[0];
  /* رشد تدریجی شماره تفضیلی: هر کالا با دیدن کالاهای مهاجرت‌شده قبلی کد می‌گیرد تا کد تکراری ساخته نشود */
  const migratedItems: Item[] = [];
  for (const it of (out.items || [])) {
    if (it.catId && out.itemCats.some(c => c.id === it.catId)) { migratedItems.push(it); continue; }
    const code = nextItemCode({ ...out, items: migratedItems }, defCat.id);
    migratedItems.push({ ...it, legacyCode: it.code, code, catId: defCat.id });
  }
  out.items = migratedItems;
  /* ارجاع مستقیم به رکورد مبدأ برای اسناد خودکار تنخواه موجود (موج ۶ — بند ۲۰):
     اسناد خودکارِ رکوردهای تنخواه، sourceRef می‌گیرند تا از پنجره سند باز شوند */
  const pettyBySanad = new Map<string, PettyDoc>((out.petty || []).filter(p => p.sanadId).map(p => [p.sanadId!, p]));
  out.sanads = out.sanads.map(s => {
    if (s.sourceRef) return s;
    const p = s.auto ? pettyBySanad.get(s.id) : undefined;
    return p ? { ...s, sourceRef: { module: 'petty', docId: p.id, label: `تنخواه شماره ${p.no}` } } : s;
  });
  return out;
}

/** افزودن حساب‌های پیش‌فرض فازهای بعدی به داده‌های نسخه‌های قبل
 *  (مثال: 5102 بهای تمام‌شده فروش‌رفته — فاز ۳) */
function ensureDefaultAccounts(accounts: Account[]): Account[] {
  /* اگر کدینگ کاملاً خالی است، مهاجرت حساب‌ها انجام نمی‌شود تا seed اولیه رخ دهد */
  if (!accounts.length) return accounts;
  const out = [...accounts];
  const has = (code: string) => out.some(a => a.code === code || a.code.startsWith(code));
  if (!has('5102')) {
    const k51 = out.find(a => a.code === '51');
    if (k51) {
      out.push(
        { id: 'm5102', code: '5102', title: 'بهای تمام شده کالای فروش رفته', level: 3, parentId: k51.id, group: 'expense', kind: 'debtor', isLeaf: false },
        { id: 'l5102', code: '510201', title: 'بهای تمام شده کالای فروش رفته و خدمات ارائه شده', level: 4, parentId: 'm5102', group: 'expense', kind: 'debtor', isLeaf: true },
      );
    }
  }
  if (!has('3102')) {
    const k31 = out.find(a => a.code === '31');
    if (k31) {
      out.push(
        { id: 'm3102', code: '3102', title: 'سود و زیان انباشته', level: 3, parentId: k31.id, group: 'equity', kind: 'creditor', isLeaf: false },
        { id: 'l3102', code: '310201', title: 'سود و زیان انباشته', level: 4, parentId: 'm3102', group: 'equity', kind: 'creditor', isLeaf: true },
      );
    }
  }
  /* v8.1.1 — حساب اختتامیه 3103 (گروه سرمایه): طرف حساب سند بستن دائم‌ها و
     مبنای صدور سند افتتاحیه سال بعد از روی اختتامیه */
  if (!has('3103')) {
    const k31 = out.find(a => a.code === '31');
    if (k31) {
      out.push(
        { id: 'm3103', code: '3103', title: 'حساب اختتامیه', level: 3, parentId: k31.id, group: 'equity', kind: 'creditor', isLeaf: false },
        { id: 'l3103', code: '310301', title: 'حساب اختتامیه سال مالی', level: 4, parentId: 'm3103', group: 'equity', kind: 'creditor', isLeaf: true },
      );
    }
  }
  /* موج ۹ — بند ۲۲ بخش دوم: 5204 حواله ضایعات / 5205 حمل‌ونقل / 5103 سربار تولید جذب‌شده
     (در این کدینگ کل «51» پدر همه هزینه‌های عملیاتی است — شامل 52xx) */
  if (!has('5204')) {
    const k51 = out.find(a => a.code === '51');
    if (k51) {
      out.push(
        { id: 'm5204', code: '5204', title: 'حواله ضایعات غیرعادی', level: 3, parentId: k51.id, group: 'expense', kind: 'debtor', isLeaf: false },
        { id: 'l5204', code: '520401', title: 'حواله ضایعات غیرعادی', level: 4, parentId: 'm5204', group: 'expense', kind: 'debtor', isLeaf: true },
      );
    }
  }
  if (!has('5205')) {
    const k51 = out.find(a => a.code === '51');
    if (k51) {
      out.push(
        { id: 'm5205', code: '5205', title: 'حمل و نقل', level: 3, parentId: k51.id, group: 'expense', kind: 'debtor', isLeaf: false },
        { id: 'l5205', code: '520501', title: 'حمل و نقل', level: 4, parentId: 'm5205', group: 'expense', kind: 'debtor', isLeaf: true },
      );
    }
  }
  /* موج ۶ پلن ۰۲ — قانون یکپارچگی: 5206 اختلاف بهای تبدیل کالا + 8104/8105 انتقال بین انبارها (انتظامی) */
  if (!has('5206')) {
    const k51 = out.find(a => a.code === '51');
    if (k51) {
      out.push(
        { id: 'm5206', code: '5206', title: 'اختلاف بهای تبدیل کالا', level: 3, parentId: k51.id, group: 'expense', kind: 'debtor', isLeaf: false },
        { id: 'l5206', code: '520601', title: 'اختلاف بهای تبدیل کالا', level: 4, parentId: 'm5206', group: 'expense', kind: 'debtor', isLeaf: true },
      );
    }
  }
  if (!has('8104')) {
    const k81 = out.find(a => a.code === '81');
    if (k81) {
      out.push(
        { id: 'm8104', code: '8104', title: 'انتقال بین انبارها — مبدأ (بستانکار)', level: 3, parentId: k81.id, group: 'memo', kind: 'creditor', isLeaf: false },
        { id: 'l8104', code: '810401', title: 'انتقال بین انبارها — مبدأ', level: 4, parentId: 'm8104', group: 'memo', kind: 'creditor', isLeaf: true },
      );
    }
  }
  if (!has('8105')) {
    const k81 = out.find(a => a.code === '81');
    if (k81) {
      out.push(
        { id: 'm8105', code: '8105', title: 'انتقال بین انبارها — مقصد (بدهکار)', level: 3, parentId: k81.id, group: 'memo', kind: 'debtor', isLeaf: false },
        { id: 'l8105', code: '810501', title: 'انتقال بین انبارها — مقصد', level: 4, parentId: 'm8105', group: 'memo', kind: 'debtor', isLeaf: true },
      );
    }
  }
  /* موج ۴ (DEC-19 — رفع T-R36-3): حساب واسط کارت‌خوان ۸۱۰۶ + کارمزد ۵۲۰۷ برای داده‌های قبل */
  if (!has('8106')) {
    const k81 = out.find(a => a.code === '81');
    if (k81) {
      out.push(
        { id: 'm8106', code: '8106', title: 'در انتظار تسویه کارت‌خوان (POS)', level: 3, parentId: k81.id, group: 'memo', kind: 'debtor', isLeaf: false },
        { id: 'l8106', code: '810601', title: 'در انتظار تسویه کارت‌خوان (POS)', level: 4, parentId: 'm8106', group: 'memo', kind: 'debtor', isLeaf: true },
      );
    }
  }
  if (!has('5207')) {
    const k51 = out.find(a => a.code === '51');
    if (k51) {
      out.push(
        { id: 'm5207', code: '5207', title: 'کارمزد بانکی و کارت‌خوان', level: 3, parentId: k51.id, group: 'expense', kind: 'debtor', isLeaf: false },
        { id: 'l5207', code: '520701', title: 'کارمزد بانکی و کارت‌خوان', level: 4, parentId: 'm5207', group: 'expense', kind: 'debtor', isLeaf: true },
      );
    }
  }
  if (!has('5103')) {
    const k51 = out.find(a => a.code === '51');
    if (k51) {
      out.push(
        { id: 'm5103', code: '5103', title: 'سربار تولید جذب‌شده', level: 3, parentId: k51.id, group: 'expense', kind: 'creditor', isLeaf: false },
        { id: 'l5103', code: '510301', title: 'سربار تولید جذب‌شده', level: 4, parentId: 'm5103', group: 'expense', kind: 'creditor', isLeaf: true },
      );
    }
  }
  /* موج ۱ — 2107 سایر کسورات پرداختنی (رفع T-R34-01) و 1106 سایر دریافتنی‌ها (رفع T-R23-04)
     برای داده‌های نسخه‌های قبل */
  if (!has('2107')) {
    const k21 = out.find(a => a.code === '21');
    if (k21) {
      out.push(
        { id: 'm2107', code: '2107', title: 'سایر کسورات پرداختنی (مساعده/وام کارکنان)', level: 3, parentId: k21.id, group: 'liability', kind: 'creditor', isLeaf: false },
        { id: 'l2107', code: '210701', title: 'سایر کسورات پرداختنی (مساعده/وام کارکنان)', level: 4, parentId: 'm2107', group: 'liability', kind: 'creditor', isLeaf: true },
      );
    }
  }
  if (!has('1106')) {
    const k11 = out.find(a => a.code === '11');
    if (k11) {
      out.push(
        { id: 'm1106', code: '1106', title: 'سایر دریافتنی‌ها', level: 3, parentId: k11.id, group: 'asset', kind: 'debtor', isLeaf: false },
        { id: 'l1106', code: '110601', title: 'سایر دریافتنی‌ها', level: 4, parentId: 'm1106', group: 'asset', kind: 'debtor', isLeaf: true },
      );
    }
  }
  /* گروه ۸ — حساب‌های انتظامی تضمینی (موج ۵ — بند ۱۸) برای داده‌های نسخه‌های قبل */
  if (!has('8101')) {
    let g8 = out.find(a => a.code === '8');
    if (!g8) out.push({ id: 'g8', code: '8', title: 'حساب‌های انتظامی', level: 1, parentId: null, kind: 'both', group: 'memo', isLeaf: false });
    g8 = out.find(a => a.code === '8');
    let k81 = out.find(a => a.code === '81');
    if (!k81 && g8) out.push({ id: 'k81', code: '81', title: 'حساب‌های انتظامی تضمینی', level: 2, parentId: g8.id, kind: 'both', group: 'memo', isLeaf: false });
    k81 = out.find(a => a.code === '81');
    if (k81) {
      out.push(
        { id: 'm8101', code: '8101', title: 'اسناد تضمینی دریافتی (دیگران نزد ما)', level: 3, parentId: k81.id, group: 'memo', kind: 'debtor', isLeaf: false },
        { id: 'l8101', code: '810101', title: 'اسناد تضمینی دریافتی', level: 4, parentId: 'm8101', group: 'memo', kind: 'debtor', isLeaf: true },
        { id: 'm8102', code: '8102', title: 'اسناد تضمینی پرداختی (ما نزد دیگران)', level: 3, parentId: k81.id, group: 'memo', kind: 'creditor', isLeaf: false },
        { id: 'l8102', code: '810201', title: 'اسناد تضمینی پرداختی', level: 4, parentId: 'm8102', group: 'memo', kind: 'creditor', isLeaf: true },
        { id: 'm8103', code: '8103', title: 'طرف حساب انتظامی تضمین‌ها', level: 3, parentId: k81.id, group: 'memo', kind: 'both', isLeaf: false },
        { id: 'l8103', code: '810301', title: 'طرف حساب انتظامی تضمین‌ها', level: 4, parentId: 'm8103', group: 'memo', kind: 'both', isLeaf: true },
      );
    }
  }
  return out;
}

/* ============================================================
   موج ۱ — ذخیره‌ساز قابل‌جایگزین (رفع T-R11-01 مسیر دسکتاپ + آماده‌سازی DEC-29):
   در Electron با پل preload، کل حالت در vault رمزنگاری‌شده (DPAPI) ذخیره می‌شود؛
   در مرورگر/دیو، localStorage با همان کلید قبلی (سازگاری داده‌های موجود).
   مهاجرت یک‌طرفه: اولین نوشتن پس از خواندن legacy، داده را به vault منتقل می‌کند. */
type VaultReadResult = { ok: boolean; data?: string | null; encrypted?: boolean; error?: string };

/* ---------- موج ۲ (DEC-15) — مهر داده (dataStamp) و هشدار نوشتن نمونهٔ دیگر ----------
   هر نوشتن با dataStamp (نسخه/زمان/شناسه نمونه) مهر می‌شود؛ پیش از هر نوشتن، مهرِ مقدارِ
   موجود در حامل خوانده می‌شود: اگر مهرِ شناخته‌شدهٔ ما با موجود تفاوت داشته باشد، نمونهٔ
   دیگری از برنامه داده را نوشته است (T-R01-01) → هشدار نسخه داده به UI.
   همچنین شکست نوشتن (پر شدن سقف localStorage / خطای vault — T-R50-3) هشدار صریح می‌دهد. */
const INSTANCE_ID = (typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : 'inst-' + Math.random().toString(36).slice(2) + Date.now().toString(36));

export type PersistAlert = { kind: 'write' | 'external-write' | 'newer-version'; at: string };
let persistAlertFn: ((a: PersistAlert) => void) | null = null;
/** UI (Desktop) با این تابع به هشدارهای لایه ذخیره‌سازی گوش می‌دهد */
export function onPersistAlert(fn: ((a: PersistAlert) => void) | null) { persistAlertFn = fn; }
function raisePersistAlert(kind: PersistAlert['kind']) {
  try { persistAlertFn?.({ kind, at: new Date().toISOString() }); } catch {}
}

let lastKnownStamp: DataStamp | null = null;

/* خواندن خام حامل — همان منطق getItem قبلی (مهاجرت legacy حفظ شده) */
const readRawVault = async (name: string): Promise<string | null> => {
  const bridge = (globalThis as any).window?.tarazmanVault;
  let raw: string | null = null;
  if (!bridge) { try { raw = localStorage.getItem(name); } catch { raw = null; } }
  else {
    const res: VaultReadResult = await bridge.read();
    if (!res.ok) { console.error('vault read failed', res.error); raw = null; }
    else if (res.data) { raw = res.data; }
    else {
      /* مهاجرت legacy: داده در localStorage (نسخه‌های قبل) — خوانده و به vault منتقل می‌شود.
         موج ۲ — اصلاح: مقدار legacy همین‌جا برگردانده می‌شود تا اولین اجرای پس از مهاجرت
         همان داده را بار کند (قبلاً null برمی‌گشت و seed روی داده مهاجرت‌شده نوشته می‌شد) */
      try {
        const legacy = localStorage.getItem(name);
        if (legacy) { await bridge.write(legacy); raw = legacy; }
      } catch {}
    }
  }
  return raw;
};

/* نوشتن خام «همین حالا» — بدنهٔ setItem قبلی، بدون تغییر معنا:
   تشخیص نوشتن نمونهٔ دیگر با مهرِ سبک + تزریق مهر + نوشتن (vault یا localStorage) */
const writeRawVaultNow = async (name: string, value: string) => {
  const bridge = (globalThis as any).window?.tarazmanVault;
  /* تشخیص نوشتن نمونهٔ دیگر — سبک‌شده (PERF-QA-01): فقط «مهر» از Main خوانده می‌شود،
     نه کل حامل. قبل: خواندن کامل vault + JSON.parse کامل در رندرر در هر ذخیره بود —
     همه O(اندازهٔ داده) و داغ‌ترین مسیر CPU در پروفایل واقعی. معنا همان است:
     همان مهرِ موجود در فایل با آخرین مهرِ شناخته‌شدهٔ ما مقایسه می‌شود.
     (PERF-QA-01 فاز ۲ — بررسی مهر اکنون در لحظهٔ flush انجام می‌شود: درست قبل از نوشتن واقعی) */
  let storedStamp: DataStamp | null = null;
  if (!bridge) { try { storedStamp = extractStamp(localStorage.getItem(name)); } catch { storedStamp = null; } }
  else {
    try {
      const res: { ok: boolean; stamp?: DataStamp | null; error?: string } = await bridge.stamp();
      if (res && res.ok) storedStamp = res.stamp || null;
    } catch { storedStamp = null; }
  }
  const verdict = decideStampConflict(storedStamp || undefined, lastKnownStamp || undefined, APP_VERSION);
  if (verdict === 'external-write' || verdict === 'newer-version') raisePersistAlert(verdict);
  /* نوشتن با مهر تازه — تزریق سبک بدون JSON.parse/stringify مجدد کل حامل (PERF-QA-01).
     مهرِ همین تازگی معلوم است؛ extractStamp دوباره روی کل حامل اجرا نمی‌شود (هم‌ارز). */
  const stamp = makeDataStamp(INSTANCE_ID);
  const toWrite = injectStamp(value, stamp);
  lastKnownStamp = stamp;
  if (!bridge) {
    try { localStorage.setItem(name, toWrite); }
    catch (e) { console.error('persist write failed (quota?)', e); raisePersistAlert('write'); }
    return;
  }
  const res = await bridge.write(toWrite);
  if (!res.ok) { console.error('vault write failed'); raisePersistAlert('write'); }
};

/* ---------- PERF-QA-01 فاز ۲ (v7.3.0) — ذخیره‌ساز آبجکتی با debounce ----------
   قبل (createJSONStorage + StateStorage): هر set-store (ذخیرهٔ رکورد، toast، پاک‌شدن toast!)
   → JSON.stringify کامل حامل + IPC کامل + رمزنگاری/نوشتن کامل فایل vault — یعنی ~۳ چرخهٔ
   O(اندازهٔ داده) در هر ثبت رکورد (پروفایل CPU: stringify+setItem ≈ ۴۴٪) → افت خطی ثبت با
   رشد داده (۰.۹s تا ۲۲.۶s در اندازه‌گیری واقعی).
   حالا: PersistStorage مستقیم (آبجکتی) — stringify فقط یک بار در لحظه flush انجام می‌شود و
   نوشتن‌های پشت‌سرهم coalesce می‌شوند (latest-wins). خروجی بایت‌یکسان با مسیر قبلی است.
   flush اجباری: تایمر بیکاری (۱۲۰۰ms < مهلت ۱.۸s پروتکل QA-03) + pagehide/beforeunload
   + visibilitychange(hidden) + مهلت خروج در Main تا نوشتن در جریان تمام شود. */
const persistWriter = createDebouncedWriter(writeRawVaultNow, PERSIST_DEBOUNCE_MS);

/* ---------- موج ۱۰ (v8.0.0) — write-through ردیفی روی SQLite ----------
   هدف ریشه‌کن‌کردن PERF-QA-01: ثبت هر رکورد O(همان رکورد) است، نه O(اندازهٔ کل داده).
   حالت اجرا همچنان در Zustand حافظه است؛ هر تغییر state در flush با diff مرجع‌محور
   (lib/dbSchema.ts) فقط رکوردهای واقعاً تغییرکرده با یک IPC (db:apply) و یک تراکنش
   اتمیک در Main نوشته می‌شوند. حامل JSON فقط برای مرورگر/دیو (بدون پل) باقی است.
   مرز IPC ثابت (Rust-ready — تصمیم کارفرما): read-all / apply / stamp / status / checkpoint.
   هم‌ارزی: خروجی پشتیبان پس از hydrate از DB بایت‌یکسان با مسیر vault است (تست واقعی
   روی فیکسچر ۸.۶MB در tests/db-migrate.test.ts قفل شده است). */
type DbReadAllResult = {
  ok: boolean; error?: string; seeded?: boolean; schemaDbVersion?: number;
  entities?: Record<string, { ord: number; payload: string }[]>;
  objs?: Record<string, unknown>;
  counts?: Record<string, number>;
  stamp?: DataStamp | null;
};
type DbBridge = {
  readAll: () => Promise<DbReadAllResult>;
  apply: (diff: unknown) => Promise<{ ok: boolean; error?: string }>;
  stamp: () => Promise<{ ok: boolean; stamp?: DataStamp | null }>;
  status: () => Promise<{ active?: boolean; reason?: string; path?: string; bytes?: number; walBytes?: number }>;
  checkpoint: () => Promise<{ ok: boolean }>;
};
const dbBridge = (): DbBridge | null => (globalThis as any).window?.tarazmanDB || null;

let dbMode = false; /* true پس از hydrate موفق از دیتابیس */
let dbCache: EntityCache | null = null;
let dbLastSettings: unknown = null;

/** نوشتن ردیفی «همین حالا» — diff مرجع‌محور + apply اتمیک + مهر روی meta:
 *  معنای مهر دقیقاً همان مسیر vault است (decideStampConflict با meta.dataStamp).
 *  اگر apply شکست بخورد، کش commit نمی‌شود و flush بعدی همان تغییرها را دوباره می‌فرستد. */
const writeDbDiffNow = async (_name: string, value: { data: Record<string, unknown>; settings: unknown }) => {
  const bridge = dbBridge();
  if (!bridge || !dbCache) return;
  const { diff, commit } = dbCache.diff(value.data);
  const settingsChanged = value.settings !== dbLastSettings;
  if (!diff.stats.upserts && !diff.stats.deletes && !diff.stats.objs && !settingsChanged) return;
  /* تشخیص نوشتن نمونهٔ دیگر — همان قرارداد vault: مقایسه مهر meta با آخرین مهر شناخته‌شده */
  let storedStamp: DataStamp | null = null;
  try {
    const res = await bridge.stamp();
    if (res && res.ok) storedStamp = res.stamp || null;
  } catch { storedStamp = null; }
  const verdict = decideStampConflict(storedStamp || undefined, lastKnownStamp || undefined, APP_VERSION);
  if (verdict === 'external-write' || verdict === 'newer-version') raisePersistAlert(verdict);
  const objs: Record<string, unknown> = {};
  for (const k of diff.objs) objs[k] = value.data[k];
  if (settingsChanged) objs.settings = value.settings;
  const stamp = makeDataStamp(INSTANCE_ID);
  const res = await bridge.apply({ upserts: diff.upserts, deletes: diff.deletes, objs, stamp });
  if (!res || !res.ok) {
    console.error('db apply failed', res && res.error);
    raisePersistAlert('write');
    return;
  }
  commit();
  dbLastSettings = value.settings;
  lastKnownStamp = stamp;
};

const dbWriter = createDebouncedWriter<{ data: Record<string, unknown>; settings: unknown }>(writeDbDiffNow, PERSIST_DEBOUNCE_MS);

if (typeof window !== 'undefined') {
  const flushOnExit = () => {
    void persistWriter.flush();
    if (dbMode) {
      void dbWriter.flush().then(() => {
        const b = dbBridge();
        if (b) { void b.checkpoint().catch(() => {}); }
      }).catch(() => {});
    }
  };
  window.addEventListener('pagehide', flushOnExit);
  window.addEventListener('beforeunload', flushOnExit);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushOnExit();
  });
}

const objectVaultStorage: PersistStorage<{ settings: Settings; data: Data }> = {
  getItem: async (name) => {
    /* ---------- موج ۱۰ — مسیر دیتابیس ردیفی (اولویت) ----------
       hydrate اولیه از db:read-all (فقط payloadهای رکورد — بدون stringify کل حامل).
       در نبود پل/شکست → مسیر قدیمی vault بدون هیچ تغییر رفتاری ادامه می‌یابد. */
    const dbb = dbBridge();
    if (dbb) {
      try {
        const res = await dbb.readAll();
        if (res && res.ok) {
          dbMode = true;
          const data = fillMissing(buildDataFromRows(res.entities || {}, res.objs || null) as Partial<Data>) as Data;
          const stored = (res.objs && (res.objs as Record<string, unknown>).settings) || null;
          const settings: Settings = stored ? { ...defaultSettings, ...(stored as Settings) } : defaultSettings;
          lastKnownStamp = (res.stamp as DataStamp | null) || null;
          /* هشدار نسخه: داده با نسخهٔ جدیدترِ برنامه نوشته شده است (T-R08-01 — همان قرارداد vault) */
          if (lastKnownStamp && semverGreater(String(lastKnownStamp.appVersion || ''), APP_VERSION)) {
            raisePersistAlert('newer-version');
          }
          dbCache = new EntityCache(data as unknown as Record<string, unknown>);
          dbLastSettings = settings;
          return { state: { settings, data }, version: SCHEMA_VERSION } as any;
        }
      } catch (e) {
        console.error('db read-all failed — vault fallback', e);
        dbMode = false;
      }
    }
    const raw = await readRawVault(name);
    lastKnownStamp = extractStamp(raw);
    /* هشدار نسخه: داده با نسخهٔ جدیدترِ برنامه نوشته شده است (T-R08-01) */
    if (lastKnownStamp && semverGreater(String(lastKnownStamp.appVersion || ''), APP_VERSION)) {
      raisePersistAlert('newer-version');
    }
    /* هم‌ارز createJSONStorage.getItem: null→null، رشتهٔ خالی→همان، رشتهٔ JSON→پارس */
    if (!raw) return raw as any;
    return JSON.parse(raw);
  },
  setItem: (name, value) => {
    if (dbMode) {
      /* موج ۱۰ — ثبت ردیفی: diff در لحظه flush محاسبه می‌شود (latest-wins روی مرجع داده)؛
         خروجی بایت‌یکسان با مسیر vault در پشتیبان‌ها حفظ می‌شود (payload رکورد = stringify دقیق) */
      dbWriter.schedule(name, { data: (value as any).state.data, settings: (value as any).state.settings });
      return;
    }
    /* value = { state: { settings, data }, version } — stringify فقط در flush انجام می‌شود؛
       خروجی دقیقاً همان JSON.stringify({state, version}) مسیر قبلی است (هم‌ارزی بایت‌یکسان) */
    persistWriter.schedule(name, JSON.stringify(value));
  },
  removeItem: async (name) => {
    if (dbMode) {
      /* مسیر دیتابیس: پاک‌سازی کامل به معنی خالی‌کردن جدول‌ها در apply بعدی است؛
         persist.removeItem فقط توسط clearStorage فراخوانی می‌شود که در برنامه استفاده نشده است */
      dbWriter.cancel();
      dbCache = new EntityCache(null);
      return;
    }
    persistWriter.cancel();
    const bridge = (globalThis as any).window?.tarazmanVault;
    if (!bridge) { try { localStorage.removeItem(name); } catch {} return; }
    await bridge.write('');
  },
};

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ready: false,
      locked: true,
      dataLost: false,
      stampVerdict: 'none' as StampVerdict,
      storageError: false,
      settings: defaultSettings,
      data: emptyData,
      windows: [],
      zTop: 10,
      activeWinId: null,
      single: { module: 'dashboard' },
      toast: null,
      setSetting: (k) => set(s => ({ settings: { ...s.settings, ...k } })),
      setLocked: (locked) => set({ locked }),
      setStampVerdict: (v) => set({ stampVerdict: v }),
      setStorageError: (v) => set({ storageError: v }),
      audit: (action, entity, entityId, detail) => set(s => ({
        data: { ...s.data, auditLog: logAudit(s.data.auditLog, { action, entity, entityId, userId: s.settings.currentUserId || '', detail }) },
      })),
      showToast: (msg, kind = 'ok') => {
        set({ toast: { msg, kind } });
        setTimeout(() => set(s => (s.toast?.msg === msg ? { toast: null } : {})), 2600);
      },
      openModule: (module, title, params) => {
        const st = get();
        if (st.settings.openMode === 'single') {
          set({ single: { module, params } });
          return;
        }
        const existing = st.windows.find(w => w.module === module && JSON.stringify(w.params || {}) === JSON.stringify(params || {}));
        if (existing) {
          set(s => ({
            windows: s.windows.map(w => (w.id === existing.id ? { ...w, min: false, z: s.zTop + 1 } : w)),
            zTop: s.zTop + 1, activeWinId: existing.id,
          }));
          return;
        }
        const n = st.windows.length;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1400;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
        const w = Math.min(960, vw - 320);
        const h = Math.min(620, vh - 130);
        const x = Math.max(8, (vw - 274) / 2 - w / 2 + (n % 6) * 34);
        const y = Math.max(8, (vh - 92) / 2 - h / 2 + (n % 6) * 28);
        const id = uid();
        set(s => ({
          windows: [...s.windows, { id, module, title, params, x, y, w, h, min: false, max: false, z: s.zTop + 1 }],
          zTop: s.zTop + 1, activeWinId: id,
        }));
      },
      closeWindow: (id) => set(s => ({ windows: s.windows.filter(w => w.id !== id), activeWinId: s.activeWinId === id ? null : s.activeWinId })),
      closeAllWindows: () => set({ windows: [], activeWinId: null }),
      focusWindow: (id) => set(s => ({
        windows: s.windows.map(w => (w.id === id ? { ...w, z: s.zTop + 1, min: false } : w)),
        zTop: s.zTop + 1, activeWinId: id,
      })),
      minimize: (id) => set(s => ({
        windows: s.windows.map(w => (w.id === id ? { ...w, min: true } : w)),
        activeWinId: s.activeWinId === id ? null : s.activeWinId,
      })),
      toggleMax: (id) => set(s => ({
        windows: s.windows.map(w => {
          if (w.id !== id) return w;
          if (w.max) {
            const p = w.prev || { x: 40, y: 30, w: 900, h: 560 };
            return { ...w, max: false, ...p };
          }
          return { ...w, max: true, prev: { x: w.x, y: w.y, w: w.w, h: w.h } };
        }),
      })),
      moveWindow: (id, x, y) => set(s => ({ windows: s.windows.map(w => (w.id === id ? { ...w, x, y } : w)) })),
      resizeWindow: (id, w, h) => set(s => ({ windows: s.windows.map(win => (win.id === id ? { ...win, w: Math.max(380, w), h: Math.max(240, h) } : win)) })),
      setSingle: (module, params) => set({ single: { module, params } }),
      setData: (d) => set(s => ({ data: { ...s.data, ...d } })),
      /* ممیزی v7.2.0 (P1-04) — بازیابی اتمیک: settings و data در یک set() واحد
         می‌روند تا persist فقط یک نوشتن (با نوشتن اتمیک tmp+rename در Main) انجام دهد؛
         بسته‌شدن برنامه وسط Restore دیگر داده را بین «تنظیمات جدید/داده قدیمی» نیمه‌کاره نمی‌گذارد */
      restoreAll: (nextSettings, nextData) => set(s => ({
        settings: nextSettings ? { ...s.settings, ...nextSettings } : s.settings,
        data: nextData,
      })),
      resetData: (empty) => set({ data: empty ? JSON.parse(JSON.stringify(emptyData)) : seedData() }),
    }),
    {
      name: 'tarazman-er-v1',
      version: 7,
      /* PERF-QA-01 فاز ۲ — ذخیره‌ساز آبجکتی debounce‌شده (بایت‌یکسان با مسیر قبلی) */
      storage: objectVaultStorage,
      /* موج ۲ (DEC-15 — رفع T-R08-01/T-R04-02): وضعیت UI خارج از persist —
         فقط data و settings در حامل داده ذخیره می‌شود (کاهش حجم + بدون وضعیت نشست دیگر نمونه) */
      partialize: (s) => persistPartialize(s as unknown as Record<string, unknown>) as any,
      migrate: (persisted: any) => {
        // نسخه ۱: بدون ماژول‌های قدرتمند؛ نسخه ۲: بدون فیلدهای فاز ۳؛ نسخه ۵: موج ۵؛
        // نسخه ۶ (موج ۱): حساب ۲۱۰۷/۱۱۰۶ + attendance + passwordHash کاربران + قفل برنامه
        // نسخه ۷ (موج ۲ — DEC-15): کلیدهای وضعیت UI از حامل داده حذف می‌شوند (partialize)
        if (persisted && typeof persisted === 'object') {
          for (const k of PERSIST_UI_KEYS) delete persisted[k];
        }
        /* ممیزی v7.5.0 (فاز ۱): تنظیمات قدیمی فاقد allowNegativeStock → پیش‌فرض امن false */
        if (persisted?.settings && typeof persisted.settings === 'object') {
          persisted.settings = { ...persisted.settings, allowNegativeStock: persisted.settings.allowNegativeStock === true };
        }
        if (persisted?.data) {
          persisted.data = fillMissing(persisted.data);
          /* کاربران داده‌های قبل رمز ندارند — در قفل اول باید رمز بسازند (بدون رمز پیش‌فرض از سمت برنامه) */
          persisted.data.users = (persisted.data.users || []).map((u: User) => ({ ...u, passwordHash: u.passwordHash || '' }));
        }
        return persisted as any;
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          /* موج ۱ (رفع T-R50-2): تفکیک «اولین اجرا» از «نابودی داده» —
             اگر داده خالی است ولی کلید شمارش وجود دارد، داده قبلی از بین رفته است */
          const wasEverUsed = (() => { try { return localStorage.getItem('tarazman-ever-used') === '1'; } catch { return false; } })();
          state.dataLost = false;
          state.data = fillMissing(state.data);
          if (!state.data.accounts.length) {
            state.data = seedData();
            if (wasEverUsed) state.dataLost = true;
          } else {
            try { localStorage.setItem('tarazman-ever-used', '1'); } catch {}
          }
          if (!state.data.accounts.length) state.data = seedData();
          // کاربر پیش‌فرض: اولین کاربر (مدیر سیستم) — سازگاری با داده‌های نسخه‌های قبل
          if (!state.settings.currentUserId && state.data.users.length) {
            state.settings.currentUserId = state.data.users[0].id;
          }
          /* موج ۲ (DEC-15 — T-R08-01): هشدار نسخه داده در بارگذاری — اگر مهرِ داده
             از نسخهٔ جدیدترِ برنامه آمده باشد (داده با نسخه قدیمی‌تر باز شده) */
          const st = (state as any).dataStamp;
          if (st?.savedAt && semverGreater(String(st.appVersion || ''), APP_VERSION)) {
            state.stampVerdict = 'newer-version';
          }
          /* موج ۱ (DEC-01): هنگام هر بارگذاری برنامه قفل است — با رمز باز می‌شود */
          state.locked = true;
          state.ready = true;
        }
      },
    }
  )
);

/** نقشه حساب‌های پیش‌فرض بر اساس کدینگ */
export function accMap(accounts: Account[]): AccMap {
  return {
    cash: findAccByCode(accounts, DEFAULT_CODES.cash),
    bank: findAccByCode(accounts, DEFAULT_CODES.bank),
    petty: findAccByCode(accounts, DEFAULT_CODES.petty),
    ar: findAccByCode(accounts, DEFAULT_CODES.ar),
    ap: findAccByCode(accounts, DEFAULT_CODES.ap),
    sales: findAccByCode(accounts, DEFAULT_CODES.sales),
    purchases: findAccByCode(accounts, DEFAULT_CODES.purchases),
    vatIn: findAccByCode(accounts, DEFAULT_CODES.vatIn),
    vatOut: findAccByCode(accounts, DEFAULT_CODES.vatOut),
    checksIn: findAccByCode(accounts, DEFAULT_CODES.checksIn),
    checksOut: findAccByCode(accounts, DEFAULT_CODES.checksOut),
    inventory: findAccByCode(accounts, DEFAULT_CODES.inventory),
    salaryExp: findAccByCode(accounts, DEFAULT_CODES.salaryExp),
    insEmpExp: findAccByCode(accounts, DEFAULT_CODES.insEmpExp),
    adminExp: findAccByCode(accounts, DEFAULT_CODES.adminExp),
    salaryTaxPay: findAccByCode(accounts, DEFAULT_CODES.salaryTaxPay),
    insPayable: findAccByCode(accounts, DEFAULT_CODES.insPayable),
    cogs: findAccByCode(accounts, DEFAULT_CODES.cogs),
    guarRecv: findAccByCode(accounts, DEFAULT_CODES.guarRecv),
    guarIssued: findAccByCode(accounts, DEFAULT_CODES.guarIssued),
    guarCounter: findAccByCode(accounts, DEFAULT_CODES.guarCounter),
    wasteExp: findAccByCode(accounts, DEFAULT_CODES.wasteExp),
    carriageExp: findAccByCode(accounts, DEFAULT_CODES.carriageExp),
    transIn: findAccByCode(accounts, DEFAULT_CODES.transIn),
    transOut: findAccByCode(accounts, DEFAULT_CODES.transOut),
    convertDiff: findAccByCode(accounts, DEFAULT_CODES.convertDiff),
    ovhAbsorbed: findAccByCode(accounts, DEFAULT_CODES.ovhAbsorbed),
    otherDedPay: findAccByCode(accounts, DEFAULT_CODES.otherDedPay),
    posTransit: findAccByCode(accounts, DEFAULT_CODES.posTransit),
    posFee: findAccByCode(accounts, DEFAULT_CODES.posFee),
  };
}

export function addSanadAuto(data: Data, drafts: RowDraft[], date: string, desc: string, ref: string, opts?: { locked?: boolean; createdBy?: string; sourceRef?: Sanad['sourceRef'] }): { sanads: Sanad[]; counters: Data['counters']; sanad: Sanad } {
  /* موج ۱ (DEC-02 — گارد مرکزی تراز): هیچ سند خودکار ناترازی ثبت نمی‌شود؛ خطای صریح با ارقام.
     هیچ مسیری این خطا را دور نمی‌زند — ریشه در تابع تولید ردیف‌ها رفع شود نه این گارد */
  const bal = assertSanadBalanced(drafts);
  if (!bal.ok) {
    throw new Error(`سند خودکار «${desc}» متوازن نیست و ثبت نشد (ماده ۸ قانون یکپارچگی) — جمع بدهکار: ${bal.bed} — جمع بستانکار: ${bal.bes} — اختلاف: ${bal.bed - bal.bes}`);
  }
  /* ممیزی v7.5.0 فاز ۳ (GAP-01) — گارد مرکزی سال مالی: اگر سال مالی تعریف شده باشد،
     هیچ سندی خارج از سال‌های مالی «باز» ثبت نمی‌شود (کنترل ثبت سند خارج از سال مالی — بند ۴.۱ فرمان).
     اگر هیچ سال مالی تعریف نشده باشد گارد بی‌اثر است (سازگاری داده‌های قدیمی).
     داده (data) شامل fiscalYears است — همهٔ مسیرهای سند خودکار از همین تابع می‌گذرند. */
  const fyGate = openFiscalYearOfDate((data as unknown as { fiscalYears?: FiscalYear[] }).fiscalYears, date);
  if ((data as unknown as { fiscalYears?: FiscalYear[] }).fiscalYears?.length && !fyGate) {
    throw new Error(`تاریخ سند «${date}» خارج از همهٔ سال‌های مالی باز است — ابتدا سال مالی مرتبط را ایجاد/فعال کنید یا تاریخ را اصلاح کنید (GAP-01)`);
  }
  const no = newSanadNo(data.sanads);
  /* بخش ۴ پلن (موج ۵): سند خودکار پیش‌نویس صادر می‌شود و در چرخه مرتب‌سازی/تائید قرار می‌گیرد؛
     LOCK_SANADS همچنان می‌تواند آن را قفل کند */
  const s = sanadFromDraft(no, date, desc, drafts, true, ref, { ...opts, aatf: newAatf(data.sanads) });
  return { sanads: [...data.sanads, s], counters: { ...data.counters, sanad: no + 1 }, sanad: s };
}

/** پرمیشن‌های کاربر فعال بر اساس نقش او
 *  موج ۱ (DEC-01 — رفع بحرانی T-R09-01/T-R10-01 PrivEsc): مسیر fallback «مدیر کامل» حذف شد؛
 *  کاربر ناموجود/غیرفعال = بدون هیچ پرمیشنی. ارتقای نقش با دستکاری localStorage دیگر ممکن نیست.
 *  این حفاظت پایه محلی است (رأی شورا D2) — ادعای امنیت مطلق نمی‌شود؛ سرورمحور در فاز ابری (DEC-29) */
export function currentPerms(s: { settings: Settings; data: Data }): { perms: string[]; userId: string; fullName: string } {
  const uid2 = s.settings.currentUserId;
  const u = s.data.users.find(x => x.id === uid2 && x.active);
  if (!u) return { perms: [], userId: '', fullName: 'بدون دسترسی — کاربر ناموجود/غیرفعال' };
  const r = s.data.roles.find(x => x.id === u.roleId);
  return { perms: r?.perms || [], userId: u.id, fullName: u.fullName };
}
