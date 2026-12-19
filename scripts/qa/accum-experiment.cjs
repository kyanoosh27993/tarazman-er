/* آزمایش تجمع — heap و DOM و تأخیر کانال پس از هر ثبت در یک نشست واحد
 * هدف: تفکیک «هزینهٔ ذاتی persist» از «انباشت نشست» (شواهد، نه حدس) */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const N = parseInt(process.argv[2] || '12', 10);

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  const i0 = st.phase3.buyer.done;
  E(`=== ACCUM-EXPERIMENT START — from buyer ${i0}, ${N} records, one session ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'accum', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);

    for (let k = 0; k < N; k++) {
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
      const recMs = Date.now() - t0;
      /* پس از هر ثبت: heap + تعداد گره DOM + تعداد لیسنر‌نما + تأخیر کانال */
      const m2 = await qa(`(() => {
        const mem = performance.memory || {};
        return {
          heapMB: Math.round((mem.usedJSHeapSize || 0) / 1048576 * 10) / 10,
          domNodes: document.querySelectorAll('*').length,
          toasts: document.querySelectorAll('.toast').length,
          listeners: (window.__qa && window.__qa._noop) ? 1 : 0,
        };
      })()`);
      const lat = [];
      for (let k2 = 0; k2 < 8; k2++) { const tt = Date.now(); await qa('1+1'); lat.push(Date.now() - tt); }
      lat.sort((a, b) => a - b);
      E(`accum[${i}]: rec=${recMs}ms heap=${m2.heapMB}MB dom=${m2.domNodes} chanMed=${lat[4]}ms chanMax=${lat[7]}ms`);
      st.phase3.buyer.done = i + 1;
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }
  });
  E('=== ACCUM-EXPERIMENT END ===');
}

main().catch(e => { E('ACCUM CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
