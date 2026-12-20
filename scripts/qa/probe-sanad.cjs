/* پروب ساختار ردیف سند دستی برای سناریو E1 */
'use strict';
const path = require('path');
const { withSession } = require('./session.cjs');
const REPO = path.resolve(__dirname, '..', '..');

async function main() {
  await withSession({ qaHome: '/home/z/my-project/qa-run/profile', cdpPort: 9223, repoDir: REPO, label: 'probe-sanad', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    const r = await qa(`(async () => {
      const qa = window.__qa;
      await qa.openWin('سند دستی', 'سند دستی');
      const w = qa.win('سند دستی');
      const nb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'سند جدید');
      nb.click(); await qa.sleep(600);
      const dlg = qa.modal() || w;
      const rows = [...dlg.querySelectorAll('table.table tbody tr')];
      const info = rows.slice(0, 2).map(tr => ({
        nInputs: tr.querySelectorAll('input').length,
        inputTypes: [...tr.querySelectorAll('input')].map(i => (i.className || '') + '|' + (i.placeholder || '')),
        nSelects: tr.querySelectorAll('select').length,
        nButtons: tr.querySelectorAll('button').length,
        btnTexts: [...tr.querySelectorAll('button')].map(b => qa.norm(b.textContent)).slice(0, 4),
      }));
      const labels = [...dlg.querySelectorAll('.field > label')].map(l => qa.norm(l.textContent)).slice(0, 10);
      const isModal = !!qa.modal();
      return { isModal, labels, rowCount: rows.length, rows: info };
    })()`);
    console.log(JSON.stringify(r, null, 1));
  });
}
main().catch(e => { console.error('PROBE CRASH:', e.message); process.exit(1); });
