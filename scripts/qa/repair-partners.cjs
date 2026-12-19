/* ترمیم دقیق طرف‌حساب‌ها — همه از فرم واقعی:
 * ۱) حذف رکوردهای خارج از پلن (در صورت وجود) با confirm واقعی
 * ۲) ثبت دقیق همه رکوردهای مفقود (تأمین‌کننده + خریدار بر اساس ایندکس‌های reconcile)
 * ۳) صحت‌سنجی نهایی از UI: تأمین‌کننده ۵۰۹ + خریدار = state.phase3.buyer.done */
'use strict';
const fs = require('fs');
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const MISSING_JSON = JSON.parse(fs.readFileSync(path.join(QA_ROOT, 'missing-partners.json'), 'utf8'));
const UNKNOWN = MISSING_JSON.unknownRows || [];

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  E(`=== REPAIR-PARTNERS START — missing=${JSON.stringify(MISSING_JSON.missingSupplier)} unknown=${UNKNOWN.length} ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'repair-partners', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);

    /* ---- ۱) حذف رکوردهای خارج از پلن (perf/prof) از UI واقعی ---- */
    for (const title of UNKNOWN) {
      const r = await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
        const row = [...w.querySelectorAll('table.table tbody tr')].find(tr => qa.norm(tr.textContent).includes(${JSON.stringify(title)}));
        if (!row) return 'row-not-found';
        const del = [...row.querySelectorAll('button')].find(b => b.title === 'حذف');
        if (!del) return 'del-btn-not-found';
        del.click();
        await qa.sleep(500);
        const t = await qa.toastWait('حذف شد', 3000).catch(() => ({ text: '(no toast)' }));
        return { ok: true, toast: t.text };
      })()`);
      E(`repair: deleted out-of-plan record «${title}» → ${JSON.stringify(r)}`);
    }

    /* ---- ۲) ثبت دقیق همه رکوردهای مفقود از فرم واقعی (تأمین‌کننده + خریدار) ---- */
    const jobs = [];
    for (const i of (MISSING_JSON.missingSupplier || [])) jobs.push({ kind: 'supplier', i });
    for (const i of (MISSING_JSON.missingBuyer || MISSING_JSON.missingBuyerUpTo172 || [])) jobs.push({ kind: 'buyer', i });
    E(`repair: jobs=${jobs.map(j => j.kind + ':' + j.i).join(', ')}`);
    for (const job of jobs) {
      const i = job.i;
      const rec = job.kind === 'supplier' ? T.supplierRec(i) : (i < 100 ? T.buyerLegalRec(i) : T.buyerRealRec(i));
      const typeLabel = job.kind === 'supplier' ? 'تأمین‌کننده' : 'مشتری';
      const kindLabel = (rec.kind === 'legal') ? 'شخص حقوقی' : 'شخص حقیقی';
      const t0 = Date.now();
      const r = await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
        await qa.click('طرف حساب جدید', w);
        const m = await qa.waitModal('طرف حساب جدید', 8000);
        qa.setInput('عنوان شخص / شرکت', ${JSON.stringify(rec.title)}, m);
        const typeSel = qa.field('نوع', m);
        if (typeSel && typeSel.tagName === 'SELECT') qa.selectByText('نوع', ${JSON.stringify(typeLabel)}, m);
        else await qa.pick('نوع', ${JSON.stringify(typeLabel)}, m);
        qa.setInput('تلفن', ${JSON.stringify(rec.phone)}, m);
        qa.setInput('شناسه ملی / کد ملی', ${JSON.stringify(rec.nationalId)}, m);
        const kindSel = qa.field('نوع شخص (صورتحساب رسمی — بند ۹)', m);
        if (kindSel && kindSel.tagName === 'SELECT') qa.selectByText('نوع شخص (صورتحساب رسمی — بند ۹)', ${JSON.stringify(kindLabel)}, m);
        if (${JSON.stringify(rec.economicCode || '')}) { const ec = qa.field('کد اقتصادی (در صورتحساب رسمی)', m); if (ec) qa.setVal(ec, ${JSON.stringify(rec.economicCode || '')}); }
        const ad = qa.field('نشانی کامل (صورتحساب رسمی — بند ۹)', m); if (ad) qa.setVal(ad, ${JSON.stringify(rec.address)});
        const pc = qa.field('کدپستی', m); if (pc) qa.setVal(pc, ${JSON.stringify(rec.postalCode)});
        await qa.click('ذخیره', m);
        await qa.wait(() => !qa.modal(), 30000, 150);
        const t = await qa.toastWait('طرف حساب', 1000).catch(() => ({ text: '(toast miss — ثبت با بسته‌شدن مودال)' }));
        return { ok: true, toast: t.text };
      })()`);
      E(`repair: ${job.kind}[${i}] re-created in ${Date.now() - t0}ms — ${JSON.stringify(r)}`);
    }

    /* ---- ۳) صحت‌سنجی نهایی از UI واقعی ---- */
    const verify = await qa(`(async () => {
      const qa = window.__qa; const w2 = qa.win('طرف حساب‌ها');
      const readTotal = () => {
        const txt = qa.toEn(w2.textContent || '');
        const m = txt.match(/نمایش\\s*(\\d+)[^\\d]+(\\d+)\\s*از\\s*(\\d+)/);
        return m ? parseInt(m[3], 10) : null;
      };
      await qa.sleep(600);
      const total = readTotal();
      const colFilters = [...w2.querySelectorAll('input[placeholder="جستجو…"]')];
      const typeFilter = colFilters[2];
      const countBy = async (term) => {
        qa.setVal(typeFilter, term); await qa.sleep(900);
        const c = readTotal();
        qa.setVal(typeFilter, ''); await qa.sleep(500);
        return c;
      };
      const sup = await countBy('تأمین‌کننده');
      const buy = await countBy('مشتری');
      return { total, suppliers: sup, buyers: buy };
    })()`);
    E(`REPAIR VERIFY RESULT: ${JSON.stringify(verify)}`);
    console.log('VERIFY:', JSON.stringify(verify));

    const expectBuyers = st.phase3.buyer.done;
    if (verify.total === 509 + expectBuyers && verify.suppliers === 509 && verify.buyers === expectBuyers) {
      st.phase3.repaired = st.phase3.repaired || {};
      st.phase3.repaired.finishedAt = new Date().toISOString();
      st.phase3.repaired.recreated = (st.phase3.repaired.recreated || []).concat(jobs.map(j => `${j.kind}:${j.i}`));
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== REPAIR DONE — حقیقت از UI: تأمین‌کننده ۵۰۹ / خریدار ${expectBuyers} / کل ${509 + expectBuyers} (state.json synced) ===`);
    } else {
      E('=== REPAIR-PARTNERS MISMATCH — state.json NOT changed؛ بررسی انسانی لازم ===');
      throw new Error('repair verification mismatch: ' + JSON.stringify(verify));
    }
  });
}

main().catch(e => { E('REPAIR CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
