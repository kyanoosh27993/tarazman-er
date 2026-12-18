/* فاز ۲ (نسخه ۲) — ثبت کالاها با ناوبری قطعی گروه→زیرگروه→دسته (ساختار قبلاً ساخته شده) */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

/* نقشه دسته → (گروه، زیرگروه) — مطابق ساختار ساخته‌شده در فاز ۲-۱ */
const CAT_PATH = {
  'مواد اولیه عمومی': { group: 'کالای غیرغذایی', sub: 'مواد اولیه صنعتی آزمون' },
  'نیمه‌ساخته عمومی': { group: 'کالای غیرغذایی', sub: 'نیمه‌ساخته آزمون' },
  'محصول نهایی عمومی': { group: 'کالای غیرغذایی', sub: 'محصول نهایی آزمون' },
  'خدمات نصب و تعمیر آزمون': { group: 'خدمات', sub: 'خدمات فنی آزمون' },
};

const ITEMS = [
  { cat: 'مواد اولیه عمومی', title: 'ماده اولیه پلیمری آزمون ۱', unit: 'کیلوگرم', buy: 450000, sell: 520000, vat: 10 },
  { cat: 'مواد اولیه عمومی', title: 'ماده اولیه شیمیایی آزمون ۲', unit: 'کیلوگرم', buy: 780000, sell: 890000, vat: 10 },
  { cat: 'مواد اولیه عمومی', title: 'ماده اولیه فلزی آزمون ۳', unit: 'عدد', buy: 1200000, sell: 1350000, vat: 10 },
  { cat: 'مواد اولیه عمومی', title: 'ماده اولیه بسته‌بندی آزمون ۴', unit: 'عدد', buy: 60000, sell: 75000, vat: 10 },
  { cat: 'مواد اولیه عمومی', title: 'ماده اولیه رنگ و پوشش آزمون ۵', unit: 'لیتر', buy: 320000, sell: 380000, vat: 10 },
  { cat: 'مواد اولیه عمومی', title: 'ماده اولیه الکترونیکی آزمون ۶', unit: 'عدد', buy: 2100000, sell: 2400000, vat: 0 },
  { cat: 'نیمه‌ساخته عمومی', title: 'نیمه‌ساخته بدنه آزمون ۷', unit: 'عدد', buy: 900000, sell: 1050000, vat: 10 },
  { cat: 'محصول نهایی عمومی', title: 'محصول نهایی تجهیز آزمون ۸', unit: 'عدد', buy: 0, sell: 5500000, vat: 10 },
  { cat: 'محصول نهایی عمومی', title: 'محصول نهایی کیت آزمون ۹', unit: 'بسته', buy: 0, sell: 3900000, vat: 10 },
  { cat: 'محصول نهایی عمومی', title: 'محصول نهایی معاف آزمون ۱۰', unit: 'عدد', buy: 0, sell: 2200000, vat: 0 },
  { cat: 'خدمات نصب و تعمیر آزمون', title: 'خدمات نصب و راه‌اندازی آزمون', unit: 'خدمت', buy: 0, sell: 4800000, vat: 10 },
  { cat: 'خدمات نصب و تعمیر آزمون', title: 'خدمات تعمیر ژنراتور آزمون', unit: 'خدمت', buy: 0, sell: 2600000, vat: 0 },
];

const RECIPE_FOR = { product: 'محصول نهایی تجهیز آزمون ۸', rows: [ { mat: 'ماده اولیه پلیمری آزمون ۱', qty: 2, waste: 5 }, { mat: 'ماده اولیه فلزی آزمون ۳', qty: 1, waste: 0 } ], overhead: 15 };
const PRODUCT_CAT = 'محصول نهایی عمومی';

/* ناوبری تا پنل کالاهای یک دسته — مسیر قطعی */
const NAV = (group, sub, cat) => `(async () => {
  const qa = window.__qa; const w = qa.win('کالا و خدمات');
  const gPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('گروه'));
  const grow = [...gPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes(${JSON.stringify(group)}));
  if (!grow) throw new Error('group-row-not-found: ' + ${JSON.stringify(group)});
  [...grow.querySelectorAll('button')].find(b => b.textContent.includes('زیرگروه‌ها')).click();
  await qa.sleep(400);
  const sPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('زیرگروه') && p.querySelector('.panel-head')?.textContent.includes(${JSON.stringify(group)}));
  if (!sPanel) throw new Error('subs-panel-of-group-not-found: ' + ${JSON.stringify(group)});
  const srow = [...sPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes(${JSON.stringify(sub)}));
  if (!srow) throw new Error('sub-row-not-found: ' + ${JSON.stringify(sub)});
  [...srow.querySelectorAll('button')].find(b => b.textContent.includes('دسته‌ها')).click();
  await qa.sleep(400);
  const cPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('دسته'));
  if (!cPanel) throw new Error('cats-panel-not-found');
  const crow = [...cPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes(${JSON.stringify(cat)}));
  if (!crow) throw new Error('cat-row-not-found: ' + ${JSON.stringify(cat)});
  [...crow.querySelectorAll('button')].find(b => b.textContent.includes('کالاها')).click();
  await qa.sleep(400);
  const iPanel = [...w.querySelectorAll('.panel')].find(p => p.querySelector('.panel-head')?.textContent.includes('کالاهای دسته'));
  if (!iPanel) throw new Error('items-panel-not-found');
  return true;
})()`;

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase2 = st.phase2 || { subs: [], cats: [], items: [], recipe: null };
  E('=== PHASE2v2 START — items batch (deterministic nav) ===');

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'phase2v2', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`window.__qa.openWin('کالا و خدمات', 'کالا و خدمات')`);

    for (const [idx, it] of ITEMS.entries()) {
      if (st.phase2.items.some(x => x.title === it.title)) { E(`item[${it.title}]: skip (already in state)`); continue; }
      const barcode = T.genEan13(300 + idx);
      const p = CAT_PATH[it.cat];
      const r = await qa(`(async () => {
        const qa = window.__qa;
        await (${NAV(p.group, p.sub, it.cat)});
        const iPanel = [...qa.win('کالا و خدمات').querySelectorAll('.panel')].find(x => x.querySelector('.panel-head')?.textContent.includes('کالاهای دسته'));
        const dup = [...iPanel.querySelectorAll('tbody tr')].some(tr => tr.textContent.includes(${JSON.stringify(it.title)}));
        if (dup) return { item: 'exists' };
        await qa.click('کالای جدید', iPanel);
        const m = await qa.waitModal('کالای جدید', 8000);
        qa.setInput('عنوان', ${JSON.stringify(it.title)}, m);
        qa.setInput('بارکد (برای اسکن ورود/خروج)', ${JSON.stringify(barcode)}, m);
        const unitSel = qa.field('واحد شمارش پایه', m);
        if (unitSel && unitSel.tagName === 'SELECT') qa.selectByText('واحد شمارش پایه', ${JSON.stringify(it.unit)}, m);
        qa.setInput('قیمت خرید (ریال)', ${JSON.stringify(it.buy)}, m);
        qa.setInput('قیمت فروش (ریال)', ${JSON.stringify(it.sell)}, m);
        qa.setInput('نرخ مالیات ارزش افزوده (٪) — پیش‌فرض ۰', ${JSON.stringify(it.vat)}, m);
        await qa.click('ذخیره', m);
        try {
          const t = await qa.toastWait('کالا', 6000);
          return { item: 'created', toast: t.text };
        } catch (te) {
          /* تشخیص صادقانه: وضعیت مودال پس از شکست — پیام‌های خطای واقعی برنامه */
          const stillOpen = !!qa.modal();
          const errs = stillOpen ? [...qa.modal().querySelectorAll('.field-err, [role="alert"]')].map(x => x.textContent.trim()).filter(Boolean) : [];
          const modalText = stillOpen ? qa.modal().textContent.replace(/\\s+/g, ' ').slice(0, 220) : '(modal closed — ثبت احتمالاً انجام شد)';
          throw new Error('SAVE_STATE: open=' + stillOpen + ' errs=' + JSON.stringify(errs) + ' modal=' + modalText);
        }
      })()`);
      E(`item[${it.title}]: ${JSON.stringify(r)}`);
      if (r && r.item === 'created') st.phase2.items.push({ title: it.title, barcode, cat: it.cat, vat: it.vat, buy: it.buy, sell: it.sell });
      saveState(path.join(QA_ROOT, 'state.json'), st);
    }

    /* ---------- ریسیپی (BOM) از فرم ویرایش کالا ---------- */
    if (!st.phase2.recipe) {
      const PG = CAT_PATH[PRODUCT_CAT].group, PS = CAT_PATH[PRODUCT_CAT].sub;
      const rec = await qa(`(async () => {
        const qa = window.__qa;
        await (${NAV(PG, PS, PRODUCT_CAT)});
        const iPanel = [...qa.win('کالا و خدمات').querySelectorAll('.panel')].find(x => x.querySelector('.panel-head')?.textContent.includes('کالاهای دسته'));
        const row = [...iPanel.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes(${JSON.stringify(RECIPE_FOR.product)}));
        if (!row) throw new Error('product-row-not-found');
        const editBtn = [...row.querySelectorAll('button')].find(b => (b.title || '').includes('ویرایش'));
        if (!editBtn) throw new Error('edit-btn-not-found');
        editBtn.click();
        const m = await qa.waitModal('ویرایش کالا', 8000);
        const trigCount = () => [...m.querySelectorAll('button.select')].filter(b => (b.textContent || '').includes('جستجوی ماده')).length;
        const added = [];
        for (const spec of ${JSON.stringify(RECIPE_FOR.rows)}) {
          const before = trigCount();
          await qa.click('افزودن ماده به ریسیپی', m);
          await qa.wait(() => trigCount() > before, 6000, 200);
          const trigs = [...m.querySelectorAll('button.select')].filter(b => (b.textContent || '').includes('جستجوی ماده'));
          const trig = trigs[trigs.length - 1];
          trig.click();
          await qa.sleep(320);
          const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
          if (!dd) throw new Error('recipe-listbox-not-found');
          const inp = dd.querySelector('input.input');
          if (inp) { qa.setVal(inp, ${JSON.stringify(RECIPE_FOR.rows.map(r => r.mat.split(' ').slice(0, 3).join(' ')))} ? spec.mat.split(' ').slice(0, 3).join(' ') : ''); await qa.sleep(350); }
          const opt = [...dd.querySelectorAll('div[role="option"]')].find(o => (o.textContent || '').includes(spec.mat));
          if (!opt) throw new Error('recipe-option-not-found: ' + spec.mat);
          opt.click();
          await qa.sleep(220);
          /* مقدار و ضایعات در همان ردیف جدول */
          const tr = trig.closest('tr');
          const nums = tr.querySelectorAll('td input.input');
          qa.setVal(nums[0], String(spec.qty));
          if (nums[1]) qa.setVal(nums[1], String(spec.waste));
          added.push(spec.mat);
        }
        const oh = qa.field('سربار تولید (٪ از بهای مواد)', m);
        if (oh) qa.setVal(oh, ${JSON.stringify(RECIPE_FOR.overhead)});
        await qa.click('ذخیره', m);
        await qa.wait(() => !qa.modal(), 9000, 200);
        const t = await qa.toastWait('کالا', 1200).catch(() => ({ text: '(toast در دسترس نبود — ثبت با بسته‌شدن مودال تأیید شد)' }));
        return { recipe: 'saved', added, toast: t.text };
      })()`);
      E(`recipe[${RECIPE_FOR.product}]: ${JSON.stringify(rec)}`);
      st.phase2.recipe = rec;
    }

    /* ---------- کنترل نهایی از فهرست‌های واقعی ---------- */
    /* کنترل ساده: مسیر هر دسته → شمارش ردیف‌های پنل کالا */
    const totals = {};
    for (const cat of Object.keys(CAT_PATH)) {
      const p = CAT_PATH[cat];
      try {
        const n = await qa(`(async () => {
          const qa = window.__qa;
          await (${NAV(p.group, p.sub, cat)});
          const iPanel = [...qa.win('کالا و خدمات').querySelectorAll('.panel')].find(x => x.querySelector('.panel-head')?.textContent.includes('کالاهای دسته'));
          return [...iPanel.querySelectorAll('tbody tr')].filter(tr => tr.offsetParent !== null).length;
        })()`);
        totals[cat] = n;
      } catch (e) { totals[cat] = 'ERR:' + String(e.message).slice(0, 80); }
    }
    E(`items-list-check: ${JSON.stringify(totals)}`);
    st.phase2.listCheck = totals;
  });

  st.phase2.doneAt = new Date().toISOString();
  saveState(path.join(QA_ROOT, 'state.json'), st);
  E('=== PHASE2 DONE ===');
}

main().catch(e => { E('PHASE2 FAILED: ' + (e.message || e)); console.error(e); process.exit(1); });
