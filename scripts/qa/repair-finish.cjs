/* تکمیل ترمیم: ثبت supplier[9] + بازگشت اندازه صفحه به ۱۰ از کنترل واقعی UI + صحت‌سنجی ۶۸۱ */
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
  E('=== REPAIR-FINISH START — supplier[9] + pageSize→10 + verify 681 ===');
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'repair-finish', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);

    /* ثبت supplier[9] از فرم واقعی (تنها مفقود باقی‌مانده) */
    const rec = T.supplierRec(9);
    const t0 = Date.now();
    const r = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
      await qa.click('طرف حساب جدید', w);
      const m = await qa.waitModal('طرف حساب جدید', 8000);
      qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(rec.title)}, m);
      const typeSel = qa.field('نوع', m);
      if (typeSel && typeSel.tagName === 'SELECT') qa.selectByText('نوع', 'تأمین‌کننده', m);
      else await qa.pick('نوع', 'تأمین‌کننده', m);
      qa.setInput('تلفن', ${JSON.stringify(rec.phone)}, m);
      qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(rec.nationalId)}, m);
      const kindSel = qa.field('نوع شخص (صورتحساب رسمی — بند ۹)', m);
      if (kindSel && kindSel.tagName === 'SELECT') qa.selectByText('نوع شخص (صورتحساب رسمی — بند ۹)', 'شخص حقوقی', m);
      const ec = qa.field('کد اقتصادی (در صورتحساب رسمی)', m); if (ec) qa.setVal(ec, ${JSON.stringify(rec.economicCode)});
      const ad = qa.field('نشانی کامل (صورتحساب رسمی — بند ۹)', m); if (ad) qa.setVal(ad, ${JSON.stringify(rec.address)});
      const pc = qa.field('کدپستی', m); if (pc) qa.setVal(pc, ${JSON.stringify(rec.postalCode)});
      await qa.click('ذخیره', m);
      await qa.wait(() => !qa.modal(), 20000, 200);
      const t = await qa.toastWait('طرف حساب', 1500).catch(() => ({ text: '(toast miss)' }));
      return { ok: true, toast: t.text };
    })()`);
    E(`repair: supplier[9] re-created in ${Date.now() - t0}ms — ${JSON.stringify(r)}`);

    /* بازگشت اندازه صفحه به ۱۰ از کنترل واقعی UI (ذخیره به‌عنوان پیش‌فرض کاربر) */
    await qa(`(async () => {
      const qa = window.__qa; const w2 = qa.win('طرف حساب‌ها');
      const ps = [...w2.querySelectorAll('select')].find(s => (s.title || '').includes('تعداد ردیف'));
      if (ps) { qa.setSel(ps, '10'); await qa.sleep(500); }
      return 'pagesize-10';
    })()`).then(v => E(`perf: ${v} (پیش‌فرض کاربر ذخیره شد)`));

    /* صحت‌سنجی نهایی */
    const verify = await qa(`(async () => {
      const qa = window.__qa; const w2 = qa.win('طرف حساب‌ها');
      const readTotal = () => {
        const txt = qa.toEn(w2.textContent || '');
        const m = txt.match(/نمایش\\s*(\\d+)[^\\d]+(\\d+)\\s*از\\s*(\\d+)/);
        return m ? parseInt(m[3], 10) : null;
      };
      await qa.sleep(600);
      const total = readTotal();
      const colFilters = [...w2.querySelectorAll('input[placeholder="جستجو…"]')];
      const typeFilter = colFilters[2];
      const countBy = async (term) => {
        qa.setVal(typeFilter, term); await qa.sleep(900);
        const c = readTotal();
        qa.setVal(typeFilter, ''); await qa.sleep(500);
        return c;
      };
      const sup = await countBy('تأمین‌کننده');
      const buy = await countBy('مشتری');
      return { total, suppliers: sup, buyers: buy };
    })()`);
    E(`REPAIR-FINISH VERIFY: ${JSON.stringify(verify)}`);
    console.log('VERIFY:', JSON.stringify(verify));

    if (verify.total === 681 && verify.suppliers === 509 && verify.buyers === 172) {
      st.phase3.supplier.done = 509;
      st.phase3.buyer.done = 172;
      st.phase3.repaired = st.phase3.repaired || { missingRecreated: [0,1,2,3,4,5,6,7,8], outOfPlanDeleted: 8 };
      st.phase3.repaired.finishedAt = new Date().toISOString();
      st.phase3.repaired.finalIndex9 = true;
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E('=== REPAIR DONE — حقیقت: تأمین‌کننده ۵۰۹ / خریدار ۱۷۲ / کل ۶۸۱ (state.json synced) ===');
    } else {
      E('=== REPAIR-FINISH MISMATCH — حقیقت با انتظار فرق دارد؛ ادامه ندادن تا بررسی ===');
      throw new Error('verify mismatch: ' + JSON.stringify(verify));
    }
  });
}

main().catch(e => { E('REPAIR-FINISH CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
