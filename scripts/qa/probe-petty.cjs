/* پروب دیباگ تنخواه — یک spend واقعی و مشاهده دقیق رفتار */
'use strict';
const path = require('path');
const { withSession } = require('./session.cjs');
const REPO = path.resolve(__dirname, '..', '..');

async function main() {
  await withSession({ qaHome: '/home/z/my-project/qa-run/profile', cdpPort: 9223, repoDir: REPO, label: 'probe-petty', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    const r = await qa(`(async () => {
      const qa = window.__qa;
      const dash = qa.win('داشبورد');
      if (dash) { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
      await qa.openWin('تنخواه', 'تنخواه');
      const w = qa.win('تنخواه');
      const bal = qa.norm(w.querySelector('.hint-box b')?.textContent || '');
      await qa.selectByText('نوع عملیات', 'هزینه از تنخواه', w);
      await qa.sleep(250);
      const el = qa.field('حساب هزینه (با جستجو)', w);
      const pickRes = await qa.pick('حساب هزینه (با جستجو)', '520101', w).catch(e => 'PICK-FAIL: ' + e.message);
      const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, '1000000');
      qa.setInput('تاریخ', '1405/11/15', w);
      const d = qa.field('شرح', w); if (d) qa.setVal(d, 'پروب — هزینه تنخواه آزمایشی');
      await qa.sleep(200);
      const saveBtn = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'ثبت');
      await qa.click('ثبت', w);
      const t = await qa.toastWait('', 1500).catch(() => ({ text: '(no toast at all)' }));
      await qa.sleep(400);
      const bal2 = qa.norm(w.querySelector('.hint-box b')?.textContent || '');
      return { bal, pickRes, saveBtnFound: !!saveBtn, toast: t.text, balAfter: bal2 };
    })()`);
    console.log(JSON.stringify(r, null, 1));
  });
}
main().catch(e => { console.error('PROBE CRASH:', e.message); process.exit(1); });
