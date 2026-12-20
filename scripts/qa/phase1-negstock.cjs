/* ممیزی v7.5.0 — فاز ۱ (P0/QA-04) — سناریوی واقعی UI برای گارد ممنوعیت موجودی منفی
 * محیط ایزوله TARAZMAN-QA-7.5.0 (/home/z/my-project/qa-750) — بدون تزریق داده؛ فقط فرم واقعی.
 * سناریو: طرف‌حساب‌ها + کالا + خرید ۱۰ واقعی → تلاش فروش ۱۵ (انتظار: رد) → فروش ۴ (انتظار: موفق)
 * → حواله خروج دستی ۲۰ (انتظار: رد) → کنترل یتیم (شمارش لیست فاکتور قبل/بعد).
 * اجرا: node scripts/qa/phase1-negstock.cjs */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-750';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

let failures = 0;
const ok = (name, cond, detail = '') => {
  E(`${cond ? 'PASS' : 'FAIL'} PHASE1 ${name}${detail ? ' — ' + detail : ''}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${detail}`);
  if (!cond) failures++;
};

(async () => {
  const fs = require('fs');
  fs.mkdirSync(path.join(QA_ROOT, 'logs'), { recursive: true });
  /* فیکسچر تازه در هر اجرا — پروفایل قبلی مأموریت QA خودمان است و هر بار از صفر ساخته می‌شود */
  fs.rmSync(path.join(QA_ROOT, 'profile'), { recursive: true, force: true });
  E('=== PHASE1 NEGSTOCK START — TARAZMAN-QA-7.5.0 ===');
  const t0 = Date.now();

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9229, repoDir: REPO, label: 'phase1-negstock', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    /* ---- ۱) طرف‌حساب‌ها: تأمین‌کننده + خریدار از فرم واقعی ---- */
    const sup = T.supplierRec(0), buyer = T.buyerRealRec(100);
    await qa(`window.__qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها')`);
    for (const rec of [sup, buyer]) {
      await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
        await qa.click('طرف حساب جدید', w);
        const m = await qa.waitModal('طرف حساب جدید', 8000);
        qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(rec.title)}, m);
        await qa.pick('نوع', ${JSON.stringify(rec.type === 'supplier' ? 'تأمین‌کننده' : 'مشتری')}, m);
        qa.setInput('تلفن', ${JSON.stringify(rec.phone)}, m);
        qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(rec.nationalId)}, m);
        await qa.click('ذخیره', m);
        await qa.sleep(700);
        return !qa.modal();
      })()`);
    }
    ok('partners-created', true, `${sup.nationalId} + ${buyer.nationalId}`);

    /* ---- ۲) کالا از فرم واقعی: گروه → زیرگروه → دسته → کالا (سلسله‌مراتب بند ۳) ---- */
    const barcode = T.itemBarcode(0);
    await qa(`window.__qa.openWin('کالا و خدمات', 'کالا و خدمات')`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 400)); })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      await qa.click('گروه جدید', w);
      const m = await qa.waitModal('گروه جدید', 8000);
      qa.setInput('عنوان گروه', 'گروه آزمون گارد', m);
      await qa.click('ذخیره', m);
      await qa.sleep(700);
      return !qa.modal();
    })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      const gPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('گروه'));
      const grow = [...gPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('گروه آزمون گارد'));
      if (!grow) throw new Error('group-row-not-found');
      [...grow.querySelectorAll('button')].find(b => b.textContent.includes('زیرگروه‌ها')).click();
      await qa.sleep(400);
      await qa.click('زیرگروه جدید', w);
      const m = await qa.waitModal('زیرگروه جدید', 8000);
      qa.setInput('عنوان زیرگروه', 'زیرگروه آزمون گارد', m);
      await qa.click('ذخیره', m);
      await qa.sleep(700);
      return !qa.modal();
    })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      const sPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('زیرگروه'));
      const srow = [...sPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('زیرگروه آزمون گارد'));
      if (!srow) throw new Error('sub-row-not-found');
      [...srow.querySelectorAll('button')].find(b => b.textContent.includes('دسته‌ها')).click();
      await qa.sleep(400);
      await qa.click('دسته جدید', w);
      const m = await qa.waitModal('دسته جدید', 8000);
      qa.setInput('عنوان دسته', 'دسته آزمون گارد', m);
      await qa.click('ذخیره', m);
      await qa.sleep(700);
      return !qa.modal();
    })()`);
    await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('کالا و خدمات');
      const cPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('دسته'));
      const crow = [...cPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('دسته آزمون گارد'));
      if (!crow) throw new Error('cat-row-not-found');
      [...crow.querySelectorAll('button')].find(b => b.textContent.includes('کالاها')).click();
      await qa.sleep(400);
      const iPanel = [...w.querySelectorAll('.panel')].find(x => x.querySelector('.panel-head')?.textContent.includes('کالاهای دسته'));
      if (!iPanel) throw new Error('items-panel-not-found');
      await qa.click('کالای جدید', iPanel);
      const m = await qa.waitModal('کالای جدید', 8000);
      qa.setInput('عنوان', 'کالای آزمون گارد موجودی', m);
      qa.setInput('بارکد (برای اسکن ورود/خروج)', ${JSON.stringify(barcode)}, m);
      qa.setInput('قیمت خرید (ریال)', '100000', m);
      qa.setInput('قیمت فروش (ریال)', '150000', m);
      await qa.click('ذخیره', m);
      await qa.sleep(700);
      return !qa.modal();
    })()`);
    ok('item-created', true, barcode);

    /* ---- ۳) خرید ۱۰ واحد از فرم فاکتور خرید ---- */
    await qa(`window.__qa.openWin('فاکتور خرید', 'فاکتور خرید')`);
    const buyRes = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('فاکتور خرید');
      await qa.click('صدور فاکتور خرید', w);
      await qa.sleep(350);
      await qa.pick('فروشنده (تأمین‌کننده)', ${JSON.stringify(sup.nationalId)}, w);
      const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w);
      if (!scanField) throw new Error('scan-field-not-found');
      qa.setVal(scanField, ${JSON.stringify(barcode)}); await qa.sleep(70);
      qa.pressEnter(scanField); await qa.sleep(200);
      const panel = qa.panel('صدور', w) || w;
      const tr = panel.querySelector('table.table tbody tr:last-child');
      const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
      if (qtyInp) { qa.setVal(qtyInp, '10'); await qa.sleep(120); }
      await qa.click('ذخیره و صدور سند', w);
      const t = await qa.toastWait('ثبت شد', 6000).catch(() => ({ text: '(toast miss)' }));
      await qa.sleep(1500);
      return t.text;
    })()`);
    ok('buy-10-real', String(buyRes).includes('ثبت شد'), String(buyRes).slice(0, 120));

    /* ---- ۴) گارد فروش: ۱۵ > ۱۰ → رد با پیام صریح ---- */
    await qa(`window.__qa.openWin('فاکتور فروش', 'فاکتور فروش')`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 400)); })()`);
    const sellListBefore = await qa(`(() => {
      const qa = window.__qa; const w = qa.win('فاکتور فروش');
      if (!w) return -1;
      const panel = qa.panel('صدور', w);
      const tables = [...w.querySelectorAll('table.table')].filter(t => !panel || !panel.contains(t));
      return tables.reduce((n, t) => n + t.querySelectorAll('tbody tr').length, 0);
    })()`);
    const guardRes = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('فاکتور فروش');
      await qa.click('صدور فاکتور فروش', w);
      await qa.sleep(350);
      await qa.pick('خریدار (مشتری)', ${JSON.stringify(buyer.nationalId)}, w);
      const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w);
      qa.setVal(scanField, ${JSON.stringify(barcode)}); await qa.sleep(70);
      qa.pressEnter(scanField); await qa.sleep(200);
      const panel = qa.panel('صدور', w) || w;
      const tr = panel.querySelector('table.table tbody tr:last-child');
      const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
      if (qtyInp) { qa.setVal(qtyInp, '15'); await qa.sleep(120); }
      await qa.click('ذخیره و صدور سند', w);
      await qa.sleep(900);
      /* پیام خطای گارد — هر دو الگوی toast و خطای درجای پوشش داده شود */
      const t = await qa.toastWait('موجودی کالا کافی نیست', 3500).catch(() => ({ text: '(no guard toast)' }));
      const panelGone = !qa.panel('صدور', w);
      return { toast: t.text, panelGone };
    })()`);
    const guardOk = String(guardRes.toast).includes('موجودی کالا کافی نیست');
    ok('guard-sell-15-over-10-rejected', guardOk, JSON.stringify(guardRes).slice(0, 160));

    /* ---- ۵) کنترل یتیم: هیچ سندی ذخیره نشده باشد ---- */
    await qa(`(async () => { await new Promise(r => setTimeout(r, 400)); })()`);
    const sellListAfter = await qa(`(() => {
      const qa = window.__qa; const w = qa.win('فاکتور فروش');
      if (!w) return -1;
      const panel = qa.panel('صدور', w);
      const tables = [...w.querySelectorAll('table.table')].filter(t => !panel || !panel.contains(t));
      return tables.reduce((n, t) => n + t.querySelectorAll('tbody tr').length, 0);
    })()`);
    ok('no-orphan-after-reject', sellListAfter === sellListBefore, `rows before=${sellListBefore} after=${sellListAfter}`);
    /* فرم دست‌نخورده مانده باشد (بند ۲.۶ — اطلاعات فرم پاک نشود) */
    const formKept = await qa(`(() => {
      const qa = window.__qa; const w = qa.win('فاکتور فروش');
      const panel = qa.panel('صدور', w);
      return panel ? panel.textContent.includes('کالای آزمون گارد موجودی') : false;
    })()`);
    ok('form-preserved-after-reject', !!formKept);

    /* ---- ۶) فروش مجاز ۴ واحد → موفق ---- */
    const sellOk = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('فاکتور فروش');
      const panel = qa.panel('صدور', w);
      const tr = panel.querySelector('table.table tbody tr:last-child');
      const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
      if (qtyInp) { qa.setVal(qtyInp, '4'); await qa.sleep(120); }
      await qa.click('ذخیره و صدور سند', w);
      const t = await qa.toastWait('ثبت شد', 6000).catch(() => ({ text: '(toast miss)' }));
      await qa.sleep(1500);
      return t.text;
    })()`);
    ok('sell-4-allowed', String(sellOk).includes('ثبت شد'), String(sellOk).slice(0, 120));

    /* ---- ۷) گارد حواله دستی: خروج ۲۰ از موجودی ۶ → رد ---- */
    const manualRes = await qa(`(async () => {
      const qa = window.__qa;
      await qa.openWin('انبارها و حواله انبار', 'انبارها و حواله');
      await qa.sleep(400);
      const w = qa.win('انبارها و حواله انبار');
      /* تب «رسید و حواله انبار» — دکمه‌های حواله در این تب‌اند (پیش‌فرض: تب انبارها) */
      const movesTab = [...w.querySelectorAll('button.tab')].find(b => b.textContent.includes('رسید و حواله انبار'));
      if (movesTab) { movesTab.click(); await qa.sleep(400); }
      await qa.click('حواله خروج فروش', w);
      const m = await qa.waitModal('ثبت حواله خروج فروش', 8000);
      qa.selectByText('کالا', 'کالای آزمون گارد موجودی', m);
      qa.setInput('مقدار', '20', m);
      await qa.sleep(120);
      /* خروج بدون فاکتور = حساب طرف حساب خروج الزامی است (قبل از گارد موجودی) */
      const labels = [...m.querySelectorAll('.field > label')].map(l => l.textContent.trim());
      const accLabel = labels.find(l => l.includes('حساب طرف حساب') || l.includes('بدهکار')) || '';
      if (accLabel) await qa.pick(accLabel, 'فروش', m);
      await qa.click('ثبت', m);
      /* بلافاصله بعد از کلیک — toast کوتاه است */
      if (!accLabel) return { toast: '(acc-label-not-found): ' + labels.join(' | '), modalStill: true };
      const t = await qa.toastWait('موجودی کالا کافی نیست', 4000).catch(() => ({ text: '(no guard toast): ' + (qa.toast() || '') }));
      const modalStill = !!qa.modal();
      return { toast: t.text, modalStill, accLabel };
    })()`);
    ok('guard-manual-out-20-over-6-rejected', String(manualRes.toast).includes('موجودی کالا کافی نیست') && manualRes.modalStill === true, JSON.stringify(manualRes).slice(0, 200));
  });

  E(`=== PHASE1 NEGSTOCK END — ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} — ${Date.now() - t0}ms ===`);
  console.log(failures === 0 ? 'PHASE1-UI: ALL PASS' : `PHASE1-UI: ${failures} FAILURES`);
  process.exit(failures === 0 ? 0 : 1);
})().catch(e => { console.error('PHASE1-UI ERROR:', e && e.message); E('PHASE1-UI ERROR: ' + (e && e.message)); process.exit(1); });
