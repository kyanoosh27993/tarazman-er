/* نشست نهایی پیش از ریلیز — پشتیبان JSON واقعی از مسیر واقعی UI (دکمه «خروجی JSON» تنظیمات)
 * + آشتی‌دهی کامل حقیقت UI و ترمیم مفقودها + همگام‌سازی state.json.
 * هیچ تزریق داده — فقط کلیک/تایپ واقعی و خواندن. */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  E('=== RELEASE-FINAL START — پشتیبان واقعی UI + آشتی‌دهی کامل ===');
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase3 = st.phase3 || { supplier: { done: 0, failed: [] }, buyer: { done: 0, failed: [] }, timing: {} };

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'release-final', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);

    /* ۱) آشتی‌دهی کامل: استخراج عناوین از همه صفحات UI */
    const titles = await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      const w2 = qa.win('طرف حساب‌ها');
      const ps = [...w2.querySelectorAll('select')].find(s => (s.title || '').includes('تعداد ردیف'));
      if (ps) qa.setSel(ps, '1000');
      await qa.sleep(900);
      const out = [];
      const readPage = () => {
        for (const tr of w2.querySelectorAll('table.table tbody tr')) {
          const tds = [...tr.querySelectorAll('td')];
          if (tds.length < 7) continue;
          out.push(qa.norm(tds[2].textContent));
        }
      };
      let pages = 0;
      while (pages < 40) { readPage(); pages++; const next = [...w2.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'بعدی' && !b.disabled); if (!next) break; next.click(); await qa.sleep(850); }
      return out;
    })()`);
    const have = new Set(titles);
    const supByTitle = new Map(); for (let i = 0; i < 509; i++) supByTitle.set(T.supplierRec(i).title, i);
    const buyByTitle = new Map(); for (let i = 0; i < 100; i++) buyByTitle.set(T.buyerLegalRec(i).title, i);
    for (let i = 100; i < 5000; i++) buyByTitle.set(T.buyerRealRec(i).title, i);
    const haveS = new Set(), haveB = new Set();
    for (const t of titles) {
      const si = supByTitle.get(t); if (si !== undefined) haveS.add(si);
      const bi = buyByTitle.get(t); if (bi !== undefined) haveB.add(bi);
    }
    const missingS = [], missingB = [];
    for (let i = 0; i < 509; i++) if (!haveS.has(i)) missingS.push(i);
    for (let i = 0; i < 5000; i++) if (!haveB.has(i)) missingB.push(i);
    E(`RELEASE-FINAL reconcile: extracted=${titles.length} missingS=${missingS.length} missingB=${missingB.length}`);
    console.log(JSON.stringify({ extracted: titles.length, missingS: missingS.length, missingB: missingB.length }));

    /* ۲) ترمیم مفقودها از فرم واقعی (تا ۴۰ مورد) */
    const makeRecord = (rec) => qa(`(async () => {
      const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
      await qa.click('طرف حساب جدید', w);
      const m = await qa.waitModal('طرف حساب جدید', 8000);
      qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(rec.title)}, m);
      const typeSel = qa.field('نوع', m);
      if (typeSel && typeSel.tagName === 'SELECT') qa.selectByText('نوع', ${JSON.stringify(rec.type === 'supplier' ? 'تأمین‌کننده' : 'مشتری')}, m);
      else await qa.pick('نوع', ${JSON.stringify(rec.type === 'supplier' ? 'تأمین‌کننده' : 'مشتری')}, m);
      qa.setInput('تلفن', ${JSON.stringify(rec.phone)}, m);
      qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(rec.nationalId)}, m);
      const kindSel = qa.field('نوع شخص (صورتحساب رسمی — بند ۹)', m);
      if (kindSel && kindSel.tagName === 'SELECT') qa.selectByText('نوع شخص (صورتحساب رسمی — بند ۹)', ${JSON.stringify(rec.kind === 'legal' ? 'شخص حقوقی' : 'شخص حقیقی')}, m);
      if (${JSON.stringify(rec.economicCode || '')}) { const ec = qa.field('کد اقتصادی (در صورتحساب رسمی)', m); if (ec) qa.setVal(ec, ${JSON.stringify(rec.economicCode || '')}); }
      const ad = qa.field('نشانی کامل (صورتحساب رسمی — بند ۹)', m); if (ad) qa.setVal(ad, ${JSON.stringify(rec.address)});
      const pc = qa.field('کدپستی', m); if (pc) qa.setVal(pc, ${JSON.stringify(rec.postalCode)});
      await qa.click('ذخیره', m);
      await qa.wait(() => !qa.modal(), 9000, 150);
      await qa.toastWait('طرف حساب', 1000).catch(() => {});
      return true;
    })()`);

    let repaired = 0;
    for (const i of [...missingS, ...missingB].slice(0, 40)) {
      const rec = (i < 509 && missingS.includes(i)) ? T.supplierRec(i) : (i < 100 ? T.buyerLegalRec(i) : T.buyerRealRec(i));
      const isSup = missingS.includes(i);
      try {
        const t0 = Date.now();
        await makeRecord(rec);
        repaired += 1;
        if (isSup) st.phase3.supplier.done += 1; else st.phase3.buyer.done += 1;
        E(`release-repair: ${isSup ? 'supplier' : 'buyer'}[${i}] re-created in ${Date.now() - t0}ms`);
      } catch (e2) {
        E(`release-repair FAILED: [${i}] — ${String(e2.message || e2).slice(0, 120)}`);
      }
    }

    /* ۳) همگام‌سازی دقیق شمارنده‌ها با حقیقت UI (قانون QA-02: شمارنده هرگز حقیقت نیست) */
    const uiSuppliers = titles.filter(t => supByTitle.has(t)).length;
    const uiBuyers = titles.filter(t => buyByTitle.has(t)).length;
    st.phase3.supplier.done = uiSuppliers;
    st.phase3.buyer.done = uiBuyers;
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E(`RELEASE-FINAL truth sync: suppliers=${uiSuppliers} buyers=${uiBuyers}`);

    /* ۴) پشتیبان JSON واقعی: کلیک دکمه «خروجی JSON» در تنظیمات (مسیر QA-01) */
    const r = await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('طرف حساب‌ها');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
      await qa.openWin('تنظیمات', 'تنظیمات');
      const sw = qa.win('تنظیمات');
      const btn = [...sw.querySelectorAll('button')].find(b => qa.norm(b.textContent).includes('خروجی JSON'));
      if (!btn) return 'no-export-button';
      btn.click();
      await qa.sleep(2500);
      return 'clicked';
    })()`);
    E('release-backup export: ' + JSON.stringify(r));
  });
  E('=== RELEASE-FINAL END ===');

  /* ۵) پوش شواهد نهایی */
  try {
    const out = execSync('bash scripts/qa/push-evidence.sh', { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    E('final evidence push: ' + out.trim().split('\n').slice(-1)[0]);
  } catch (e2) {
    E('final evidence push FAILED: ' + String(e2.message || e2).slice(0, 200));
  }
}

main().catch(e => { E('RELEASE-FINAL CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });

