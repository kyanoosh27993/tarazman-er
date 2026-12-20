/* کمکی تست فاز ۳ (GAP-01) — دیتای حداقلی برای گارد مرکزی سال مالی در addSanadAuto */
import { addSanadAuto } from '../lib/store';
import type { Data } from '../lib/store';
import type { FiscalYear } from '../lib/rules';

/** دادهٔ حداقلی با سند متوازن قابل ثبت — خالص (بدون Zustand) */
export function addSanadBalancedDataFactory(): {
  raw: () => Data;
  setFiscalYears: (fys: FiscalYear[]) => void;
  addSanadAuto: (date: string) => unknown;
} {
  const data: Data = {
    accounts: [], sanads: [], treasuries: [], items: [], partners: [], invoices: [], checks: [],
    petty: [], employees: [], payrolls: [], proformas: [], invCounts: [], moadian: [], reminders: [],
    smsLog: [], wooCfg: { url: '', key: '', secret: '', enabled: false, lastSync: '' },
    floatGroups: [], floats: [], verifiers: [], roles: [], users: [],
    company: { title: 'شرکت آزمون', nationalId: '', economicCode: '', address: '', phone: '', moadianSellerId: '' },
    warehouses: [], wareMoves: [], currencies: [],
    smsCfg: { provider: 'sim', apiKey: '', sender: '', origin: '' },
    guarantees: [], checkbooks: [], productions: [],
    itemGroups: [], itemSubs: [], itemCats: [],
    auditLog: [], purchaseRequests: [],
    fiscalYears: [], activeFiscalYearId: '',
    counters: { sanad: 1, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 1, guar: 1, checkbook: 1, production: 1 },
  } as unknown as Data;
  /* تائید روز اسناد تجمیعی (موج ۸) — فیلد اختیاری data */
  (data as unknown as Record<string, unknown>).dayConfirms = [];
  const extras = data as unknown as Record<string, unknown>;
  extras.attendance = [];

  const drafts = [
    { accountId: 'acc1', desc: 'بدهکار', bed: 100, bes: 0 },
    { accountId: 'acc2', desc: 'بستانکار', bed: 0, bes: 100 },
  ];

  return {
    raw: () => data,
    setFiscalYears: (fys: FiscalYear[]) => { data.fiscalYears = fys; },
    addSanadAuto: (date: string) => {
      const res = addSanadAuto(data, drafts, date, 'سند آزمون', 'آزمون');
      data.sanads = res.sanads;
      data.counters = res.counters;
      return res;
    },
  };
}
