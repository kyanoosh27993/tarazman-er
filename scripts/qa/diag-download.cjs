/* تشخیص: مسیر واقعی دانلود «خروجی JSON» در دسکتاپ + وضعیت فهرست طرف‌حساب‌ها */
'use strict';
const path = require('path');
const fs = require('fs');
const { withSession, qlog } = require('./session.cjs');
const { loadState, saveState } = require('./cdp.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

async function main() {
  const before = Date.now() - 5000;
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9224, repoDir: REPO, label: 'diag-dl' }, async (cdp) => {
    /* فهرست طرف‌حساب‌ها — چه ردیفی مانده؟ */
    await cdp.eval(`window.__qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها')`);
    const rows = await cdp.eval(`(async () => {
      const qa = window.__qa; const w = qa.win('طرف حساب‌ها');
      await qa.sleep(400);
      return [...w.querySelectorAll('table.table tbody tr')].filter(tr => tr.offsetParent !== null).map(tr => {
        const tds = [...tr.querySelectorAll('td')].map(td => td.textContent.trim());
        return tds.slice(0, 3).join(' | ') || tr.textContent.trim().slice(0, 80);
      });
    })()`);
    E(`partners-rows-now: ${JSON.stringify(rows)}`);

    /* خروجی JSON — و ردیابی دقیق مسیر دانلود */
    const dlInfo = await cdp.eval(`(async () => {
      const qa = window.__qa; const w = qa.win('تنظیمات');
      if (!w) { await qa.menu('تنظیمات'); await qa.wait(() => qa.win('تنظیمات'), 8000, 200); }
      const w2 = qa.win('تنظیمات');
      const panel = qa.panel('پشتیبان‌گیری داده‌ها', w2);
      await qa.click('خروجی JSON', panel);
      await qa.sleep(3000);
      return { toast: qa.toast() };
    })()`);
    E(`json-export-click: ${JSON.stringify(dlInfo)}`);
  });
  /* جستجوی فایل تازه در کل مسیرهای محتمل */
  const candidates = [
    path.join(QA_ROOT, 'profile', 'Downloads'),
    path.join(QA_ROOT, 'profile', '.config', 'tarazman-er', 'Downloads'),
    '/home/z/Downloads',
    path.join(REPO),
  ];
  for (const dir of candidates) {
    try {
      const hits = fs.readdirSync(dir).filter(f => f.startsWith('tarazman-er-backup')).map(f => {
        const p = path.join(dir, f);
        const s = fs.statSync(p);
        return `${p} (${s.size}B, mtime=${s.mtime.toISOString()})`;
      });
      if (hits.length) E(`download-found-in ${dir}: ${hits.join(', ')}`);
    } catch {}
  }
  /* جستجوی عمومی: هر فایل json جدید در ۵ دقیقه اخیر در qa-run و repo و home */
  const seen = [];
  const walk = (dir, depth) => {
    if (depth > 3) return;
    let items = [];
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const it of items) {
      if (it.name.startsWith('.')) continue;
      const p = path.join(dir, it.name);
      try {
        if (it.isDirectory()) walk(p, depth + 1);
        else if (it.name.endsWith('.json') && fs.statSync(p).mtimeMs > before) seen.push(p);
      } catch {}
    }
  };
  walk(QA_ROOT, 0); walk('/home/z/Downloads', 0); walk(REPO, 0);
  E(`fresh-json-files-since-start: ${JSON.stringify(seen.slice(0, 10))}`);
}

main().catch(e => { E('DIAG FAILED: ' + (e.message || e)); console.error(e); process.exit(1); });
