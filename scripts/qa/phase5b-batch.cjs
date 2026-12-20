/* ممیزی v7.5.0 — فاز ۵-ب: دستهٔ عملیاتی روی دادهٔ بازیابی‌شده در نشست تازه (الگوی اثبات‌شده)
 * یافتهٔ BUG-750-03: در «همان نشستِ» بلافاصله پس از restore اتمیک، کلیک ذخیرهٔ فرم‌های
 * فاکتور بی‌صدا بدون toast/ثبت می‌ماند (پنل باز می‌ماند؛ داده سالم می‌ماند)؛ پس از
 * بازکردن نشست تازه همهٔ مسیرها سالم‌اند — کارِ پیرامونی؛ این اسکریپت دسته را در نشست
 * تازه روی پروفایل موجود (دادهٔ بازیابی‌شده + طرف‌حساب‌ها/کالای فاز ۵) اجرا می‌کند.
 * اجرا: node scripts/qa/phase5b-batch.cjs */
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
  E(`${cond ? 'PASS' : 'FAIL'} PHASE5B ${name}${detail ? ' — ' + detail : ''}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${detail}`);
  if (!cond) failures++;
};
const vaultPath = path.join(QA_ROOT, 'profile', '.config', 'tarazman-er', 'vault-store.txt');
const readCounts = () => {
  const v = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
  const d = v.state.data;
  return { partners: d.partners.length, sanads: d.sanads.length, wareMoves: d.wareMoves.length, checks: d.checks.length, invoices: d.invoices.length, counters: d.counters };
};
const flushWait = async () => {
  const before = fs.existsSync(vaultPath) ? fs.statSync(vaultPath).size : 0;
  for (let i = 0; i < 25; i++) {
    await new Promise(r => setTimeout(r, 1000));
    const now = fs.existsSync(vaultPath) ? fs.statSync(vaultPath).size : 0;
    if (now !== before) return true;
  }
  return false;
};

(async () => {
  E('=== PHASE5B BATCH ON RESTORED DB START (fresh session) ===');
  const before = readCounts();
  E('before: ' + JSON.stringify(before));
  console.log('before:', JSON.stringify(before));

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9244, repoDir: REPO, label: 'phase5b-batch', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const sup = T.supplierRec(600);
    const buyers = [0, 1, 2, 3].map(i => T.buyerRealRec(6000 + i));
    const P5_BARCODE = T.itemBarcode(50);

    let buyOk = 0, sellOk = 0;
    for (let i = 0; i < 3; i++) {
      const r = await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('فاکتور خرید');
        if (!w) { await qa.openWin('فاکتور خرید', 'فاکتور خرید'); }
        const w2 = qa.win('فاکتور خرید');
        await qa.sleep(400);
        await qa.click('صدور فاکتور خرید', w2);
        await qa.sleep(600);
        await qa.pick('فروشنده (تأمین‌کننده)', ${JSON.stringify(sup.nationalId)}, w2);
        const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w2);
        qa.setVal(scanField, ${JSON.stringify(P5_BARCODE)}); await qa.sleep(90);
        qa.pressEnter(scanField); await qa.sleep(300);
        const panel = qa.panel('صدور', w2) || w2;
        const tr = panel.querySelector('table.table tbody tr:last-child');
        const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
        if (qtyInp) { qa.setVal(qtyInp, '50'); await qa.sleep(140); }
        await qa.click('ذخیره و صدور سند', w2);
        const t = await qa.toastWait('ثبت شد', 8000).catch(() => ({ text: '(toast miss): ' + (qa.toast() || '') }));
        await qa.sleep(800);
        return t.text;
      })()`);
      if (String(r).includes('ثبت شد')) { buyOk++; E(`buy[${i}]: ` + String(r).slice(0, 110)); }
      else E('buy[' + i + '] REJECTED: ' + String(r).slice(0, 160));
    }
    ok('phase5b-3-buys', buyOk === 3, `buyOk=${buyOk}/3`);

    for (let i = 0; i < 4; i++) {
      const r = await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('فاکتور فروش');
        if (!w) { await qa.openWin('فاکتور فروش', 'فاکتور فروش'); }
        const w2 = qa.win('فاکتور فروش');
        await qa.sleep(400);
        await qa.click('صدور فاکتور فروش', w2);
        await qa.sleep(600);
        await qa.pick('خریدار (مشتری)', ${JSON.stringify(buyers[i].nationalId)}, w2);
        const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w2);
        qa.setVal(scanField, ${JSON.stringify(P5_BARCODE)}); await qa.sleep(90);
        qa.pressEnter(scanField); await qa.sleep(300);
        const panel = qa.panel('صدور', w2) || w2;
        const tr = panel.querySelector('table.table tbody tr:last-child');
        const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
        if (qtyInp) { qa.setVal(qtyInp, '15'); await qa.sleep(140); }
        await qa.click('ذخیره و صدور سند', w2);
        const t = await qa.toastWait('ثبت شد', 8000).catch(() => ({ text: '(toast miss): ' + (qa.toast() || '') }));
        await qa.sleep(800);
        return t.text;
      })()`);
      if (String(r).includes('ثبت شد')) { sellOk++; E(`sell[${i}]: ` + String(r).slice(0, 110)); }
      else E('sell[' + i + '] REJECTED: ' + String(r).slice(0, 160));
    }
    ok('phase5b-4-sells', sellOk === 4, `sellOk=${sellOk}/4`);

    /* گارد موجودی روی دادهٔ بزرگ: موجودی = ۱۵۰−۶۰=۹۰ → فروش ۲۰۰ رد */
    const guard = await qa(`(async () => {
      const qa = window.__qa; const w = qa.win('فاکتور فروش');
      await qa.click('صدور فاکتور فروش', w);
      await qa.sleep(600);
      await qa.pick('خریدار (مشتری)', ${JSON.stringify(buyers[0].nationalId)}, w);
      const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w);
      qa.setVal(scanField, ${JSON.stringify(P5_BARCODE)}); await qa.sleep(90);
      qa.pressEnter(scanField); await qa.sleep(300);
      const panel = qa.panel('صدور', w) || w;
      const tr = panel.querySelector('table.table tbody tr:last-child');
      const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
      if (qtyInp) { qa.setVal(qtyInp, '200'); await qa.sleep(140); }
      await qa.click('ذخیره و صدور سند', w);
      const t = await qa.toastWait('موجودی کالا کافی نیست', 5000).catch(() => ({ text: '(no guard toast): ' + (qa.toast() || '') }));
      return t.text;
    })()`);
    ok('phase5b-negstock-guard', String(guard).includes('موجودی کالا کافی نیست'), String(guard).slice(0, 130));
  });

  /* انتظار flush و آشتی‌دهی نهایی */
  await flushWait();
  const after = readCounts();
  E('after: ' + JSON.stringify(after));
  console.log('after:', JSON.stringify(after));
  ok('phase5b-invoices-+7', after.invoices === before.invoices + 7, `${before.invoices} → ${after.invoices}`);
  ok('phase5b-sanads-+7', after.sanads === before.sanads + 7, `${before.sanads} → ${after.sanads}`);
  ok('phase5b-moves-+7', after.wareMoves === before.wareMoves + 7, `${before.wareMoves} → ${after.wareMoves}`);

  try {
    const st = path.join(REPO, 'qa-state');
    fs.mkdirSync(st, { recursive: true });
    fs.copyFileSync(vaultPath, path.join(st, 'vault-store-phase5b.txt'));
    fs.writeFileSync(path.join(st, 'state-phase5b.json'), JSON.stringify({ phase: '5b', at: new Date().toISOString(), before, after, failures }, null, 2));
    fs.copyFileSync(LOG, path.join(st, 'qa-evidence-phase5b.log'));
    E('evidence witnesses (4-law) written');
  } catch (e) { E('evidence write failed: ' + e.message); }

  E(`=== PHASE5B END — ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
  console.log(failures === 0 ? 'PHASE5B: ALL PASS' : `PHASE5B: ${failures} FAILURES`);
  process.exit(failures === 0 ? 0 : 1);
})().catch(e => { console.error('PHASE5B ERROR:', e && e.message); E('PHASE5B ERROR: ' + (e && e.message)); process.exit(1); });
