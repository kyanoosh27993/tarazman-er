/* پروفایل CPU در سکون — ۵ ثانیه بدون هیچ تعامل: چه چیزی CPU را در حالت بی‌کاری می‌سوزاند؟ */
'use strict';
const { execSync } = require('child_process');
const path = require('path');
const { withSession, qlog } = require('./session.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-run';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

function procs() {
  try { return execSync('ps -eo pid,pcpu,rss,args --sort=-pcpu | grep -i electron | grep -v grep | head -5').toString(); }
  catch { return '(ps fail)'; }
}

async function main() {
  E('=== IDLE-PROFILE START ===');
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9223, repoDir: REPO, label: 'idle-profile', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(async () => {
      const qa = window.__qa;
      const w = qa.win('داشبورد');
      if (w) { const x = [...w.querySelectorAll('button')].find(b => b.title === 'بستن'); if (x) x.click(); await qa.sleep(400); }
      await qa.openWin('طرف حساب‌ها', 'طرف حساب‌ها');
      return 'open';
    })()`);
    await qa('new Promise(r => setTimeout(r, 2000))');
    E('processes at idle:\n' + procs());

    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('Profiler.start');
    await qa('new Promise(r => setTimeout(r, 5000))'); /* ۵ ثانیه سکون کامل */
    const prof = await cdp.send('Profiler.stop');
    const nodes = prof.profile.nodes;
    const agg = new Map();
    for (const s of prof.profile.samples || []) {
      const n = nodes.find(x => x.id === s);
      if (!n) continue;
      const cf = n.callFrame;
      const key = `${cf.functionName || '(anon)'} @ ${(cf.url || '').replace(/^.*\//, '')}`;
      agg.set(key, (agg.get(key) || 0) + 1);
    }
    const total = [...agg.values()].reduce((a, b) => a + b, 0);
    const top = [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)
      .map(([k, v]) => `${(v * 100 / total).toFixed(1)}% ${k}`);
    E(`IDLE-PROFILE samples=${total}:`);
    for (const t of top) E('  ' + t);
    console.log(top.join('\n'));
  });
  E('=== IDLE-PROFILE END ===');
}

main().catch(e => { E('IDLE-PROFILE CRASHED: ' + (e.message || e)); console.error(e); process.exit(1); });
