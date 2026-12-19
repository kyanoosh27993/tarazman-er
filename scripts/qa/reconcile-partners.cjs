/* آشتی‌دهی طرف‌حساب‌ها — استخراج عناوین واقعی از UI (فقط خواندن) و مقایسه با مولد قطعی
 * خروجی: فهرست ایندکس‌های مفقود supplier/buyer →qa-run/missing-partners.json  */
'use strict';
const fs = require('fs');
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  E('=== RECONCILE-PARTNERS START — استخراج واقعی از UI ===');
  let rows = null;
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'reconcile', password: 'TarazmanQA1405' }, async (cdp) => {
    rows = await cdp.eval(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      await qa.sleep(600);
      const w2 = qa.win('طرف حساب‌ها');
      const ps = [...w2.querySelectorAll('select')].find(s => (s.title || '').includes('تعداد ردیف'));
      if (ps) qa.setSel(ps, '1000');
      await qa.sleep(1000);
      /* خواندن همه صفحات واقعی (بعدی → تا آخرین صفحه) */
      const out = [];
      const readPage = () => {
        for (const tr of w2.querySelectorAll('table.table tbody tr')) {
          const tds = [...tr.querySelectorAll('td')];
          if (tds.length < 7) continue;
          const badge = tds[3].querySelector('.badge');
          out.push({
            title: qa.norm(tds[2].textContent),
            type: badge ? qa.norm(badge.textContent) : qa.norm(tds[3].textContent),
            nid: qa.norm(tds[5].textContent),
          });
        }
      };
      let pages = 0;
      while (pages < 40) {
        readPage();
        pages++;
        const next = [...w2.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'بعدی' && !b.disabled);
        if (!next) break;
        next.click();
        await qa.sleep(900);
      }
      return out;
    })()`);
  });

  if (!rows) { E('RECONCILE CRASHED: no rows extracted'); process.exit(1); }
  E(`RECONCILE: extracted ${rows.length} rows from real UI`);

  /* مقایسه با مولد قطعی */
  const haveS = new Set(), haveB = new Set();
  /* نگاشت سریع عنوان→ایندکس (به‌جای حلقه تو در تو سنگین) */
  const supByTitle = new Map(); for (let i = 0; i < 509; i++) supByTitle.set(T.supplierRec(i).title, i);
  const buyByTitle = new Map(); for (let i = 0; i < 100; i++) buyByTitle.set(T.buyerLegalRec(i).title, i);
  for (let i = 100; i < 5000; i++) buyByTitle.set(T.buyerRealRec(i).title, i);
  for (const r of rows) {
    const si = supByTitle.get(r.title); if (si !== undefined) haveS.add(si);
    const bi = buyByTitle.get(r.title); if (bi !== undefined) haveB.add(bi);
  }
  const missingS = [], missingB = [];
  for (let i = 0; i < 509; i++) if (!haveS.has(i)) missingS.push(i);
  for (let i = 0; i < 5000; i++) if (!haveB.has(i)) missingB.push(i);
  /* رکوردهای ناشناخته (نه مولد تأمین‌کننده، نه مولد خریدار تا ۵۰۰۰) */
  const knownTitles = new Set();
  for (let i = 0; i < 509; i++) knownTitles.add(T.supplierRec(i).title);
  for (let i = 0; i < 100; i++) knownTitles.add(T.buyerLegalRec(i).title);
  for (let i = 100; i < 5000; i++) knownTitles.add(T.buyerRealRec(i).title);
  const unknown = rows.filter(r => !knownTitles.has(r.title)).map(r => r.title);

  const result = { extractedRows: rows.length, missingSupplier: missingS, missingBuyerUpTo172: missingB, unknownRows: unknown };
  fs.writeFileSync(path.join(QA_ROOT, 'missing-partners.json'), JSON.stringify(result, null, 2));
  E('RECONCILE RESULT: ' + JSON.stringify({ extractedRows: rows.length, missingSupplier: missingS, missingBuyer: missingB, unknownCount: unknown.length }));
  console.log(JSON.stringify(result, null, 2));
}

main().catch(e => { E('RECONCILE CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
