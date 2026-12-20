/* فاز ۹ — حقیقت نهایی از UI برای همه موجودیت‌ها + آمار عملکرد + آماده‌سازی تحویل
 * استخراج واقعی از پنجره‌های برنامه: طرف‌حساب/فاکتور/حواله/سند/چک/دسته‌چک/خزانه/تنخواه/تولید
 * + تراز آزمایشی (بدهکار=بستانکار) + شمارش اسناد. خروجی: state.phase9.uiTruth
 * پشتیبان واقعی JSON توسط scripts/qa/release-backup.cjs جداگانه انجام می‌شود
 * node scripts/qa/phase9-delivery.cjs [timeboxMs] */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs/qa-evidence.log');
const E = (l) => qlog(LOG, l);
const TIMEBOX = parseInt(process.argv[2] || '480000', 10);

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
  st.phase9 = st.phase9 || { uiTruth: {}, perfSummary: {}, startedAt: null };
  st.phase9.startedAt = new Date().toISOString();
  const start = Date.now();
  E('=== PHASE9 DELIVERY-TRUTH START — استخراج حقیقت همه موجودیت‌ها از UI ===');

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'phase9-truth', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);

    const openAndCount = async (title, opts = {}) => {
      return qa(`(async () => {
        const qa = window.__qa;
        const dash = qa.win('داشبورد');
        if (dash && ${JSON.stringify(title)} !== 'داشبورد') { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
        await qa.openWin(${JSON.stringify(title)}, ${JSON.stringify(title)});
        const w = qa.win(${JSON.stringify(title)});
        if (!w) return { ok: false, reason: 'window-not-open' };
        await qa.sleep(900);
        const ps = [...w.querySelectorAll('select')].find(s => (s.title || '').includes('تعداد ردیف'));
        if (ps && ${opts.paginate ? 'true' : 'false'}) { qa.setSel(ps, '1000'); await qa.sleep(800); }
        let rows = 0, pages = 0, badges = {};
        while (pages < ${opts.maxPages || 1}) {
          for (const tr of w.querySelectorAll('table.table tbody tr')) {
            const t0 = qa.norm(tr.textContent);
            if (t0.includes('موردی ثبت نشده') || t0.includes('موردی یافت نشد')) continue;
            rows++;
            const b = tr.querySelector('.badge');
            if (b) { const k = qa.norm(b.textContent); badges[k] = (badges[k] || 0) + 1; }
          }
          pages++;
          const next = [...w.querySelectorAll('button')].find(bb => qa.norm(bb.textContent) === 'بعدی' && !bb.disabled);
          if (!next) break;
          next.click(); await qa.sleep(800);
        }
        const x = [...w.querySelectorAll('button')].find(bb => bb.title === 'بستن');
        if (x && ${JSON.stringify(title)} !== 'داشبورد') { x.click(); await qa.sleep(250); }
        return { ok: true, rows, badges };
      })()`);
    };

    /* تراز آزمایشی — جمع بدهکار و بستانکار از UI */
    const trial = await qa(`(async () => {
      const qa = window.__qa;
      await qa.openWin('تراز آزمایشی', 'تراز آزمایشی');
      const w = qa.win('تراز آزمایشی');
      if (!w) return { ok: false };
      await qa.sleep(1500);
      const nums = [...w.querySelectorAll('.num, .mono.num, td.num')].map(x => qa.norm(x.textContent));
      const foot = [...w.querySelectorAll('table.table tfoot td, table.table tr:last-child td')].map(x => qa.norm(x.textContent)).filter(Boolean);
      const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن');
      if (x) x.click();
      return { ok: true, footer: foot.slice(0, 8), sampleNums: nums.slice(0, 10) };
    })()`);
    st.phase9.uiTruth.trialBalance = trial;
    E(`PHASE9 trialBalance: ${JSON.stringify(trial).slice(0, 260)}`);
    saveState(path.join(QA_ROOT, 'state.json'), st);

    const jobs = [
      ['طرف حساب‌ها', { paginate: true, maxPages: 8 }],
      ['فاکتور فروش', { paginate: true, maxPages: 5 }],
      ['فاکتور خرید', { paginate: true, maxPages: 5 }],
      ['انبارها و حواله انبار', { paginate: true, maxPages: 12 }],
      ['سند دستی', { paginate: true, maxPages: 12 }],
      ['چک‌های دریافتی', {}],
      ['چک‌های پرداختی', {}],
      ['دسته‌چک‌ها', {}],
      ['دریافت', { paginate: true, maxPages: 4 }],
      ['پرداخت', { paginate: true, maxPages: 4 }],
      ['تنخواه', {}],
      ['تولید و ریسیپی (بند ۲۲)', {}],
      ['داشبورد', {}],
    ];
    for (const [title, opts] of jobs) {
      if (Date.now() - start > TIMEBOX) { E('phase9 truth: timebox reached'); break; }
      try {
        const r = await openAndCount(title, opts);
        st.phase9.uiTruth[title] = r;
        E(`PHASE9 truth «${title}»: rows=${r.rows ?? '-'} badges=${JSON.stringify(r.badges || {}).slice(0, 160)}`);
      } catch (e) {
        st.phase9.uiTruth[title] = { ok: false, reason: String(e.message || e).slice(0, 120) };
        E(`PHASE9 truth «${title}» FAILED: ${String(e.message || e).slice(0, 120)}`);
      }
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }

    /* خلاصه عملکرد از state (زمان‌های اندازه‌گیری واقعی ثبت‌شده در فازها) */
    const t3 = (st.phase3 && st.phase3.timing) || {};
    const p4 = st.phase4 || {};
    const p5 = st.phase5 || {};
    st.phase9.perfSummary = {
      phase3BuyerLastMs: (t3.buyer || {}).lastRecordMs,
      phase3SupplierLastMs: (t3.supplier || {}).lastRecordMs,
      phase4Invoices: { buy: (p4.buy || {}).invoices, sell: (p4.sell || {}).invoices },
      phase5Sanads: p5.sanads,
      notes: 'زمان‌های کامل per-record در qa-evidence.log و timing فازها — ذخیره‌ساز debounce v7.3.0 فعال',
    };
    st.phase9.truthDoneAt = new Date().toISOString();
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E(`=== PHASE9 DELIVERY-TRUTH END — uiTruth keys=${Object.keys(st.phase9.uiTruth).length} ===`);
    pushEvidence('phase9-truth');
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE9 CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
