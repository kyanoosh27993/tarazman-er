/* سنجش تأخیر event-loop داخل رندرر (بدون CDP در حلقه اندازه‌گیری)
 * هر ۲ ثانیه: drift واقعی setInterval(100ms) + اعداد V8 — سپس ۵ ثبت رکورد و ادامه سنجش */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  const i0 = st.phase3.buyer.done;
  E(`=== LOOP-DRIFT START — from buyer ${i0} ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'loop-drift', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      window.__drift = { samples: [], iv: setInterval(() => {
        const t0 = performance.now();
        setTimeout(() => { window.__drift.samples.push(Math.round(performance.now() - t0 - 100)); }, 100);
      }, 2000) };
      return 'drift-installed';
    })()`);

    const readDrift = async (tag) => {
      const d = await qa(`(() => { const s = window.__drift.samples.splice(0); return { n: s.length, avg: s.length ? Math.round(s.reduce((a,b)=>a+b,0)/s.length) : -1, max: s.length ? Math.max(...s) : -1, heap: Math.round((performance.memory?.usedJSHeapSize||0)/1048576) }; })()`);
      E(`drift[${tag}]: avgDelay=${d.avg}ms max=${d.max}ms heap=${d.heap}MB (n=${d.n})`);
    };

    await qa('new Promise(r => setTimeout(r, 4000))');
    await readDrift('baseline');
    for (let k = 0; k < 5; k++) {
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
      await qa('new Promise(r => setTimeout(r, 3000))');
      await readDrift(`after-save-${k + 1}`);
    }
  });
  E('=== LOOP-DRIFT END ===');
}

main().catch(e => { E('LOOP-DRIFT CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
