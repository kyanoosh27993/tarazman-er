/* پروب دیباگ فاز ۶ — ساختار واقعی DOM پنجره چک‌ها و دسته‌چک‌ها */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');

const REPO = path.resolve(__dirname, '..', '..');

async function main() {
  await withSession({ qaHome: '/home/z/my-project/qa-run/profile', cdpPort: 9223, repoDir: REPO, label: 'probe6', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    const r = await qa(`(async () => {
      const qa = window.__qa;
      const dash = qa.win('داشبورد');
      if (dash) { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
      await qa.openWin('چک‌های دریافتی', 'چک‌های دریافتی');
      const w = qa.win('چک‌های دریافتی');
      if (!w) return { win: 'NOT-OPEN', titles: [...document.querySelectorAll('.window, [class*=window]')].map(x => x.title || qa.norm(x.textContent).slice(0, 30)).slice(0, 10) };
      const labels = [...w.querySelectorAll('.field > label')].map(l => qa.norm(l.textContent));
      const bankFld = [...w.querySelectorAll('.field')].find(f => qa.norm(f.querySelector(':scope > label')?.textContent || '') === 'بانک');
      const bankEl = bankFld ? bankFld.querySelector('input, select, button.select, textarea') : null;
      return {
        win: 'open',
        labels,
        bankTag: bankEl ? bankEl.tagName + '.' + bankEl.className : 'no-element',
        bankHTML: bankFld ? bankFld.innerHTML.slice(0, 220) : 'no-field',
      };
    })()`);
    console.log(JSON.stringify(r, null, 1));
  });
}
main().catch(e => { console.error('PROBE CRASH:', e.message); process.exit(1); });
