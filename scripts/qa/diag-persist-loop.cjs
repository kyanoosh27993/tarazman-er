/* عیب‌یابی حلقه persist در سکون — شمارش writeهای vault در ۶ ثانیه بی‌تعاملی
 * + شماره‌گذاری کلیدهای تغییرکننده بین دو نوشتن متوالی (فقط مشاهده — بدون ثبت داده) */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  E('=== PERSIST-LOOP DIAG START ===');
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'persist-loop', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);

    const r = await qa(`(async () => {
      /* نصب شمارندهٔ مشاهده‌گر روی پل واقعی vault (بدون تغییر رفتار) */
      const bridge = window.tarazmanVault;
      const origWrite = bridge.write.bind(bridge);
      let count = 0, sizes = [], lastPayload = null, firstPayload = null;
      const t0 = performance.now();
      bridge.write = async (v) => {
        count++; sizes.push(String(v || '').length);
        if (count === 1) firstPayload = String(v || '');
        lastPayload = String(v || '');
        return origWrite(v);
      };
      /* ۶ ثانیه سکون کامل */
      await new Promise(r2 => setTimeout(r2, 6000));
      bridge.write = origWrite;
      /* تشخیص کلیدهای تغییرکننده بین اولین و آخرین نوشتنِ همان ۶ ثانیه */
      let changedTop = [], changedSettings = [], savedAtDelta = null;
      try {
        const a = JSON.parse(firstPayload || '{}');
        const b = JSON.parse(lastPayload || '{}');
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) changedTop.push(k);
        }
        const sa = a.settings || {}, sb = b.settings || {};
        for (const k of new Set([...Object.keys(sa), ...Object.keys(sb)])) {
          if (JSON.stringify(sa[k]) !== JSON.stringify(sb[k])) changedSettings.push(k);
        }
        if (a.dataStamp && b.dataStamp) savedAtDelta = (new Date(b.dataStamp.savedAt) - new Date(a.dataStamp.savedAt));
      } catch {}
      return { count, avgSize: Math.round(sizes.reduce((x, y) => x + y, 0) / Math.max(1, sizes.length)), changedTop, changedSettings, savedAtDelta, wallMs: Math.round(performance.now() - t0) };
    })()`);
    E('PERSIST-LOOP RESULT: ' + JSON.stringify(r));
    console.log(JSON.stringify(r, null, 2));
  });
  E('=== PERSIST-LOOP DIAG END ===');
}

main().catch(e => { E('PERSIST-LOOP DIAG CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
