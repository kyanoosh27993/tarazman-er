/* PERF-QA-01 — تست‌های هم‌ارزی مسیر ذخیره سبک‌شده
 * قانون: بهینه‌سازی نباید هیچ رفتاری را عوض کند — خروجی باید بایت‌یکسان و
 * مهر/تشخیص نوشتن نمونهٔ دیگر دقیقاً همان قبلی باشد. */
import { describe, it, expect, vi } from 'vitest';
import { injectStamp, extractStamp, decideStampConflict, makeDataStamp, APP_VERSION, DataStamp } from '../lib/dataStamp';

const stampOf = (savedAt: string, instanceId = 'inst-test'): DataStamp => ({ ...makeDataStamp(instanceId, savedAt), instanceId });

describe('injectStamp — هم‌ارزی بایت‌یکسان با مسیر قدیمی', () => {
  it('حامل معمولی: خروجی تزریق == JSON.stringify({...parse(value), dataStamp})', () => {
    const payload = { state: { data: { partners: [{ id: 'p1', title: 'شرکت آزمون' }] }, settings: { vatRate: 10 } }, version: 7 };
    const value = JSON.stringify(payload);
    const stamp = stampOf('2026-12-19T01:00:00.000Z');
    const oldWay = JSON.stringify({ ...JSON.parse(value), dataStamp: stamp });
    const newWay = injectStamp(value, stamp);
    expect(newWay).toBe(oldWay); /* بایت‌یکسان — نه فقط deep-equal */
    expect(JSON.parse(newWay)).toEqual({ ...payload, dataStamp: stamp });
    expect(extractStamp(newWay)).toEqual(stamp);
  });

  it('حامل خالی {}: خروجی معتبر و هم‌ارز', () => {
    const stamp = stampOf('2026-12-19T01:00:01.000Z');
    const oldWay = JSON.stringify({ ...JSON.parse('{}'), dataStamp: stamp });
    expect(injectStamp('{}', stamp)).toBe(oldWay);
  });

  it('کاراکتر } داخل رشته‌ها نباید تزریق را خراب کند', () => {
    const payload = { state: { note: 'این متن با } تمام می‌شود' }, version: 7 };
    const value = JSON.stringify(payload);
    const stamp = stampOf('2026-12-19T01:00:02.000Z');
    const out = injectStamp(value, stamp);
    expect(out).toBe(JSON.stringify({ ...JSON.parse(value), dataStamp: stamp }));
    expect(extractStamp(out)?.savedAt).toBe('2026-12-19T01:00:02.000Z');
  });

  it('ورودی غیرآبجکت → fallback مسیر قدیمی (بدون پرتاب خطا)', () => {
    const stamp = stampOf('2026-12-19T01:00:03.000Z');
    const num = '42';
    expect(injectStamp(num, stamp)).toBe(JSON.stringify({ ...JSON.parse(num), dataStamp: stamp }));
    const garbage = 'not-json{';
    /* JSON.parse می‌شکند → همان رفتار قدیمی: حامل بدون مهر برگردانده می‌شود */
    expect(injectStamp(garbage, stamp)).toBe(garbage);
    expect(extractStamp(injectStamp(garbage, stamp))).toBe(null);
  });

  it('حامل چندکلیدی بزرگ — ترتیب کلیدها حفظ و dataStamp آخرین کلید است', () => {
    const payload = { alpha: 1, beta: { gamma: [1, 2, 3] }, state: { x: 'y' }, version: 7 };
    const value = JSON.stringify(payload);
    const stamp = stampOf('2026-12-19T01:00:04.000Z');
    const out = JSON.parse(injectStamp(value, stamp));
    expect(Object.keys(out)).toEqual(['alpha', 'beta', 'state', 'version', 'dataStamp']);
  });
});

describe('تشخیص نوشتن نمونهٔ دیگر روی مسیر تزریق‌شده', () => {
  it('مهرِ تزریقی همان مهر ذخیره‌شده است → verdict none', () => {
    const stamp = stampOf('2026-12-19T01:00:05.000Z');
    const envelope = injectStamp(JSON.stringify({ state: {}, version: 7 }), stamp);
    expect(decideStampConflict(extractStamp(envelope) || undefined, stamp)).toBe('none');
  });

  it('نوشتهٔ نمونهٔ دیگر (savedAt متفاوت) روی حامل تزریقی → external-write', () => {
    const mine = stampOf('2026-12-19T01:00:06.000Z');
    const theirs = stampOf('2026-12-19T01:05:00.000Z', 'inst-other');
    const envelope = injectStamp(JSON.stringify({ state: {}, version: 7 }), theirs);
    expect(decideStampConflict(extractStamp(envelope) || undefined, mine)).toBe('external-write');
  });

  it('فایل بی‌مهر (داده قدیمی) → none — سازگاری', () => {
    const mine = stampOf('2026-12-19T01:00:07.000Z');
    expect(decideStampConflict(extractStamp('{"state":{}}') || undefined, mine)).toBe('none');
  });
});

describe('adapter ذخیره سبک‌شده (شبیه‌سازی bridge.stamp)', () => {
  /** بازسازی منطق setItem سبک‌شدهٔ store.ts — همان ترتیب تصمیم‌ها، بدون وابستگی zustand */
  async function lightSetItem(bridge: { stamp: () => Promise<{ ok: boolean; stamp?: DataStamp | null }>; write: (v: string) => Promise<{ ok: boolean }> }, value: string, lastKnown: DataStamp | null, alert: (kind: string) => void) {
    let storedStamp: DataStamp | null = null;
    try {
      const res = await bridge.stamp();
      if (res && res.ok) storedStamp = res.stamp || null;
    } catch { storedStamp = null; }
    const verdict = decideStampConflict(storedStamp || undefined, lastKnown || undefined, APP_VERSION); /* پین نسخه حذف شد — نسخهٔ واقعی برنامه (درس ارتقای ۷.۴) */
    if (verdict === 'external-write' || verdict === 'newer-version') alert(verdict);
    const stamp = makeDataStamp('inst-light');
    const toWrite = injectStamp(value, stamp);
    const res = await bridge.write(toWrite);
    return { toWrite, verdict, alertFired: verdict === 'external-write' || verdict === 'newer-version', resOk: res.ok };
  }

  it('bridge سالم → نوشتن انجام می‌شود، بدون هشدار کاذب، مهر تازه داخل حامل', async () => {
    const theirs = stampOf('2026-12-19T01:00:08.000Z', 'inst-other');
    const bridge = {
      stamp: vi.fn(async () => ({ ok: true, stamp: null })),
      write: vi.fn(async (v: string) => ({ ok: true })),
    };
    const r = await lightSetItem(bridge, JSON.stringify({ state: {}, version: 7 }), null, () => {});
    expect(r.resOk).toBe(true);
    expect(r.alertFired).toBe(false);
    expect(extractStamp(r.toWrite)?.instanceId).toBe('inst-light');
    expect(bridge.stamp).toHaveBeenCalledTimes(1);
  });

  it('نمونهٔ دیگر نوشته → هشدار external-write ولی نوشتن همان انجام می‌شود (رفتار قدیمی)', async () => {
    const theirs = stampOf('2026-12-19T01:00:09.000Z', 'inst-other');
    const mine = stampOf('2026-12-19T01:00:08.500Z', 'inst-mine');
    const bridge = {
      stamp: vi.fn(async () => ({ ok: true, stamp: theirs })),
      write: vi.fn(async (v: string) => ({ ok: true })),
    };
    const alerts: string[] = [];
    const r = await lightSetItem(bridge, JSON.stringify({ state: {}, version: 7 }), mine, (k) => alerts.push(k));
    expect(alerts).toEqual(['external-write']);
    expect(r.resOk).toBe(true);
  });

  it('خطای bridge.stamp → هیچ هشداری نیست، نوشتن ادامه می‌یابد (سازگاری با رفتار قدیمی)', async () => {
    const bridge = {
      stamp: vi.fn(async () => { throw new Error('ipc down'); }),
      write: vi.fn(async (v: string) => ({ ok: true })),
    };
    const alerts: string[] = [];
    const r = await lightSetItem(bridge, JSON.stringify({ state: {}, version: 7 }), stampOf('2026-12-19T01:00:10.000Z'), (k) => alerts.push(k));
    expect(alerts).toEqual([]);
    expect(r.resOk).toBe(true);
    expect(extractStamp(r.toWrite)?.instanceId).toBe('inst-light');
  });
});
