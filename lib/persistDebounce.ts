/* ============================================================
   PERF-QA-01 فاز ۲ (v7.3.0) — نویسندهٔ debounce-شدهٔ حامل persist
   ------------------------------------------------------------
   ریشه‌یابی واقعی (پروفایل CPU نشست‌های ثبت انبوه + لاگ qa-evidence):
     • هر تغییر state (حتی toast و پاک‌شدن toast!) باعث یک چرخهٔ کامل
       stringify کل حامل + انتقال IPC کامل + رمزنگاری/نوشتن کامل فایل
       vault می‌شد → در هر ثبت رکورد ~۳ چرخهٔ O(اندازهٔ داده).
     • با رشد داده (۵٬۵۰۰ طرف‌حساب + ۱۰٬۰۰۰ گردش + …) هر رکورد از ۰.۹s
       به ۲۲.۶s رسید (اندازه‌گیری واقعی سندباکس ۲هسته‌ای).
   راهکار: نوشتن‌های پشت‌سرهم coalesce می‌شوند؛ فقط آخرین مقدار در
   اولین «بیکاری» نوشته می‌شود (تایمر ۱۲۰۰ms) + flushهای اجباری:
     - pagehide / beforeunload (بستن پنجره در Electron)
     - visibilitychange → hidden (مینیمایز/مخفی‌شدن)
     - مهلت خروج در Main تا نوشتن در جریان تمام شود (main.cjs)
   هم‌ارزی: خروجی بایت‌یکسان با مسیر قبلی است — stringify در flush دقیقاً
   همان JSON.stringify({state, version}) مسیر createJSONStorage است و مهر
   با injectStamp تزریق می‌شود (تست هم‌ارزی در tests/persist-debounce.test.ts).
   این ماژول عمداً خالص (بدون DOM/Electron) است تا در vitest قابل تست باشد. */

/** پنجرهٔ بیکاری پیش از نوشتن — کمتر از مهلت ۱.۸ ثانیه‌ای QA-03 (پروتکل آشتی‌دهی) */
export const PERSIST_DEBOUNCE_MS = 1200;

export type DebouncedWriter<T = string> = {
  /** ثبت آخرین مقدار برای نوشتن؛ تایمر بیکاری ریست می‌شود (latest-wins) */
  schedule(name: string, value: T): void;
  /** نوشتن فوری مقدار pending (اگر هست) + انتظار تا پایان نوشتن‌های در جریان */
  flush(): Promise<void>;
  /** دورریختن مقدار pending بدون نوشتن */
  cancel(): void;
  /** آیا نوشتن pending یا در جریان وجود دارد */
  busy(): boolean;
};

export function createDebouncedWriter<T = string>(
  write: (name: string, value: T) => Promise<void> | void,
  debounceMs: number = PERSIST_DEBOUNCE_MS,
  setTimer: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms),
  clearTimer: (t: unknown) => void = (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
): DebouncedWriter<T> {
  let pendingItem: { name: string; value: T } | null = null;
  let timer: unknown = null;
  /* زنجیرهٔ نوشتن‌ها — ترتیب نوشتن‌ها هرگز جابه‌جا نمی‌شود و flush همیشه
     تا پایان همهٔ نوشتن‌های قبلی منتظر می‌ماند */
  let chain: Promise<void> = Promise.resolve();
  let inflight = 0;

  const enqueue = (item: { name: string; value: T }) => {
    inflight += 1;
    chain = chain
      .then(() => write(item.name, item.value))
      .catch(() => { /* خطای نوشتن در لایهٔ پایین‌تر هشدار می‌دهد (raisePersistAlert) */ })
      .finally(() => { inflight -= 1; });
  };

  const fire = () => {
    timer = null;
    const item = pendingItem;
    pendingItem = null;
    if (item) enqueue(item);
  };

  return {
    schedule(name, value) {
      pendingItem = { name, value };
      if (timer !== null) clearTimer(timer);
      timer = setTimer(fire, debounceMs);
    },
    async flush() {
      if (timer !== null) { clearTimer(timer); timer = null; }
      const item = pendingItem;
      pendingItem = null;
      if (item) enqueue(item);
      await chain;
    },
    cancel() {
      if (timer !== null) { clearTimer(timer); timer = null; }
      pendingItem = null;
    },
    busy() {
      return pendingItem !== null || timer !== null || inflight > 0;
    },
  };
}
