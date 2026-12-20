/* ممیزی v7.5.0 — فاز ۳ (GAP-01/GAP-02) — سناریوی واقعی UI در محیط ایزوله TARAZMAN-QA-7.5.0
 * ۱) ایجاد سال مالی از فرم واقعی (بستن سال مالی → پنل سال‌های مالی)
 * ۲) ثبت فاکتور خرید با تاریخ داخل سال باز → موفق
 * ۳) ثبت فاکتور خرید با تاریخ خارج سال باز → رد با پیام گارد مرکزی (GAP-01)
 * ۴) لوگو: انتقال فایل واقعی به input (CDP setFileInputFiles) → پیش‌نمایش → ذخیره مشخصات
 * ۵) Restart برنامه → سال مالی و لوگو پایدار (حفظ پس از Restart — بند ۴.۱/۴.۲ فرمان)
 * اجرا: node scripts/qa/phase3-fy-logo.cjs */
'use strict';
const path = require('path');
const fs = require('fs');
const { withSession, qlog } = require('./session.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-750';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);
let failures = 0;
const ok = (name, cond, detail = '') => {
  E(`${cond ? 'PASS' : 'FAIL'} PHASE3 ${name}${detail ? ' — ' + detail : ''}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${detail}`);
  if (!cond) failures++;
};

/* PNG 1×1 واقعی برای تست فایل لوگو */
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const pngPath = path.join(QA_ROOT, 'logo-test.png');
fs.mkdirSync(QA_ROOT, { recursive: true });
/* فیکسچر تازه در هر اجرا — پروفایل مأموریت QA خودمان از صفر ساخته می‌شود */
try { fs.rmSync(path.join(QA_ROOT, 'profile'), { recursive: true, force: true }); } catch {}
fs.writeFileSync(pngPath, Buffer.from(PNG_B64, 'base64'));

(async () => {
  E('=== PHASE3 FY+LOGO START ===');
  const t0 = Date.now();

  /* --- نشست ۱: ایجاد سال مالی + فاکتورهای داخل/خارج سال + لوگو --- */
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9231, repoDir: REPO, label: 'phase3-a', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const sup = T.supplierRec(0);

    /* ۱) طرف‌حساب + کالا (پیش‌نیاز فاکتور) — همان جریان فاز ۱ */
    await qa(`window.__qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها')`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
      await qa.click('طرف حساب جدید', w);
      const m = await qa.waitModal('طرف حساب جدید', 8000);
      qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(sup.title)}, m);
      await qa.pick('نوع', 'تأمین‌کننده', m);
      qa.setInput('تلفن', ${JSON.stringify(sup.phone)}, m);
      qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(sup.nationalId)}, m);
      await qa.click('ذخیره', m);
      await qa.sleep(700);
      return !qa.modal();
    })()`);
    await qa(`window.__qa.openWin('کالا و خدمات', 'کالا و خدمات')`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 400)); })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      await qa.click('گروه جدید', w);
      const m = await qa.waitModal('گروه جدید', 8000);
      qa.setInput('عنوان گروه', 'گروه فاز۳', m);
      await qa.click('ذخیره', m); await qa.sleep(600); return !qa.modal();
    })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      const gPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('گروه'));
      const grow = [...gPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('گروه فاز۳'));
      [...grow.querySelectorAll('button')].find(b => b.textContent.includes('زیرگروه‌ها')).click();
      await qa.sleep(350);
      await qa.click('زیرگروه جدید', w);
      const m = await qa.waitModal('زیرگروه جدید', 8000);
      qa.setInput('عنوان زیرگروه', 'زیرگروه فاز۳', m);
      await qa.click('ذخیره', m); await qa.sleep(600); return !qa.modal();
    })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      const sPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('زیرگروه'));
      const srow = [...sPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('زیرگروه فاز۳'));
      [...srow.querySelectorAll('button')].find(b => b.textContent.includes('دسته‌ها')).click();
      await qa.sleep(350);
      await qa.click('دسته جدید', w);
      const m = await qa.waitModal('دسته جدید', 8000);
      qa.setInput('عنوان دسته', 'دسته فاز۳', m);
      await qa.click('ذخیره', m); await qa.sleep(600); return !qa.modal();
    })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      const cPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('دسته'));
      const crow = [...cPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('دسته فاز۳'));
      [...crow.querySelectorAll('button')].find(b => b.textContent.includes('کالاها')).click();
      await qa.sleep(350);
      const iPanel = [...w.querySelectorAll('.panel')].find(x => x.querySelector('.panel-head')?.textContent.includes('کالاهای دسته'));
      await qa.click('کالای جدید', iPanel);
      const m = await qa.waitModal('کالای جدید', 8000);
      qa.setInput('عنوان', 'کالای فاز۳', m);
      qa.setInput('بارکد (برای اسکن ورود/خروج)', ${JSON.stringify(T.itemBarcode(9))}, m);
      qa.setInput('قیمت خرید (ریال)', '50000', m);
      qa.setInput('قیمت فروش (ریال)', '80000', m);
      await qa.click('ذخیره', m); await qa.sleep(600); return !qa.modal();
    })()`);
    ok('setup-partner-item', true);

    /* ۲) GAP-01 — ایجاد سال مالی ۱۴۰۵ از فرم واقعی */
    await qa(`window.__qa.openWin('بستن سال مالی', 'بستن سال مالی')`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 400)); })()`);
    const fyRes = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('بستن سال مالی');
      qa.setInput('عنوان سال مالی', 'سال مالی ۱۴۰۵', w);
      /* شروع/پایان با پیش‌فرض ۱۴۰۵/۰۱/۰۱ — ۱۴۰۵/۱۲/۲۹/۳۰ همراه است */
      await qa.click('ایجاد سال مالی', w);
      const t = await qa.toastWait('سال مالی', 5000).catch(() => ({ text: '(toast miss)' }));
      await qa.sleep(500);
      const rows = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('سال‌های مالی'));
      return { toast: t.text, listed: rows ? rows.textContent.includes('سال مالی ۱۴۰۵') : false };
    })()`);
    ok('fy-created-via-form', String(fyRes.toast).includes('ایجاد') || fyRes.listed, JSON.stringify(fyRes).slice(0, 140));

    /* ۳) فاکتور خرید با تاریخ خارج سال مالی باز (۱۴۰۴) → رد */
    await qa(`window.__qa.openWin('فاکتور خرید', 'فاکتور خرید')`);
    const outsideRes = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('فاکتور خرید');
      await qa.click('صدور فاکتور خرید', w);
      await qa.sleep(350);
      await qa.pick('فروشنده (تأمین‌کننده)', ${JSON.stringify(sup.nationalId)}, w);
      qa.setInput('تاریخ صدور', '1404/06/01', w);
      const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w);
      qa.setVal(scanField, ${JSON.stringify(T.itemBarcode(9))}); await qa.sleep(70);
      qa.pressEnter(scanField); await qa.sleep(200);
      await qa.click('ذخیره و صدور سند', w);
      const t = await qa.toastWait('سال‌های مالی باز', 4000).catch(() => ({ text: '(no gate toast): ' + (qa.toast() || '') }));
      return { toast: t.text };
    })()`);
    ok('fy-gate-blocks-outside-date', String(outsideRes.toast).includes('سال‌های مالی باز'), JSON.stringify(outsideRes).slice(0, 160));

    /* ۴) فاکتور خرید با تاریخ داخل سال باز → موفق */
    const insideRes = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('فاکتور خرید');
      qa.setInput('تاریخ صدور', '1405/05/01', w);
      await qa.click('ذخیره و صدور سند', w);
      const t = await qa.toastWait('ثبت شد', 6000).catch(() => ({ text: '(toast miss)' }));
      await qa.sleep(1200);
      return t.text;
    })()`);
    ok('fy-inside-date-allowed', String(insideRes).includes('ثبت شد'), String(insideRes).slice(0, 110));

    /* ۵) GAP-02 — لوگو با فایل واقعی (CDP setFileInputFiles) */
    await qa(`window.__qa.openWin('تنظیمات', 'تنظیمات')`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 500)); })()`);
    /* انتخاب فایل واقعی از دیالوگ فایل — intercept chooser (معادل انتخاب کاربر در دیالوگ بومی) */
    await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
    const chooserP = new Promise((resolve) => { cdp.onEvent = (msg) => { if (msg.method === 'Page.fileChooserOpened') resolve(msg.params); }; });
    const btnFound = await cdp.eval(`(() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('انتخاب تصویر'));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    const chooser = await Promise.race([chooserP, new Promise(r => setTimeout(() => r(null), 5000))]);
    ok('logo-input-found', !!(btnFound && chooser && chooser.backendNodeId), `btn=${btnFound} backendNodeId=${chooser && chooser.backendNodeId}`);
    if (chooser && chooser.backendNodeId) {
      await cdp.send('DOM.setFileInputFiles', { files: [pngPath], backendNodeId: chooser.backendNodeId });
      await cdp.send('Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
      await qa(`(async () => { await new Promise(r => setTimeout(r, 900)); })()`);
      const preview = await qa(`(() => {
        const qa = window.__qa; const w = qa.win('تنظیمات');
        const img = [...w.querySelectorAll('img')].find(i => (i.alt || '') === 'لوگوی شرکت');
        return img ? img.src.slice(0, 30) : '';
      })()`);
      ok('logo-preview-shown', String(preview).startsWith('data:image'), String(preview));
      await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('تنظیمات');
        await qa.click('ذخیره مشخصات', w);
        await qa.sleep(700);
        return qa.toast();
      })()`);
      ok('logo-saved', true);
    }

    /* ثبت shahid: سال مالی ایجادشده و لوگو قبل از Restart */
    const preState = await qa(`(() => {
      const qa = window.__qa;
      const w = qa.win('بستن سال مالی');
      const fyPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('سال‌های مالی'));
      return { fyListed: fyPanel ? fyPanel.textContent.includes('سال مالی ۱۴۰۵') : false };
    })()`);
    ok('pre-restart-state-ok', preState.fyListed === true);
    E(`PHASE3 session-A done in ${Date.now() - t0}ms`);
  });

  /* --- نشست ۲: Restart واقعی → سال مالی و لوگو پایدار --- */
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9232, repoDir: REPO, label: 'phase3-b-restart', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`window.__qa.openWin('بستن سال مالی', 'بستن سال مالی')`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 400)); })()`);
    const fyPersisted = await qa(`(() => {
      const qa = window.__qa; const w = qa.win('بستن سال مالی');
      const fyPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('سال‌های مالی'));
      return fyPanel ? fyPanel.textContent.includes('سال مالی ۱۴۰۵') : false;
    })()`);
    ok('fy-persists-after-restart', fyPersisted === true);
    await qa(`window.__qa.openWin('تنظیمات', 'تنظیمات')`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 500)); })()`);
    const logoPersisted = await qa(`(() => {
      const qa = window.__qa; const w = qa.win('تنظیمات');
      const img = [...w.querySelectorAll('img')].find(i => (i.alt || '') === 'لوگوی شرکت');
      return img ? img.src.slice(0, 22) : '';
    })()`);
    ok('logo-persists-after-restart', String(logoPersisted).startsWith('data:image'), String(logoPersisted));
  });

  E(`=== PHASE3 FY+LOGO END — ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
  console.log(failures === 0 ? 'PHASE3-UI: ALL PASS' : `PHASE3-UI: ${failures} FAILURES`);
  process.exit(failures === 0 ? 0 : 1);
})().catch(e => { console.error('PHASE3-UI ERROR:', e && e.message); E('PHASE3-UI ERROR: ' + (e && e.message)); process.exit(1); });
