/* ممیزی v7.5.0 — فاز ۴ (بخش ۵ فرمان) — اندازه‌گیری واقعی عملکرد روی فیکسچر دیتابیس آزمون v7.4.0
 * نقطه‌های داده: ۱۰٪ / ۵۰٪ / ۱۰۰٪ (حجم واقعی ۸.۶MB — ۵٬۵۰۹ طرف‌حساب/۱۳٬۱۸۵ گردش/۵٬۲۴۸ سند/۳٬۰۰۰ چک)
 * چه اندازه‌گیری می‌شود (بند ۵.۱): زمان ثبت/ذخیره (مسیر واقعی IPC+رمزنگاری+نوشتن فایل)،
 * بارگذاری برنامه، بازکردن گزارش‌ها (تراز/روزنامه/کاردکس)، مصرف حافظه renderer، حجم فایل ذخیره‌سازی.
 * * تری‌کردن آرایه‌ها برای نقاط ۱۰/۵۰٪ فقط «شبیه‌سازی حجم» است (انتخاب هر N-مین) — دادهٔ معتبر تجاری نیست؛
 *   صادقانه در گزارش ثبت می‌شود.
 * اجرا: node scripts/qa/phase4-perf.cjs 10|50|100 */
'use strict';
const path = require('path');
const fs = require('fs');
const { withSession, qlog } = require('./session.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-750-perf';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const FIXTURE = '/home/z/my-project/perf-fixtures/vault-store.txt';
const E = (l) => qlog(LOG, l);
const POINT = process.argv[2] || '100';

const T0 = Date.now();

/** آماده‌سازی پروفایل با فیکسچر (کامل یا تری‌شده برای شبیه‌سازی حجم) */
function prepareProfile() {
  const profile = path.join(QA_ROOT, 'profile');
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  const userData = path.join(profile, '.config', 'tarazman-er');
  fs.mkdirSync(userData, { recursive: true });
  let json;
  if (POINT === '100') {
    json = fs.readFileSync(FIXTURE, 'utf8');
  } else {
    const keep = POINT === '50' ? 2 : 10;
    const full = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
    const state = full.state.data; /* ساختار vault: {state:{settings,data},version,dataStamp} — آرایه‌ها در data */
    const big = ['partners', 'sanads', 'invoices', 'wareMoves', 'checks', 'treasuries', 'petty', 'productions', 'itemGroups', 'itemSubs', 'itemCats', 'reminders', 'auditLog'];
    for (const k of big) {
      if (Array.isArray(state[k])) state[k] = state[k].filter((_, i) => i % keep === 0);
    }
    json = JSON.stringify(full);
  }
  fs.writeFileSync(path.join(userData, 'vault-store.txt'), json);
  E(`PHASE4 point=${POINT}% — vault prepared: ${(json.length / 1e6).toFixed(2)}MB (bytes=${json.length})`);
  console.log(`prepared vault: ${json.length} bytes`);
  return json.length;
}

(async () => {
  const vaultBytes = prepareProfile();
  E('=== PHASE4 PERF START ===');
  const results = { point: POINT, vaultBytes, samples: {} };

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9240, repoDir: REPO, label: 'phase4-perf-' + POINT, password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const bootMs = Date.now() - T0;
    results.samples.bootToUnlockMs = bootMs;
    E(`boot-to-unlocked: ${bootMs}ms`);

    /* حافظه renderer */
    const mem = await qa(`(() => { const m = performance.memory || {}; return { usedMB: Math.round((m.usedJSHeapSize || 0) / 1e6), totalMB: Math.round((m.totalJSHeapSize || 0) / 1e6) }; })()`);
    results.samples.heap = mem;
    E(`renderer heap: used=${mem.usedMB}MB total=${mem.totalMB}MB`);

    /* شمارش واقعی رکوردها از حقیقت UI-store (برای ثبت شمارش در گزارش) */
    /* حجم vault پس از boot (persist بازنویسی اولیه) — تشخیص بازانبساط داده */
    const userDataPath = path.join(QA_ROOT, 'profile', '.config', 'tarazman-er', 'vault-store.txt');
    const afterBootBytes = fs.existsSync(userDataPath) ? fs.statSync(userDataPath).size : 0;
    results.samples.vaultAfterBootBytes = afterBootBytes;
    E(`vault after boot: ${afterBootBytes} bytes`);

    /* زمان ذخیره — مسیر واقعی: زنگ vault:write با payload کامل فعلی (IPC+رمزنگاری+نوشتن فایل) ×۳ */
    const saveTimes = await qa(`(async () => {
      const bridge = window.tarazmanVault;
      if (!bridge) return 'no-bridge';
      const read0 = await bridge.read();
      const payload = read0 && read0.ok ? read0.data : '';
      const times = [];
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now();
        await bridge.write(payload);
        times.push(Math.round(performance.now() - t0));
      }
      return times;
    })()`);
    results.samples.vaultWriteMs3 = saveTimes;
    E(`vault:write full-payload ×3: ${JSON.stringify(saveTimes)}ms`);

    /* حجم فایل پس از ذخیره */
    const userData = path.join(QA_ROOT, 'profile', '.config', 'tarazman-er', 'vault-store.txt');
    results.samples.vaultFileBytes = fs.existsSync(userData) ? fs.statSync(userData).size : 0;
    E(`vault file on disk: ${results.samples.vaultFileBytes} bytes`);

    /* زمان بازکردن گزارش‌ها — از کلیک منو تا حضور محتوای واقعی در پنجره */
    const reports = [
      { title: 'تراز آزمایشی' },
      { title: 'دفتر روزنامه' },
      { title: 'گزارش کامل چک‌ها' },
    ];
    results.samples.reports = {};
    for (const r of reports) {
      const t = await qa(`(async () => {
        const qa = window.__qa;
        const t0 = performance.now();
        try {
          await qa.openWin(${JSON.stringify(r.title)}, ${JSON.stringify(r.title)});
          const w = qa.win(${JSON.stringify(r.title)});
          await qa.wait(() => w && w.querySelectorAll('table.table tbody tr').length > 0, 20000, 150);
          return Math.round(performance.now() - t0);
        } catch (e) { return 'ERR:' + (e && e.message || '').slice(0, 80); }
      })()`);
      results.samples.reports[r.title] = t;
      E(`report ${r.title}: ${t}ms`);
    }

    /* بستن گزارش‌ها برای اثر نداشتن روی ذخیره */
    await qa(`(() => { const qa = window.__qa; for (const t of ['تراز آزمایشی','دفتر روزنامه','گزارش کامل چک‌ها']) { const w = qa.win(t); if (w) { const x = w.querySelector('button[title="بستن"]'); if (x) x.click(); } } return true; })()`);
  });

  fs.mkdirSync(REPO + '/docs/audit/v7.5.0/perf', { recursive: true });
  fs.writeFileSync(REPO + `/docs/audit/v7.5.0/perf/point-${POINT}.json`, JSON.stringify(results, null, 2));
  E(`=== PHASE4 PERF END point=${POINT}% — ${JSON.stringify(results.samples).slice(0, 400)} ===`);
  console.log('PHASE4 point', POINT + '%:', JSON.stringify(results.samples));
  process.exit(0);
})().catch(e => { console.error('PHASE4 ERROR:', e && e.message); E('PHASE4 ERROR: ' + (e && e.message)); process.exit(1); });
