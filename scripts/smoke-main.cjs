/* ممیزی v7.1.0 (فرمان مرحله ۹-۱۰) — smoke-test فرآیند اصلی Electron روی ویندوز واقعی
 * اجرا: npx electron scripts/smoke-main.cjs  (در .github/workflows/release.yml)
 * چه می‌آزماید (headless-safe — بدون تعامل انسانی):
 *  ۱. بوت main.cjs واقعی برنامه (protocol app:// + createWindow)
 *  ۲. ساخت پنجره و بارگذاری app://local/index.html (خروجی build باید موجود باشد)
 *  ۳. پل preload: window.tarazmanVault باید در renderer تعریف شده باشد
 *  ۴. IPC واقعی: vault:read از renderer صدا زده می‌شود و پاسخ ok برمی‌گردد
 *  ۵. گارد مسیر: درخواست app://local/../../secret → باید 403 بگیرد (A-01 روی پروتکل واقعی)
 * خروجی: smoke-main.log (شواهد TEST-EVIDENCE) + کد خروج ۰/۱ */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const log = [];
let failed = false;
const done = (code) => {
  try { fs.writeFileSync(path.join(process.cwd(), 'smoke-main.log'), log.join('\n')); } catch {}
  app.exit(code);
};
const step = (name, ok, detail = '') => {
  log.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed = true;
};

process.on('uncaughtException', (e) => { log.push('UNCAUGHT ' + (e && e.message)); done(1); });

/* main.cjs باید قبل از ready	require شود تا protocol.registerSchemesAsPrivileged
 * (در ماژول، سطح‌بالا) پیش از app.whenReady اجرا شود — همان ترتیب واقعی اجرای برنامه */
const main = require(path.join(process.cwd(), 'electron', 'main.cjs'));

app.whenReady().then(async () => {
  try {
    await new Promise(r => setTimeout(r, 7000)); // فرصت بارگذاری index.html

    const wins = BrowserWindow.getAllWindows();
    step('BOOT', wins.length > 0, `windows=${wins.length}`);

    const wc = wins[0]?.webContents;
    if (!wc) { done(1); return; }

    const url = wc.getURL();
    step('APP_URL', url.startsWith('app://local'), `url=${url.slice(0, 60)}`);

    // پل preload در renderer موجود است؟
    const hasBridge = await wc.executeJavaScript('typeof window.tarazmanVault === "object" && typeof window.tarazmanVault.read === "function" ? 1 : 0');
    step('PRELOAD_BRIDGE', hasBridge === 1, `tarazmanVault=${hasBridge}`);

    // IPC واقعی از داخل renderer (مثل کد برنامه): vault:read
    const ipcOk = await wc.executeJavaScript('window.tarazmanVault.read().then(r => r && r.ok ? 1 : 0).catch(() => 0)');
    step('IPC_VAULT_READ', ipcOk === 1, `ok=${ipcOk}`);

    // CSP در DOM اعمال شده؟
    const hasCsp = await wc.executeJavaScript('document.querySelector(\'meta[name="Content-Security-Policy"]\') ? 1 : (document.querySelector(\'meta[http-equiv="Content-Security-Policy"]\') ? 2 : 0)');
    step('CSP_META', hasCsp > 0, `mode=${hasCsp === 2 ? 'http-equiv' : hasCsp === 1 ? 'name' : 'missing'}`);

    /* گارد traversal روی پروتکل واقعی (A-01) — سه مرز WHATWG پوشش داده می‌شود:
       ۱. fetch خودش ../.. را به /etc/passwd resolve می‌کند (مرز ۱: normalize خود URL)
       ۲. شکل encoded ..%2f خام می‌رسد → raw-url guard ما 403 می‌دهد (مرز ۲)
       ۳. مسیر resolve شده /etc/passwd خارج از out است → isInsideDirectory 403 (مرز ۳)
       هر سه باید != 200 باشند؛ 200 یعنی نشت. */
    const probe = (path) => `(async () => { try { const r = await fetch('app://local${path}'); return r.status; } catch { return -1; } })()`;
    const sAbs = await wc.executeJavaScript(probe('/etc/passwd'));            // حمله پس از resolve خود fetch
    const sEnc = await wc.executeJavaScript(probe('/..%2f..%2fsecret.txt'));  // حمله encoded خام
    const sMix = await wc.executeJavaScript(probe('/a/../../secret.txt'));  // مخلوط (نیمه-resolve)
    step('TRAVERSAL_BLOCKED', sAbs === 403 && sEnc === 403 && sMix !== 200, `abs=/etc=${sAbs} enc=${sEnc} mix=${sMix}`);

    // اپ JSX رندر شده؟ (محتوای فارسی دسکتاپ)
    const bodyLen = await wc.executeJavaScript('document.body ? document.body.innerText.length : 0');
    step('RENDERER_CONTENT', bodyLen > 0, `innerText=${bodyLen} chars`);

    done(failed ? 1 : 0);
  } catch (e) {
    log.push('SMOKE_FAIL ' + (e && e.message));
    done(1);
  }
});
