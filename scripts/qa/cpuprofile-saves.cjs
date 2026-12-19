/* پروفایل CPU واقعی رندرر حین ۳ ثبت رکورد — شواهد قطعی ریشه PERF-QA-01
 * از Profiler رسمی CDP (بدون هیچ تزریق در برنامه — فقط مشاهده) */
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
  E(`=== CPU-PROFILE START — from buyer ${i0} ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'cpuprofile', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);

    /* شروع پروفایلر از طریق پروتکل خام CDP */
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    await cdp.send('Profiler.start');

    for (let k = 0; k < 3; k++) {
      const i = i0 + k;
      const rec = (i < 100) ? T.buyerLegalRec(i) : T.buyerRealRec(i);
      const t0 = Date.now();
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
      E(`profiled rec[${i}] total=${Date.now() - t0}ms`);
      st.phase3.buyer.done = i + 1;
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }

    const prof = await cdp.send('Profiler.stop');
    const nodes = prof.profile.nodes;
    /* تجمیع زمان نمونه‌ها بر اساس functionName+url */
    const agg = new Map();
    for (const s of prof.profile.samples || []) {
      const n = nodes.find(x => x.id === s);
      if (!n) continue;
      const cf = n.callFrame;
      const key = `${cf.functionName || '(anon)'} @ ${(cf.url || '').replace(/^.*\//, '')}:${cf.lineNumber}`;
      agg.set(key, (agg.get(key) || 0) + 1);
    }
    const total = [...agg.values()].reduce((a, b) => a + b, 0);
    const top = [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)
      .map(([k, v]) => `${(v * 100 / total).toFixed(1)}% ${k}`);
    E(`CPU-PROFILE samples=${total} — TOP HOTS:`);
    for (const t of top) E('  ' + t);
    console.log(top.join('\n'));
    const fs = require('fs');
    fs.writeFileSync(path.join(QA_ROOT, 'logs', 'cpuprofile-saves.json'), JSON.stringify(prof.profile));
  });
  E('=== CPU-PROFILE END ===');
}

main().catch(e => { E('CPU-PROFILE CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
