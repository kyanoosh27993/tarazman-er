/* فاز ۷ — خزانه/صندوق/بانک/دریافت/پرداخت/تنخواه/تولید از فرم واقعی (مأموریت بند ۱۵)
 * دریافت ۳۰۰ + پرداخت ۳۰۰ + تنخواه (۱ تخصیص + هزینه‌ها + ۱ تسویه) + ۲۰ دستور تولید
 * همه گزینه‌ها در زمان اجرا از خود فرم خوانده می‌شود (حساب‌ها/انبارها/محصول واقعی)
 * هر رکورد = یک eval واحد با مقادیر بیک‌شده (الگوی ماراتن) · toast واقعی · شمارش از حقیقت UI
 * node scripts/qa/phase7-treasury.cjs receive|pay|petty|production [count] [timeboxMs] */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');
const { toEn } = require('./page-helpers.cjs'); /* QA-07: toEn برای شاخهٔ تسویهٔ تنخواه وارد نشده بود — خطای ReferenceError روی رکورد پایانی */
const T = require('./testdata.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs/qa-evidence.log');
const E = (l) => qlog(LOG, l);

const KIND = process.argv[2] || 'receive';
const COUNT = parseInt(process.argv[3] || (KIND === 'petty' ? '62' : KIND === 'production' ? '20' : '300'), 10);
const TIMEBOX = parseInt(process.argv[4] || '500000', 10);

function pushEvidence(tag) {
  try {
    const out = execSync('bash scripts/qa/push-evidence.sh', { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    E(`evidence push (${tag}): ` + out.trim().split('\n').slice(-1)[0]);
  } catch (e2) {
    E(`evidence push FAILED (${tag}): ` + String(e2.message || e2).slice(0, 200));
  }
}

const dateFor = (i) => T.date1405(0.62 + ((i % 900) / 900) * 0.33);

async function main() {
  const st = loadState(path.join(QA_ROOT, 'state.json'));
  st.phase7 = st.phase7 || { receive: 0, pay: 0, petty: 0, production: 0, failed: [], timing: {} };
  const slot = st.phase7;
  const start = Date.now();
  E(`=== PHASE7 ${KIND} START — done=${slot[KIND]}/${COUNT}, timebox=${TIMEBOX}ms ===`);

  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: `phase7-${KIND}`, password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);

    const openWin = (title, menuLabel) => qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin(${JSON.stringify(title)}, ${JSON.stringify(menuLabel || title)});
      return 'win-open';
    })()`);

    /* خواندن گزینه‌های واقعی یک select از فرم — هم select بومی هم دکمه‌ای (SearchableSelect) */
    const readOptions = (label, winTitle) => qa(`(async () => {
      const qa = window.__qa; const w = qa.win(${JSON.stringify(winTitle)});
      if (!w) return [];
      const el = qa.field(${JSON.stringify(label)}, w);
      if (!el) return [];
      if (el.tagName === 'SELECT') {
        return [...el.options].map(o => ({ v: o.value, t: qa.norm(o.textContent) })).filter(o => o.t && o.v);
      }
      /* دکمه‌ای — باز کردن لیست‌باکس و خواندن گزینه‌ها؛ سپس بستن (کلیک دوباره = toggle) */
      el.click(); await qa.sleep(300);
      const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
      let out = [];
      if (dd) out = [...dd.querySelectorAll('div[role="option"]')].map(o => ({ v: qa.norm(o.textContent), t: qa.norm(o.textContent) }));
      el.click(); await qa.sleep(150);
      const act = document.activeElement; if (act) act.blur();
      await qa.sleep(150);
      return out;
    })()`);

    /* ---------- دریافت/پرداخت ---------- */
    if (KIND === 'receive' || KIND === 'pay') {
      const winTitle = KIND === 'receive' ? 'دریافت' : 'پرداخت';
      const methodLabel = KIND === 'receive' ? 'نحوه دریافت' : 'نحوه پرداخت';
      const newBtn = KIND === 'receive' ? 'ثبت دریافت جدید' : 'ثبت پرداخت جدید';
      await openWin(winTitle);
      const counters = await readOptions('طرف حساب', winTitle);
      const pri = KIND === 'receive' ? ['110401', 'حساب دریافتنی تجاری'] : ['2102', 'پرداختنی'];
      const chosen = [];
      for (const p of pri) {
        for (const c of counters) if (c.t.includes(p) && !chosen.some(x => x.t === c.t)) { chosen.push(c); break; }
        if (chosen.length) break;
      }
      if (!chosen.length) {
        /* لیست سنگین (SearchableSelect) — عنوان معروف حساب از کدینگ seed */
        chosen.push({ v: KIND === 'receive' ? 'حساب دریافتنی تجاری' : 'چک‌های پرداختنی در جریان', t: KIND === 'receive' ? 'حساب دریافتنی تجاری' : 'چک‌های پرداختنی در جریان' });
      }
      E(`phase7 ${KIND}: counter options real=${counters.length} chosen=${chosen.map(c => c.t).join(' | ')}`);

      const makeRec = (i, amt, date, desc, counterText) => qa(`(async () => {
        const qa = window.__qa; const w = qa.win(${JSON.stringify(winTitle)});
        const nb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === ${JSON.stringify(newBtn)});
        if (!nb) throw new Error('new-btn-not-found');
        nb.click(); await qa.sleep(350);
        await qa.selectByText(${JSON.stringify(methodLabel)}, ${i % 5 === 4 ? "'بانک'" : "'نقدی — صندوق'"}, w);
        await qa.pick('طرف حساب', ${JSON.stringify(chosen[i % chosen.length].t)}, w);
        const amtEl = qa.field('مبلغ (ریال)', w); if (amtEl) qa.setVal(amtEl, ${JSON.stringify(String(amt))});
        qa.setInput('تاریخ', ${JSON.stringify(date)}, w);
        const d = qa.field('شرح', w); if (d) qa.setVal(d, ${JSON.stringify(desc)});
        await qa.click('ذخیره و صدور سند', w);
        const t = await qa.toastWait(${JSON.stringify(KIND === 'receive' ? 'دریافت' : 'پرداخت')}, 1200).catch(() => ({ text: '(toast miss)' }));
        return { ok: t.text.includes('ثبت و سند'), toast: t.text };
      })()`);

      let created = 0;
      const bStart0 = Date.now();
      while (slot[KIND] < COUNT && (Date.now() - start) < TIMEBOX) {
        const i = slot[KIND];
        const t0 = Date.now();
        const amt = (2_000_000 + ((i * 7621) % 58_000_000)) - ((2_000_000 + ((i * 7621) % 58_000_000)) % 1000);
        const desc = KIND === 'receive'
          ? `وصول مطالبات — دریافت آزمون فاز ۷ شماره ${i + 1}`
          : `پرداخت بستانکاری — پرداخت آزمون فاز ۷ شماره ${i + 1}`;
        try {
          const r = await makeRec(i, amt, dateFor(i), desc, chosen[i % chosen.length].t);
          if (!r.ok) throw new Error('toast not ok: ' + r.toast);
          slot[KIND] += 1; created += 1;
          if (created % 25 === 0 || created === 1) E(`${KIND}[${slot[KIND]}] ok in ${Date.now() - t0}ms — toast: ${r.toast.slice(0, 80)}`);
        } catch (e) {
          const msg = String(e.message || e).slice(0, 180);
          slot.failed.push({ kind: KIND, i, msg, at: new Date().toISOString() });
          if (slot.failed.length > 200) slot.failed = slot.failed.slice(-80);
          E(`${KIND}[${i}] FAILED: ${msg}`);
          if (slot.failed.filter(f => f.at > new Date(Date.now() - 60000).toISOString()).length > 12) { E('too many failures — abort'); break; }
        }
        saveState(path.join(QA_ROOT, 'state.json'), st);
      }
      await qa(`new Promise(r => setTimeout(r, 2200))`).catch(() => {});
      slot.timing[KIND] = { batchMs: Date.now() - bStart0, createdThisBatch: created };
      const truth = await qa(`(async () => {
        const qa = window.__qa; const w = qa.win(${JSON.stringify(winTitle)});
        const lb = [...w.querySelectorAll('button')].find(b => qa.norm(b.textContent) === 'فهرست');
        if (lb) { lb.click(); await qa.sleep(700); }
        return [...w.querySelectorAll('table.table tbody tr')].filter(r => !qa.norm(r.textContent).includes('موردی ثبت نشده')).length;
      })()`);
      slot.timing[KIND].uiTruth = truth;
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== PHASE7 ${KIND} END — state=${slot[KIND]}/${COUNT}, uiTruth=${truth} ===`);
      pushEvidence(KIND);
      return;
    }

    /* ---------- تنخواه ---------- */
    if (KIND === 'petty') {
      await openWin('تنخواه');
      const expenses = await qa(`(async () => {
        const qa = window.__qa; const w = qa.win('تنخواه');
        await qa.selectByText('نوع عملیات', 'هزینه از تنخواه', w);
        const el = qa.field('حساب هزینه (با جستجو)', w);
        let out = [];
        if (el) { el.click(); await qa.sleep(300); }
        const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
        if (dd) out = [...dd.querySelectorAll('div[role="option"]')].map(o => qa.norm(o.textContent));
        const act = document.activeElement; if (act) act.blur();
        await qa.selectByText('نوع عملیات', 'تخصیص تنخواه', w);
        return out;
      })()`);
      const expList = expenses.filter(t => t.includes('هزینه') || /^[58]/.test(t.split(' — ')[0]));
      E(`phase7 petty: expense options=${expList.length} — ${expList.slice(0, 4).join(' | ')}`);

      const makePetty = (i, type, amount, desc, expText) => qa(`(async () => {
        const qa = window.__qa; const w = qa.win('تنخواه');
        await qa.selectByText('نوع عملیات', ${JSON.stringify(type)}, w);
        ${type === 'هزینه از تنخواه' && expText ? `await qa.pick('حساب هزینه (با جستجو)', ${JSON.stringify(expText)}, w);` : ''}
        const amt = qa.field('مبلغ (ریال)', w); if (amt) qa.setVal(amt, ${JSON.stringify(String(amount))});
        qa.setInput('تاریخ', ${JSON.stringify(dateFor(i))}, w);
        const d = qa.field('شرح', w); if (d) qa.setVal(d, ${JSON.stringify(desc)});
        await qa.click('ثبت', w);
        const t = await qa.toastWait('ثبت شد', 1200).catch(() => ({ text: '(toast miss)' }));
        return { ok: t.text.includes('سند شماره'), toast: t.text };
      })()`);

      let created = 0;
      const bStart0 = Date.now();
      for (let i = slot.petty; i < COUNT && (Date.now() - start) < TIMEBOX; i++) {
        const t0 = Date.now();
        try {
          let type, amount, desc, expText = '';
          if (i === 0) { type = 'تخصیص تنخواه'; amount = 200_000_000; desc = 'تخصیص تنخواه‌گردان آزمون فاز ۷ — از بانک'; }
          else if (i < COUNT - 1) {
            type = 'هزینه از تنخواه';
            amount = 500_000 + ((i * 4721) % 2_500_000);
            /* جستجو با کد کوتاه حساب — الگوی اثبات‌شده در smoke6 */
            expText = (expList[(i - 1) % Math.max(1, expList.length)] || '').split(' — ')[0];
            desc = `هزینه از تنخواه — آزمون فاز ۷ شماره ${i}`;
          } else {
            type = 'تسویه / برگشت مابقی'; desc = 'تسویه مانده تنخواه — پایان آزمون فاز ۷';
            const balFa = await qa(`(async () => {
              const qa = window.__qa; const w = qa.win('تنخواه');
              const b = w.querySelector('.hint-box b');
              return b ? qa.norm(b.textContent) : '';
            })()`);
            const digits = toEn(balFa).replace(/[^\d]/g, '');
            amount = Number(digits) || 0;
            if (!amount) { E('petty settle: balance is 0/unknown — ending petty'); break; }
          }
          const r = await makePetty(i, type, amount, desc, expText);
          if (!r.ok) throw new Error('toast not ok: ' + r.toast);
          slot.petty += 1; created += 1;
          if (created % 10 === 0 || created === 1) E(`petty[${slot.petty}] ${type} ${amount} in ${Date.now() - t0}ms — toast: ${r.toast.slice(0, 70)}`);
        } catch (e) {
          const msg = String(e.message || e).slice(0, 180);
          slot.failed.push({ kind: 'petty', i, msg, at: new Date().toISOString() });
          E(`petty[${i}] FAILED: ${msg}`);
          if (slot.failed.filter(f => f.at > new Date(Date.now() - 60000).toISOString()).length > 12) { E('too many failures — abort'); break; }
        }
        saveState(path.join(QA_ROOT, 'state.json'), st);
      }
      await qa(`new Promise(r => setTimeout(r, 2200))`).catch(() => {});
      slot.timing.petty = { batchMs: Date.now() - bStart0, createdThisBatch: created };
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== PHASE7 petty END — state=${slot.petty}/${COUNT} ===`);
      pushEvidence('petty');
      return;
    }

    /* ---------- تولید ---------- */
    if (KIND === 'production') {
      /* منو: «تولید و ریسیپی» · عنوان پنجره: «تولید و ریسیپی (بند ۲۲)» */
      await qa(`(async () => {
        const qa = window.__qa;
        const dash = qa.win('داشبورد');
        if (dash) { const x = [...dash.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
        if (!qa.win('تولید و ریسیپی (بند ۲۲)')) {
          await qa.menu('تولید و ریسیپی');
          await qa.wait(() => qa.win('تولید و ریسیپی (بند ۲۲)'), 10000, 200);
        }
        return qa.win('تولید و ریسیپی (بند ۲۲)') ? 'win-open' : 'open-failed';
      })()`);
      const makeProd = (i, qty) => qa(`(async () => {
        const qa = window.__qa; const w = qa.win('تولید و ریسیپی (بند ۲۲)');
        await qa.pick('محصول (با ریسیپی)', 'محصول نهایی تجهیز آزمون ۸', w);
        const qt = qa.field('مقدار تولید', w); if (qt) qa.setVal(qt, ${JSON.stringify(String(qty))});
        const oh = qa.field('سربار واقعی (٪ از بهای مواد)', w); if (oh) qa.setVal(oh, '15');
        const src = qa.field('انبار مبدأ مواد (حواله مصرف از اینجا)', w);
        if (src && src.tagName === 'SELECT') {
          const so = [...src.options].find(o => qa.norm(o.textContent).includes('انبار مرکزی'));
          if (so) qa.setSel(src, so.value);
        }
        const dst = qa.field('انبار مقصد محصول (رسید محصول به اینجا)', w);
        if (dst && dst.tagName === 'SELECT') {
          const ddo = [...dst.options].find(o => qa.norm(o.textContent).includes('محصول نهایی'));
          if (ddo) qa.setSel(dst, ddo.value);
        }
        qa.setInput('تاریخ', ${JSON.stringify(dateFor(i))}, w);
        const d = qa.field('شرح', w); if (d) qa.setVal(d, ${JSON.stringify('دستور تولید آزمون فاز ۷ — شماره ' + (i + 1))});
        await qa.click('ثبت دستور تولید', w);
        const t = await qa.toastWait('تولید شماره', 1500).catch(() => ({ text: '(toast miss)' }));
        return { ok: t.text.includes('ثبت شد'), toast: t.text };
      })()`);

      let created = 0;
      const bStart0 = Date.now();
      for (let i = slot.production; i < COUNT && (Date.now() - start) < TIMEBOX; i++) {
        const t0 = Date.now();
        let qty = 3 + ((i * 7) % 20);
        try {
          let r = await makeProd(i, qty);
          if (!r.ok && r.toast.includes('قانون‌مند نیست')) {
            qty = 1; /* موجودی ناکافی → مقدار کوچک‌تر — همچنان از فرم واقعی */
            r = await makeProd(i, qty);
          }
          if (!r.ok) throw new Error('toast not ok: ' + r.toast);
          slot.production += 1; created += 1;
          if (created % 5 === 0 || created === 1) E(`production[${slot.production}] qty=${qty} in ${Date.now() - t0}ms — toast: ${r.toast.slice(0, 90)}`);
        } catch (e) {
          const msg = String(e.message || e).slice(0, 180);
          slot.failed.push({ kind: 'production', i, msg, at: new Date().toISOString() });
          E(`production[${i}] FAILED: ${msg}`);
          if (slot.failed.filter(f => f.at > new Date(Date.now() - 60000).toISOString()).length > 8) { E('too many failures — abort'); break; }
        }
        saveState(path.join(QA_ROOT, 'state.json'), st);
      }
      await qa(`new Promise(r => setTimeout(r, 2200))`).catch(() => {});
      slot.timing.production = { batchMs: Date.now() - bStart0, createdThisBatch: created };
      saveState(path.join(QA_ROOT, 'state.json'), st);
      E(`=== PHASE7 production END — state=${slot.production}/${COUNT} ===`);
      pushEvidence('production');
    }
  });

  saveState(path.join(QA_ROOT, 'state.json'), st);
}

main().catch(e => { E(`PHASE7 ${KIND} CRASHED: ` + (e.message || e)); console.error(e); process.exit(1); });
