/* فاز ۳ — ثبت انبوه طرف‌حساب‌ها از فرم واقعی (قابل ادامه، زمان‌بندی‌شده):
 * ۵۰۹ تأمین‌کننده (حقوقی با شناسه ملی معتبر) + ۵۰۰۰ خریدار (۱۰۰ حقوقی + ۴۹۰۰ حقیقی)
 * هر رکورد: «طرف حساب جدید» → پر کردن فرم → «ذخیره» → تأیید با بسته‌شدن مودال (سیگنال قطعی)
 * --kind supplier|buyer  --count N  --timebox MS   (وضعیت در state.json ذخیره می‌شود) */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const KIND = process.argv[2] || 'supplier';
const COUNT = parseInt(process.argv[3] || '150', 10);
const TIMEBOX = parseInt(process.argv[4] || '470000', 10);
const TARGET = KIND === 'supplier' ? 509 : 5000;

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase3 = st.phase3 || { supplier: { done: 0, failed: [] }, buyer: { done: 0, failed: [] }, timing: {} };
  const slot = st.phase3[KIND];
  const start = Date.now();
  E(`=== PHASE3 ${KIND} batch START — done=${slot.done}/${TARGET}, count=${COUNT}, timebox=${TIMEBOX}ms ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: `phase3-${KIND}`, password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    /* PERF-QA-01: داشبورد باز باعث کندی خطی ثبت با رشد داده است (اندازه‌گیری واقعی: 938ms→8960ms در n=114).
       برای ثبت انبوه، داشبورد بسته می‌شود (مسیر واقعی کاربر) و در فاز گزارش‌گیری جداگانه آزموده می‌شود. */
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return qa.win('داشبورد') ? 'dash-open' : 'dash-closed';
    })()`).then(v => E(`perf: ${v}`));

    let created = 0;
    let lastSpeed = 0;
    while (slot.done < TARGET && created < COUNT && (Date.now() - start) < TIMEBOX) {
      const i = slot.done; // 0-based index for this kind
      let rec;
      if (KIND === 'supplier') rec = T.supplierRec(i);
      else rec = (i < 100) ? T.buyerLegalRec(i) : T.buyerRealRec(i);

      const t0 = Date.now();
      try {
        const r = await qa(`(async () => {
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
          const t = await qa.toastWait('طرف حساب', 1000).catch(() => ({ text: '(toast miss — ثبت با بسته‌شدن مودال)' }));
          return { ok: true, toast: t.text };
        })()`);
        slot.done += 1; created += 1;
        lastSpeed = Date.now() - t0;
        if (created % 25 === 0 || created === 1) E(`${KIND}[${slot.done}] ok in ${lastSpeed}ms — toast: ${r.toast}`);
      } catch (e) {
        const msg = String(e.message || e).slice(0, 200);
        slot.failed.push({ i, msg, at: new Date().toISOString() });
        E(`${KIND}[${i}] FAILED: ${msg}`);
        /* اگر مودال باز مانده، ببند و ادامه بده */
        await qa(`(async () => { try { const m = window.__qa.modal(); if (m) { const x = m.querySelector('button[title="بستن"]'); if (x) x.click(); await window.__qa.sleep(300); } } catch {} return true; })()`).catch(() => {});
        if (slot.failed.length > 20) { E('too many failures — aborting batch'); break; }
      }
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }
    st.phase3.timing[KIND] = { lastRecordMs: lastSpeed, batchMs: Date.now() - start, createdThisBatch: created };
    E(`=== PHASE3 ${KIND} batch END — total=${slot.done}/${TARGET}, thisBatch=${created}, lastRecordMs=${lastSpeed} ===`);
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE3 ${KIND} CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
