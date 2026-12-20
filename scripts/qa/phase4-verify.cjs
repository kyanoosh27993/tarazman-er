/* صحت‌سنجی فاز ۴ از UI واقعی — شمارش گردش‌های انبار + بازرسی یکپارچگی برنامه + شمارش فاکتورها */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  E('=== PHASE4-VERIFY START ===');
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'phase4-verify', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const r = await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      /* انبار */
      if (!qa.win('انبارها و حواله انبار')) { await qa.menu('انبارها و حواله'); await qa.wait(() => qa.win('انبارها و حواله انبار'), 10000, 200); }
      const wh = qa.win('انبارها و حواله انبار');
      await qa.sleep(600);
      /* تب گردش‌ها/حواله‌ها — یافتن تب‌های واقعی */
      const tabs = [...wh.querySelectorAll('button.tab')].map(b => qa.norm(b.textContent));
      return { tabs };
    })()`);
    E('phase4 verify: warehouse tabs = ' + JSON.stringify(r));
    console.log('TABS:', JSON.stringify(r));

    /* شمارش حواله‌ها/گردش‌ها از تب مربوطه */
    const c = await qa(`(async () => {
      const qa = window.__qa;
      const wh = qa.win('انبارها و حواله انبار');
      /* کلیک تب گردش‌ها اگر موجود است */
      const tab = [...wh.querySelectorAll('button.tab')].find(b => /حواله|گردش|حرکت/.test(b.textContent || ''));
      if (tab) { tab.click(); await qa.sleep(900); }
      const w2 = qa.win('انبارها و حواله انبار');
      const txt = qa.toEn(w2.textContent || '');
      const m = txt.match(/نمایش\\s*(\\d+)[^\\d]+(\\d+)\\s*از\\s*(\\d+)/);
      return { movesTotal: m ? parseInt(m[3], 10) : null, tabUsed: tab ? qa.norm(tab.textContent) : '(default)' };
    })()`);
    E('phase4 verify: moves = ' + JSON.stringify(c));
    console.log('MOVES:', JSON.stringify(c));

    /* بازرسی یکپارچگی */
    const insp = await qa(`(async () => {
      const qa = window.__qa;
      const wh = qa.win('انبارها و حواله انبار');
      const tab = [...wh.querySelectorAll('button.tab')].find(b => (b.textContent || '').includes('بازرسی یکپارچگی'));
      if (!tab) return { error: 'no-integrity-tab' };
      tab.click(); await qa.sleep(1500);
      const w2 = qa.win('انبارها و حواله انبار');
      const txt = qa.norm(w2.textContent || '');
      /* یافتن پیام نتیجه بازرسی */
      const ok = txt.includes('نقصی یافت نشد') || txt.includes('بدون نقص') || txt.includes('سالم');
      const blockCount = (txt.match(/block/g) || []).length;
      const slice = txt.slice(txt.indexOf('بازرسی یکپارچگی'), txt.indexOf('بازرسی یکپارچگی') + 700);
      return { okPhrase: ok, blockCount, slice: slice.slice(0, 500) };
    })()`);
    E('phase4 verify: integrity = ' + JSON.stringify(insp).slice(0, 600));
    console.log('INTEGRITY:', JSON.stringify(insp).slice(0, 700));

    /* شمارش فاکتور خرید/فروش از UI */
    const inv = await qa(`(async () => {
      const qa = window.__qa;
      const countKind = async (title, menuLabel) => {
        let w2 = qa.win(title);
        if (!w2) { await qa.menu(menuLabel); await qa.wait(() => qa.win(title), 8000, 200); w2 = qa.win(title); }
        await qa.sleep(500);
        const txt = qa.toEn(w2.textContent || '');
        const m = txt.match(/نمایش\\s*(\\d+)[^\\d]+(\\d+)\\s*از\\s*(\\d+)/);
        const m2 = txt.match(/جمع بازه نمایش‌داده‌شده \\((\\d+) ردیف\\)/);
        return m ? parseInt(m[3], 10) : (m2 ? parseInt(m2[1], 10) : null);
      };
      const buy = await countKind('فاکتور خرید', 'فاکتور خرید');
      const sell = await countKind('فاکتور فروش', 'فاکتور فروش');
      return { buy, sell };
    })()`);
    E('phase4 verify: invoices = ' + JSON.stringify(inv));
    console.log('INVOICES:', JSON.stringify(inv));

    const st = loadState(path.join(QA_ROOT, 'state.json'));
    st.phase4.verified = { at: new Date().toISOString(), ...c, ...insp, ...inv };
    /* هدف پویای فروش از حقیقت UI — گردش واقعی فعلی (buy) → باقیمانده تا ۱۰٬۰۰۰ */
    if (c && c.movesTotal != null) {
      st.phase4.trueMoveQty = c.movesTotal;
      st.phase4.sellTargetDynamic = Math.max(0, 10000 - c.movesTotal);
    }
    saveState(path.join(QA_ROOT, 'state.json'), st);
  });
  E('=== PHASE4-VERIFY END ===');
}

main().catch(e => { E('PHASE4-VERIFY CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
