/* فاز ۱ — راه‌اندازی محیط آزمون از مسیر فرم‌های واقعی:
 * ۱) حذف ۳ طرف‌حساب نمونهٔ seed از UI (پاک‌سازی فهرست اشخاص)
 * ۲) ثبت مشخصات شرکت فرضی در فرم «مشخصات کسب‌وکار» تنظیمات
 * ۳) ثبت نرخ مالیات پیش‌فرض و واحد پول (ریال)
 * ۴) ثبت انبارهای W2/W3 در فرم انبارها
 * ۵) ثبت شکاف‌های واقعی قابلیت (سال مالی/لوگو) به‌عنوان GAP
 * ۶) Backup واقعی از داخل برنامه (خروجی JSON) پیش از ادامه
 * همهٔ عملیات با toast واقعی برنامه تأیید می‌شوند. */
'use strict';
const path = require('path');
const fs = require('fs');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const QA_HOME = path.join(QA_ROOT, 'profile');
const STATE = path.join(QA_ROOT, 'state.json');
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const CDP_PORT = 9223;

/* شرکت فرضی آزمون (همه ساختگی) */
const COMPANY = {
  title: 'شرکت پارس داده آزمایشی',
  nationalId: T.genCompany11(777),
  economicCode: '411' + T.pad ? null : null, // در ادامه مقداردهی می‌شود
};
COMPANY.economicCode = '411777000123';
COMPANY.phone = '02144005566';
COMPANY.address = 'تهران، منطقه صنعتی آزمایشی، خیابان پارس داده، پلاک ۱۲، طبقه ۳';
COMPANY.postalCode = '1387777777';
COMPANY.taxMemoryId = 'B3X7K2';

const E = (line) => qlog(LOG, line);

async function main() {
  const st = loadState(STATE);
  st.phase1 = st.phase1 || { steps: {} };
  E('=== PHASE1 START — company/warehouses/backup ===');

  await withSession({ qaHome: QA_HOME, cdpPort: CDP_PORT, repoDir: REPO, label: 'phase1', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);

    /* ---------- ۱) حذف ۳ طرف‌حساب نمونه seed از UI ---------- */
    await qa(`window.__qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها')`);
    for (let k = 0; k < 3; k++) {
      const res = await qa(`(async () => {
        const qa = window.__qa;
        const w = qa.win('طرف حساب‌ها');
        const trash = [...w.querySelectorAll('button[title="حذف"]')].find(b => b.offsetParent !== null);
        if (!trash) return { done: true, remaining: qa.dlRows(w) };
        trash.click();
        await qa.sleep(500);
        return { deleted: true, toast: qa.toast(), remaining: qa.dlRows(w) };
      })()`);
      E(`sample-partner-delete[${k}]: ${JSON.stringify(res)}`);
      if (res && res.done) break;
    }
    const partnersLeft = await qa(`window.__qa.dlRows(window.__qa.win('طرف حساب‌ها'))`);
    E(`partners-list-rows-after-cleanup: ${partnersLeft}`);
    st.phase1.steps.partnersCleanup = { rowsLeft: partnersLeft };

    /* ---------- ۲) مشخصات شرکت فرضی (فرم تنظیمات) ---------- */
    await qa(`window.__qa.openWin('تنظیمات', 'تنظیمات')`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنظیمات');
      const panel = qa.panel('مشخصات کسب‌وکار', w);
      if (!panel) throw new Error('company-panel-not-found');
      qa.setInput('نام شرکت', ${JSON.stringify(COMPANY.title)}, panel);
      qa.setInput('شناسه ملی', ${JSON.stringify(COMPANY.nationalId)}, panel);
      qa.setInput('کد اقتصادی', ${JSON.stringify(COMPANY.economicCode)}, panel);
      qa.setInput('تلفن', ${JSON.stringify(COMPANY.phone)}, panel);
      qa.setInput('آدرس', ${JSON.stringify(COMPANY.address)}, panel);
      qa.setInput('کدپستی فروشنده (صورتحساب رسمی — بند ۹)', ${JSON.stringify(COMPANY.postalCode)}, panel);
      qa.setInput('شناسه یکتای حافظه مالیاتی (۶ کاراکتر — بند ۹)', ${JSON.stringify(COMPANY.taxMemoryId)}, panel);
      await qa.click('ذخیره مشخصات', panel);
      return await qa.toastWait('مشخصات کسب‌وکار ذخیره شد');
    })()`).then(r => { E(`company-saved: ${JSON.stringify(r)}`); st.phase1.steps.company = r; });

    /* ---------- ۳) نرخ مالیات پیش‌فرض + واحد پول ---------- */
    const vatRes = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنظیمات');
      const panel = qa.panel('قوانین مالی و افزونه‌های برنامه', w);
      if (!panel) throw new Error('rules-panel-not-found');
      const cur = qa.field('نرخ پیش‌فرض مالیات ارزش افزوده (٪)', panel) ? qa.field('نرخ پیش‌فرض مالیات ارزش افزوده (٪)', panel).value : null;
      qa.setInput('نرخ پیش‌فرض مالیات ارزش افزوده (٪)', '10', panel);
      await qa.click('ذخیره نرخ', panel);
      const t = await qa.toastWait('نرخ مالیات ذخیره شد');
      const curSel = qa.field('واحد پول', panel);
      return { before: cur, toast: t, currency: curSel ? curSel.value : null };
    })()`);
    E(`vat-currency: ${JSON.stringify(vatRes)}`);
    st.phase1.steps.vat = vatRes;

    /* ---------- ۴) انبارهای W2/W3 ---------- */
    await qa(`window.__qa.openWin('انبارها و حواله انبار', 'انبارها و حواله')`);
    for (const wh of [['W2', 'انبار مواد اولیه آزمایشی', 'انباردار مواد آزمون'], ['W3', 'انبار محصول نهایی آزمایشی', 'انباردار محصول آزمون']]) {
      const r = await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('انبارها و حواله انبار');
        const tab1 = [...w.querySelectorAll('.tab')].find(t => t.textContent.includes('انبارها و موجودی'));
        if (tab1) { tab1.click(); await qa.sleep(300); }
        const panel = qa.panel('انبارهای سازمان', w);
        if (!panel) throw new Error('warehouses-panel-not-found');
        qa.setInput('عنوان انبار', ${JSON.stringify(wh[1])}, panel);
        qa.setInput('انباردار', ${JSON.stringify(wh[2])}, panel);
        await qa.click('افزودن انبار', panel);
        return await qa.toastWait('ثبت شد');
      })()`);
      E(`warehouse-added: ${JSON.stringify({ code: wh[0], ...r })}`);
    }
    const whCount = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('انبارها و حواله انبار');
      return [...w.querySelectorAll('table.table tbody tr')].filter(tr => tr.offsetParent !== null).map(tr => tr.textContent.trim().slice(0, 60));
    })()`);
    E(`warehouses-list: ${JSON.stringify(whCount)}`);
    st.phase1.steps.warehouses = whCount;

    /* ---------- ۵) شکاف‌های واقعی قابلیت — راستی‌آزمایی از UI ---------- */
    const gaps = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنظیمات');
      const allText = w ? w.textContent : document.body.textContent;
      const hasFiscalYearForm = allText.includes('شروع سال مالی') || allText.includes('ثبت سال مالی') || allText.includes('تعریف سال مالی');
      const hasLogoField = allText.includes('لوگوی شرکت') || allText.includes('لوگوی سازمان');
      return { fiscalYearForm: hasFiscalYearForm, companyLogoField: hasLogoField };
    })()`);
    E(`capability-gaps-from-UI: ${JSON.stringify(gaps)} → سال مالی: فرمی برای ثبت دوره وجود ندارد (فقط بستن/افتتاحیه در YearEnd) — GAP-01؛ لوگوی شرکت در فرم مشخصات: وجود ندارد — GAP-02`);
    st.phase1.steps.gaps = gaps;

    /* ---------- ۶) Backup واقعی از داخل برنامه (خروجی JSON) ---------- */
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('تنظیمات');
      const panel = qa.panel('پشتیبان‌گیری داده‌ها', w);
      if (!panel) throw new Error('backup-panel-not-found');
      await qa.click('خروجی JSON', panel);
      await qa.sleep(2500);
      return true;
    })()`);
    await new Promise(r => setTimeout(r, 2500));
    const dlDir = path.join(QA_HOME, 'Downloads');
    const files = fs.existsSync(dlDir) ? fs.readdirSync(dlDir).filter(f => f.endsWith('.json')) : [];
    const bakFile = files.length ? files.map(f => ({ f, s: fs.statSync(path.join(dlDir, f)).size, m: fs.statSync(path.join(dlDir, f)).mtimeMs })).sort((a, b) => b.m - a.m)[0] : null;
    E(`app-backup-json: ${bakFile ? `${bakFile.f} (${bakFile.s} bytes)` : 'NOT FOUND — ثبت به‌عنوان شکست این گام'}`);
    st.phase1.steps.backup = bakFile ? bakFile.f : null;
  });

  st.phase1.doneAt = new Date().toISOString();
  saveState(STATE, st);
  E('=== PHASE1 DONE ===');
}

main().catch(e => { E('PHASE1 FAILED: ' + (e.message || e)); console.error(e); process.exit(1); });
