/* فاز ۵ — ۱٬۰۰۰ سند دستی حسابداری از فرم واقعی (قانون بند ۵: تاریخ صعودی — از آخرین سند قطعی به بعد)
 * هر سند = یک eval واحد · تراز کامل (بدهکار = بستانکار) · حساب‌های واقعی کدینگ از خود فرم خوانده می‌شود
 * --count N --timebox MS */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const COUNT = parseInt(process.argv[2] || '25', 10);
const TIMEBOX = parseInt(process.argv[3] || '430000', 10);
const TOTAL_TARGET = 1000;

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase5 = st.phase5 || { sanads: 0, fracCursor: 0.145, failed: [], accountCodes: null };
  const slot = st.phase5;
  const start = Date.now();
  E(`=== PHASE5 START — sanads=${slot.sanads}/${TOTAL_TARGET}, count=${COUNT} ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'phase5', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      if (!qa.win('سند دستی')) { await qa.menu('سند دستی'); await qa.wait(() => qa.win('سند دستی'), 10000, 200); }
      return 'open';
    })()`);

    /* استخراج یک‌باره کدهای حساب واقعی از لیست‌باکس فرم سند */
    if (!slot.accountCodes) {
      const codes = await qa(`(async () => {
        const qa = window.__qa;
        const w = qa.win('سند دستی');
        await qa.click('سند جدید', w);
        await qa.sleep(400);
        const m = qa.modal() || qa.win('سند دستی');
        const firstAccountTrigger = [...m.querySelectorAll('table.table tbody tr')][0].querySelectorAll('td')[1].querySelector('button.select');
        if (!firstAccountTrigger) return { error: 'no-trigger' };
        firstAccountTrigger.click(); await qa.sleep(250);
        const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
        const opts = [...dd.querySelectorAll('div[role="option"]')].map(o => qa.norm(o.textContent));
        /* فرم سند، پنل درون‌پنجره‌ای است — با «انصراف» خود فرم بسته می‌شود نه پنجره */
        const cancel = [...m.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'انصراف');
        if (cancel) cancel.click(); await qa.sleep(300);
        return { opts: opts.slice(0, 40) };
      })()`);
      if (codes.error) { E('account extraction failed: ' + JSON.stringify(codes)); process.exit(1); }
      /* ترجیح: کدهای ۱۱/۲۱/۴/۵ (دارایی/بدهی/درآمد/هزینه) — در نبودشان، هر ۶ کد متمایز */
      const all = codes.opts.map(o => o.split('—')[0].trim()).filter(c => /^\d+$/.test(c));
      const pref = all.filter(c => /^(11|21|4|5|6)/.test(c));
      slot.accountCodes = (pref.length >= 4 ? pref : all).slice(0, 8);
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E('phase5: account codes = ' + JSON.stringify(slot.accountCodes));
    }
    const CODES = slot.accountCodes;

    let created = 0;
    while (slot.sanads < TOTAL_TARGET && created < COUNT && (Date.now() - start) < TIMEBOX) {
      const k = slot.sanads;
      /* تاریخ صعودی: از ۱۴۵۲/02/20 به بعد — تقسیم ۱٬۰۰۰ سند روی بقیه سال */
      const frac = Math.min(0.995, slot.fracCursor + 0.00085);
      const date = T.date1405(frac);
      const amount = (1000000 + (k * 7919) % 49000000);
      const A = Math.round(amount / 1000) * 1000;
      const B = Math.round(((k * 104729) % 12000000 + 500000) / 1000) * 1000;
      const c1 = CODES[k % CODES.length];
      let c2 = CODES[(k + 3) % CODES.length]; if (c2 === c1) c2 = CODES[(k + 1) % CODES.length];
      const c3 = CODES[(k + 5) % CODES.length] || c2;

      const t0 = Date.now();
      try {
        const r = await qa(`(async () => {
          const qa = window.__qa;
          const w = qa.win('سند دستی');
          await qa.click('سند جدید', w);
          await qa.sleep(350);
          const m = qa.modal() || w;
          qa.setInput('تاریخ سند', ${JSON.stringify(date)}, m);
          qa.setInput('شرح سند', 'فاز ۵ آزمون — سند دستی شماره ${T.fa(k + 1)}', m);
          const rowsT = m.querySelector('table.table tbody');
          let trs = [...rowsT.querySelectorAll('tr')];
          const pickAccount = async (tr, code) => {
            const trig = tr.querySelectorAll('td')[1].querySelector('button.select');
            trig.click(); await qa.sleep(220);
            const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
            const inp = dd.querySelector('input.input');
            if (inp) { qa.setVal(inp, code); await qa.sleep(240); }
            const opt = [...dd.querySelectorAll('div[role="option"]')].find(o => qa.norm(o.textContent).split('—')[0].trim() === code)
              || [...dd.querySelectorAll('div[role="option"]')].find(o => qa.norm(o.textContent).includes(code));
            if (!opt) throw new Error('account-option-not-found: ' + code);
            opt.click(); await qa.sleep(160);
          };
          const setAmt = (tr, idx, val) => {
            const inp = tr.querySelectorAll('td')[idx].querySelector('input');
            qa.setVal(inp, String(val));
          };
          /* دو ردیف پایه: بدهکار A / بستانکار A — تراز کامل */
          await pickAccount(trs[0], ${JSON.stringify(c1)});
          setAmt(trs[0], ${JSON.stringify(3)}, ${JSON.stringify(A)});
          await pickAccount(trs[1], ${JSON.stringify(c2)});
          setAmt(trs[1], ${JSON.stringify(4)}, ${JSON.stringify(A)});
          ${k % 2 === 1 ? `
          /* تنوع: سند سه‌ردیفه — بدهکار A+c1 ، بدهکار B+c2 ، بستانکار (A+B)+c3 */
          await qa.click('افزودن ردیف', m);
          await qa.sleep(250);
          trs = [...rowsT.querySelectorAll('tr')];
          setAmt(trs[0], 3, ${JSON.stringify(A)});
          await pickAccount(trs[1], ${JSON.stringify(c2)});
          setAmt(trs[1], 3, ${JSON.stringify(B)});
          await pickAccount(trs[2], ${JSON.stringify(c3)});
          setAmt(trs[2], 4, ${JSON.stringify(A + B)});` : ''}
          await qa.click('ذخیره و ثبت قطعی', m);
          const t = await qa.toastWait('ثبت شد', 8000).catch(() => ({ text: '(toast miss)' }));
          /* مهلت persist — درس QA-03 */
          await qa.sleep(1800);
          return { toast: t.text };
        })()`);
        if (!r.toast.includes('ثبت شد')) {
          /* بند ۵ — تاریخ داخل بازه؟ جلو برو و همین ایندکس را دوباره تلاش کن */
          if (r.toast.includes('بازه مرتب‌شده') || r.toast.includes('(toast miss)')) {
            slot.fracCursor = Math.min(0.995, frac + 0.02);
            E(`phase5[${k}] date-gate/toast-miss → frac bumped to ${slot.fracCursor.toFixed(3)}`);
            continue;
          }
          throw new Error('unexpected toast: ' + r.toast);
        }
        slot.sanads += 1;
        slot.fracCursor = frac;
        created += 1;
        if (created % 5 === 0 || created === 1) E(`phase5[${slot.sanads}] ok in ${Date.now() - t0}ms — toast: ${r.toast}`);
      } catch (e) {
        const msg = String(e.message || e).slice(0, 200);
        slot.failed.push({ k, msg, at: new Date().toISOString() });
        E(`phase5[${k}] FAILED: ${msg}`);
        await qa(`(async () => { try { const m = window.__qa.modal(); if (m) { const x = m.querySelector('button[title="بستن"]'); if (x) x.click(); await window.__qa.sleep(300); } } catch {} return true; })()`).catch(() => {});
        if (slot.failed.length > 8) { E('too many failures — aborting'); break; }
      }
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }
    E(`=== PHASE5 BATCH END — sanads=${slot.sanads}/${TOTAL_TARGET}, thisSession=${created} ===`);
  });
  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E('PHASE5 CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
