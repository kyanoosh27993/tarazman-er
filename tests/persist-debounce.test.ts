/* PERF-QA-01 فاز ۲ (v7.3.0) — تست‌های نویسندهٔ debounce-شدهٔ persist
 * قانون: بهینه‌سازی نباید هیچ رفتاری را عوض کند — خروجی نوشتن باید بایت‌یکسان با
 * مسیر قبلی (JSON.stringify({state, version}) + injectStamp) باشد، latest-wins رعایت
 * شود و flush/cancel/busy دقیق کار کنند. */
import { describe, it, expect, vi } from 'vitest';
import { createDebouncedWriter, PERSIST_DEBOUNCE_MS } from '../lib/persistDebounce';
import { injectStamp, makeDataStamp, extractStamp, DataStamp } from '../lib/dataStamp';

/* تایمر دستی — کنترل کامل زمان در تست */
function manualTimers() {
  let now = 0;
  const jobs: { at: number; fn: () => void; id: number }[] = [];
  let nextId = 1;
  return {
    setTimer: (fn: () => void, ms: number) => {
      const id = nextId++;
      jobs.push({ at: now + ms, fn, id });
      return id;
    },
    clearTimer: (t: unknown) => {
      const i = jobs.findIndex(j => j.id === t);
      if (i >= 0) jobs.splice(i, 1);
    },
    advance: (ms: number) => {
      now += ms;
      const due = jobs.filter(j => j.at <= now).sort((a, b) => a.at - b.at);
      for (const j of due) { jobs.splice(jobs.indexOf(j), 1); j.fn(); }
    },
    hasJob: () => jobs.length > 0,
  };
}

const payloadOf = (settings: Record<string, unknown>, data: Record<string, unknown>) =>
  JSON.stringify({ state: { settings, data }, version: 7 });

const stampAt = (savedAt: string): DataStamp => makeDataStamp('inst-test', savedAt);

describe('createDebouncedWriter — هم‌ارزی بایت‌یکسان با مسیر قبلی', () => {
  it('schedule→flush دقیقاً همان خروجی مسیر قبلی (stringify + injectStamp) را می‌نویسد', async () => {
    const tm = manualTimers();
    const written: { name: string; value: string }[] = [];
    const w = createDebouncedWriter(
      async (name, value) => { written.push({ name, value }); },
      PERSIST_DEBOUNCE_MS,
      tm.setTimer, tm.clearTimer,
    );
    const value = payloadOf({ vatRate: 10 }, { partners: [{ id: 'p1', title: 'شرکت آزمون' }] });
    const stamp = stampAt('2026-12-20T01:00:00.000Z');
    /* مسیر قبلی: createJSONStorage → JSON.stringify({state,version}) → injectStamp */
    const oldWay = injectStamp(value, stamp);
    w.schedule('tarazman-er-v1', value);
    await w.flush();
    expect(written).toHaveLength(1);
    /* خروجی نویسنده باید همان ورودی bebyte-یکسان باشد؛ مهر پس از آن تزریق می‌شود (بیت‌به‌بیت همان) */
    expect(written[0].value).toBe(value);
    expect(injectStamp(written[0].value, stamp)).toBe(oldWay);
    expect(extractStamp(injectStamp(written[0].value, stamp))?.savedAt).toBe('2026-12-20T01:00:00.000Z');
  });

  it('latest-wins: سه schedule پشت‌سرهم فقط آخرین مقدار یک بار نوشته می‌شود', async () => {
    const tm = manualTimers();
    const written: string[] = [];
    const w = createDebouncedWriter(async (_n, v) => { written.push(v); }, PERSIST_DEBOUNCE_MS, tm.setTimer, tm.clearTimer);
    w.schedule('k', payloadOf({ a: 1 }, {}));
    w.schedule('k', payloadOf({ a: 2 }, {}));
    w.schedule('k', payloadOf({ a: 3 }, {}));
    await w.flush();
    expect(written).toHaveLength(1);
    expect(JSON.parse(written[0]).state.settings.a).toBe(3);
  });

  it('شلیک خودکار بعد از پنجرهٔ بیکاری', async () => {
    const tm = manualTimers();
    const written: string[] = [];
    const w = createDebouncedWriter(async (_n, v) => { written.push(v); }, PERSIST_DEBOUNCE_MS, tm.setTimer, tm.clearTimer);
    w.schedule('k', payloadOf({}, { x: 1 }));
    expect(w.busy()).toBe(true);
    expect(tm.hasJob()).toBe(true);
    tm.advance(PERSIST_DEBOUNCE_MS);
    await w.flush(); /* انتظار تا پایان نوشتن شلیک‌شده */
    expect(written).toHaveLength(1);
    expect(w.busy()).toBe(false);
  });

  it('flush وسط زنجیره: نوشتن شلیک‌شدهٔ قبلی + مقدار pending، به ترتیب', async () => {
    const tm = manualTimers();
    const written: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    const w = createDebouncedWriter(
      async (_n, v) => { if (written.length === 0) await gate; written.push(v); },
      PERSIST_DEBOUNCE_MS, tm.setTimer, tm.clearTimer,
    );
    w.schedule('k', payloadOf({}, { i: 1 }));
    tm.advance(PERSIST_DEBOUNCE_MS); /* نوشتن اول شروع می‌شود و روی gate می‌ماند */
    const flushP = w.flush(); /* نوشتن اول در جریان + pending جدید نوشته شود */
    w.schedule('k', payloadOf({}, { i: 2 }));
    release(); /* نوشتن اول آزاد شود */
    await flushP;
    await w.flush();
    expect(written.map(x => JSON.parse(x).state.data.i)).toEqual([1, 2]);
    expect(w.busy()).toBe(false);
  });

  it('cancel: مقدار pending دور ریخته می‌شود — هیچ نوشتن انجام نمی‌شود', async () => {
    const tm = manualTimers();
    const written: string[] = [];
    const w = createDebouncedWriter(async (_n, v) => { written.push(v); }, PERSIST_DEBOUNCE_MS, tm.setTimer, tm.clearTimer);
    w.schedule('k', payloadOf({}, {}));
    w.cancel();
    await w.flush();
    tm.advance(10000);
    await w.flush();
    expect(written).toHaveLength(0);
    expect(w.busy()).toBe(false);
  });

  it('خطای write پرتاب‌شده نشست را نمی‌شکند — نوشتن بعدی ادامه می‌یابد', async () => {
    const tm = manualTimers();
    const written: string[] = [];
    let fail = true;
    const w = createDebouncedWriter(
      async (_n, v) => { if (fail) throw new Error('disk full'); written.push(v); },
      PERSIST_DEBOUNCE_MS, tm.setTimer, tm.clearTimer,
    );
    w.schedule('k', payloadOf({}, { i: 1 }));
    await w.flush(); /* خطا قورت داده می‌شود */
    expect(written).toHaveLength(0);
    fail = false;
    w.schedule('k', payloadOf({}, { i: 2 }));
    await w.flush();
    expect(written).toHaveLength(1);
    expect(w.busy()).toBe(false);
  });

  it('busy() در طول نوشتن در جریان true است', async () => {
    const tm = manualTimers();
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    const w = createDebouncedWriter(async () => { await gate; }, PERSIST_DEBOUNCE_MS, tm.setTimer, tm.clearTimer);
    w.schedule('k', payloadOf({}, {}));
    tm.advance(PERSIST_DEBOUNCE_MS);
    expect(w.busy()).toBe(true); /* نوشتن روی gate مانده */
    release();
    await w.flush();
    expect(w.busy()).toBe(false);
  });
});

describe('هم‌ارزی مسیر کامل — رندر سند نهایی vault', () => {
  it('flush خروجی injectStamp‌شده با مهرِ لحظهٔ نوشتن می‌سازد — قابل خواندن با extractStamp', async () => {
    const tm = manualTimers();
    let lastRaw = '';
    const w = createDebouncedWriter(
      async (_n, v) => { lastRaw = injectStamp(v, stampAt('2026-12-20T02:00:00.000Z')); },
      PERSIST_DEBOUNCE_MS, tm.setTimer, tm.clearTimer,
    );
    const data = { partners: Array.from({ length: 500 }, (_, i) => ({ id: 'p' + i, title: 'طرف حساب ' + i })) };
    w.schedule('tarazman-er-v1', payloadOf({ vatRate: 10 }, data));
    await w.flush();
    const j = JSON.parse(lastRaw);
    expect(j.state.data.partners).toHaveLength(500);
    expect(j.version).toBe(7);
    expect(extractStamp(lastRaw)?.savedAt).toBe('2026-12-20T02:00:00.000Z');
  });
});
