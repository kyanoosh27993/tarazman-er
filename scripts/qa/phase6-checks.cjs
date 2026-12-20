/* فاز ۶ — چک‌ها: ۲۰ دسته‌چک ۵۰ برگی + ۲٬۰۰۰ چک دریافتنی + ۱٬۰۰۰ چک پرداختنی از فرم واقعی
 * قانون مأموریت: همه‌چیز از UI واقعی — هر چک/دسته‌چک = یک eval واحد (الگوی ماراتن v7.3.0)
 * ترتیب: books (دسته‌چک‌ها) → incoming (دریافتنی — خریداران فاز ۳-ب) → outgoing (پرداختنی — برگ‌های دسته‌چک + تأمین‌کنندگان)
 * همگامی بند ۱۹: چک پرداختنی با شماره برگ واقعی دسته‌چک → برگ «استفاده‌شده» می‌شود
 * صیاد بند ۱۷: چک دریافتنی با شناسه صیادی ۱۶ رقمی معتبر ثبت می‌شود
 * node scripts/qa/phase6-checks.cjs books|incoming|outgoing [perBatch] [timeboxMs]
 * وضعیت: qa-run/state.json (phase6) · شواهد: qa-run/logs/qa-evidence.log */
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

const KIND = process.argv[2] || 'books';
const PER_BATCH = parseInt(process.argv[3] || (KIND === 'books' ? '20' : '150'), 10);
const TIMEBOX = parseInt(process.argv[4] || '500000', 10);
const TARGET = KIND === 'books' ? 20 : (KIND === 'incoming' ? 2000 : 1000);
const BANKS = ['ملی','ملت','صادرات','تجارت','پارسیان','پاسارگاد','سپه','رفاه','کشاورزی','مسکن','توسعه صادرات','سامان','سینا','رسالت'];
const BOOK0 = 50001; /* بازه برگ‌ها: 50001..51000 — ۲۰ دسته × ۵۰ برگ */

function pushEvidence(tag) {
  try {
    const out = execSync('bash scripts/qa/push-evidence.sh', { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    E(`evidence push (${tag}): ` + out.trim().split('\n').slice(-1)[0]);
  } catch (e2) {
    E(`evidence push FAILED (${tag}): ` + String(e2.message || e2).slice(0, 200));
  }
}

/* مولدهای قطعی — بازتولیدپذیر برای آشتی‌دهی */
const bookRec = (i) => ({
  bankCode: i % 2 === 0 ? '110201' : '110202', /* لیبل گزینه: «کد — عنوان» */
  series: `QA-${String(1405).slice(2)}${String(i + 1).padStart(2, '0')}`,
  fromNo: BOOK0 + i * 50,
  toNo: BOOK0 + i * 50 + 49,
  desc: `دسته‌چک آزمون فاز ۶ — سری ${i + 1} از ۲۰`,
});
const inRec = (j) => {
  const p = j < 100 ? T.buyerLegalRec(j) : T.buyerRealRec(j);
  return {
    checkNo: String(7000001 + j * 3),
    bank: BANKS[j % BANKS.length],
    nid: p.nationalId,
    amount: (10_000_000 + ((j * 9173) % 80_000_000)) - ((10_000_000 + ((j * 9173) % 80_000_000)) % 1000),
    date: T.date1405(0.55 + (j / 2000) * 0.3),
    dueDate: T.date1405(Math.min(0.985, 0.58 + (j / 2000) * 0.3)),
    sayadId: String(1405000000000000 + j * 7919),
    desc: `چک دریافتنی آزمون فاز ۶ — شماره ${T.fa(j + 1)}`,
  };
};
const outRec = (k) => ({
  checkNo: String(BOOK0 + k),
  bank: k % 2 === 0 ? 'ملی' : 'ملت',
  nid: T.supplierRec(k % 509).nationalId,
  amount: (5_000_000 + ((k * 6151) % 45_000_000)) - ((5_000_000 + ((k * 6151) % 45_000_000)) % 1000),
  date: T.date1405(0.6 + (k / 1000) * 0.3),
  dueDate: T.date1405(Math.min(0.99, 0.63 + (k / 1000) * 0.3)),
  desc: `چک پرداختنی آزمون فاز ۶ — برگ دسته‌چک شماره ${T.fa(BOOK0 + k)}`,
});

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase6 = st.phase6 || { books: 0, incoming: { done: 0, failed: [] }, outgoing: { done: 0, failed: [] }, timing: {} };
  const slot = KIND === 'books' ? { done: st.phase6.books, failed: [] } : st.phase6[KIND];
  const start = Date.now();
  E(`=== PHASE6 ${KIND} START — done=${slot.done}/${TARGET}, perBatch=${PER_BATCH}, timebox=${TIMEBOX}ms ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: `phase6-${KIND}`, password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const winTitle = KIND === 'books' ? 'دسته‌چک‌ها' : (KIND === 'incoming' ? 'چک‌های دریافتی' : 'چک‌های پرداختی');

    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin(${JSON.stringify(winTitle)}, ${JSON.stringify(winTitle)});
      return qa.win('داشبورد') ? 'dash-open' : 'dash-closed';
    })()`);

    /* ثبت یک دسته‌چک — تک-eval */
    const makeBook = (r) => qa(`(async () => {
      const qa = window.__qa; const w = qa.win('دسته‌چک‌ها');
      await qa.pick('حساب بانک (تفصیلی بانک)', ${JSON.stringify(r.bankCode)}, w);
      qa.setInput('سری دسته‌چک', ${JSON.stringify(r.series)}, w);
      qa.setInput('از شماره برگ', ${JSON.stringify(String(r.fromNo))}, w);
      qa.setInput('تا شماره برگ', ${JSON.stringify(String(r.toNo))}, w);
      const d = qa.field('شرح', w); if (d) qa.setVal(d, ${JSON.stringify(r.desc)});
      await qa.click('ذخیره دسته‌چک', w);
      const t = await qa.toastWait('دسته‌چک با', 1000).catch(() => ({ text: '(toast miss)' }));
      return { ok: t.text.includes('برگ ثبت شد'), toast: t.text };
    })()`);

    /* ثبت یک چک — تک-eval (فرم inline بدون مودال) — بانک Select سبک‌وزن (>۱۲ گزینه → دکمه‌ای) پس از pick استفاده می‌شود */
    const makeCheck = (r, partnerLabel) => qa(`(async () => {
      const qa = window.__qa; const w = qa.win(${JSON.stringify(winTitle)});
      qa.setInput('شماره چک', ${JSON.stringify(r.checkNo)}, w);
      await qa.pick('بانک', ${JSON.stringify(r.bank)}, w);
      await qa.pick(${JSON.stringify(partnerLabel)}, ${JSON.stringify(r.nid)}, w);
      const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, ${JSON.stringify(String(r.amount))});
      qa.setInput('تاریخ صدور', ${JSON.stringify(r.date)}, w);
      qa.setInput('تاریخ سررسید', ${JSON.stringify(r.dueDate)}, w);
      ${KIND === 'incoming' ? `const sy = qa.field('شناسه صیادی ۱۶ رقمی (بند ۱۷ — اختیاری)', w); if (sy) qa.setVal(sy, ${JSON.stringify(r.sayadId)});` : ''}
      const d = qa.field('شرح', w); if (d) qa.setVal(d, ${JSON.stringify(r.desc)});
      await qa.click('ذخیره و صدور سند پیش‌نویس', w);
      const t = await qa.toastWait('چک ثبت شد', 1000).catch(() => ({ text: '(toast miss)' }));
      return { ok: t.text.startsWith('چک ثبت شد'), toast: t.text };
    })()`);

    const recOf = (i) => KIND === 'books' ? bookRec(i) : (KIND === 'incoming' ? inRec(i) : outRec(i));
    const partnerLabel = KIND === 'incoming' ? 'پرداخت‌کننده (مشتری)' : 'دریافت‌کننده (تأمین‌کننده)';

    /* آشتی‌دهی از UI — دسته‌چک‌ها: کارت‌های «سری …» · چک‌ها: جدول (ستون اول = شماره چک) */
    const extractKeys = async () => qa(`(async () => {
      const qa = window.__qa;
      let w = qa.win(${JSON.stringify(winTitle)});
      if (!w) { await qa.openWin(${JSON.stringify(winTitle)}, ${JSON.stringify(winTitle)}); w = qa.win(${JSON.stringify(winTitle)}); }
      await qa.sleep(600);
      const out = [];
      ${KIND === 'books' ? `
      for (const b of w.querySelectorAll('.hint-box b')) {
        const t = qa.norm(b.textContent);
        if (t.startsWith('سری')) out.push(t.replace(/^سری\\s*/, '').trim());
      }` : `
      for (const tr of w.querySelectorAll('table.table tbody tr')) {
        const tds = [...tr.querySelectorAll('td')];
        if (!tds.length) continue;
        const first = qa.norm(tds[0].textContent);
        if (first && !first.includes('ثبت نشده')) out.push(first);
      }`}
      return out;
    })()`);

    const reconcileAndRepair = async (tag) => {
      const keys = await extractKeys();
      const have = new Set(keys);
      const missing = [];
      for (let i = 0; i < slot.done; i++) {
        const r = recOf(i);
        const key = KIND === 'books' ? r.series : r.checkNo;
        if (!have.has(key)) missing.push(i);
      }
      E(`RECONCILE6(${tag}): extracted=${keys.length} done=${slot.done} missing=${missing.length}`);
      let repaired = 0;
      for (const i of missing.slice(0, 40)) {
        try {
          const t0 = Date.now();
          const r = recOf(i);
          const res = KIND === 'books' ? await makeBook(r) : await makeCheck(r, partnerLabel);
          if (!res.ok) throw new Error('repair toast not ok: ' + res.toast);
          repaired += 1;
          E(`repair6: ${KIND}[${i}] re-created in ${Date.now() - t0}ms — ${res.toast}`);
        } catch (e2) {
          E(`repair6 FAILED: ${KIND}[${i}] — ${String(e2.message || e2).slice(0, 120)}`);
        }
      }
      if (KIND === 'books') st.phase6.books = slot.done + repaired;
      else slot.done += repaired;
      saveState(path.join(QA_ROOT, 'state.json'), st);
      return { extracted: keys.length, missing: missing.length, repaired };
    };

    let lastSpeed = 0;
    let batchNo = 0;
    while (slot.done < TARGET && (Date.now() - start) < TIMEBOX) {
      batchNo += 1;
      const bStart = Date.now();
      let created = 0;
      while (slot.done < TARGET && created < PER_BATCH && (Date.now() - start) < TIMEBOX) {
        const i = slot.done;
        const t0 = Date.now();
        try {
          const r = recOf(i);
          const res = KIND === 'books' ? await makeBook(r) : await makeCheck(r, partnerLabel);
          slot.done += 1; created += 1;
          if (KIND === 'books') st.phase6.books = slot.done;
          lastSpeed = Date.now() - t0;
          if (created % 25 === 0 || created === 1) E(`${KIND}[${slot.done}] ok in ${lastSpeed}ms — toast: ${res.toast}`);
        } catch (e) {
          const msg = String(e.message || e).slice(0, 200);
          if (slot.failed) { slot.failed.push({ i, msg, at: new Date().toISOString() }); if (slot.failed.length > 300) slot.failed = slot.failed.slice(-100); }
          E(`${KIND}[${i}] FAILED: ${msg}`);
          if (slot.failed && slot.failed.filter(f => f.at > new Date(Date.now() - 60000).toISOString()).length > 15) { E('too many recent failures — aborting session'); break; }
        }
        saveState(path.join(QA_ROOT, 'state.json'), st);
      }
      /* پایان دسته: انتظار flush debounce + ثبت + پوش شواهد */
      await qa(`new Promise(r => setTimeout(r, 2200))`).catch(() => {});
      st.phase6.timing = st.phase6.timing || {};
      st.phase6.timing[KIND] = { lastRecordMs: lastSpeed, batchMs: Date.now() - bStart, createdThisBatch: created };
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== PHASE6 ${KIND} batch#${batchNo} END — total=${slot.done}/${TARGET}, thisBatch=${created}, avg=${Math.round((Date.now() - bStart) / Math.max(1, created))}ms/record ===`);
      pushEvidence(`batch#${batchNo}`);
      if (batchNo % 3 === 0 && slot.done < TARGET) {
        const rr = await reconcileAndRepair(`batch#${batchNo}`);
        pushEvidence(`reconcile-${batchNo}`);
        if (rr.missing > 20 && rr.repaired === 0) { E('reconcile shows many unrepaired missing — stopping session'); break; }
      }
    }

    const fin = await reconcileAndRepair('session-end');
    st.phase6.timing[KIND] = { ...(st.phase6.timing[KIND] || {}), sessionMs: Date.now() - start, batches: batchNo, finalReconcile: fin };
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E(`=== PHASE6 ${KIND} SESSION END — total=${slot.done}/${TARGET}, batches=${batchNo}, reconcile=${JSON.stringify(fin)} ===`);
    pushEvidence('session-end');
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE6 ${KIND} CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
