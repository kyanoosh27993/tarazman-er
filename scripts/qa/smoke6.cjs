/* تست دود فاز ۶ — ثبت چک دریافتنی [0] با منطق اصلاح‌شده (pick برای بانک و طرف حساب) */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs/qa-evidence.log');

const BANKS = ['ملی','ملت','صادرات','تجارت','پارسیان','پاسارگاد','سپه','رفاه','کشاورزی','مسکن','توسعه صادرات','سامان','سینا','رسالت'];
const inRec = (j) => {
  const p = j < 100 ? T.buyerLegalRec(j) : T.buyerRealRec(j);
  return {
    checkNo: String(7000001 + j * 3),
    bank: BANKS[j % BANKS.length],
    nid: p.nationalId,
    amount: (10_000_000 + ((j * 9173) % 80_000_000)) - ((10_000_000 + ((j * 9173) % 80_000_000)) % 1000),
    date: T.date1405(0.55 + (j / 2000) * 0.3),
    dueDate: T.date1405(Math.min(0.985, 0.58 + (j / 2000) * 0.3)),
    sayadId: String(1405000000000000 + j * 7919),
    desc: `چک دریافتنی آزمون فاز ۶ — شماره ${T.fa(j + 1)}`,
  };
};

async function main() {
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'smoke6', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    const r0 = await qa(`(async () => {
      const qa = window.__qa;
      const dash = qa.win('داشبورد');
      if (dash) { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(300); }
      await qa.openWin('دسته‌چک‌ها', 'دسته‌چک‌ها');
      const wb = qa.win('دسته‌چک‌ها');
      const series = [...wb.querySelectorAll('.hint-box b')].map(b => qa.norm(b.textContent)).filter(t => t.startsWith('سری')).map(t => t.replace(/^سری\\s*/, '').trim());
      const x2 = [...wb.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x2) x2.click(); await qa.sleep(250);
      return { bookCount: series.length, series: series.slice(0, 22) };
    })()`);
    qlog(LOG, `smoke6 books: ${JSON.stringify(r0).slice(0, 300)}`);
    console.log('BOOKS:', JSON.stringify({ count: r0.bookCount, first: r0.series.slice(0, 4), last: r0.series.slice(-2) }));

    const rec = inRec(0);
    const r = await qa(`(async () => {
      const qa = window.__qa;
      await qa.openWin('چک‌های دریافتی', 'چک‌های دریافتی');
      const w = qa.win('چک‌های دریافتی');
      qa.setInput('شماره چک', ${JSON.stringify(rec.checkNo)}, w);
      await qa.pick('بانک', ${JSON.stringify(rec.bank)}, w);
      await qa.pick('پرداخت‌کننده (مشتری)', ${JSON.stringify(rec.nid)}, w);
      const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, ${JSON.stringify(String(rec.amount))});
      qa.setInput('تاریخ صدور', ${JSON.stringify(rec.date)}, w);
      qa.setInput('تاریخ سررسید', ${JSON.stringify(rec.dueDate)}, w);
      const sy = qa.field('شناسه صیادی ۱۶ رقمی (بند ۱۷ — اختیاری)', w); if (sy) qa.setVal(sy, ${JSON.stringify(rec.sayadId)});
      const d = qa.field('شرح', w); if (d) qa.setVal(d, ${JSON.stringify(rec.desc)});
      await qa.click('ذخیره و صدور سند پیش‌نویس', w);
      const t = await qa.toastWait('چک ثبت شد', 1500).catch(() => ({ text: '(toast miss)' }));
      await qa.sleep(300);
      const rows = [...w.querySelectorAll('table.table tbody tr')].filter(tr => !qa.norm(tr.textContent).includes('ثبت نشده')).length;
      const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click();
      return { toast: t.text, rows };
    })()`);
    qlog(LOG, `smoke6 incoming[0]: ${JSON.stringify(r)}`);
    console.log('CHECK:', JSON.stringify(r));

    if (r.toast && r.toast.includes('چک ثبت شد')) {
      const st = loadState(path.join(QA_ROOT, 'state.json'));
      st.phase6.incoming.done = 1;
      saveState(path.join(QA_ROOT, 'state.json'), st);
      console.log('STATE: incoming.done=1');
    }
  });
}
main().catch(e => { console.error('SMOKE CRASH:', e.message); process.exit(1); });
