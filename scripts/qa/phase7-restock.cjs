/* فاز ۷-مکمل — تأمین مجدد مواد اولیه از فرم واقعی فاکتور خرید (پیش‌نیاز بند ۲۲)
 * ریشه واقعی: موجودی «ماده اولیه پلیمری آزمون ۱» پس از فاز ۴ به ۲ واحد رسید — هیچ دستور تولیدی
 * (حتی qty=1 با ضایعات ۵٪) ممکن نیست. یک فاکتور خرید واقعی دو ردیفه از فرم واقعی ثبت می‌شود.
 * قانون مأموریت: فقط فرم واقعی UI — بدون INSERT مستقیم یا تزریق Store
 * تاریخ ۱۴۰۵/۱۲/۲۸ = تاریخ آخرین سند قطعی (بند ۵ — از آن به بعد مجاز)
 * node scripts/qa/phase7-restock.cjs [timeboxMs]
 */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs/qa-evidence.log');
const E = (l) => qlog(LOG, l);
const TIMEBOX = parseInt(process.argv[2] || '180000', 10);

function pushEvidence(tag) {
  try {
    const out = execSync('bash scripts/qa/push-evidence.sh', { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    E(`evidence push (${tag}): ` + out.trim().split('\n').slice(-1)[0]);
  } catch (e2) {
    E(`evidence push FAILED (${tag}): ` + String(e2.message || e2).slice(0, 200));
  }
}

/* مواد موردنیاز ۱۹ دستور تولید باقی‌مانده (qty = 3 + (i*7)%20 برای i=1..19 → Σqty=247):
 * پلیمر ۲×۱.۰۵×۲۴۷ ≈ ۵۱۹ → ۶۰۰ | فلز ۱×۲۴۷ = ۲۴۷ → ۳۰۰ */
const LINES = [
  { barcode: '6261196611003', qty: 600, note: 'ماده اولیه پلیمری آزمون ۱' },
  { barcode: '6261197921743', qty: 300, note: 'ماده اولیه فلزی آزمون ۳' },
];
const DATE = '1405/12/28'; /* ≥ آخرین سند قطعی (۱۴۰۵/۱۲/۲۸ شماره ۱۰۶۵) — بند ۵ */

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase7 = st.phase7 || { receive: 0, pay: 0, petty: 0, production: 0, failed: [], timing: {} };
  st.phase7.restock = st.phase7.restock || { invoices: 0, moves: 0 };
  const start = Date.now();
  E(`=== PHASE7-RESTOCK START — restock=${JSON.stringify(st.phase7.restock)} ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'phase7-restock', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const winTitle = 'فاکتور خرید';
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      if (!qa.win(${JSON.stringify(winTitle)})) {
        await qa.menu(${JSON.stringify(winTitle)});
        await qa.wait(() => qa.win(${JSON.stringify(winTitle)}), 10000, 200);
      }
      return 'open';
    })()`);

    if (st.phase7.restock.invoices > 0) { E('restock: already done — skip'); return; }

    const partner = T.supplierRec(0);
    const r = await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win(${JSON.stringify(winTitle)});
      const openBtn = qa.btn('صدور ${winTitle}', w);
      if (!openBtn) throw new Error('open-btn-not-found');
      openBtn.click(); await qa.sleep(350);
      await qa.pick('فروشنده (تأمین‌کننده)', ${JSON.stringify(partner.nationalId)}, w);
      qa.setInput('تاریخ صدور', ${JSON.stringify(DATE)}, w);
      const desc = qa.field('شرح', w); if (desc) qa.setVal(desc, 'فاز ۷ مکمل — تأمین مجدد مواد اولیه برای دستورهای تولید بند ۲۲');
      const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w);
      if (!scanField) throw new Error('scan-field-not-found');
      const rowsSpec = ${JSON.stringify(LINES)};
      for (const rs of rowsSpec) {
        qa.setVal(scanField, rs.barcode); await qa.sleep(70);
        qa.pressEnter(scanField); await qa.sleep(150);
        const panel = qa.panel('صدور', w) || w;
        const tables = panel.querySelectorAll('table.table');
        const formTable = tables[0];
        const tr = formTable.querySelector('tbody tr:last-child');
        const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
        if (qtyInp) { qa.setVal(qtyInp, String(rs.qty)); await qa.sleep(90); }
      }
      await qa.click('ذخیره و صدور سند', w);
      const t = await qa.toastWait('ثبت شد', 6000).catch((e) => ({ text: '(toast miss) ' + String(e.message || e).slice(0, 160) }));
      await qa.sleep(1800); /* مهلت persist — درس QA-03 */
      const panelGone = !qa.panel('صدور', w);
      if (t.text.includes('ثبت نشد')) throw new Error('save-rejected: ' + t.text);
      if (t.text.includes('(toast miss)') && !panelGone) throw new Error('no-toast AND panel-still-open — ثبت نامشخص');
      return { toast: t.text, panelGone };
    })()`);

    st.phase7.restock.invoices += 1;
    st.phase7.restock.moves += LINES.length;
    E(`restock[1] OK — toast: ${String(r.toast).slice(0, 110)} — panelGone=${r.panelGone}`);
    saveState(path.join(QA_ROOT, 'state.json'), st);
    st.phase7.timing.restock = { batchMs: Date.now() - start };
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E(`=== PHASE7-RESTOCK END — restock=${JSON.stringify(st.phase7.restock)} ===`);
    pushEvidence('restock');
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE7-RESTOCK CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
