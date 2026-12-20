/* فاز ۶-ت — گذارهای وضعیت چک از فرم واقعی (الزام مأموریت بند ۱۳/۱۴):
 * وصول ۲۰۰ + برگشت ۱۰۰ (دریافتنی) + خرج/پرداخت ۱۵۰ + ابطال ۵۰ (پرداختنی)
 * هر گذار: کلیک واقعی دکمه روی ردیف جدول + confirm بومی واقعی (Page.handleJavaScriptDialog)
 * + toast «وضعیت چک: …» + صحت‌سنجی از badge همان ردیف (قانون حقیقت UI)
 * اسناد خودکار پیش‌نویس بند ۱۹ به‌صورت خودکار صادر می‌شوند
 * node scripts/qa/phase6-transitions.cjs [perBatch] [timeboxMs] */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const PER_BATCH = parseInt(process.argv[2] || '60', 10);
const TIMEBOX = parseInt(process.argv[3] || '500000', 10);
const TARGETS = { collected: 200, bounced: 100, spent: 150, canceled: 50 };
/* [کلید, پنجره, متن دکمه, لیبل انتظار badge, نیاز به confirm] */
const ACTIONS = [
  ['collected', 'چک‌های دریافتی', 'وصول', 'وصول شده', true],
  ['bounced', 'چک‌های دریافتی', 'برگشت', 'برگشتی', true],
  ['spent', 'چک‌های پرداختی', 'خرج/پرداخت', 'خرج شده', false],
  ['canceled', 'چک‌های پرداختی', 'باطل', 'باطل', false],
];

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
  st.phase6 = st.phase6 || { books: 0, incoming: { done: 0, failed: [] }, outgoing: { done: 0, failed: [] }, timing: {} };
  st.phase6.transitions = st.phase6.transitions || { collected: 0, bounced: 0, spent: 0, canceled: 0, failed: [], doneKeys: {} };
  const tr = st.phase6.transitions;
  const start = Date.now();
  const total = () => ACTIONS.reduce((s, a) => s + tr[a[0]], 0);
  const totalTarget = ACTIONS.reduce((s, a) => s + TARGETS[a[0]], 0);
  E(`=== PHASE6-TRANSITIONS START — done=${total()}/${totalTarget}, perBatch=${PER_BATCH}, timebox=${TIMEBOX}ms ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'phase6-transitions', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    /* confirm بومی واقعی — معادل کلیک «تأیید» کاربر */
    cdp.autoAcceptDialogs = true;

    /* گذار یک چک: یافتن اولین ردیف با دکمه فعال که پردازش‌نشده است → کلیک → toast → صحت badge */
    const doTransition = (winTitle, btnText, expectLabel, doneKeys) => qa(`(async () => {
      const qa = window.__qa;
      let w = qa.win(${JSON.stringify(winTitle)});
      if (!w) { await qa.openWin(${JSON.stringify(winTitle)}, ${JSON.stringify(winTitle)}); w = qa.win(${JSON.stringify(winTitle)}); }
      await qa.sleep(500);
      const done = ${JSON.stringify(Object.keys(doneKeys))};
      const rows = [...w.querySelectorAll('table.table tbody tr')];
      for (const row of rows.slice(0, 300)) {
        const btn = [...row.querySelectorAll('button')].find(b => qa.norm(b.textContent) === ${JSON.stringify(btnText)});
        if (!btn) continue;
        const checkNo = qa.norm(row.querySelector('td')?.textContent || '');
        if (!checkNo || done.includes(checkNo)) continue;
        btn.click();
        const t = await qa.toastWait('وضعیت چک', 1200).catch(() => ({ text: '(toast miss)' }));
        await qa.sleep(400);
        /* صحت از حقیقت UI — badge همان ردیف پس از گذار */
        const row2 = [...w.querySelectorAll('table.table tbody tr')].find(r => qa.norm(r.querySelector('td')?.textContent || '') === checkNo);
        const badge = row2 ? qa.norm(row2.querySelector('.badge')?.textContent || '') : '';
        return { checkNo, toast: t.text, badge, ok: badge === ${JSON.stringify(expectLabel)} };
      }
      return { ok: false, skip: true };
    })()`);

    let batchNo = 0;
    while (total() < totalTarget && (Date.now() - start) < TIMEBOX) {
      batchNo += 1;
      const bStart = Date.now();
      let created = 0;
      for (const [key, winTitle, btnText, expectLabel] of ACTIONS) {
        while (tr[key] < TARGETS[key] && created < PER_BATCH && (Date.now() - start) < TIMEBOX) {
          const t0 = Date.now();
          try {
            const r = await doTransition(winTitle, btnText, expectLabel, tr.doneKeys);
            if (r.skip) { E(`${key}: no eligible row (all processed or none) — moving on`); break; }
            if (!r.ok) throw new Error('badge mismatch: ' + r.badge + ' toast: ' + r.toast);
            tr[key] += 1; created += 1;
            tr.doneKeys[r.checkNo] = key;
            if (created % 25 === 0 || created === 1) E(`transition ${key}#${tr[key]} check=${r.checkNo} in ${Date.now() - t0}ms — toast: ${r.toast}`);
          } catch (e) {
            const msg = String(e.message || e).slice(0, 160);
            tr.failed.push({ key, msg, at: new Date().toISOString() });
            if (tr.failed.length > 200) tr.failed = tr.failed.slice(-80);
            E(`transition ${key} FAILED: ${msg}`);
            if (tr.failed.filter(f => f.at > new Date(Date.now() - 60000).toISOString()).length > 12) { E('too many failures — aborting session'); break; }
          }
          saveState(path.join(QA_ROOT, 'state.json'), st);
        }
        if (!(Date.now() - start < TIMEBOX)) break;
      }
      await qa(`new Promise(r => setTimeout(r, 2200))`).catch(() => {});
      st.phase6.timing = st.phase6.timing || {};
      st.phase6.timing.transitions = { batchMs: Date.now() - bStart, createdThisBatch: created };
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== PHASE6-TRANSITIONS batch#${batchNo} END — total=${total()}/${totalTarget}, thisBatch=${created} ===`);
      pushEvidence(`batch#${batchNo}`);
    }

    /* شمارش نهایی از حقیقت UI — badgeهای هر جدول */
    const truth = await qa(`(async () => {
      const qa = window.__qa; const out = {};
      for (const t of ['چک‌های دریافتی', 'چک‌های پرداختی']) {
        let w = qa.win(t);
        if (!w) { await qa.openWin(t, t); w = qa.win(t); }
        await qa.sleep(700);
        const rows = [...w.querySelectorAll('table.table tbody tr')];
        const m = { rows: rows.length };
        for (const r of rows) {
          const b = qa.norm(r.querySelector('.badge')?.textContent || '');
          if (b) m[b] = (m[b] || 0) + 1;
        }
        out[t] = m;
      }
      return out;
    })()`);
    st.phase6.timing = st.phase6.timing || {};
    st.phase6.timing.transitions = { ...(st.phase6.timing.transitions || {}), sessionMs: Date.now() - start, batches: batchNo, uiTruth: truth };
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E(`=== PHASE6-TRANSITIONS SESSION END — total=${total()}/${totalTarget}, batches=${batchNo}, uiTruth=${JSON.stringify(truth)} ===`);
    pushEvidence('session-end');
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE6-TRANSITIONS CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
