/* میکرو-بنچ CDP — اندازه‌گیری تأخیر eval سبک + یک رکورد کامل از Node (تفکیک هزینه کانال از رندرر)
 * و اندازهٔ فایل vault در هر گام — شواهد ریشه PERF-QA-01 */
'use strict';
const fs = require('fs');
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);
const VAULT = '/home/z/my-project/qa-run/profile/.config/tarazman-er/vault-store.txt';

const N = parseInt(process.argv[2] || '4', 10);

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  const i0 = st.phase3.buyer.done;
  E(`=== CDP-MICROBENCH START — from buyer ${i0}, ${N} records ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'microbench', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    /* تأخیر پایه کانال: ۲۰ eval سبک */
    const lat = [];
    for (let k = 0; k < 20; k++) { const t = Date.now(); await qa('1+1'); lat.push(Date.now() - t); }
    lat.sort((a, b) => a - b);
    E(`channel: min=${lat[0]}ms med=${lat[10]}ms p90=${lat[17]}ms max=${lat[19]}ms`);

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
      const t = { nodeStart: Date.now() };
      t.open = Date.now(); await qa(`(async () => { const qa=window.__qa; const w=qa.win('طرف حساب‌ها'); await qa.click('طرف حساب جدید', w); return await qa.waitModal('طرف حساب جدید', 8000) ? 'modal' : 'no'; })()`);
      t.filled = Date.now(); await qa(`(async () => {
        const qa = window.__qa; const m = qa.modal();
        qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(rec.title)}, m);
        const typeSel = qa.field('نوع', m);
        if (typeSel && typeSel.tagName === 'SELECT') qa.selectByText('نوع', 'مشتری', m); else await qa.pick('نوع', 'مشتری', m);
        qa.setInput('تلفن', ${JSON.stringify(rec.phone)}, m);
        qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(rec.nationalId)}, m);
        const kindSel = qa.field('نوع شخص (صورتحساب رسمی — بند ۹)', m);
        if (kindSel && kindSel.tagName === 'SELECT') qa.selectByText('نوع شخص (صورتحساب رسمی — بند ۹)', ${JSON.stringify(rec.kind === 'legal' ? 'شخص حقوقی' : 'شخص حقیقی')}, m);
        const ad = qa.field('نشانی کامل (صورتحساب رسمی — بند ۹)', m); if (ad) qa.setVal(ad, ${JSON.stringify(rec.address)});
        const pc = qa.field('کدپستی', m); if (pc) qa.setVal(pc, ${JSON.stringify(rec.postalCode)});
        return 'filled';
      })()`);
      t.saved = Date.now(); await qa(`(async () => {
        const qa = window.__qa; const m = qa.modal();
        await qa.click('ذخیره', m);
        await qa.wait(() => !qa.modal(), 30000, 100);
        try { await qa.toastWait('طرف حساب', 1500); } catch {}
        return 'saved';
      })()`);
      t.done = Date.now();
      const vs = fs.existsSync(VAULT) ? fs.statSync(VAULT).size : 0;
      E(`rec[${i}]: open=${t.filled - t.open}ms save=${t.done - t.saved}ms TOTAL=${t.done - t.nodeStart}ms vaultBytes=${vs}`);
      st.phase3.buyer.done = i + 1;
      saveState(path.join(QA_ROOT, 'state.json'), st);
      /* تأخیر کانال پس از هر رکورد — آیا eval سبک هم کند می‌شود؟ */
      const lat2 = [];
      for (let k2 = 0; k2 < 10; k2++) { const tt = Date.now(); await qa('1+1'); lat2.push(Date.now() - tt); }
      lat2.sort((a, b) => a - b);
      E(`  channel-after: med=${lat2[5]}ms max=${lat2[9]}ms`);
    }
  });
  E('=== CDP-MICROBENCH END ===');
}

main().catch(e => { E('MICROBENCH CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
