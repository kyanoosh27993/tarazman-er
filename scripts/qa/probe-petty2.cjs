/* پروب ۲ تنخواه — بازتولید دقیق مسیر phase7 (readOptions + makePetty) و مشاهده toast */
'use strict';
const path = require('path');
const { withSession } = require('./session.cjs');
const T = require('./testdata.cjs');
const REPO = path.resolve(__dirname, '..', '..');
const dateFor = (i) => T.date1405(0.62 + ((i % 900) / 900) * 0.33);

async function main() {
  await withSession({ qaHome: '/home/z/my-project/qa-run/profile', cdpPort: 9223, repoDir: REPO, label: 'probe-petty2', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    await qa(`(async () => {
      const qa = window.__qa;
      const dash = qa.win('داشبورد');
      if (dash) { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
      await qa.openWin('تنخواه', 'تنخواه');
      return 'open';
    })()`);

    /* دقیقاً همان readOptions اسکریپت */
    const expenses = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنخواه');
      await qa.selectByText('نوع عملیات', 'هزینه از تنخواه', w);
      const el = qa.field('حساب هزینه (با جستجو)', w);
      let out = [];
      if (el) { el.click(); await qa.sleep(300); }
      const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
      if (dd) out = [...dd.querySelectorAll('div[role="option"]')].map(o => qa.norm(o.textContent));
      const act = document.activeElement; if (act) act.blur();
      await qa.selectByText('نوع عملیات', 'تخصیص تنخواه', w);
      return out;
    })()`);
    console.log('EXPENSES:', JSON.stringify(expenses.slice(0, 4)));

    /* دقیقاً همان makePetty اسکریپت */
    const makePetty = (i, type, amount, desc, expText) => qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنخواه');
      await qa.selectByText('نوع عملیات', ${JSON.stringify(type)}, w);
      ${type === 'spend' && expText ? `await qa.pick('حساب هزینه (با جستجو)', ${JSON.stringify(expText)}, w);` : ''}
      const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, ${JSON.stringify(String(amount))});
      qa.setInput('تاریخ', ${JSON.stringify(dateFor(i))}, w);
      const d = qa.field('شرح', w); if (d) qa.setVal(d, ${JSON.stringify(desc)});
      await qa.click('ثبت', w);
      const t = await qa.toastWait('ثبت شد', 1200).catch((e) => ({ text: '(toast miss) ' + String(e.message || e).slice(0, 120) }));
      return { ok: t.text.includes('سند شماره'), toast: t.text };
    })()`);

    for (const i of [1, 2, 3]) {
      const amount = 500_000 + ((i * 4721) % 2_500_000);
      const expText = expenses[(i - 1) % Math.max(1, expenses.length)] || '';
      const r = await makePetty(i, 'هزینه از تنخواه', amount, `پروب۲ — هزینه تنخواه ${i}`, expText);
      console.log(`rec ${i} exp="${expText.slice(0, 30)}" →`, JSON.stringify(r).slice(0, 200));
    }
  });
}
main().catch(e => { console.error('PROBE CRASH:', e.message); process.exit(1); });
