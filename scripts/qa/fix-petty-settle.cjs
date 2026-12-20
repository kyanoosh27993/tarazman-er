/* اصلاح داده از فرم واقعی — رکورد تسویهٔ تنخواه ۶۲: تاریخ و مبلغ درست
 * ریشه: رانر فاز ۷ برای تسویه از dateFor(61) استفاده کرد → تاریخ ۱۴۰۵/۰۸/۱۹ → در ترتیب قانون‌مند
 * (تاریخ، عطف — بند ۶) قبل از خرج‌های بعدی می‌نشیند → ۲ ردیف «خلاف روال» و مانده −۲,۹۷۰,۰۰۰
 * اصلاح از فرم واقعی: تاریخ → ۱۴۰۵/۱۲/۲۸ (بعد از همهٔ خرج‌ها) و مبلغ → مانده واقعی بدون تسویه
 * (= ۱۶۰٬۸۶۵٬۲۹۱) → همهٔ ردیف‌ها قانون‌مند و مانده نهایی دقیقاً صفر.
 * node scripts/qa/fix-petty-settle.cjs
 */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const { toEn } = require('./page-helpers.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs/qa-evidence.log');
const E = (l) => qlog(LOG, l);

function pushEvidence(tag) {
  try {
    const out = execSync('bash scripts/qa/push-evidence.sh', { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    E(`evidence push (${tag}): ` + out.trim().split('\n').slice(-1)[0]);
  } catch (e2) {
    E(`evidence push FAILED (${tag}): ` + String(e2.message || e2).slice(0, 200));
  }
}

const EXPECT_OLD_DATE = '1405/08/19'; /* امضای وضعیت پیش از اصلاح — اگر ردیف ۶۲ همین را داشت اصلاح انجام شود */
const EXPECT_OLD_AMOUNT = 163835291;
const NEW_AMOUNT = 160865291;      /* مانده بدون رکورد تسویه در گردش مستندات تنخواه: ۲۰۰٬۰۰۰٬۰۰۰ − ۳۹٬۱۳۴٬۷۰۹ */
const NEW_DATE = '1405/12/28';

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase7 = st.phase7 || {};
  st.phase7.settleFix = st.phase7.settleFix || { done: 0 };
  if (st.phase7.settleFix.done) { E('settle-fix: already done — skip'); return; }

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'fix-petty-settle', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const out = await qa(`(async () => {
      const qa = window.__qa;
      const w0 = qa.win('داشبورد');
      if (w0) { const x = [...w0.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('تنخواه', 'تنخواه');
      const w = qa.win('تنخواه');
      if (!w) return { err: 'petty-window-not-open' };
      await qa.sleep(600);
      /* امضای وضعیت پیش از اصلاح — ردیف ۶۲ باید تاریخ/مبلغ قدیم را داشته باشد */
      const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
      const toEnIn = (s) => String(s).replace(/[۰-۹٠-٩]/g, d => { const i = FA.indexOf(d); return String(i >= 0 ? i : AR.indexOf(d)); });
      const hint = w.querySelector('.hint-box b');
      const hintTxt = hint ? qa.norm(hint.textContent) : '';
      const rows62 = [...w.querySelectorAll('table.table tbody tr')].filter(r => toEnIn(qa.norm(r.querySelector('td')?.textContent)) === '62');
      if (!rows62.length) return { err: 'settle-row-not-found' };
      const tr = rows62[0];
      const tds = [...tr.querySelectorAll('td')];
      const rowDate = qa.norm(tds[1]?.textContent || '');
      const rowAmtEn = toEnIn(qa.norm(tds[4]?.textContent || '')).replace(/[^\\d]/g, ''); /* \\d: داخل template literal باید دوبار escape شود (درس QA-07) */
      const rowAmt = parseInt(rowAmtEn, 10) || 0;
      if (rowDate === ${JSON.stringify(NEW_DATE)}) return { err: 'already-fixed', rowDate, rowAmt };
      if (rowDate !== ${JSON.stringify(EXPECT_OLD_DATE)} || rowAmt !== ${JSON.stringify(EXPECT_OLD_AMOUNT)}) return { err: 'signature-mismatch', rowDate, rowAmt };
      const unlawfulBefore = [...w.querySelectorAll('table.table tbody tr')].filter(r => r.textContent.includes('خلاف روال')).length;
      /* ردیف تسویه (شماره ۶۲) — دکمهٔ ویرایش همان ردیف */
      const editBtn = [...tr.querySelectorAll('button')].find(b => (b.title || '').includes('ویرایش'));
      if (!editBtn) return { err: 'edit-btn-not-found' };
      editBtn.click(); await qa.sleep(450);
      /* فرم ویرایش: تاریخ و مبلغ — ذخیره ویرایش */
      qa.setInput('تاریخ', ${JSON.stringify(NEW_DATE)}, w);
      const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, ${JSON.stringify(String(NEW_AMOUNT))});
      await qa.click('ذخیره ویرایش', w);
      const t = await qa.toastWait('ویرایش شد', 2000).catch(() => ({ text: '(toast miss)' }));
      await qa.sleep(1800); /* مهلت persist — درس QA-03 */
      /* صحت‌سنجی پس از اصلاح از همان UI: صفر ردیف خلاف روال */
      const unlawfulAfter = [...w.querySelectorAll('table.table tbody tr')].filter(r => r.textContent.includes('خلاف روال')).length;
      return { toast: t.text, unlawfulBefore, unlawfulAfter };
    })()`);
    if (out.err) { E(`settle-fix ABORTED: ${JSON.stringify(out)}`); pushEvidence('settle-fix-abort'); return; }
    E(`settle-fix OK — toast: ${String(out.toast).slice(0, 110)} — unlawful ${out.unlawfulBefore}→${out.unlawfulAfter}`);
    st.phase7.settleFix = { done: 1, at: new Date().toISOString(), date: NEW_DATE, amount: NEW_AMOUNT, toast: out.toast, unlawfulBefore: out.unlawfulBefore, unlawfulAfter: out.unlawfulAfter };
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E('=== SETTLE-FIX END ===');
    pushEvidence('settle-fix');
  });
  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`SETTLE-FIX CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
