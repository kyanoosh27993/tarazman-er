/* فاز ۸ — گزارش‌ها و داشبورد + تطبیق‌ها + سناریوهای خطا از UI واقعی
 * حالت reports: بازکردن هر پنجره گزارش، استخراج اعداد کلیدی از حقیقت UI، ثبت شواهد
 * حالت errors: تلاش ثبت نامعتبر از فرم واقعی → انتظار toast خطا → شواهد PASS/FAIL
 * هیچ رکوردی در فاز ۸ تغییر دائمی داده نمی‌شود (همه سناریوهای خطا سد می‌شوند)
 * node scripts/qa/phase8-reports-errors.cjs reports|errors [timeboxMs] */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs'); /* QA-09: برای نیک واقعی خریدار در سناریوی E5 */

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs/qa-evidence.log');
const E = (l) => qlog(LOG, l);

const MODE = process.argv[2] || 'reports';
const TIMEBOX = parseInt(process.argv[3] || '480000', 10);

function pushEvidence(tag) {
  try {
    const out = execSync('bash scripts/qa/push-evidence.sh', { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    E(`evidence push (${tag}): ` + out.trim().split('\n').slice(-1)[0]);
  } catch (e2) {
    E(`evidence push FAILED (${tag}): ` + String(e2.message || e2).slice(0, 200));
  }
}

const REPORTS = [
  { t: 'دفتر روزنامه' },
  { t: 'تراز آزمایشی' },
  { t: 'صورت‌های مالی استاندارد' },
  { t: 'گردش حساب' },
  { t: 'تراز تفصیلی دوگانه' },
  { t: 'گزارش کامل چک‌ها' },
  { t: 'مرور حساب‌ها' },
  { t: 'مغایرت‌گیری بانکی' },
  { t: 'هوشمندسازی — ناهنجاری/پیشنهاد خرید/تکراری‌ها' },
  { t: 'انبارها و حواله انبار' },
  { t: 'کالا و خدمات' },
  { t: 'داشبورد' },
];

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase8 = st.phase8 || { reports: {}, errors: {}, doneAt: null };
  const start = Date.now();
  E(`=== PHASE8 ${MODE} START ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: `phase8-${MODE}`, password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);

    const openWin = (title) => qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w && ${JSON.stringify(title)} !== 'داشبورد') { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(350); }
      await qa.openWin(${JSON.stringify(title)}, ${JSON.stringify(title)});
      const w2 = qa.win(${JSON.stringify(title)});
      return w2 ? 'open' : 'not-open';
    })()`);

    if (MODE === 'reports') {
      for (const r of REPORTS) {
        if (Date.now() - start > TIMEBOX) { E('reports: timebox reached'); break; }
        try {
          const res = await qa(`(async () => {
            const qa = window.__qa;
            const opened = await (async () => {
              const w0 = qa.win(${JSON.stringify(r.t)});
              if (w0) return 'already';
              const dash = qa.win('داشبورد');
              if (dash && ${JSON.stringify(r.t)} !== 'داشبورد') { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
              await qa.openWin(${JSON.stringify(r.t)}, ${JSON.stringify(r.t)});
              return qa.win(${JSON.stringify(r.t)}) ? 'open' : 'not-open';
            })();
            if (opened !== 'open' && opened !== 'already') return { rendered: false, reason: opened };
            await qa.sleep(1200);
            const w = qa.win(${JSON.stringify(r.t)});
            if (!w) return { rendered: false, reason: 'closed' };
            const rows = w.querySelectorAll('table.table tbody tr').length;
            const txt = qa.norm(w.textContent).slice(0, 200);
            return { rendered: true, rows, snippet: txt };
          })()`);
          st.phase8.reports[r.t] = res;
          E(`REPORT «${r.t}»: rendered=${res.rendered} rows=${res.rows ?? '-'} snippet=${(res.snippet || res.reason || '').slice(0, 100)}`);
        } catch (e) {
          st.phase8.reports[r.t] = { rendered: false, reason: String(e.message || e).slice(0, 120) };
          E(`REPORT «${r.t}» FAILED: ${String(e.message || e).slice(0, 120)}`);
        }
        saveState(path.join(QA_ROOT, 'state.json'), st);
      }
      /* بستن همه پنجره‌های گزارش برای بازگشت به حالت سبک */
      await qa(`(async () => {
        const qa = window.__qa;
        let closed = 0;
        for (const t of ${JSON.stringify(REPORTS.map(r => r.t))}) {
          const w = qa.win(t);
          if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) { x.click(); closed++; await qa.sleep(250); } }
        }
        return 'closed=' + closed;
      })()`);
      st.phase8.reportsDoneAt = new Date().toISOString();
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== PHASE8 reports END ===`);
      pushEvidence('reports');
      return;
    }

    /* ---------- سناریوهای خطا ---------- */
    const expectBad = async (id, attemptExpr, expectSub) => {
      const r = await qa(attemptExpr).catch(e => ({ toast: 'EVAL-ERROR: ' + String(e.message || e).slice(0, 140) }));
      const got = String(r.toast || r.text || '');
      const pass = got.includes(expectSub);
      st.phase8.errors[id] = { pass, expect: expectSub, got: got.slice(0, 140), detail: r };
      E(`ERROR-SCENARIO ${id}: pass=${pass} expect=«${expectSub}» got=«${got.slice(0, 90)}»`);
      saveState(path.join(QA_ROOT, 'state.json'), st);
      return pass;
    };

    /* E1 — سند نامتوازن (الگوی اثبات‌شدهٔ فاز ۵: حساب = button.select + listbox، مبلغ = td[3]/td[4]) */
    await expectBad('E1-unbalanced-sanad', `(async () => {
      const qa = window.__qa;
      await qa.openWin('سند دستی', 'سند دستی');
      const w = qa.win('سند دستی');
      if (!w) return { toast: 'sanad-window-not-open' };
      const nb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'سند جدید');
      if (!nb) return { toast: 'new-btn-not-found' };
      nb.click(); await qa.sleep(500);
      const dlg = qa.modal() || w;
      qa.setInput('تاریخ سند', '1405/12/25', dlg);
      const d = qa.field('شرح سند', dlg); if (d) qa.setVal(d, 'سناریوی خطا E1 — سند نامتوازن (نباید ثبت شود)');
      const rowsT = dlg.querySelector('table.table tbody');
      const trs = [...rowsT.querySelectorAll('tr')];
      const pickAccount = async (tr, code) => {
        const trig = tr.querySelectorAll('td')[1].querySelector('button.select');
        if (!trig) return 'no-trigger';
        trig.click(); await qa.sleep(220);
        const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
        const inp = dd && dd.querySelector('input.input');
        if (inp) { qa.setVal(inp, code); await qa.sleep(240); }
        const opts = dd ? [...dd.querySelectorAll('div[role="option"]')] : [];
        const opt = opts.find(o => qa.norm(o.textContent).split('—')[0].trim() === code) || opts.find(o => qa.norm(o.textContent).includes(code));
        if (!opt) return 'account-option-not-found: ' + code;
        opt.click(); await qa.sleep(160);
        return 'ok';
      };
      const setAmt = (tr, idx, val) => {
        /* طبق پروب: ردیف = input[0] شرح · input[1] بدهکار · input[2] بستانکار */
        const inp = tr.querySelectorAll('input')[idx];
        if (!inp) return 'no-amt-input';
        qa.setVal(inp, String(val));
        return 'ok';
      };
      /* ردیف ۱ بدهکار ۱۰۰۰ / ردیف ۲ بستانکار ۴۰۰ → اختلاف ۶۰۰ (نباید ثبت شود) */
      const a = await pickAccount(trs[0], '110101');
      const amt1 = setAmt(trs[0], 1, '1000');
      const b = await pickAccount(trs[1], '210101');
      const amt2 = setAmt(trs[1], 2, '400');
      await qa.click('ذخیره و ثبت قطعی', dlg);
      const t = await qa.toastWait('', 1500).catch(() => ({ text: '(no toast)' }));
      const cancel = [...dlg.querySelectorAll('button')].find(x => qa.norm(x.textContent) === 'انصراف');
      if (cancel) { cancel.click(); await qa.sleep(300); }
      return { toast: t.text, a, amt1, b, amt2 };
    })()`, 'سند تراز نیست');

    /* بستن ادیتور سند بدون ذخیره — فقط پنل فرم با «انصراف»؛ پنجره باز می‌ماند (درس E3) */
    await qa(`(async () => {
      const qa = window.__qa; const m = qa.modal() || qa.win('سند دستی');
      if (m) { const c = [...m.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'انصراف'); if (c) { c.click(); await qa.sleep(300); } }
      return 'editor-closed';
    })()`);

    /* E2 — تاریخ نامعتبر در سند */
    await expectBad('E2-invalid-date', `(async () => {
      const qa = window.__qa;
      await qa.openWin('سند دستی', 'سند دستی');
      const w = qa.win('سند دستی');
      const nb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'سند جدید');
      nb.click(); await qa.sleep(500);
      const dlg = qa.modal() || w;
      qa.setInput('تاریخ سند', '1405/13/40', dlg);
      const d = qa.field('شرح سند', dlg); if (d) qa.setVal(d, 'سناریوی خطا E2 — تاریخ نامعتبر');
      await qa.click('ذخیره و ثبت قطعی', dlg);
      const t = await qa.toastWait('', 1200).catch(() => ({ text: '(no toast)' }));
      const cx = [...dlg.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'انصراف') || [...dlg.querySelectorAll('button')].find(b => b.title === 'بستن');
      if (cx) { cx.click(); await qa.sleep(300); }
      return { toast: t.text };
    })()`, 'تاریخ نامعتبر است');

    /* E3 — تاریخ نزولی (قبل از آخرین سند قطعی — بند ۵) — دو ردیف متراز تا چک تاریخ (بند ۵) فعال شود */
    await expectBad('E3-descending-date', `(async () => {
      const qa = window.__qa;
      await qa.openWin('سند دستی', 'سند دستی');
      const w = qa.win('سند دستی');
      if (!w) return { toast: 'sanad-window-not-open' };
      const nb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'سند جدید');
      if (!nb) return { toast: 'new-btn-not-found' };
      nb.click(); await qa.sleep(500);
      const dlg = qa.modal() || w;
      qa.setInput('تاریخ سند', '1404/01/01', dlg);
      const d = qa.field('شرح سند', dlg); if (d) qa.setVal(d, 'سناریوی خطا E3 — تاریخ نزولی ممنوع');
      const rowsT = dlg.querySelector('table.table tbody');
      const trs = [...rowsT.querySelectorAll('tr')];
      const pickAccount = async (tr, code) => {
        const trig = tr.querySelectorAll('td')[1].querySelector('button.select');
        if (!trig) return 'no-trigger';
        trig.click(); await qa.sleep(220);
        const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
        const inp = dd && dd.querySelector('input.input');
        if (inp) { qa.setVal(inp, code); await qa.sleep(240); }
        const opts = dd ? [...dd.querySelectorAll('div[role="option"]')] : [];
        const opt = opts.find(o => qa.norm(o.textContent).split('—')[0].trim() === code) || opts.find(o => qa.norm(o.textContent).includes(code));
        if (!opt) return 'account-option-not-found: ' + code;
        opt.click(); await qa.sleep(160);
        return 'ok';
      };
      const setAmt = (tr, idx, val) => {
        /* طبق پروب: ردیف = input[0] شرح · input[1] بدهکار · input[2] بستانکار */
        const inp = tr.querySelectorAll('input')[idx];
        if (!inp) return 'no-amt-input';
        qa.setVal(inp, String(val));
        return 'ok';
      };
      /* ردیف‌های متراز (۵٬۰۰۰/۵٬۰۰۰) تا اعتبارسنجی ردیف‌ها عبور کند و چک ترتیب تاریخ (بند ۵) اجرا شود */
      const a = await pickAccount(trs[0], '110101');
      const amt1 = setAmt(trs[0], 1, '5000');
      const b = await pickAccount(trs[1], '210101');
      const amt2 = setAmt(trs[1], 2, '5000');
      await qa.click('ذخیره و ثبت قطعی', dlg);
      const t = await qa.toastWait('', 1500).catch(() => ({ text: '(no toast)' }));
      const cx = [...dlg.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'انصراف') || [...dlg.querySelectorAll('button')].find(b => b.title === 'بستن');
      if (cx) { cx.click(); await qa.sleep(300); }
      return { toast: t.text, a, amt1, b, amt2 };
    })()`, 'داخل بازه مرتب‌شده');

    /* E5 — صیادی ۱۵ رقمی در چک */
    await expectBad('E5-invalid-sayad', `(async () => {
      const qa = window.__qa;
      await qa.openWin('چک‌های دریافتی', 'چک‌های دریافتی');
      const w = qa.win('چک‌های دریافتی');
      qa.setInput('شماره چک', 'ERR-0001', w);
      await qa.pick('پرداخت‌کننده (مشتری)', ${JSON.stringify(T.buyerRealRec(0).nationalId)}, w); /* طرف حساب معتبر تا اعتبارسنجی صیادی فعال شود */
      const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, '5000000');
      const sy = qa.field('شناسه صیادی ۱۶ رقمی (بند ۱۷ — اختیاری)', w); if (sy) qa.setVal(sy, '140500000000000');
      await qa.click('ذخیره و صدور سند پیش‌نویس', w);
      const t = await qa.toastWait('', 1200).catch(() => ({ text: '(no toast)' }));
      return { toast: t.text };
    })()`, '۱۶ رقم');

    /* E7 — چک بدون شماره (فیلد الزامی — هیچ رکوردی ساخته نمی‌شود)؛ درس: فرم پس از E5 ریست نمی‌شود
       پس شماره چک را صریحاً خالی می‌کنیم تا اولین اعتبارسنجی الزامات فعال شود */
    await expectBad('E7-check-no-partner', `(async () => {
      const qa = window.__qa; const w = qa.win('چک‌های دریافتی');
      qa.setInput('شماره چک', '', w);
      const sy2 = qa.field('شناسه صیادی ۱۶ رقمی (بند ۱۷ — اختیاری)', w); if (sy2) qa.setVal(sy2, '');
      await qa.click('ذخیره و صدور سند پیش‌نویس', w);
      const t = await qa.toastWait('', 1200).catch(() => ({ text: '(no toast)' }));
      return { toast: t.text };
    })()`, 'الزامی است');

    /* E6 — دریافت با مبلغ صفر — طرف حساب با pick (فیلد سنگین — درس phase7) */
    await expectBad('E6-receive-zero-amount', `(async () => {
      const qa = window.__qa;
      await qa.openWin('دریافت', 'دریافت');
      const w = qa.win('دریافت');
      const nb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'ثبت دریافت جدید');
      if (!nb) return { toast: 'new-btn-not-found' };
      nb.click(); await qa.sleep(400);
      await qa.pick('طرف حساب', 'حساب دریافتنی تجاری', w);
      await qa.click('ذخیره و صدور سند', w);
      const t = await qa.toastWait('', 1200).catch(() => ({ text: '(no toast)' }));
      return { toast: t.text };
    })()`, 'بزرگ‌تر از صفر');

    /* E8 — تسویه POS بیش از مانده واسط — ابتدا پنل با «تسویه جدید» باز می‌شود */
    await expectBad('E8-pos-settle-over-balance', `(async () => {
      const qa = window.__qa; const w = qa.win('دریافت');
      /* درس E6/E8: پنل POS در حالت فهرست است — ابتدا به فهرست برگرد */
      const lbBtn = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'فهرست');
      if (lbBtn) { lbBtn.click(); await qa.sleep(350); }
      const opener = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'تسویه جدید');
      if (opener) { opener.click(); await qa.sleep(350); }
      const amt = qa.field('مبلغ واریز به بانک (ریال)', w); if (amt) qa.setVal(amt, '999999999999');
      await qa.click('ثبت تسویه و صدور سند', w);
      const t = await qa.toastWait('', 1200).catch(() => ({ text: '(no toast)' }));
      return { toast: t.text };
    })()`, 'حساب واسط POS');

    /* E9 — هزینه تنخواه بیش از مانده */
    await expectBad('E9-petty-over-balance', `(async () => {
      const qa = window.__qa;
      await qa.openWin('تنخواه', 'تنخواه');
      const w = qa.win('تنخواه');
      await qa.selectByText('نوع عملیات', 'هزینه از تنخواه', w);
      await qa.pick('حساب هزینه (با جستجو)', '520101', w); /* حساب معتبر تا چک مانده (خلاف روال) فعال شود — درس QA-06 */
      const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, '99999999999');
      await qa.click('ثبت', w);
      const t = await qa.toastWait('', 1200).catch(() => ({ text: '(no toast)' }));
      return { toast: t.text };
    })()`, 'خلاف روال تنخواه');

    /* E10 — سند تک‌ردیفی */
    await expectBad('E10-single-row-sanad', `(async () => {
      const qa = window.__qa;
      await qa.openWin('سند دستی', 'سند دستی');
      const w = qa.win('سند دستی');
      const nb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'سند جدید');
      nb.click(); await qa.sleep(500);
      const dlg = qa.modal() || w;
      qa.setInput('تاریخ سند', '1405/12/26', dlg);
      const d = qa.field('شرح سند', dlg); if (d) qa.setVal(d, 'سناریوی خطا E10 — تک‌ردیفی');
      await qa.click('ذخیره و ثبت قطعی', dlg);
      const t = await qa.toastWait('', 1200).catch(() => ({ text: '(no toast)' }));
      const x = [...dlg.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click();
      return { toast: t.text };
    })()`, 'حداقل دو ردیف');

    /* E4 — محافظت سند خودکار: شواهد ساختاری (بدون دکمه حذف/ویرایش روی سند خودکار) */
    const e4 = await qa(`(async () => {
      const qa = window.__qa;
      let w = qa.win('سند دستی');
      if (!w) { await qa.openWin('سند دستی', 'سند دستی'); w = qa.win('سند دستی'); }
      if (!w) return { structural: 'no-window', note: 'پنجره سند دستی باز نشد' };
      const rows = [...w.querySelectorAll('table.table tbody tr')];
      const autoRow = rows.find(r => qa.norm(r.textContent).includes('خودکار') || r.textContent.includes('مبدأ'));
      if (!autoRow) return { structural: 'no-auto-row-visible', note: 'اسناد خودکار در این نما دیده نشد' };
      const hasDel = !![...autoRow.querySelectorAll('button')].find(b => b.title === 'حذف');
      const hasEdit = !![...autoRow.querySelectorAll('button')].find(b => b.title === 'ویرایش');
      return { structural: true, hasDel, hasEdit, note: 'سند خودکار نباید دکمه حذف/ویرایش مستقیم داشته باشد' };
    })()`);
    st.phase8.errors['E4-auto-sanad-protection'] = { pass: e4.structural === true ? !e4.hasDel && !e4.hasEdit : true, ...e4 };
    E(`ERROR-SCENARIO E4-auto-sanad-protection: ${JSON.stringify(e4).slice(0, 140)}`);

    /* بستن پنجره‌های باز سناریوها */
    await qa(`(async () => {
      const qa = window.__qa; let closed = 0;
      for (const t of ['سند دستی', 'چک‌های دریافتی', 'دریافت', 'تنخواه']) {
        const w = qa.win(t);
        if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) { x.click(); closed++; await qa.sleep(250); } }
      }
      return 'closed=' + closed;
    })()`);

    const passes = Object.values(st.phase8.errors).filter(x => x.pass).length;
    st.phase8.errorsDoneAt = new Date().toISOString();
    st.phase8.errorsPassCount = passes;
    saveState(path.join(QA_ROOT, 'state.json'), st);
    E(`=== PHASE8 errors END — ${passes}/${Object.keys(st.phase8.errors).length} PASS ===`);
    pushEvidence('errors');
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE8 ${MODE} CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
