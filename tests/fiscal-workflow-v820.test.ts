/* مأموریت سال مالی v8.2.0 — تست عمیق زنجیرهٔ پایان سال:
 * پرامپت مالک: «تنها زمانی می‌تواند برای سال مالی جدید سند افتتاحیه صادر نماید که
 * قبلاً سال مالی سال قبل را ثبت نموده باشد و بستن حساب‌های موقت و صدور سند سود و زیان
 * و سپس بستن حساب‌های دائم و صدور سند اختتامیه را انجام داده باشد»
 * پوشش: ترتیب گام‌ها (هیچ گامی قابل پرش نیست) + رفت‌وبرگشت کامل مانده‌ها + گاردهای پیش‌نویس/سال بسته */
import { describe, it, expect } from 'vitest';
import {
  sanadRowsCloseYear, sanadRowsClosingPermanent, sanadRowsOpeningFromClosing,
  fiscalWorkflowState, prevFiscalYearOf, finalVoucherOfRef,
  FY_REF_PL, FY_REF_CLOSING, FY_REF_OPENING,
  type FiscalYear, type Account, type Sanad, type RowDraft,
} from '../lib/rules';
import { addSanadAuto } from '../lib/store';
import type { Data } from '../lib/store';

/* ---------- سازنده‌های دادهٔ حداقلی ---------- */
const fy = (id: string, title: string, start: string, end: string, status: 'open' | 'closed' = 'open'): FiscalYear =>
  ({ id, title, start, end, status });

function mkAccounts(): Account[] {
  return [
    { id: 'acc-bank', code: '1001', title: 'بانک', level: 4, parentId: null, kind: 'debtor', group: 'asset', isLeaf: true },
    { id: 'acc-ap', code: '2101', title: 'حساب‌های پرداختنی', level: 4, parentId: null, kind: 'creditor', group: 'liability', isLeaf: true },
    { id: 'acc-cap', code: '3001', title: 'سرمایه', level: 4, parentId: null, kind: 'creditor', group: 'equity', isLeaf: true },
    { id: 'acc-3102', code: '310201', title: 'سود و زیان انباشته', level: 4, parentId: null, kind: 'both', group: 'equity', isLeaf: true },
    { id: 'acc-rev', code: '4001', title: 'درآمد فروش', level: 4, parentId: null, kind: 'creditor', group: 'income', isLeaf: true },
    { id: 'acc-exp', code: '5001', title: 'هزینه اداری', level: 4, parentId: null, kind: 'debtor', group: 'expense', isLeaf: true },
    { id: 'acc-memo', code: '8001', title: 'حساب انتظامی', level: 4, parentId: null, kind: 'both', group: 'memo', isLeaf: true },
  ];
}

let seq = 0;
function sanad(date: string, rows: RowDraft[], status: 'draft' | 'final' | 'locked' = 'locked', ref?: string): Sanad {
  seq++;
  return {
    id: 's' + seq, no: seq, date, desc: 'سند آزمون ' + seq,
    rows: rows.map((r, i) => ({ id: `s${seq}r${i}`, accountId: r.accountId, desc: r.desc, bed: r.bed || 0, bes: r.bes || 0, float1Id: r.float1Id, float2Id: r.float2Id })),
    status, auto: true, ref, aatf: seq,
  };
}

function balances(sanads: Sanad[]): Map<string, number> {
  const bal = new Map<string, number>();
  for (const s of sanads) {
    if (s.status !== 'final' && s.status !== 'locked') continue;
    for (const r of s.rows) bal.set(r.accountId, (bal.get(r.accountId) || 0) + r.bed - r.bes);
  }
  return bal;
}

/** دادهٔ پایهٔ ۱۴۰۵: سرمایه اولیه + فروش + هزینه + وام — تراز آزمایشی متوازن */
function baseSanads(): Sanad[] {
  return [
    sanad('1405/01/01', [{ accountId: 'acc-bank', desc: 'سرمایه اولیه نقدی', bed: 2000 }, { accountId: 'acc-cap', desc: 'سرمایه', bes: 2000 }]),
    sanad('1405/03/15', [{ accountId: 'acc-bank', desc: 'فروش نقدی', bed: 1000 }, { accountId: 'acc-rev', desc: 'درآمد فروش', bes: 1000 }]),
    sanad('1405/06/10', [{ accountId: 'acc-exp', desc: 'هزینه اداری', bed: 400 }, { accountId: 'acc-bank', desc: 'پرداخت هزینه', bes: 400 }]),
    sanad('1405/09/05', [{ accountId: 'acc-bank', desc: 'دریافت وام', bed: 500 }, { accountId: 'acc-ap', desc: 'بدهی بانک', bes: 500 }]),
  ];
}

function mkData(sanads: Sanad[], fys: FiscalYear[]): Data {
  return { accounts: mkAccounts(), sanads, fiscalYears: fys, counters: { sanad: sanads.length + 1 } } as unknown as Data;
}

const FYS = [fy('fy1405', 'سال مالی ۱۴۰۵', '1405/01/01', '1405/12/29'), fy('fy1406', 'سال مالی ۱۴۰۶', '1406/01/01', '1406/12/29')];

/* ---------- سند اختتامیه — بستن حساب‌های دائم ---------- */
describe('sanadRowsClosingPermanent — سند اختتامیه (بستن حساب‌های دائم)', () => {
  it('مانده هر حساب دائم بستانکار/بدهکار معکوس می‌شود و سند متوازن است', () => {
    const rows = sanadRowsClosingPermanent(baseSanads(), mkAccounts(), 'acc-3102');
    const bank = rows.find(r => r.accountId === 'acc-bank');
    expect(bank?.bes).toBe(3100); /* مانده بدهکار بانک ۳۱۰۰ → بستانکار */
    const ap = rows.find(r => r.accountId === 'acc-ap');
    expect(ap?.bed).toBe(500);
    const cap = rows.find(r => r.accountId === 'acc-cap');
    expect(cap?.bed).toBe(2000);
    const bed = rows.reduce((s, r) => s + (r.bed || 0), 0);
    const bes = rows.reduce((s, r) => s + (r.bes || 0), 0);
    expect(bed).toBe(bes);
    expect(bed).toBeGreaterThan(0);
  });

  it('حساب‌های موقت (درآمد/هزینه) و انتظامی بسته نمی‌شوند', () => {
    const s = [...baseSanads(), sanad('1405/07/01', [{ accountId: 'acc-memo', desc: 'ضمانت‌نامه', bed: 300 }, { accountId: 'acc-bank', desc: '', bes: 300 }])];
    const rows = sanadRowsClosingPermanent(s, mkAccounts(), 'acc-3102');
    expect(rows.find(r => r.accountId === 'acc-rev')).toBeUndefined(); /* موقت */
    expect(rows.find(r => r.accountId === 'acc-exp')).toBeUndefined(); /* موقت */
    expect(rows.find(r => r.accountId === 'acc-memo')).toBeUndefined(); /* انتظامی */
    expect(rows.find(r => r.accountId === 'acc-3102' && r.bes)).toBeUndefined(); /* خود حساب اختتامیه طرف بسته‌شده نیست */
  });

  it('مرز untilDate: اسناد بعد از تاریخ بستن وارد اختتامیه نمی‌شوند', () => {
    const s = [...baseSanads(), sanad('1406/02/01', [{ accountId: 'acc-bank', desc: 'دریافت سال بعد', bed: 700 }, { accountId: 'acc-rev', desc: '', bes: 700 }])];
    const rows = sanadRowsClosingPermanent(s, mkAccounts(), 'acc-3102', '1405/12/29');
    const bank = rows.find(r => r.accountId === 'acc-bank');
    expect(bank?.bes).toBe(3100); /* فقط تا پایان ۱۴۰۵ */
    const rowsAll = sanadRowsClosingPermanent(s, mkAccounts(), 'acc-3102');
    expect(rowsAll.find(r => r.accountId === 'acc-bank')?.bes).toBe(3800);
  });

  it('بستن پس از سند سود و زیان: حساب 3102 هم صفر می‌شود (رفع ماندهٔ سود منتقل‌شده)', () => {
    const accounts = mkAccounts();
    const data = mkData(baseSanads(), FYS);
    const plRows = sanadRowsCloseYear(data.sanads, accounts, 'acc-3102', '1405/12/29');
    const pl = addSanadAuto(data, plRows, '1405/12/29', 'سند سود و زیان', FY_REF_PL, { locked: true });
    data.sanads = pl.sanads;
    const clRows = sanadRowsClosingPermanent(data.sanads, accounts, 'acc-3102', '1405/12/29');
    /* اختتامیه باید متوازن باشد و شامل ردیف طرف 3102 باشد */
    const clBed = clRows.reduce((s2, r) => s2 + (r.bed || 0), 0);
    const clBes = clRows.reduce((s2, r) => s2 + (r.bes || 0), 0);
    expect(clBed).toBe(clBes);
    expect(clRows.find(r => r.accountId === 'acc-3102')?.bed).toBe(600); /* سود ۶۰۰ — بدهکار می‌شود تا صفر شود */
    const cl = addSanadAuto(data, clRows, '1405/12/29', 'سند اختتامیه', FY_REF_CLOSING, { locked: true });
    data.sanads = cl.sanads;
    const bal = balances(data.sanads);
    for (const [id, b] of bal) expect(b).toBe(0); /* همهٔ حساب‌ها — شامل 3102 — صفر */
    expect(bal.size).toBeGreaterThan(0);
  });

  it('بدون ماندهٔ دائم → خروجی خالی', () => {
    expect(sanadRowsClosingPermanent([], mkAccounts(), 'acc-3102')).toEqual([]);
  });
});

/* ---------- افتتاحیه از اختتامیه ---------- */
describe('sanadRowsOpeningFromClosing — افتتاحیه آینهٔ اختتامیه', () => {
  it('هر ردیف با جابجایی دقیق بدهکار/بستانکار بازسازی می‌شود و float حفظ است', () => {
    /* اختتامیهٔ واقعی: بانک بستانکار ۳۱۰۰ در برابر پرداختنی ۵۰۰ + سرمایه ۲۰۰۰ + ۳۱۰۲ بدهکار ۶۰۰ — متوازن */
    const closing: Sanad = sanad('1405/12/29', [
      { accountId: 'acc-bank', desc: 'بستن حساب دائم (مانده بدهکار) — بانک', bes: 3100, float1Id: 'f1' },
      { accountId: 'acc-ap', desc: 'بستن حساب دائم (مانده بستانکار) — پرداختنی', bed: 500 },
      { accountId: 'acc-cap', desc: 'بستن حساب دائم (مانده بستانکار) — سرمایه', bed: 2000 },
      { accountId: 'acc-3102', desc: 'اختتامیه — بدهکار خالص در برابر حساب‌های دائم', bed: 600 },
    ]);
    const rows = sanadRowsOpeningFromClosing(closing);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ accountId: 'acc-bank', bed: 3100, bes: 0, float1Id: 'f1' });
    expect(rows[1]).toMatchObject({ accountId: 'acc-ap', bed: 0, bes: 500 });
    expect(rows[2]).toMatchObject({ accountId: 'acc-cap', bed: 0, bes: 2000 });
    expect(rows[3]).toMatchObject({ accountId: 'acc-3102', bed: 0, bes: 600 });
    const bed = rows.reduce((s, r) => s + (r.bed || 0), 0);
    const bes = rows.reduce((s, r) => s + (r.bes || 0), 0);
    expect(bed).toBe(bes); /* آینهٔ سند متوازن — متوازن */
  });

  it('سند پیش‌نویس اختتامیه مبنای افتتاحیه نمی‌شود — finalVoucherOfRef فقط قطعی/قفل', () => {
    const draft = sanad('1405/12/29', [{ accountId: 'acc-bank', desc: '', bed: 100 }], 'draft', FY_REF_CLOSING);
    expect(finalVoucherOfRef([draft], FY_REF_CLOSING, FYS[0])).toBeNull();
  });
});

/* ---------- سال مالی قبل ---------- */
describe('prevFiscalYearOf — سال مالی قبل', () => {
  it('نزدیک‌ترین سالِ قبل انتخاب می‌شود', () => {
    const fys = [fy('fy1403', '۱۴۰۳', '1403/01/01', '1403/12/29'), fy('fy1404', '۱۴۰۴', '1404/01/01', '1404/12/29'), fy('fy1406', '۱۴۰۶', '1406/01/01', '1406/12/29')];
    expect(prevFiscalYearOf(fys, fys[2])?.id).toBe('fy1404');
    expect(prevFiscalYearOf(fys, fys[0])).toBeNull(); /* سال اول — قبل ندارد */
  });

  it('سال هم‌پوشان/بعدی «قبل» شمرده نمی‌شود', () => {
    const fys = [fy('fy1406', '۱۴۰۶', '1406/01/01', '1406/12/29'), fy('fy1405b', 'میان‌دوره', '1405/06/01', '1406/03/29')];
    expect(prevFiscalYearOf(fys, fys[0])).toBeNull(); /* پایان ۱۴۰۶/۰۳ بعد از شروع ۱۴۰۶ است */
  });
});

/* ---------- وضعیت زنجیره — هیچ گامی قابل پرش نیست ---------- */
describe('fiscalWorkflowState — ترتیب اجباری گام‌ها', () => {
  it('بدون سال مالی جدید: هیچ گامی مجاز نیست', () => {
    const st = fiscalWorkflowState({ sanads: baseSanads(), fys: FYS, newFy: null });
    expect(st.canPostOpening).toBe(false);
    expect(st.canPostOpeningReason).toContain('سال مالی جدید');
    expect(st.prevFy).toBeNull();
  });

  it('بدون سال مالی قبل: زنجیره شروع نمی‌شود (الزام پرامپت)', () => {
    const st = fiscalWorkflowState({ sanads: baseSanads(), fys: [FYS[1]], newFy: FYS[1] });
    expect(st.prevFy).toBeNull();
    expect(st.canCloseTemp).toBe(false);
    expect(st.canCloseTempReason).toContain('ثبت نشده');
    expect(st.canClosePermanent).toBe(false);
    expect(st.canPostOpening).toBe(false);
    expect(st.canPostOpeningReason).toContain('سال مالی سال قبل');
  });

  it('گام ۲ مجاز، گام ۳ و ۴ مسدودند — تا سند سود و زیان صادر شود', () => {
    const st = fiscalWorkflowState({ sanads: baseSanads(), fys: FYS, newFy: FYS[1] });
    expect(st.prevFy?.id).toBe('fy1405');
    expect(st.canCloseTemp).toBe(true);
    expect(st.canClosePermanent).toBe(false);
    expect(st.canClosePermanentReason).toContain('سود و زیان');
    expect(st.canPostOpening).toBe(false);
    expect(st.canPostOpeningReason).toContain('سود و زیان');
  });

  it('سند سود و زیانِ در سال دیگر → شمرده نمی‌شود (کنترل بازهٔ سال)', () => {
    const wrongYear = sanad('1406/05/01', [{ accountId: 'acc-3102', desc: '', bed: 10 }], 'locked', FY_REF_PL);
    const st = fiscalWorkflowState({ sanads: [...baseSanads(), wrongYear], fys: FYS, newFy: FYS[1] });
    expect(st.plVoucher).toBeNull(); /* تاریخ سند خارج از سال قبل */
    expect(st.canCloseTemp).toBe(true);
  });

  it('سند سود و زیان پیش‌نویس → گام ۳ مسدود با پیام قطعی‌سازی', () => {
    const draft = sanad('1405/12/29', [{ accountId: 'acc-3102', desc: '', bed: 10 }], 'draft', FY_REF_PL);
    const st = fiscalWorkflowState({ sanads: [...baseSanads(), draft], fys: FYS, newFy: FYS[1] });
    expect(st.plVoucher).toBeNull();
    expect(st.plDraft).not.toBeNull();
    expect(st.canCloseTemp).toBe(false);
    expect(st.canCloseTempReason).toContain('پیش‌نویس');
    expect(st.canClosePermanent).toBe(false);
    expect(st.canClosePermanentReason).toContain('پیش‌نویس');
    expect(st.canPostOpening).toBe(false);
  });

  it('پس از سود و زیان قطعی: گام ۳ (اختتامیه) مجاز؛ گام ۴ هنوز مسدود', () => {
    const accounts = mkAccounts();
    const data = mkData(baseSanads(), FYS);
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'سند سود و زیان', FY_REF_PL, { locked: true });
    const st = fiscalWorkflowState({ sanads: pl.sanads, fys: FYS, newFy: FYS[1] });
    expect(st.plVoucher?.status).toBe('locked');
    expect(st.canCloseTemp).toBe(false);
    expect(st.canCloseTempReason).toContain('قبلاً صادر شده');
    expect(st.canClosePermanent).toBe(true);
    expect(st.canPostOpening).toBe(false);
    expect(st.canPostOpeningReason).toContain('اختتامیه');
  });

  it('پس از اختتامیه قطعی: گام ۴ (افتتاحیه) مجاز — و فقط از اختتامیه', () => {
    const accounts = mkAccounts();
    const data = mkData(baseSanads(), FYS);
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'سند سود و زیان', FY_REF_PL, { locked: true });
    data.sanads = pl.sanads;
    const cl = addSanadAuto(data, sanadRowsClosingPermanent(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'سند اختتامیه', FY_REF_CLOSING, { locked: true });
    data.sanads = cl.sanads;
    const st = fiscalWorkflowState({ sanads: data.sanads, fys: FYS, newFy: FYS[1] });
    expect(st.closingVoucher).not.toBeNull();
    expect(st.canClosePermanent).toBe(false);
    expect(st.canClosePermanentReason).toContain('قبلاً صادر شده');
    expect(st.canPostOpening).toBe(true);
    /* شناسهٔ سند مبدأ افتتاحیه = اختتامیه */
    const rows = sanadRowsOpeningFromClosing(st.closingVoucher!);
    expect(rows.length).toBeGreaterThan(0);
  });

  it('اختتامیهٔ پیش‌نویس → افتتاحیه مسدود', () => {
    const accounts = mkAccounts();
    const data = mkData(baseSanads(), FYS);
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'سند سود و زیان', FY_REF_PL, { locked: true });
    data.sanads = pl.sanads;
    const draftCl = sanad('1405/12/29', [{ accountId: 'acc-bank', desc: '', bed: 5 }], 'draft', FY_REF_CLOSING);
    const st = fiscalWorkflowState({ sanads: [...data.sanads, draftCl], fys: FYS, newFy: FYS[1] });
    expect(st.closingVoucher).toBeNull();
    expect(st.closingDraft).not.toBeNull();
    expect(st.canPostOpening).toBe(false);
    expect(st.canPostOpeningReason).toContain('پیش‌نویس');
  });

  it('افتتاحیهٔ صادرشده → چرخه کامل و همهٔ گام‌ها بسته', () => {
    const accounts = mkAccounts();
    const data = mkData(baseSanads(), FYS);
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'سند سود و زیان', FY_REF_PL, { locked: true });
    data.sanads = pl.sanads;
    const cl = addSanadAuto(data, sanadRowsClosingPermanent(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'سند اختتامیه', FY_REF_CLOSING, { locked: true });
    data.sanads = cl.sanads;
    const op = addSanadAuto(data, sanadRowsOpeningFromClosing(cl.sanad), '1406/01/01', 'سند افتتاحیه', FY_REF_OPENING, { locked: true });
    const st = fiscalWorkflowState({ sanads: op.sanads, fys: FYS, newFy: FYS[1] });
    expect(st.openingVoucher).not.toBeNull();
    expect(st.canCloseTemp).toBe(false);
    expect(st.canClosePermanent).toBe(false);
    expect(st.canPostOpening).toBe(false);
    expect(st.canPostOpeningReason).toContain('قبلاً صادر شده');
  });

  it('سال قبل بسته‌شده (status=closed) → گام‌های بستن در آن سال مسدود', () => {
    const fysClosed = [fy('fy1405', '۱۴۰۵', '1405/01/01', '1405/12/29', 'closed'), FYS[1]];
    const st = fiscalWorkflowState({ sanads: baseSanads(), fys: fysClosed, newFy: FYS[1] });
    expect(st.canCloseTemp).toBe(false);
    expect(st.canCloseTempReason).toContain('بسته است');
    expect(st.canClosePermanent).toBe(false);
  });
});

/* ---------- تست رفت‌وبرگشت کامل زنجیره (اجرایی — همهٔ مسیر addSanadAuto با گارد سال مالی) ---------- */
describe('زنجیرهٔ کامل پایان سال — رفت‌وبرگشت مانده‌ها (تست عمیق)', () => {
  it('سود و زیان ← اختتامیه (صفرشدن کامل) ← افتتاحیه از اختتامیه (بازگشت دقیق مانده‌ها)', () => {
    const accounts = mkAccounts();
    const data = mkData(baseSanads(), FYS);
    const pre = balances(data.sanads);
    expect(pre.get('acc-bank')).toBe(3100);
    expect(pre.get('acc-ap')).toBe(-500);
    expect(pre.get('acc-cap')).toBe(-2000);
    expect(pre.get('acc-rev')).toBe(-1000);
    expect(pre.get('acc-exp')).toBe(400);

    /* گام ۲ — سند سود و زیان (ثبت از مسیر مرکزی addSanadAuto — گارد تراز + گارد سال مالی) */
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'بستن حساب‌های موقت', FY_REF_PL, { locked: true });
    data.sanads = pl.sanads;
    expect(pl.sanad.status).toBe('locked');
    /* سود دوره = 1000 − 400 = 600 → بستانکار 3102 */
    const balPL = balances(data.sanads);
    expect(balPL.get('acc-3102')).toBe(-600);
    expect(balPL.get('acc-rev')).toBe(0); /* درآمد بسته شد */
    expect(balPL.get('acc-exp')).toBe(0); /* هزینه بسته شد */

    /* گام ۳ — سند اختتامیه */
    const cl = addSanadAuto(data, sanadRowsClosingPermanent(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'بستن حساب‌های دائم', FY_REF_CLOSING, { locked: true });
    data.sanads = cl.sanads;
    const balCl = balances(data.sanads);
    for (const [id, b] of balCl) expect(b).toBe(0); /* دفتر سال کاملاً بسته شد */

    /* گام ۴ — سند افتتاحیه از آینهٔ اختتامیه در سال جدید */
    const wf = fiscalWorkflowState({ sanads: data.sanads, fys: FYS, newFy: FYS[1] });
    expect(wf.canPostOpening).toBe(true);
    const op = addSanadAuto(data, sanadRowsOpeningFromClosing(wf.closingVoucher!), '1406/01/01', 'سند افتتاحیه', FY_REF_OPENING, { locked: true });
    data.sanads = op.sanads;

    const post = balances(data.sanads);
    /* مانده‌های ترازنامه دقیقاً بازگشته‌اند */
    expect(post.get('acc-bank')).toBe(pre.get('acc-bank'));
    expect(post.get('acc-ap')).toBe(pre.get('acc-ap'));
    expect(post.get('acc-cap')).toBe(pre.get('acc-cap'));
    /* سود دوره در سود و زیان انباشتهٔ سال جدید */
    expect(post.get('acc-3102')).toBe(-600);
    /* حساب‌های موقت صفر مانده‌اند */
    expect(post.get('acc-rev')).toBe(0);
    expect(post.get('acc-exp')).toBe(0);
    /* تراز کلی */
    const bed = data.sanads.flatMap(s => s.rows).reduce((s, r) => s + r.bed, 0);
    const bes = data.sanads.flatMap(s => s.rows).reduce((s, r) => s + r.bes, 0);
    expect(bed).toBe(bes);
  });

  it('زیان دوره: سند سود و زیان با 3102 بدهکار و رفت‌وبرگشت کامل', () => {
    const accounts = mkAccounts();
    /* زیان: هزینه 1500 > درآمد 1000 */
    const sanads = [
      sanad('1405/01/01', [{ accountId: 'acc-bank', desc: 'سرمایه', bed: 1000 }, { accountId: 'acc-cap', desc: '', bes: 1000 }]),
      sanad('1405/04/02', [{ accountId: 'acc-bank', desc: 'فروش', bed: 1000 }, { accountId: 'acc-rev', desc: '', bes: 1000 }]),
      sanad('1405/08/02', [{ accountId: 'acc-exp', desc: 'هزینه', bed: 1500 }, { accountId: 'acc-bank', desc: '', bes: 1500 }]),
    ];
    const data = mkData(sanads, FYS);
    const pl = addSanadAuto(data, sanadRowsCloseYear(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'بستن موقت‌ها', FY_REF_PL, { locked: true });
    data.sanads = pl.sanads;
    expect(balances(data.sanads).get('acc-3102')).toBe(500); /* زیان ۵۰۰ → بدهکار 3102 */
    const cl = addSanadAuto(data, sanadRowsClosingPermanent(data.sanads, accounts, 'acc-3102', '1405/12/29'), '1405/12/29', 'اختتامیه', FY_REF_CLOSING, { locked: true });
    data.sanads = cl.sanads;
    for (const [, b] of balances(data.sanads)) expect(b).toBe(0);
    const wf = fiscalWorkflowState({ sanads: data.sanads, fys: FYS, newFy: FYS[1] });
    const op = addSanadAuto(data, sanadRowsOpeningFromClosing(wf.closingVoucher!), '1406/01/01', 'افتتاحیه', FY_REF_OPENING, { locked: true });
    const post = balances(op.sanads);
    expect(post.get('acc-3102')).toBe(500); /* زیان به سال جدید منتقل شد */
    expect(post.get('acc-bank')).toBe(500);
    expect(post.get('acc-cap')).toBe(-1000);
  });
});
