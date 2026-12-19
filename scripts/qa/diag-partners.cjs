/* عیب‌یابی یک‌باره UI طرف حساب‌ها — فقط خواندن ساختار DOM */
'use strict';
const path = require('path');
const { withSession } = require('./session.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';

async function main() {
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'diag-partners', password: 'TarazmanQA1405' }, async (cdp) => {
    const r = await cdp.eval(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      await qa.sleep(800);
      const w2 = qa.win('طرف حساب‌ها');
      const txt = w2.textContent || '';
      const i = txt.indexOf('نمایش');
      const selects = [...w2.querySelectorAll('select')].map(s => s.title || s.className);
      const inputs = [...w2.querySelectorAll('input')].slice(0, 6).map(i2 => i2.placeholder || i2.type);
      return {
        hasWin: !!w2,
        snippetAroundNamayesh: i >= 0 ? txt.slice(i - 60, i + 80) : '(not found)',
        hasJam: txt.includes('جمع بازه'),
        selects, inputs,
      };
    })()`);
    console.log(JSON.stringify(r, null, 2));
  });
}

main().catch(e => { console.error(e); process.exit(1); });
