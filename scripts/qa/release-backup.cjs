/* نشست نهایی پیش از ریلیز — پشتیبان JSON واقعی از مسیر واقعی UI (دکمه «خروجی JSON» تنظیمات)
 * + استخراج شمارش حقیقت از vault برای یادداشت ریلیز. هیچ تزریق داده — فقط خواندن/کلیک واقعی. */
'use strict';
const path = require('path');
const { withSession, qlog } = require('./session.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  E('=== RELEASE-BACKUP EXPORT START — خروجی JSON واقعی از UI ===');
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'release-backup', password: 'TarazmanQA1405' }, async (cdp) => {
    /* کلیک واقعی دکمه «خروجی JSON» در ماژول تنظیمات */
    const r = await cdp.eval(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('تنظیمات', 'تنظیمات');
      const sw = qa.win('تنظیمات');
      const btn = [...sw.querySelectorAll('button')].find(b => qa.norm(b.textContent).includes('خروجی JSON'));
      if (!btn) return 'no-export-button';
      btn.click();
      await qa.sleep(2500);
      return 'clicked';
    })()`);
    E('release-backup: ' + JSON.stringify(r));
  });
  E('=== RELEASE-BACKUP EXPORT END ===');
}

main().catch(e => { E('RELEASE-BACKUP CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
