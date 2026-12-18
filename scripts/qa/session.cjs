/* اجرای یک نشست QA: بوت واقعی Electron با پروفایل مستقل (HOME جدا) + اتصال CDP +
 * تزریق لایه کمکی DOM + باز کردن قفل (مسیر واقعی قفل برنامه) + اجرای فاز + بستن تمیز */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Cdp, findPageTarget } = require('./cdp.cjs');
const { SOURCE } = require('./page-helpers.cjs');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** منطق باز کردن قفل — از مسیر واقعی UI قفل برنامه (بدون دور زدن) */
async function unlock(cdp, password) {
  return cdp.eval(`(async () => {
    const qa = window.__qa;
    await qa.wait(() => !document.body.textContent.includes('در حال بارگذاری ترازمان'), 45000, 300);
    if (!document.body.textContent.includes('برنامه قفل است')) return 'not-locked';
    const setupBtn = qa.btn('ثبت رمز و ورود');
    if (setupBtn) {
      qa.setInput('رمز جدید', ${JSON.stringify(password)});
      qa.setInput('تکرار رمز جدید', ${JSON.stringify(password)});
      await qa.click('ثبت رمز و ورود');
    } else {
      qa.setInput('رمز ورود', ${JSON.stringify(password)});
      await qa.click('ورود');
    }
    await qa.wait(() => !document.body.textContent.includes('برنامه قفل است'), 12000, 250);
    return 'unlocked';
  })()`);
}

async function withSession(opts, fn) {
  const { qaHome, cdpPort = 9223, repoDir = process.cwd(), label = 'session' } = opts;
  fs.mkdirSync(qaHome, { recursive: true });
  const logDir = path.join(qaHome, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const out = fs.openSync(path.join(logDir, `app-${stamp}.log`), 'a');
  const err = fs.openSync(path.join(logDir, `app-err-${stamp}.log`), 'a');

  const xvfb = spawn('Xvfb', [':98', '-screen', '0', '1440x900x24'], { stdio: 'ignore' });
  await sleep(1300);
  const electron = spawn('npx', ['electron', '.', '--remote-debugging-port=' + String(cdpPort)], {
    cwd: repoDir,
    env: { ...process.env, HOME: qaHome, DISPLAY: ':98', ELECTRON_DISABLE_SANDBOX: '1' },
    stdio: ['ignore', out, err],
  });
  let cdp = null;
  try {
    const target = await findPageTarget(cdpPort, 60);
    cdp = new Cdp(target.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.eval(SOURCE);
    const unlocked = await unlock(cdp, opts.password || 'TarazmanQA1405');
    console.log('[session]', label, '→ unlock:', unlocked);
    await fn(cdp);
    return true;
  } finally {
    if (cdp) cdp.close();
    /* بستن تمیز: SIGTERM → فرصت flush نوشتن vault (persist) → اگر مرد، SIGKILL */
    try { electron.kill('SIGTERM'); } catch {}
    await sleep(2800);
    try { electron.kill('SIGKILL'); } catch {}
    try { xvfb.kill('SIGTERM'); } catch {}
    fs.closeSync(out); fs.closeSync(err);
  }
}

/** ثبت رخداد در log نشست + خروجی استاندارد */
function qlog(file, line) {
  const ts = new Date().toISOString();
  require('fs').mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `[${ts}] ${line}\n`);
  console.log('[qa]', line);
}

module.exports = { withSession, unlock, qlog, sleep };
