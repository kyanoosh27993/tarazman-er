/* کانال تازه پس از رشد — در همان نشست: ۸ ثبت رکورد تا رشد تأخیر، سپس اتصال CDP دوم تازه
 * و سنجش تأخیر روی هر دو اتصال — تفکیک نهایی: انباشت در کلاینت WS ما یا در رندرر/DevTools؟ */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { Cdp, findPageTarget, loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  const i0 = st.phase3.buyer.done;
  E(`=== FRESH-CHANNEL START — from buyer ${i0} ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'fresh-chan', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const lat = async () => { const l = []; for (let k = 0; k < 8; k++) { const t = Date.now(); await qa('1+1'); l.push(Date.now() - t); } return l; };

    E(`fresh-chan[baseline]: med=${med(await lat())}ms`);
    for (let k = 0; k < 8; k++) {
      const i = i0 + k;
      const rec = (i < 100) ? T.buyerLegalRec(i) : T.buyerRealRec(i);
      await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
        await qa.click('طرف حساب جدید', w);
        const m = await qa.waitModal('طرف حساب جدید', 8000);
        qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(rec.title)}, m);
        const typeSel = qa.field('نوع', m);
        if (typeSel && typeSel.tagName === 'SELECT') qa.selectByText('نوع', 'مشتری', m); else await qa.pick('نوع', 'مشتری', m);
        qa.setInput('تلفن', ${JSON.stringify(rec.phone)}, m);
        qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(rec.nationalId)}, m);
        const kindSel = qa.field('نوع شخص (صورتحساب رسمی — بند ۹)', m);
        if (kindSel && kindSel.tagName === 'SELECT') qa.selectByText('نوع شخص (صورتحساب رسمی — بند ۹)', ${JSON.stringify(rec.kind === 'legal' ? 'شخص حقوقی' : 'شخص حقیقی')}, m);
        const ad = qa.field('نشانی کامل (صورتحساب رسمی — بند ۹)', m); if (ad) qa.setVal(ad, ${JSON.stringify(rec.address)});
        const pc = qa.field('کدپستی', m); if (pc) qa.setVal(pc, ${JSON.stringify(rec.postalCode)});
        await qa.click('ذخیره', m);
        await qa.wait(() => !qa.modal(), 30000, 100);
        try { await qa.toastWait('طرف حساب', 1200); } catch {}
        return 'ok';
      })()`);
      st.phase3.buyer.done = i + 1;
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }
    const oldLat = med(await lat());
    E(`fresh-chan[after-8-saves old-conn]: med=${oldLat}ms`);
    /* اتصال دوم تازه به همان target */
    const target = await findPageTarget(9223, 10);
    const cdp2 = new Cdp(target.webSocketDebuggerUrl);
    await cdp2.connect();
    const lat2 = []; for (let k = 0; k < 8; k++) { const t = Date.now(); await cdp2.eval('1+1'); lat2.push(Date.now() - t); }
    const lat3 = []; for (let k = 0; k < 8; k++) { const t = Date.now(); await qa('2+2'); lat3.push(Date.now() - t); }
    E(`fresh-chan[after-8-saves NEW-conn]: med=${med(lat2)}ms  |  old-conn again: med=${med(lat3)}ms`);
    cdp2.close();
  });
  E('=== FRESH-CHANNEL END ===');
}

main().catch(e => { E('FRESH-CHAN CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
