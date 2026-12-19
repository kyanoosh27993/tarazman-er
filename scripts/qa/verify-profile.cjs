/* صحت‌سنجی پروفایل QA — بوت واقعی + بازکردن قفل + شمارش طرف‌حساب‌ها از UI واقعی
 * (بدون هیچ ثبت داده — فقط خواندن شمارش از فهرست واقعی ماژول طرف حساب‌ها) */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState } = require('./cdp.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  const done3 = st.phase3 ? `supplier=${st.phase3.supplier.done}/509 buyer=${st.phase3.buyer.done}/5000` : '(no phase3)';
  E(`=== VERIFY-PROFILE START (state.json: ${done3}) ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'verify-profile', password: 'TarazmanQA1405' }, async (cdp) => {
    const r = await cdp.eval(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      await qa.sleep(600);
      const w2 = qa.win('طرف حساب‌ها');
      /* بالا بردن تعداد ردیف صفحه از کنترل واقعی UI (select صفحه‌بندی) */
      const ps = [...w2.querySelectorAll('select')].find(s => (s.title || '').includes('تعداد ردیف'));
      if (ps) qa.setSel(ps, '1000');
      await qa.sleep(700);
      const readTotal = () => {
        const txt = qa.toEn(w2.textContent || '');
        const m = txt.match(/نمایش\\s*(\\d+)[^\\d]+(\\d+)\\s*از\\s*(\\d+)/);
        return m ? parseInt(m[3], 10) : null;
      };
      const total = readTotal();
      /* شمارش واقعی از فیلتر زنده ستون «نوع» (سومین ستون — فیلتر onChange زنده) */
      const colFilters = [...w2.querySelectorAll('input[placeholder="جستجو…"]')];
      const typeFilter = colFilters[2];
      const countBy = async (term) => {
        qa.setVal(typeFilter, term); await qa.sleep(900);
        const c = readTotal();
        qa.setVal(typeFilter, ''); await qa.sleep(500);
        return c;
      };
      const sup = await countBy('تأمین‌کننده');
      const buy = await countBy('مشتری');
      return { total, suppliers: sup, buyers: buy, colFilterCount: colFilters.length };
    })()`);
    E('VERIFY-PROFILE RESULT: ' + JSON.stringify(r));
    console.log(JSON.stringify(r, null, 2));
  });
  E('=== VERIFY-PROFILE END ===');
}

main().catch(e => { E('VERIFY-PROFILE CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
