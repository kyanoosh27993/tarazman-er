/* فاز ۴ — گردش انبار ۱۰٬۰۰۰ رکوردی از فرم واقعی فاکتورهای چندردیفی (خرید ← سپس فروش)
 * قانون مأموریت: همه‌چیز از UI واقعی؛ هر فاکتور = یک eval واحد (الگوی تک-eval — کانال DevTools پس از
 * هر ذخیره کند می‌شود، پس تعامل هر فاکتور در یک eval انجام می‌شود تا اثرartifact حداقل شود).
 * توزیع مستند: خرید ۵٬۵۵۵ گردش (مقدار کامل) ← فروش ۴٬۴۴۵ گردش (مقدار ۸۰٪ خرید، گردش نهایی ۱۰٬۰۰۰)
 * تاریخ‌ها صعودی در ۱۴۰۵ · تأمین‌کننده/خریدار از استخرهای فاز ۳ (جستجو با شناسه ملی — فیلتر دقیق تک‌موردی)
 * --kind buy|sell  --count N  --timebox MS */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const KIND = process.argv[2] || 'buy';
const COUNT = parseInt(process.argv[3] || '20', 10);
const TIMEBOX = parseInt(process.argv[4] || '460000', 10);
/* هدف بر اساس «حقیقت استخراج‌شده از UI» (extract-moves) — نه شمارنده‌های session
 * buy: هدف صریح از آرگومان پنجم (پیش‌فرض ۵۵۵۵) · sell: ۱۰٬۰۰۰ منهای Σqty واقعی گردش‌ها */
const TOTAL_MOVES_TARGET = 10000;
const st0 = loadState(path.join(QA_ROOT, 'state.json'));
const TARGET = KIND === 'buy'
  ? (parseInt(process.argv[5] || '0', 10) || 5555)
  : (st0.phase4 && st0.phase4.sellTargetDynamic != null
      ? st0.phase4.sellTargetDynamic
      : Math.max(0, TOTAL_MOVES_TARGET - ((st0.phase4 && st0.phase4.trueMoveQty) || 0)));

/* نقشهٔ ردیف‌های یک فاکتور — همه از یک گروه (قانون بند ۳: انبار تعلق = انبار گروهِ ردیف اول)
 * دلیل مستند: محصولات نهایی (ایندکس ۷..۹) بهای خرید صفر دارند (قیمت واحد>۰ شرط ردیف معتبر است)
 * و ورود منطقی آن‌ها به انبار از مسیر «تولید» است نه خرید — پس خرید فقط مواد/نیمه‌ساخته.
 * فروش فقط از موجودی واقعاً خریداری‌شده (سقف per-item از استخر purchased−sold — منفی نشدن موجودی) */
function planInvoice(k, remainingMoves, kind, stock) {
  const buyPools = [['مواد اولیه عمومی', [0, 1, 2, 3, 4, 5]], ['نیمه‌ساخته عمومی', [6]]];
  const sellPools = [['مواد اولیه عمومی', [0, 1, 2, 3, 4, 5]], ['نیمه‌ساخته عمومی', [6]]];
  const pools = (kind === 'buy') ? buyPools : sellPools;
  const g = pools[k % pools.length];
  const rowsTarget = Math.min(remainingMoves, 30 + (k % 6));
  const rows = [];
  let moves = 0;
  for (let j = 0; j < rowsTarget; j++) {
    const idxs = g[1];
    let it = null;
    for (let t = 0; t < idxs.length; t++) {
      const cand = T.GOODS[idxs[(j + t * 3 + k) % idxs.length]];
      if (kind === 'buy' || !stock || (stock[cand.idx] || 0) > 0) { it = cand; break; }
    }
    if (!it) break; /* موجودی این گروه تمام شده — ردیف بیشتر از این گروه ممکن نیست */
    let q = kind === 'buy' ? T.rowQty(k, j) : Math.max(1, Math.floor(T.rowQty(k, j) * 0.8));
    if (kind === 'sell' && stock) q = Math.min(q, stock[it.idx] || 0);
    if (q <= 0) continue;
    /* فرود دقیق: هیچ‌وقت از remainingMoves عبور نکن (کف آخرین ردیف) */
    if (moves + q > remainingMoves) q = remainingMoves - moves;
    if (q <= 0) break;
    rows.push({ barcode: T.itemBarcode(it.idx), qty: q, svc: false, itemIdx: it.idx });
    moves += q;
  }
  return { rows, moves };
}

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase4 = st.phase4 || { buy: { invoices: 0, moves: 0 }, sell: { invoices: 0, moves: 0 }, fracCursor: 0.02, failed: [] };
  /* اسلوت جدا برای فازهای مکمل (buy2/sell2) وقتی هدف صریح داده می‌شود */
  const slotKey = process.argv[6] || ((process.argv[5] && KIND === 'buy') ? 'buy2' : ((process.argv[5] && KIND === 'sell') ? 'sell2' : KIND));
  st.phase4[slotKey] = st.phase4[slotKey] || { invoices: 0, moves: 0 };
  const slot = st.phase4[slotKey];
  const start = Date.now();
  E(`=== PHASE4 ${KIND} START — invoices=${slot.invoices}, moves=${slot.moves}/${TARGET}, count=${COUNT} ===`);

  const winTitle = KIND === 'buy' ? 'فاکتور خرید' : 'فاکتور فروش';
  const menuLabel = winTitle;
  const openLabel = `صدور ${winTitle}`;
  const partnerLabel = KIND === 'buy' ? 'فروشنده (تأمین‌کننده)' : 'خریدار (مشتری)';

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: `phase4-${KIND}`, password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      if (!qa.win(${JSON.stringify(winTitle)})) {
        await qa.menu(${JSON.stringify(menuLabel)});
        await qa.wait(() => qa.win(${JSON.stringify(winTitle)}), 10000, 200);
      }
      return 'open';
    })()`);

    let created = 0;
    while (slot.moves < TARGET && created < COUNT && (Date.now() - start) < TIMEBOX) {
      const k = slot.invoices;
      const remaining = TARGET - slot.moves;
      const stock = {};
      for (const idx of Object.keys(st.phase4.purchased || {})) stock[idx] = (st.phase4.purchased[idx] || 0) - (st.phase4.sold?.[idx] || 0);
      const plan = planInvoice(k, remaining, KIND, KIND === 'sell' ? stock : null);
      if (plan.moves <= 0) break;
      /* طرف حساب قطعی از استخر فاز ۳ — جستجو با شناسه ملی (تک‌موردی) */
      const pi = KIND === 'buy' ? (k * 37) % 509 : 100 + ((k * 61) % 4900);
      const partner = KIND === 'buy' ? T.supplierRec(pi) : T.buyerRealRec(pi);
      const frac = Math.min(0.98, st.phase4.fracCursor + 0.0015);
      const date = T.date1405(frac);
      const svc = (KIND === 'sell' && k % 3 === 0) ? T.SERVICES[k % 2] : null;

      const t0 = Date.now();
      try {
        const r = await qa(`(async () => {
          const qa = window.__qa;
          const w = qa.win(${JSON.stringify(winTitle)});
          const openBtn = qa.btn(${JSON.stringify(openLabel)}, w);
          if (!openBtn) throw new Error('open-btn-not-found');
          openBtn.click(); await qa.sleep(350);
          /* طرف حساب — SearchableSelect با شناسه ملی */
          await qa.pick(${JSON.stringify(partnerLabel)}, ${JSON.stringify(partner.nationalId)}, w);
          qa.setInput('تاریخ صدور', ${JSON.stringify(date)}, w);
          const desc = qa.field('شرح', w); if (desc) qa.setVal(desc, 'فاز ۴ آزمون — دستهٔ ${KIND} شماره ${T.fa(k)}');
          /* ردیف‌ها با اسکن بارکد + Enter */
          const scanField = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', w);
          if (!scanField) throw new Error('scan-field-not-found');
          const rowsSpec = ${JSON.stringify(plan.rows)};
          for (const rs of rowsSpec) {
            qa.setVal(scanField, rs.barcode); await qa.sleep(70);
            qa.pressEnter(scanField); await qa.sleep(150);
            if (rs.qty !== 1) {
              /* آخرین ردیف افزوده‌شده = آخرین tr جدول ردیف‌های فرم */
              const panel = qa.panel('صدور', w) || w;
              const tables = panel.querySelectorAll('table.table');
              const formTable = tables[0];
              const tr = formTable.querySelector('tbody tr:last-child');
              const qtyInp = tr ? tr.querySelectorAll('td')[2].querySelector('input') : null;
              if (qtyInp) { qa.setVal(qtyInp, String(rs.qty)); await qa.sleep(90); }
            }
          }
          /* یک ردیف خدمت روی برخی فاکتورهای فروش (بدون گردش انبار) */
          ${svc ? `qa.setVal(scanField, ${JSON.stringify(T.itemBarcode(svc.idx))}); await qa.sleep(70); qa.pressEnter(scanField); await qa.sleep(150);` : ''}
          await qa.click('ذخیره و صدور سند', w);
          /* سیگنال قطعی: toast «ثبت شد» یا بسته‌شدن پنل صدور (setOpen(false) فقط پس از موفقیت) */
          const t = await qa.toastWait('ثبت شد', 6000).catch(() => ({ text: '(toast miss)' }));
          /* مهلت نوشتن persist: zustand persist async است؛ toast/بستن پنل قبل از اتمام نوشتن vault
             ممکن است رخ دهد — بدون این مهلت، SIGKILL خارجی نوشتن نیمه‌کاره را از دست می‌دهد
             (درس واقعی QA-03: ۱۳ فاکتور در state شمرده شد ولی در vault از دست رفت) */
          await qa.sleep(1800);
          const panelGone = !qa.panel('صدور', w);
          if (t.text.includes('ثبت نشد')) throw new Error('save-rejected: ' + t.text);
          if (t.text.includes('(toast miss)') && !panelGone) throw new Error('no-toast AND panel-still-open — ثبت نامشخص');
          return { toast: t.text, panelGone };
        })()`);
        slot.invoices += 1;
        slot.moves += plan.moves;
        /* رهگیری موجودی per-item برای سقف فروش (منع موجودی منفی) */
        st.phase4.purchased = st.phase4.purchased || {};
        st.phase4.sold = st.phase4.sold || {};
        for (const row of plan.rows) {
          if (KIND === 'buy') st.phase4.purchased[row.itemIdx] = (st.phase4.purchased[row.itemIdx] || 0) + row.qty;
          else st.phase4.sold[row.itemIdx] = (st.phase4.sold[row.itemIdx] || 0) + row.qty;
        }
        st.phase4.fracCursor = frac;
        created += 1;
        if (created % 5 === 0 || created === 1) E(`${KIND}-inv[${slot.invoices}] moves+${plan.moves} (total ${slot.moves}/${TARGET}) in ${Date.now() - t0}ms — toast: ${r.toast}`);
        if (r.toast && r.toast.includes('(toast miss)')) E(`${KIND}-inv[${slot.invoices}] WARNING: toast miss — بررسی شود`);
      } catch (e) {
        const msg = String(e.message || e).slice(0, 220);
        st.phase4.failed.push({ k, msg, at: new Date().toISOString() });
        E(`${KIND}-inv[${k}] FAILED: ${msg}`);
        await qa(`(async () => { try { const m = window.__qa.modal(); if (m) { const x = m.querySelector('button[title="بستن"]'); if (x) x.click(); await window.__qa.sleep(300); } } catch {} return true; })()`).catch(() => {});
        if (st.phase4.failed.length > 8) { E('too many failures — aborting'); break; }
      }
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }
    E(`=== PHASE4 ${KIND} BATCH END — invoices=${slot.invoices}, moves=${slot.moves}/${TARGET}, thisSession=${created} ===`);
  });
  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE4 ${KIND} CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
