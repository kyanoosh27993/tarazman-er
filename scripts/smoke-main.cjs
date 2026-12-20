/* ممیزی v7.1.0 (فرمان مرحله ۹-۱۰) + ممیزی v7.2.0 (P0-01/P0-02/P1-03/P1-05/P1-06) —
 * smoke-test فرآیند اصلی Electron روی ویندوز واقعی
 * اجرا: npx electron scripts/smoke-main.cjs  (در .github/workflows/release.yml)
 * چه می‌آزماید (headless-safe — بدون تعامل انسانی):
 *  ۱. بوت main.cjs واقعی برنامه (protocol app:// + createWindow)
 *  ۲. ساخت پنجره و بارگذاری app://local/index.html (خروجی build باید موجود باشد)
 *  ۳. پل preload: window.tarazmanVault باید در renderer تعریف شده باشد
 *  ۴. IPC واقعی: vault:read از renderer صدا زده می‌شود و پاسخ ok برمی‌گردد
 *  ۵. گارد مسیر: درخواست app://local/..%2f..%2fsecret → باید 403 بگیرد (A-01 روی پروتکل واقعی)
 *  ۶. P0-01 — BACKUP_ROUNDTRIP: ذخیره پشتیبان از renderer → رمزنگاری DPAPI واقعی در ویندوز →
 *     خواندن با backup:read → رمزگشایی و تطابق بایت‌به‌بایت payload
 *  ۷. P0-01 — BACKUP_NAME_GUARD: نام‌های مخرب (.. / مطلق / الگوی ناهمخوان) رد می‌شوند
 *  ۸. P0-01 — BACKUP_PLAINTEXT_COMPAT: فایل plaintext قدیمی هم خوانده می‌شود (encrypted=false)
 *  ۹. P1-06 — IPC_SENDER_REJECT: پنجرهٔ دوم با origin بیگانه از هر دو IPC جدید رد می‌شود
 * ۱۰. P1-03 — VAULT_STATUS: وضعیت رمزنگاری vault بدون افشای محتوا (dpapi/encrypted/hasData)
 * ۱۱. P1-05 — STYLE_ATTR_APPLIED + CSP_STYLE_DIRECTIVE: استایل inline واقعاً اعمال می‌شود
 *     (مسیر مسدودساز CSP یعنی setAttribute) و دستورالعمل style-src درست است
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

/* main.cjs باید قبل از ready   require شود تا protocol.registerSchemesAsPrivileged
 * (در ماژول، سطح‌بالا) پیش از app.whenReady اجرا شود — همان ترتیب واقعی اجرای برنامه */
const main = require(path.join(process.cwd(), 'electron', 'main.cjs'));

app.whenReady().then(async () => {
  let win2 = null;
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

    // P1-03 — vault:status: وضعیت بدون افشای محتوا
    const vstat = await wc.executeJavaScript('window.tarazmanVault.status().then(r => JSON.stringify(r)).catch(e => "ERR:" + e)');
    let vstatOk = false;
    try {
      const vs = JSON.parse(vstat);
      vstatOk = vs.ok === true && typeof vs.dpapi === 'boolean' && typeof vs.encrypted === 'boolean' && typeof vs.hasData === 'boolean' && !('data' in vs);
    } catch {}
    step('VAULT_STATUS', vstatOk, `res=${String(vstat).slice(0, 80)}`);

    /* ---------- موج ۱۰ (v8.0.0) — دیتابیس ردیفی SQLite روی اجرای واقعی ---------- */
    const dbBridgeOk = await wc.executeJavaScript('typeof window.tarazmanDB === "object" && ["readAll","apply","stamp","status","checkpoint"].every(k => typeof window.tarazmanDB[k] === "function") ? 1 : 0');
    step('PRELOAD_DB_BRIDGE', dbBridgeOk === 1, `tarazmanDB=${dbBridgeOk}`);
    const dbStatRaw = await wc.executeJavaScript('window.tarazmanDB.status().then(r => JSON.stringify(r)).catch(e => "ERR:" + e)');
    let dbStat = null;
    try { dbStat = JSON.parse(dbStatRaw); } catch {}
    step('DB_ACTIVE', !!dbStat && dbStat.active === true, `path=${(dbStat?.path || '').split(/[\\/]/).pop()} reason=${dbStat?.reason || '-'}`);
    const DB_DIFF = JSON.stringify({
      upserts: { partners: [
        { id: 'smoke-db-1', ord: 0, payload: JSON.stringify({ id: 'smoke-db-1', code: 'SMOKE-1', title: 'smoke', type: 'customer', nationalId: '6260000000001', phone: '', address: '' }), proj: { date: null, kind: 'customer', no: 'SMOKE-1', ref1: '6260000000001', ref2: null } },
        { id: 'smoke-db-2', ord: 1, payload: JSON.stringify({ id: 'smoke-db-2', code: 'SMOKE-2', title: 'smoke2', type: 'supplier', nationalId: '6260000000002', phone: '', address: '' }), proj: { date: null, kind: 'supplier', no: 'SMOKE-2', ref1: '6260000000002', ref2: null } },
      ] }, deletes: {}, objs: {}, stamp: { appVersion: 'smoke', schemaVersion: 7, savedAt: new Date().toISOString(), instanceId: 'smoke' },
    });
    const dbApplyRes = await wc.executeJavaScript(`window.tarazmanDB.apply(${DB_DIFF}).then(r => JSON.stringify(r)).catch(e => "ERR:" + e)`);
    let dbApply = null;
    try { dbApply = JSON.parse(dbApplyRes); } catch {}
    step('DB_APPLY', !!dbApply && dbApply.ok === true, `err=${dbApply?.error || '-'}`);
    const dbReadRes = await wc.executeJavaScript('window.tarazmanDB.readAll().then(r => JSON.stringify({ ok: r.ok, partners: r.counts && r.counts.partners, seeded: r.seeded })).catch(e => "ERR:" + e)');
    let dbRead = null;
    try { dbRead = JSON.parse(dbReadRes); } catch {}
    step('DB_READ_ALL', !!dbRead && dbRead.ok === true && dbRead.partners >= 2, `partners=${dbRead?.partners} seeded=${dbRead?.seeded}`);
    const dbCleanRes = await wc.executeJavaScript(`window.tarazmanDB.apply(${JSON.stringify({ upserts: {}, deletes: { partners: ['smoke-db-1', 'smoke-db-2'] }, objs: {}, stamp: { appVersion: 'smoke', schemaVersion: 7, savedAt: new Date().toISOString(), instanceId: 'smoke' } })}).then(r => JSON.stringify(r)).catch(e => "ERR:" + e)`);
    let dbClean = null;
    try { dbClean = JSON.parse(dbCleanRes); } catch {}
    step('DB_DELETE', !!dbClean && dbClean.ok === true, `err=${dbClean?.error || '-'}`);
    const dbChkRes = await wc.executeJavaScript('window.tarazmanDB.checkpoint().then(r => JSON.stringify(r)).catch(e => "ERR:" + e)');
    let dbChk = null;
    try { dbChk = JSON.parse(dbChkRes); } catch {}
    step('DB_CHECKPOINT', !!dbChk && dbChk.ok === true, `err=${dbChk?.error || '-'}`);

    // CSP در DOM اعمال شده؟ + دستورالعمل style-src (P1-05)
    const cspContent = await wc.executeJavaScript('(document.querySelector(\'meta[name="Content-Security-Policy"]\') || document.querySelector(\'meta[http-equiv="Content-Security-Policy"]\'))?.getAttribute(\'content\') || ""');
    step('CSP_META', !!cspContent, `len=${(cspContent || '').length}`);
    step('CSP_STYLE_DIRECTIVE', cspContent.includes("style-src 'self' 'unsafe-inline'") && !cspContent.includes('unsafe-eval'),
      `style-src ok=${cspContent.includes("style-src 'self' 'unsafe-inline'")}`);

    // P1-05 — استایل inline واقعاً اعمال می‌شود؟ (مسیر مسدودساز CSP: setAttribute style)
    const styleApplied = await wc.executeJavaScript(`(() => {
      const d = document.createElement('div');
      d.setAttribute('style', 'width: 77px');
      document.body.appendChild(d);
      const w = getComputedStyle(d).width;
      d.remove();
      return w;
    })()`);
    step('STYLE_ATTR_APPLIED', styleApplied === '77px', `computedWidth=${styleApplied}`);
    // خروجی SSR: حداقل یک عنصر با style attribute در DOM زنده (استایل SSR از دست نرفته)
    const ssrStyled = await wc.executeJavaScript('document.querySelector("[style]") ? 1 : 0');
    step('SSR_STYLE_PRESENT', ssrStyled === 1, `count=${ssrStyled}`);

    /* گارد traversal روی پروتکل واقعی (A-01) — ادعای امنیتی دقیق:
       «هیچ محتوایی از فایل خارج از out سرو نمی‌شود». مسیرهایی که بیرون را هدف می‌گیرند
       یا 403 می‌گیرند (encoded ..) یا به‌خاطر prefix '.' داخل out می‌افتند و چون فایل
       نیستند به fallback SPA (index.html) می‌رسند — مثل هر وب‌سرور SPA. */
    const probeStatus = (path) => `(async () => { try { const r = await fetch('app://local${path}'); return r.status; } catch { return -1; } })()`;
    const probeBody = (path) => `(async () => { try { const r = await fetch('app://local${path}'); const t = await r.text(); return t.slice(0, 400); } catch { return 'ERR'; } })()`;
    const sEnc = await wc.executeJavaScript(probeStatus('/..%2f..%2fsecret.txt'));   // encoded خام → گارد raw → 403
    const bodyAbs = await wc.executeJavaScript(probeBody('/etc/passwd'));            // resolve شده → داخل out → SPA یا 403
    const bodyMix = await wc.executeJavaScript(probeBody('/a/../../secret.txt'));   // نیمه-resolve
    const isHtml = (t) => t.includes('<!DOCTYPE html') || t.includes('<html') || t.includes('ترازمان');
    const leak = (t) => t.includes('root:') || t.includes('[boot loader]') || (t !== 'ERR' && !isHtml(t) && t.length > 0 && !t.startsWith('{'));
    step('TRAVERSAL_BLOCKED', sEnc === 403 && !leak(bodyAbs) && !leak(bodyMix),
      `enc=${sEnc} abs-isHtml=${isHtml(bodyAbs)} mix-leak=${leak(bodyMix)}`);

    // اپ JSX رندر شده؟ (محتوای فارسی دسکتاپ)
    const bodyLen = await wc.executeJavaScript('document.body ? document.body.innerText.length : 0');
    step('RENDERER_CONTENT', bodyLen > 0, `innerText=${bodyLen} chars`);

    /* ---------- ممیزی v7.2.0 — پشتیبان‌گیری/بازیابی واقعی روی DPAPI ویندوز ---------- */
    const SMOKE_PAYLOAD = JSON.stringify({
      app: 'tarazman-er', appVersion: 'smoke-v72', schemaVersion: 7,
      exportedAt: new Date().toISOString(), autoBackup: false,
      settings: { theme: 'dark' },
      data: { accounts: [{ id: 'acc-smoke-1', code: '1101', title: 'صندوق' }], sanads: [] },
    });

    // P0-01 — ذخیره از renderer (همان مسیر برنامه) → باید ok و روی ویندوز encrypted=true باشد
    const saveRes = await wc.executeJavaScript(`window.tarazmanBackup.autoSave(${JSON.stringify(SMOKE_PAYLOAD)}).then(r => JSON.stringify(r)).catch(e => "ERR:" + e)`);
    let saved = null;
    try { saved = JSON.parse(saveRes); } catch {}
    step('BACKUP_SAVE', !!saved && saved.ok === true, `encrypted=${saved?.encrypted} count=${saved?.count} err=${saved?.error || saveRes.slice(0, 40)}`);

    // P0-01 — فهرست: فایل جدید با نشان encrypted باید باشد
    const listRes = await wc.executeJavaScript('window.tarazmanBackup.list().then(r => JSON.stringify({ ok: r.ok, n: r.files.length, status: r.status })).catch(e => "ERR:" + e)');
    let listed = null;
    try { listed = JSON.parse(listRes); } catch {}
    step('BACKUP_LIST', !!listed && listed.ok === true && listed.n > 0, `files=${listed?.n} lastOk=${!!listed?.status?.lastOkAt}`);

    // P0-01 — read: رمزگشایی واقعی + تطابق بایت‌به‌بایت
    if (saved && saved.ok) {
      const savedName = path.basename(String(saved.path || ''));
      const readRes = await wc.executeJavaScript(`window.tarazmanBackup.read(${JSON.stringify(savedName)}).then(r => JSON.stringify(r)).catch(e => "ERR:" + e)`);
      let read = null;
      try { read = JSON.parse(readRes); } catch {}
      const match = read && read.ok && read.json === SMOKE_PAYLOAD;
      step('BACKUP_ROUNDTRIP', match === true, `encrypted=${read?.encrypted} byteMatch=${match} err=${read?.error || readRes.slice(0, 40)}`);

      // P0-01 — نام‌های مخرب باید رد شوند
      const guardCases = ['../vault-store.txt', '..\\\\..\\\\evil.json', 'backup-status.json', 'tarazman-auto-x.txt', '/abs/path.json', 'tarazman-auto-.json'];
      const guardResults = [];
      for (const nm of guardCases) {
        const r = await wc.executeJavaScript(`window.tarazmanBackup.read(${JSON.stringify(nm)}).then(x => JSON.stringify(x)).catch(e => "ERR:" + e)`);
        let okBad = false;
        try { const parsed = JSON.parse(r); okBad = parsed && parsed.ok === false && typeof parsed.error === 'string'; } catch {}
        guardResults.push(`${nm}=>${okBad ? 'rejected' : 'ACCEPTED!'}`);
        if (!okBad) failed = true;
      }
      step('BACKUP_NAME_GUARD', guardResults.every(x => x.endsWith('rejected')), guardResults.join(' | '));

      // P0-01 — سازگاری plaintext قدیمی: فایل بدون هدر enc:v1 خوانده می‌شود (encrypted=false)
      const userData = app.getPath('userData');
      const backupDir = path.join(userData, 'auto-backups');
      try { fs.mkdirSync(backupDir, { recursive: true }); } catch {}
      const plainName = `tarazman-auto-19991231T235959-${Date.now() % 1000}Z.json`; // نام مطابق الگوی مجاز (فقط stamp ISO)
      const PLAIN_PAYLOAD = JSON.stringify({ app: 'tarazman-er', appVersion: 'legacy-plain', data: { accounts: [{ id: 'p1' }], sanads: [] }, settings: {} });
      fs.writeFileSync(path.join(backupDir, plainName), PLAIN_PAYLOAD, 'utf8');
      const plainRes = await wc.executeJavaScript(`window.tarazmanBackup.read(${JSON.stringify(plainName)}).then(r => JSON.stringify(r)).catch(e => "ERR:" + e)`);
      let plain = null;
      try { plain = JSON.parse(plainRes); } catch {}
      step('BACKUP_PLAINTEXT_COMPAT', !!plain && plain.ok === true && plain.encrypted === false && plain.json === PLAIN_PAYLOAD,
        `ok=${plain?.ok} encrypted=${plain?.encrypted} err=${plain?.error || plainRes.slice(0, 40)}`);
      try { fs.unlinkSync(path.join(backupDir, plainName)); } catch {}

      /* S-01 (مأموریت QA v7.2.0) — گارد لینک: Symbolic Link (لینوکس) و Junction/لینک (ویندوز)
         هیچ لینکی نباید از مسیر backup:read خوانده شود — حتی لینک به فایل داخل پوشه. */
      try {
        const linkResults = [];
        const outsideDir = path.join(path.dirname(backupDir), 'smoke-outside-dir');
        fs.mkdirSync(outsideDir, { recursive: true });
        const outsideFile = path.join(outsideDir, 'secret.json');
        fs.writeFileSync(outsideFile, '{"data":{"evil":true}}', 'utf8');
        const innerFile = path.join(backupDir, 'tarazman-auto-20020101T000000Z.json');
        fs.writeFileSync(innerFile, JSON.stringify({ app: 'tarazman-er', data: { accounts: [] }, settings: {} }), 'utf8');
        const readRej = async (nm) => {
          const r = await wc.executeJavaScript(`window.tarazmanBackup.read(${JSON.stringify(nm)}).then(x => JSON.stringify(x)).catch(e => "ERR:" + e)`);
          try { const p = JSON.parse(r); return p && p.ok === false; } catch { return false; }
        };
        if (process.platform === 'win32') {
          const { execSync } = require('child_process');
          const jn = path.join(backupDir, 'tarazman-auto-20010101T000000Z.json');
          execSync(`cmd /c mklink /J "${jn}" "${outsideDir}"`);
          linkResults.push('junction=>' + (await readRej(path.basename(jn)) ? 'rejected' : 'ACCEPTED!'));
          const sl = path.join(backupDir, 'tarazman-auto-20030101T000000Z.json');
          try {
            execSync(`cmd /c mklink "${sl}" "${outsideFile}"`);
            linkResults.push('symlink=>' + (await readRej(path.basename(sl)) ? 'rejected' : 'ACCEPTED!'));
          } catch (e2) {
            linkResults.push('symlink-create-skipped(' + String(e2.message || e2).slice(0, 30) + ')'); // مجوز لینک — Junction الزامی پوشش شد
          }
          try { fs.rmSync(jn, { force: true }); } catch {}
          try { fs.rmSync(sl, { force: true }); } catch {}
        } else {
          fs.symlinkSync(innerFile, path.join(backupDir, 'tarazman-auto-20040101T000000Z.json'), 'file');
          linkResults.push('symlink-in=>' + (await readRej('tarazman-auto-20040101T000000Z.json') ? 'rejected' : 'ACCEPTED!'));
          fs.symlinkSync(outsideFile, path.join(backupDir, 'tarazman-auto-20050101T000000Z.json'), 'file');
          linkResults.push('symlink-out=>' + (await readRej('tarazman-auto-20050101T000000Z.json') ? 'rejected' : 'ACCEPTED!'));
          try { fs.unlinkSync(path.join(backupDir, 'tarazman-auto-20040101T000000Z.json')); } catch {}
          try { fs.unlinkSync(path.join(backupDir, 'tarazman-auto-20050101T000000Z.json')); } catch {}
        }
        try { fs.rmSync(outsideDir, { recursive: true, force: true }); } catch {}
        try { fs.unlinkSync(innerFile); } catch {}
        step('BACKUP_LINK_GUARD', linkResults.every(x => x.endsWith('rejected')) && linkResults.length > 0, linkResults.join(' | '));
      } catch (e3) {
        step('BACKUP_LINK_GUARD', false, 'setup: ' + String(e3.message || e3).slice(0, 80));
      }
    } else {
      step('BACKUP_ROUNDTRIP', false, 'save failed — read not attempted');
      step('BACKUP_NAME_GUARD', false, 'save failed — guard not attempted');
      step('BACKUP_PLAINTEXT_COMPAT', false, 'save failed — compat not attempted');
    }

    /* P1-06 — رد فرستنده بیگانه: پنجرهٔ دوم با همان preload اما origin غیر app://local
       هر دو IPC جدید (backup:read و vault:status) باید ok=false «sender رد شد» بدهند */
    win2 = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, preload: path.join(process.cwd(), 'electron', 'preload.cjs') } });
    await win2.loadURL('data:text/html,<h1>foreign-origin</h1>');
    await new Promise(r => setTimeout(r, 800));
    const rej1 = await win2.webContents.executeJavaScript('window.tarazmanBackup.read("x.json").then(r => JSON.stringify(r)).catch(e => "ERR:" + e)');
    const rej2 = await win2.webContents.executeJavaScript('window.tarazmanVault.status().then(r => JSON.stringify(r)).catch(e => "ERR:" + e)');
    const rej3 = await win2.webContents.executeJavaScript('window.tarazmanDB.apply({}).then(r => JSON.stringify(r)).catch(e => "ERR:" + e)');
    const isRejected = (s) => { try { const p = JSON.parse(s); return p.ok === false && String(p.error).includes('sender'); } catch { return false; } };
    step('IPC_SENDER_REJECT', isRejected(rej1) && isRejected(rej2) && isRejected(rej3), `backup:read=${isRejected(rej1)} vault:status=${isRejected(rej2)} db:apply=${isRejected(rej3)}`);

    done(failed ? 1 : 0);
  } catch (e) {
    log.push('SMOKE_FAIL ' + (e && e.message));
    done(1);
  } finally {
    if (win2) { try { win2.destroy(); } catch {} }
  }
});
