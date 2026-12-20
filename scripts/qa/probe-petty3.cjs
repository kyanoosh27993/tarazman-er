/* پروب ۳ تنخواه — ابزاردارد: وضعیت فیلد حساب پس از هر گام */
'use strict';
const path = require('path');
const { withSession } = require('./session.cjs');
const REPO = path.resolve(__dirname, '..', '..');

async function main() {
  await withSession({ qaHome: '/home/z/my-project/qa-run/profile', cdpPort: 9223, repoDir: REPO, label: 'probe-petty3', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    const inspect = () => qa(`(() => {
      const qa = window.__qa; const w = qa.win('تنخواه');
      const el = qa.field('حساب هزینه (با جستجو)', w);
      const typeEl = qa.field('نوع عملیات', w);
      return {
        type: typeEl ? typeEl.value : null,
        tag: el ? el.tagName : 'no-el',
        val: el ? (el.value || '') : '',
        txt: el ? (el.textContent || '').slice(0, 50) : '',
        listboxes: document.querySelectorAll('div[role="listbox"]').length,
      };
    })()`);

    await qa(`(async () => {
      const qa = window.__qa;
      const dash = qa.win('داشبورد');
      if (dash) { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
      await qa.openWin('تنخواه', 'تنخواه');
      const w = qa.win('تنخواه');
      await qa.selectByText('نوع عملیات', 'هزینه از تنخواه', w);
      await qa.sleep(200);
      return 'spend-mode';
    })()`);
    console.log('after type=spend:', JSON.stringify(await inspect()));

    /* حالت A — کد کوتاه */
    const ra = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنخواه');
      const r = await qa.pick('حساب هزینه (با جستجو)', '520101', w);
      return { pickRes: r };
    })()`);
    console.log('A pick(code):', JSON.stringify(ra), JSON.stringify(await inspect()));

    /* ریست به allocate و برگشت به spend — شبیه جریان اسکریپت */
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنخواه');
      await qa.selectByText('نوع عملیات', 'تخصیص تنخواه', w); await qa.sleep(150);
      await qa.selectByText('نوع عملیات', 'هزینه از تنخواه', w); await qa.sleep(150);
      return 'reset';
    })()`);
    console.log('after reset:', JSON.stringify(await inspect()));

    /* حالت B — متن کامل */
    const rb = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنخواه');
      const r = await qa.pick('حساب هزینه (با جستجو)', '510201 — بهای تمام شده کالای فروش رفته و خدمات ارائه شده', w);
      return { pickRes: r };
    })()`);
    console.log('B pick(full):', JSON.stringify(rb), JSON.stringify(await inspect()));
  });
}
main().catch(e => { console.error('PROBE CRASH:', e.message); process.exit(1); });
