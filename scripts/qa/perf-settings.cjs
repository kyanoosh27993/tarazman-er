/* تنظیمات عملکردی از مسیر واقعی UI — تصمیم شماره ۴ دفتر QA:
 * ۱) خاموش‌کردن انیمیشن‌ها (کلید واقعی تنظیمات)  ۲) کاهش شدت بلور به ۴
 * سپس تأیید ذخیره با خواندن مجدد کنترل‌ها */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'perf-settings', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    const r = await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('تنظیمات', 'تنظیمات');
      await qa.sleep(500);
      const win = qa.win('تنظیمات');
      if (!win) throw new Error('settings window not open');
      /* ۱) کلید واقعی انیمیشن (aria-label=انیمیشن) — اگر روشن است خاموش کن */
      const sw = [...win.querySelectorAll('button.switch')].find(b => (b.getAttribute('aria-label') || '') === 'انیمیشن');
      let animAction = 'not-found';
      if (sw) {
        if (sw.classList.contains('on')) { sw.click(); await qa.sleep(400); animAction = 'turned-off'; }
        else animAction = 'already-off';
      }
      /* ۲) اسلایدر بلور — input range در کنار «شدت بلور شیشه» */
      let blurAction = 'not-found';
      const blurSpan = [...win.querySelectorAll('span.muted')].find(s => s.textContent.includes('شدت بلور'));
      if (blurSpan) {
        const field = blurSpan.closest('.field');
        const rng = field ? field.querySelector('input[type="range"]') : null;
        if (rng) { qa.setVal(rng, '4'); await qa.sleep(300); blurAction = 'set-4'; }
      }
      /* تأیید از کنترل واقعی */
      const sw2 = [...win.querySelectorAll('button.switch')].find(b => (b.getAttribute('aria-label') || '') === 'انیمیشن');
      const rng2 = blurSpan?.closest('.field')?.querySelector('input[type="range"]');
      return { animAction, blurAction, animNow: sw2 ? sw2.classList.contains('on') : null, blurNow: rng2 ? rng2.value : null };
    })()`);
    E('PERF-SETTINGS RESULT: ' + JSON.stringify(r));
    console.log('SETTINGS:', JSON.stringify(r));
    const st = loadState(path.join(QA_ROOT, 'state.json'));
    st.decisions = st.decisions || [];
    st.decisions.push({ id: 'perf-settings-1405', at: new Date().toISOString(), note: 'انیمیشن خاموش + بلور ۴ برای فازهای ثبت انبوه — از کنترل واقعی UI (تصمیم عملیاتی مشابه بستن داشبورد)' });
    saveState(path.join(QA_ROOT, 'state.json'), st);
  });
}

main().catch(e => { E('PERF-SETTINGS CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
