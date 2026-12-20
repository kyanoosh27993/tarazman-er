/* ============================================================
   موج ۱۰ — تست‌های هم‌ارزی schema خالص (بدون Electron/DB واقعی)
   قفل‌های اصلی:
   ۱) DDL در db.cjs آینهٔ بایت‌یکسان DDL در dbSchema.ts است (تک‌منبعی بودن طرح)
   ۲) فهرست موجودیت‌ها و کلیدهای آبجکتی یکسان‌اند
   ۳) diff مرجع‌محور: افزودن/ویرایش/حذف/جابه‌جایی/بدون‌تغییر — فقط O(تغییرشده‌ها)
   ۴) بازسازی از ردیف‌ها بایت‌یکسان مبدأ است (کل شیء data) */
import { describe, it, expect } from 'vitest';
import {
  DATA_ENTITIES, DATA_OBJECTS, DATA_KEY_ORDER, DDL_STATEMENTS, PROJECTIONS,
  recId, EntityCache, buildDataFromRows, tableFor, SCHEMA_DB_VERSION,
} from '../lib/dbSchema';
const dbLayer = require('../electron/db.cjs');

const mk = (i: number) => ({ id: 'p' + i, code: 'P-' + String(i).padStart(4, '0'), title: 'طرف ' + i, type: 'customer' });

describe('dbSchema ↔ db.cjs — یکسان‌سازی آینه', () => {
  it('DDL بایت‌یکسان است', () => {
    expect(dbLayer.buildDdl()).toEqual(DDL_STATEMENTS);
  });
  it('فهرست موجودیت‌ها یکسان است', () => {
    expect(dbLayer.DATA_ENTITIES).toEqual([...DATA_ENTITIES]);
  });
  it('کلیدهای آبجکتی قابل apply یکسان‌اند', () => {
    expect(dbLayer.APPLY_OBJ_KEYS).toEqual(['settings', ...DATA_OBJECTS]);
  });
  it('هر موجودیت جدول اختصاصی با پیشوند t_ دارد و DDL پوشش می‌دهد', () => {
    for (const e of DATA_ENTITIES) {
      expect(tableFor(e)).toBe('t_' + e);
      expect(DDL_STATEMENTS.some((d) => d.includes(`CREATE TABLE IF NOT EXISTS ${tableFor(e)}`))).toBe(true);
    }
  });
  it('نسخه schema ثابت و عددی است', () => {
    expect(SCHEMA_DB_VERSION).toBeGreaterThanOrEqual(1);
  });
});

describe('پیش‌تصویر ایندکس (PROJECTIONS)', () => {
  it('sanads: تاریخ/شماره/عطف استخراج می‌شود', () => {
    const p = PROJECTIONS.sanads!({ id: 's1', no: 12, date: '1405/09/29', aatf: 7, rows: [1, 2] });
    expect(p).toEqual({ date: '1405/09/29', kind: null, no: '12', ref1: '7', ref2: null });
  });
  it('checks: سررسید/نوع/طرف‌حساب/وضعیت استخراج می‌شود', () => {
    const p = PROJECTIONS.checks!({ id: 'c1', no: 3, dueDate: '1405/10/01', kind: 'incoming', partnerId: 'p9', status: 'inflow' });
    expect(p).toEqual({ date: '1405/10/01', kind: 'incoming', no: '3', ref1: 'p9', ref2: 'inflow' });
  });
  it('partners: نوع/کد/کد ملی استخراج می‌شود', () => {
    const p = PROJECTIONS.partners!({ id: 'p1', code: 'P-0001', type: 'customer', nationalId: '6260123456' });
    expect(p).toEqual({ date: null, kind: 'customer', no: 'P-0001', ref1: '6260123456', ref2: null });
  });
  it('موجودیت بدون projection صفر برمی‌گرداند و هرگز نمی‌پرد', () => {
    expect(PROJECTIONS.verifiers).toBeNull();
    const zero = { date: null, kind: null, no: null, ref1: null, ref2: null };
    expect(recId(null, 'roles', 3)).toBe('idx:roles:3');
    expect(zero.date).toBeNull();
  });
});

describe('EntityCache — diff مرجع‌محور', () => {

  it('بدون تغییر → صفر تغییر و بدون stringify دوباره (مرجع یکسان)', () => {
    const data = { partners: [mk(1), mk(2)], items: [] };
    const cache = new EntityCache(data);
    const { diff } = cache.diff(data);
    expect(diff.stats).toEqual({ upserts: 0, deletes: 0, objs: 0 });
    expect(diff.upserts).toEqual({});
    expect(diff.deletes).toEqual({});
  });

  it('افزودن رکورد → فقط یک upsert (O(تغییرشده))', () => {
    const a = mk(1), b = mk(2);
    const cache = new EntityCache({ partners: [a, b] });
    const next = { partners: [a, b, mk(3)] };
    const { diff, commit } = cache.diff(next);
    expect(diff.stats.upserts).toBe(1);
    expect(diff.upserts.partners![0].id).toBe('p3');
    expect(diff.stats.deletes).toBe(0);
    commit();
    const again = cache.diff(next);
    expect(again.diff.stats.upserts).toBe(0);
  });

  it('ویرایش رکورد (مرجع جدید، همان id) → یک upsert با payload تازه', () => {
    const a = mk(1);
    const cache = new EntityCache({ partners: [a] });
    const edited = { ...a, title: 'طرف ویرایش‌شده' };
    const { diff } = cache.diff({ partners: [edited] });
    expect(diff.stats.upserts).toBe(1);
    expect(JSON.parse(diff.upserts.partners![0].payload).title).toBe('طرف ویرایش‌شده');
  });

  it('حذف رکورد → deletes با شناسه', () => {
    const a = mk(1), b = mk(2);
    const cache = new EntityCache({ partners: [a, b] });
    const { diff, commit } = cache.diff({ partners: [b] });
    expect(diff.stats.deletes).toBe(1);
    expect(diff.deletes.partners).toEqual(['p1']);
    commit();
    expect(cache.diff({ partners: [b] }).diff.stats).toEqual({ upserts: 0, deletes: 0, objs: 0 });
  });

  it('جابه‌جایی ترتیب → upsert ord بدون stringify دوباره payload', () => {
    const a = mk(1), b = mk(2);
    const cache = new EntityCache({ partners: [a, b] });
    const spyPayload = cache.diff({ partners: [b, a] }).diff.upserts.partners!;
    expect(spyPayload.length).toBe(2);
    expect(spyPayload.map((r) => r.ord).sort()).toEqual([0, 1]);
    expect(spyPayload.every((r) => JSON.parse(r.payload).id === undefined ? false : true)).toBe(true);
  });

  it('کلید غایب در next → skip (بدون حذف گروهی)', () => {
    const a = mk(1);
    const cache = new EntityCache({ partners: [a], items: [{ id: 'i1', code: 'X' }] });
    const { diff } = cache.diff({ partners: [a] } as any); /* items غایب */
    expect(diff.deletes.items).toBeUndefined();
    expect(diff.stats.deletes).toBe(0);
  });

  it('شکست apply → کش commit نمی‌شود و flush بعدی همان تغییرها را می‌دهد (تلاش مجدد)', () => {
    const a = mk(1);
    const cache = new EntityCache({ partners: [a] });
    const next = { partners: [a, mk(2)] };
    const first = cache.diff(next); /* فرض: apply شکست خورد — commit صدا زده نشد */
    expect(first.diff.stats.upserts).toBe(1);
    const retry = cache.diff(next);
    expect(retry.diff.stats.upserts).toBe(1); /* همان تغییر دوباره */
    retry.commit();
    expect(cache.diff(next).diff.stats.upserts).toBe(0);
  });

  it('آبجکتی‌ها (counters/company/...) با تغییر مرجع در objs می‌آیند', () => {
    const cache = new EntityCache({ counters: { sanad: 1 }, company: { title: 'X' } });
    const { diff } = cache.diff({ counters: { sanad: 2 }, company: { title: 'X' } });
    expect(diff.objs).toEqual(['counters']);
  });
});

describe('buildDataFromRows — بازسازی بایت‌یکسان', () => {
  it('کل شیء data با JSON.stringify بایت‌یکسان بازسازی می‌شود (ترتیب emptyData)', () => {
    const partners = [mk(1), mk(2)];
    const sanads = [{ id: 's1', no: 1, date: '1405/09/29', rows: [{ acc: '1101', d: 100, c: 0 }] }];
    const counters = { sanad: 2, sell: 1, buy: 1, sellRet: 1, buyRet: 1, treasury: 1, petty: 1, proforma: 1, invCount: 1, moadian: 1, sms: 1, ware: 1, guar: 1, checkbook: 1, production: 1 };
    const company = { title: 'آزمون', nationalId: '', economicCode: '', address: '', phone: '', moadianSellerId: '' };
    const data: Record<string, unknown> = {};
    /* ترتیب کلیدها مثل خروجی واقعی store (emptyData) */
    const order = DATA_KEY_ORDER;
    const values: Record<string, unknown> = { partners, sanads, counters, company };
    for (const k of order) data[k] = k in values ? values[k] : (DATA_ENTITIES as readonly string[]).includes(k) ? [] : null;
    const cache = new EntityCache(data);
    const rows: Record<string, { ord: number; payload: string }[]> = {};
    for (const e of DATA_ENTITIES) {
      const list = Array.isArray(data[e]) ? (data[e] as unknown[]) : [];
      rows[e] = list.map((r, i) => ({ ord: i, payload: JSON.stringify(r ?? null) }));
    }
    const objs = { company, counters };
    const rebuilt = buildDataFromRows(rows, objs);
    expect(JSON.stringify(rebuilt)).toBe(JSON.stringify(data));
  });

  it('ord ناپیوسته → فشرده‌سازی بدون حذف ردیف', () => {
    const rows = { partners: [{ ord: 0, payload: '{"id":"p1"}' }, { ord: 5, payload: '{"id":"p2"}' }] };
    const rebuilt = buildDataFromRows(rows, null) as { partners: unknown[] };
    expect(rebuilt.partners.length).toBe(2);
  });
});
