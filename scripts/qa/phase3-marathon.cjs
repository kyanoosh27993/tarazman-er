/* فاز ۳-ب ماراتن — ثبت انبوه خریداران در یک نشست واحد با دسته‌های پیوسته
 * ارتقای PERF-QA-01 فاز ۲: با debounce persist، هر دسته ~۱۵۰ رکوردی در یک نشست
 * اجرا می‌شود؛ پس از هر دسته: انتظار flush (۲.۲s > ۱۲۰۰ms debounce) + ذخیره state
 * + پوش شواهد (قانون ماندگاری). آشتی‌دهی کامل UI هر ۳ دسته + پایان نشست؛
 * مفقودها بلافاصله از فرم واقعی بازآفرینی می‌شوند.
 * node scripts/qa/phase3-marathon.cjs buyer [perBatch] [timeboxMs] [sessionTitle]
 * وضعیت: qa-run/state.json · شواهد: qa-run/logs/qa-evidence.log */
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

const KIND = process.argv[2] || 'buyer';
const PER_BATCH = parseInt(process.argv[3] || '150', 10);
const TIMEBOX = parseInt(process.argv[4] || '480000', 10);
const TARGET = KIND === 'supplier' ? 509 : 5000;

function pushEvidence(tag) {
  try {
    const out = execSync('bash scripts/qa/push-evidence.sh', { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    E(`evidence push (${tag}): ` + out.trim().split('\n').slice(-1)[0]);
  } catch (e2) {
    E(`evidence push FAILED (${tag}): ` + String(e2.message || e2).slice(0, 200));
  }
}

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase3 = st.phase3 || { supplier: { done: 0, failed: [] }, buyer: { done: 0, failed: [] }, timing: {} };
  const slot = st.phase3[KIND];
  const start = Date.now();
  let batchNo = 0;
  E(`=== PHASE3-MARATHON ${KIND} START — done=${slot.done}/${TARGET}, perBatch=${PER_BATCH}, timebox=${TIMEBOX}ms ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: `phase3-m-${KIND}`, password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return qa.win('داشبورد') ? 'dash-open' : 'dash-closed';
    })()`);

    /* آشتی‌دهی کامل از UI — استخراج همه صفحات */
    const extractTitles = async () => qa(`(async () => {
      const qa = window.__qa;
      const w2 = qa.win('طرف حساب‌ها');
      if (!w2) { await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها'); }
      const w = qa.win('طرف حساب‌ها');
      const ps = [...w.querySelectorAll('select')].find(s => (s.title || '').includes('تعداد ردیف'));
      if (ps) qa.setSel(ps, '1000');
      await qa.sleep(900);
      const out = [];
      const readPage = () => {
        for (const tr of w.querySelectorAll('table.table tbody tr')) {
          const tds = [...tr.querySelectorAll('td')];
          if (tds.length < 7) continue;
          const badge = tds[3].querySelector('.badge');
          out.push(qa.norm(tds[2].textContent));
        }
      };
      let pages = 0;
      while (pages < 40) {
        readPage(); pages++;
        const next = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'بعدی' && !b.disabled);
        if (!next) break;
        next.click();
        await qa.sleep(850);
      }
      return out;
    })()`);

    /* ثبت یک رکورد از فرم واقعی — تک-evaluate */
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
      const t = await qa.toastWait('طرف حساب', 1000).catch(() => ({ text: '(toast miss — ثبت با بسته‌شدن مودال)' }));
      return { ok: true, toast: t.text };
    })()`);

    const recOf = (i) => (KIND === 'supplier') ? T.supplierRec(i) : ((i < 100) ? T.buyerLegalRec(i) : T.buyerRealRec(i));

    /* آشتی‌دهی + ترمیم فوری مفقودها */
    const reconcileAndRepair = async (tag) => {
      const titles = await extractTitles();
      const have = new Set(titles);
      const missing = [];
      const startIdx = KIND === 'supplier' ? 0 : 0;
      for (let i = 0; i < slot.done; i++) {
        if (!have.has(recOf(i).title)) missing.push(i);
      }
      E(`RECONCILE(${tag}): extracted=${titles.length} done=${slot.done} missing=${missing.length}`);
      let repaired = 0;
      for (const i of missing.slice(0, 40)) {
        try {
          const t0 = Date.now();
          await makeRecord(recOf(i));
          repaired += 1;
          E(`repair: ${KIND}[${i}] re-created in ${Date.now() - t0}ms`);
        } catch (e2) {
          E(`repair FAILED: ${KIND}[${i}] — ${String(e2.message || e2).slice(0, 120)}`);
        }
      }
      if (repaired > 0) slot.done += repaired;
      saveState(path.join(QA_ROOT, 'state.json'), st);
      return { extracted: titles.length, missing: missing.length, repaired };
    };

    let lastSpeed = 0;
    while (slot.done < TARGET && (Date.now() - start) < TIMEBOX) {
      batchNo += 1;
      const bStart = Date.now();
      let created = 0;
      while (slot.done < TARGET && created < PER_BATCH && (Date.now() - start) < TIMEBOX) {
        const i = slot.done;
        const t0 = Date.now();
        try {
          const r = await makeRecord(recOf(i));
          slot.done += 1; created += 1;
          lastSpeed = Date.now() - t0;
          if (created % 25 === 0 || created === 1) E(`${KIND}[${slot.done}] ok in ${lastSpeed}ms — toast: ${r.toast}`);
        } catch (e) {
          const msg = String(e.message || e).slice(0, 200);
          slot.failed.push({ i, msg, at: new Date().toISOString() });
          if (slot.failed.length > 300) slot.failed = slot.failed.slice(-100);
          E(`${KIND}[${i}] FAILED: ${msg}`);
          await qa(`(async () => { try { const m = window.__qa.modal(); if (m) { const x = m.querySelector('button[title="بستن"]'); if (x) x.click(); await window.__qa.sleep(300); } } catch {} return true; })()`).catch(() => {});
          if (slot.failed.filter(f => f.at > new Date(Date.now() - 60000).toISOString()).length > 15) { E('too many recent failures — aborting session'); break; }
        }
        saveState(path.join(QA_ROOT, 'state.json'), st);
      }
      /* پایان دسته: انتظار flush debounce (۱۲۰۰ms) با حاشیه + ثبت + پوش شواهد */
      await qa(`new Promise(r => setTimeout(r, 2200))`).catch(() => {});
      st.phase3.timing[KIND] = { lastRecordMs: lastSpeed, batchMs: Date.now() - bStart, createdThisBatch: created };
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== PHASE3-MARATHON ${KIND} batch#${batchNo} END — total=${slot.done}/${TARGET}, thisBatch=${created}, avg=${Math.round((Date.now() - bStart) / Math.max(1, created))}ms/record ===`);
      pushEvidence(`batch#${batchNo}`);
      /* آشتی‌دهی کامل هر ۳ دسته */
      if (batchNo % 3 === 0 && slot.done < TARGET) {
        const rr = await reconcileAndRepair(`batch#${batchNo}`);
        pushEvidence(`reconcile-${batchNo}`);
        if (rr.missing > 20 && rr.repaired === 0) { E('reconcile shows many unrepaired missing — stopping session'); break; }
      }
    }

    /* پایان نشست: آشتی‌دهی کامل نهایی + ترمیم */
    const fin = await reconcileAndRepair('session-end');
    st.phase3.timing[KIND] = { lastRecordMs: lastSpeed, sessionMs: Date.now() - start, batches: batchNo, finalReconcile: fin };
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E(`=== PHASE3-MARATHON ${KIND} SESSION END — total=${slot.done}/${TARGET}, batches=${batchNo}, reconcile=${JSON.stringify(fin)} ===`);
    pushEvidence('session-end');
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE3-MARATHON ${KIND} CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
