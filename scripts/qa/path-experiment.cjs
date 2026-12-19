/* آزمایش دوم — تفکیک مسیر انباشت: تأخیر eval سبک (مسیر DevTools) در برابر IPC سبک Main (vault:status)
 * + مصرف CPU پروسه‌های Electron — شواهد برای یافتن گلوگاه دوم */
'use strict';
const { execSync } = require('child_process');
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const N = parseInt(process.argv[2] || '8', 10);

function electronCpu() {
  try {
    const out = execSync('ps -eo pid,comm,pcpu,rss --sort=-pcpu | grep -iE "electron|tarazman" | head -4').toString().trim();
    return out.replace(/\n/g, ' | ');
  } catch { return '(ps fail)'; }
}

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  const i0 = st.phase3.buyer.done;
  E(`=== PATH-EXPERIMENT START — from buyer ${i0}, ${N} records ===`);
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'path-exp', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);

    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const measBoth = async (tag) => {
      const ev = [];
      for (let k = 0; k < 6; k++) { const t = Date.now(); await qa('1+1'); ev.push(Date.now() - t); }
      const ipc = [];
      for (let k = 0; k < 6; k++) { const t = Date.now(); await qa('window.tarazmanVault.status()'); ipc.push(Date.now() - t); }
      E(`path[${tag}]: evalMed=${med(ev)}ms evalMax=${Math.max(...ev)}ms ipcStatusMed=${med(ipc)}ms ipcMax=${Math.max(...ipc)}ms cpu: ${electronCpu()}`);
    };

    await measBoth('baseline');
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
      E(`rec[${i}]: total=${Date.now() - t0}ms`);
      st.phase3.buyer.done = i + 1;
      saveState(path.join(QA_ROOT, 'state.json'), st);
      await measBoth(`after-${k + 1}`);
    }
  });
  E('=== PATH-EXPERIMENT END ===');
}

main().catch(e => { E('PATH-EXP CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
