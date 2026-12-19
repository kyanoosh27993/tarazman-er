/* استخراج کامل گردش‌های انبار از UI واقعی (همه ردیف‌های جدول رسید و حواله)
 * خروجی: حقیقت per-item purchased/sold + Σqty واقعی → اصلاح state.phase4 */
'use strict';
const fs = require('fs');
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  E('=== EXTRACT-MOVES START ===');
  let rows = null;
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'extract-moves', password: 'TarazmanQA1405' }, async (cdp) => {
    rows = await cdp.eval(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
      if (!qa.win('انبارها و حواله انبار')) { await qa.menu('انبارها و حواله'); await qa.wait(() => qa.win('انبارها و حواله انبار'), 10000, 200); }
      const wh = qa.win('انبارها و حواله انبار');
      const tab = [...wh.querySelectorAll('button.tab')].find(b => (b.textContent || '').includes('رسید و حواله'));
      tab.click(); await qa.sleep(2500);
      const w2 = qa.win('انبارها و حواله انبار');
      const tables = [...w2.querySelectorAll('table.table')];
      let movesTable = null, maxRows = 0;
      for (const t of tables) { const n = t.querySelectorAll('tbody tr').length; if (n > maxRows) { maxRows = n; movesTable = t; } }
      const out = [];
      for (const tr of movesTable.querySelectorAll('tbody tr')) {
        const tds = [...tr.querySelectorAll('td')];
        if (tds.length < 6) continue;
        out.push({
          no: qa.toEn(qa.norm(tds[0].textContent)),
          kind: qa.norm(tds[2].textContent),
          item: qa.norm(tds[3].textContent),
          qty: qa.toEn(qa.norm(tds[4].textContent)),
        });
      }
      return out;
    })()`);
  });
  if (!rows) { E('EXTRACT-MOVES failed'); process.exit(1); }
  E(`extracted ${rows.length} move rows from UI`);

  /* تجمیع حقیقت per-item — نگاشت عنوان کالا به ایندکس مولد */
  const T = require('./testdata.cjs');
  const byTitle = new Map(T.GOODS.map(g => [g.title, g.idx]));
  const purchased = {}, sold = {};
  let totalQty = 0, unmapped = [];
  for (const r of rows) {
    const qty = parseInt(r.qty, 10) || 0;
    totalQty += qty;
    const idx = byTitle.get(r.item);
    if (idx === undefined) { unmapped.push(r.item); continue; }
    if (r.kind.includes('خرید') || r.kind.includes('رسید')) purchased[idx] = (purchased[idx] || 0) + qty;
    else if (r.kind.includes('فروش') || r.kind.includes('خروج')) sold[idx] = (sold[idx] || 0) + qty;
  }
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase4.purchased = purchased;
  st.phase4.sold = sold;
  st.phase4.trueMoveDocs = rows.length;
  st.phase4.trueMoveQty = totalQty;
  st.phase4.unmappedTitles = [...new Set(unmapped)];
  /* حقیقت فاکتورها از UI (از صحت‌سنجی قبلی) */
  st.phase4.buy.invoices = 22;
  st.phase4.sell.invoices = 20;
  /* هدف فروش جدید = ۱۰٬۰۰۰ − Σqty واقعی همه گردش‌ها */
  st.phase4.sellTargetDynamic = Math.max(0, 10000 - totalQty);
  saveState(path.join(QA_ROOT, 'state.json'), st);
  const summary = { docs: rows.length, totalQty, purchased, sold, unmapped: st.phase4.unmappedTitles.length, sellTarget: st.phase4.sellTargetDynamic };
  E('EXTRACT-MOVES TRUTH: ' + JSON.stringify(summary));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(e => { E('EXTRACT-MOVES CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
