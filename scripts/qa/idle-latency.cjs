/* تأخیر کانال در سکون طولانی — بدون هیچ ذخیره، هر ۵ ثانیه یک بار med تأخیر eval سبک */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  E('=== IDLE-LATENCY START (60s, zero saves) ===');
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'idle-lat', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    for (let slot = 0; slot < 12; slot++) {
      const lat = [];
      for (let k = 0; k < 10; k++) { const t = Date.now(); await qa('1+1'); lat.push(Date.now() - t); }
      E(`idle-slot[${slot}]: evalMed=${med(lat)}ms max=${Math.max(...lat)}ms`);
      await qa('new Promise(r => setTimeout(r, 5000))');
    }
  });
  E('=== IDLE-LATENCY END ===');
}

main().catch(e => { E('IDLE-LAT CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
