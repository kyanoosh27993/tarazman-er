/* کاوش عملکرد — زمان‌بندی گام‌به‌گام ثبت رکورد از فرم واقعی (فقط خواندن زمان‌ها + ثبت از UI)
 * هدف: یافتن گام داغ PERF-QA-01 با شواهد دقیق (نه حدس) */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const N = parseInt(process.argv[2] || '6', 10);

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  const i0 = st.phase3.buyer.done;
  E(`=== PERF-PROBE START — from buyer index ${i0}, ${N} records ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'perf-probe', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return qa.win('داشبورد') ? 'dash-open' : 'dash-closed';
    })()`).then(v => E(`perf: ${v}`));

    for (let k = 0; k < N; k++) {
      const i = i0 + k;
      const rec = (i < 100) ? T.buyerLegalRec(i) : T.buyerRealRec(i);
      const r = await qa(`(async () => {
        const T0 = performance.now(); const marks = {};
        const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
        await qa.click('طرف حساب جدید', w); marks.modalOpen = performance.now() - T0;
        const m = await qa.waitModal('طرف حساب جدید', 8000); marks.waitModal = performance.now() - T0;
        qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(rec.title)}, m); marks.f1 = performance.now() - T0;
        const typeSel = qa.field('نوع', m);
        if (typeSel && typeSel.tagName === 'SELECT') qa.selectByText('نوع', ${JSON.stringify(rec.type === 'supplier' ? 'تأمین‌کننده' : 'مشتری')}, m);
        else await qa.pick('نوع', ${JSON.stringify(rec.type === 'supplier' ? 'تأمین‌کننده' : 'مشتری')}, m); marks.f2 = performance.now() - T0;
        qa.setInput('تلفن', ${JSON.stringify(rec.phone)}, m); marks.f3 = performance.now() - T0;
        qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(rec.nationalId)}, m); marks.f4 = performance.now() - T0;
        const kindSel = qa.field('نوع شخص (صورتحساب رسمی — بند ۹)', m);
        if (kindSel && kindSel.tagName === 'SELECT') qa.selectByText('نوع شخص (صورتحساب رسمی — بند ۹)', ${JSON.stringify(rec.kind === 'legal' ? 'شخص حقوقی' : 'شخص حقیقی')}, m); marks.f5 = performance.now() - T0;
        const ad = qa.field('نشانی کامل (صورتحساب رسمی — بند ۹)', m); if (ad) qa.setVal(ad, ${JSON.stringify(rec.address)}); marks.f6 = performance.now() - T0;
        const pc = qa.field('کدپستی', m); if (pc) qa.setVal(pc, ${JSON.stringify(rec.postalCode)}); marks.f7 = performance.now() - T0;
        await qa.click('ذخیره', m); marks.clickedSave = performance.now() - T0;
        await qa.wait(() => !qa.modal(), 30000, 100); marks.modalClosed = performance.now() - T0;
        try { await qa.toastWait('طرف حساب', 1500); } catch {} marks.toastDone = performance.now() - T0;
        return marks;
      })()`);
      const ms = (v) => Math.round(v);
      E(`probe[${i}]: modalOpen=${ms(r.modalOpen)} fill=(${ms(r.f2 - r.modalOpen)},${ms(r.f3 - r.f2)},${ms(r.f4 - r.f3)},${ms(r.f5 - r.f4)},${ms(r.f6 - r.f5)},${ms(r.f7 - r.f6)}) saveClick=${ms(r.clickedSave - r.f7)} modalClose=${ms(r.modalClosed - r.clickedSave)} toast=${ms(r.toastDone - r.modalClosed)} TOTAL=${ms(r.toastDone)}`);
      st.phase3.buyer.done = i + 1;
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }
  });
  E('=== PERF-PROBE END ===');
}

main().catch(e => { E('PERF-PROBE CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
