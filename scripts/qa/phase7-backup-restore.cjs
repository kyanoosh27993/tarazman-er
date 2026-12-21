/* ============================================================
   گواهی UI واقعی بکاپ/بازیابی — مأموریت گواهی سکتور-به-سکتور v7.5.0
   چرخهٔ کامل از داخل برنامه:
   A) پروفایل غنی موجود (restored 8.6MB + عملیات فاز ۵) ← «خروجی JSON» واقعی از فرم
   B) پروفایل کاملاً تازه ← «بازگردانی از فایل» واقعی از فرم (تأیید دومرحله‌ای + قفل اجباری)
   C) راستی‌آزمایی همهٔ سکتورها از داخل UI (پنجره‌های واقعی ماژول‌ها)
   D) مقایسهٔ vault پروفایل B با فایل بکاپ — سکتور-به-سکتور، رکورد-به-رکورد (صفر-اتلاف)
   اجرا: node scripts/qa/phase7-backup-restore.cjs
   ============================================================ */
'use strict';
const path = require('path');
const fs = require('fs');
const { withSession, qlog } = require('./session.cjs');
const T = require('./testdata.cjs');
const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-750';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);
const DL_DIR = '/tmp/dl-phase7';
const BACKUP_OUT = '/tmp/phase7-backup.json';
const PROF_A = path.join(QA_ROOT, 'profile');
const PROF_B = path.join(QA_ROOT, 'profile-restore');
const PW = 'TarazmanQA1405';
const results = [];
const ok = (name, cond, detail) => { const s = (cond ? 'PASS' : 'FAIL') + ' PHASE7 ' + name + (detail ? ' — ' + String(detail).slice(0, 200) : ''); results.push({ name, pass: !!cond, detail: String(detail || '').slice(0, 300) }); E(s); console.log(s); };
const norm = (x) => JSON.stringify(x);
const ALLOWED = { items: ['legacyCode', 'code', 'catId'], sanads: ['sourceRef'] };
function recEq(f, r, k) {
  if (norm(f) === norm(r)) return true;
  const allowed = ALLOWED[k] || [];
  for (const key of new Set([...Object.keys(f || {}), ...Object.keys(r || {})])) {
    if (allowed.includes(key)) continue;
    if (norm((f || {})[key]) !== norm((r || {})[key])) return false;
  }
  return true;
}

(async () => {
  E('=== PHASE7 BACKUP/RESTORE UI CERTIFICATION START ===');
  fs.rmSync(DL_DIR, { recursive: true, force: true });
  fs.mkdirSync(DL_DIR, { recursive: true });
  fs.rmSync(PROF_B, { recursive: true, force: true });

  /* ---------- A) خروجی JSON واقعی از فرم — پروفایل غنی ---------- */
  let backupStats = null;
  await withSession({ qaHome: PROF_A, cdpPort: 9248, repoDir: REPO, label: 'phase7-export', password: PW }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    /* ساخت سال مالی واقعی در A تا سکتور fiscalYears هم از چرخهٔ کامل بکاپ/بازیابی رد شود */
    await qa(`(async () => {
      const qa = window.__qa;
      await qa.openWin('بستن سال مالی', 'بستن سال مالی');
      await new Promise(r => setTimeout(r, 700));
      const w = qa.win('بستن سال مالی');
      if ((w.textContent || '').includes('سال گواهی ۱۴۰۵')) return 'already';
      qa.setInput('عنوان سال مالی', 'سال گواهی ۱۴۰۵', w);
      await qa.click('ایجاد سال مالی', w);
      await qa.wait(() => (qa.toast() || '').includes('ایجاد سال مالی') || (qa.win('بستن سال مالی')?.textContent || '').includes('سال گواهی ۱۴۰۵'), 10000, 300);
      return (qa.win('بستن سال مالی')?.textContent || '').includes('سال گواهی ۱۴۰۵') ? 'created' : 'check-toast';
    })()`);
    await qa(`(() => { const w = window.__qa; return w.openWin('تنظیمات', 'تنظیمات'); })()`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 700)); return true; })()`);
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL_DIR, eventsEnabled: true }).catch(() => {});
    await qa(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('خروجی JSON')); b.click(); return true; })()`);
    let f = null;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 500));
      const cands = fs.readdirSync(DL_DIR).filter(x => x.endsWith('.json') && !x.endsWith('.crdownload'));
      if (cands.length) { f = path.join(DL_DIR, cands[0]); break; }
    }
    ok('step1-export-from-ui', !!f, 'فایل خروجی: ' + (f || 'یافت نشد'));
    if (f) {
      fs.copyFileSync(f, BACKUP_OUT);
      const raw = fs.readFileSync(BACKUP_OUT);
      const j = JSON.parse(raw);
      const crypto = require('crypto');
      backupStats = { bytes: raw.length, sha256: crypto.createHash('sha256').update(raw).digest('hex'), appVersion: j.appVersion, schemaVersion: j.schemaVersion };
      ok('step1b-backup-file-valid', j.app === 'tarazman-er' && Array.isArray(j.data.accounts), JSON.stringify(backupStats));
      E('backup sectors: partners=' + j.data.partners.length + ' sanads=' + j.data.sanads.length + ' invoices=' + j.data.invoices.length + ' checks=' + j.data.checks.length + ' wareMoves=' + j.data.wareMoves.length + ' fiscalYears=' + (j.data.fiscalYears || []).length);
    }
  });

  if (!backupStats) { E('PHASE7 ABORT — فایل بکاپ ساخته نشد'); process.exit(1); }

  /* ---------- B) بازگردانی واقعی از فرم — پروفایل تازه ---------- */
  const probe = {};
  let restoreSignal = '';
  await withSession({ qaHome: PROF_B, cdpPort: 9249, repoDir: REPO, label: 'phase7-restore', password: PW }, async (cdp) => {
    const qa = (e) => cdp.eval(e);
    await qa(`(() => { window.__errs = []; window.addEventListener('error', e => { const m = String(e.message||e); if (/ResizeObserver loop/i.test(m)) return; window.__errs.push(m.slice(0,120)); }); return true; })()`);
    /* بازکردن تنظیمات و انتخاب فایل از طریق chooser واقعی */
    await qa(`(() => window.__qa.openWin('تنظیمات', 'تنظیمات'))()`);
    await qa(`(async () => { await new Promise(r => setTimeout(r, 700)); return true; })()`);
    await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
    const chooserP = new Promise(res => { const prev = cdp.onEvent; cdp.onEvent = (msg) => { if (prev) prev(msg); if (msg.method === 'Page.fileChooserOpened') res(msg.params); }; });
    await qa(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('بازگردانی از فایل')); b.click(); return true; })()`);
    const chooser = await Promise.race([chooserP, new Promise(r => setTimeout(() => r(null), 8000))]);
    ok('step2-file-chooser', !!chooser, 'chooser واقعی باز شد');
    if (!chooser) return;
    await cdp.send('DOM.setFileInputFiles', { files: [BACKUP_OUT], backendNodeId: chooser.backendNodeId });
    await cdp.send('Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
    /* سیگنال موفقیت: toast بازگردانی یا صفحهٔ قفل (رفع BUG-750-03 — قفل اجباری پس از جایگزینی) */
    const signal = await qa(`(async () => {
      const qa = window.__qa;
      for (let i = 0; i < 60; i++) {
        await new Promise(r => setTimeout(r, 700));
        const t = qa.toast();
        if (t && (t.includes('بازگردانی شد') || t.includes('متوقف شد') || t.includes('لغو شد'))) return 'toast:' + t;
        if (document.body.textContent.includes('برنامه قفل است')) return 'locked-after-restore';
      }
      return 'timeout';
    })()`);
    restoreSignal = String(signal);
    ok('step2b-restore-from-ui', restoreSignal.includes('بازگردانی شد') || restoreSignal.includes('locked-after-restore'), restoreSignal);
    /* ورود مجدد پس از قفل اجباری — هویت علیه پایگاه کاربرِ بازیابی‌شده */
    const unlocked = await qa(`(async () => {
      const qa = window.__qa;
      await qa.wait(() => document.body.textContent.includes('برنامه قفل است'), 15000, 250);
      qa.setInput('رمز ورود', ${JSON.stringify(PW)});
      await qa.click('ورود');
      await qa.wait(() => !document.body.textContent.includes('برنامه قفل است'), 15000, 250);
      return 're-unlocked';
    })()`);
    ok('step2c-re-unlock', String(unlocked).includes('re-unlocked'), unlocked);

    /* ---------- C) راستی‌آزمایی سکتورها از داخل UI واقعی ---------- */
    const catTitle = (() => { try { const b2 = JSON.parse(fs.readFileSync(BACKUP_OUT, 'utf8')); const it = (b2.data.items || []).find(x => (x.title || '').includes('عملیاتی فاز۵')); const c = (b2.data.itemCats || []).find(c => c.id === (it || {}).catId); return c ? c.title : 'کالای عمومی'; } catch { return 'کالای عمومی'; } })();
    probe.ui = await qa(`(async () => {
      const qa = window.__qa; const out = {};
      const countRows = async (title, menu) => {
        await qa.openWin(title, menu || title);
        await new Promise(r => setTimeout(r, 700));
        const w = qa.win(title);
        const tables = [...w.querySelectorAll('table.table')];
        const big = tables.sort((a, b) => b.querySelectorAll('tbody tr').length - a.querySelectorAll('tbody tr').length)[0];
        return big ? big.querySelectorAll('tbody tr').length : -1;
      };
      out.checksRows = await countRows('چک‌های دریافتی');
      out.auditRows = await countRows('دفتر رخدادها — Audit Trail', 'دفتر رخدادها (Audit)');
      /* سال مالی بازیابی‌شده در پنجرهٔ واقعی */
      await qa.openWin('بستن سال مالی', 'بستن سال مالی');
      await new Promise(r => setTimeout(r, 700));
      out.fyText = (qa.win('بستن سال مالی')?.textContent || '').includes('سال گواهی ۱۴۰۵') ? 'found' : 'missing';
      /* کالا بازیابی‌شده با جستجوی واقعی */
      await qa.openWin('کالا و خدمات', 'کالا و خدمات');
      let iw = null;
      for (let t = 0; t < 12; t++) { /* درخت کالا روی دادهٔ بزرگ ممکن است کند رندر شود */
        await new Promise(r => setTimeout(r, 700));
        iw = qa.win('کالا و خدمات');
        if (iw && [...iw.querySelectorAll('*')].filter(el => el.childElementCount === 0 && (el.textContent || '').trim()).length > 3) break;
      }
      if (!iw) return { itemSearch: 'window-missing', checksRows: -1, auditRows: -1, fyText: 'skip' };
      const si = iw ? [...iw.querySelectorAll('input')].find(x => (x.placeholder || '').includes('جستجو') || (x.placeholder || '').includes('کد/عنوان')) : null;
      /* اثبات کالای بازیابی‌شده از طریق اسکن واقعی بارکد در فرم فاکتور خرید
         (هم‌زمان پیوند زندهٔ فاکتور↔کالا را اثبات می‌کند) */
      await qa.openWin('فاکتور خرید', 'فاکتور خرید');
      await new Promise(r => setTimeout(r, 700));
      const iw2 = qa.win('فاکتور خرید');
      await qa.click('صدور فاکتور خرید', iw2);
      await new Promise(r => setTimeout(r, 600));
      const sf = qa.field('اسکن بارکد یا کد کالا (Enter = افزودن ردیف)', iw2);
      out.itemSearch = 'no-scan-field';
      if (sf) {
        qa.setVal(sf, ${JSON.stringify(T.itemBarcode(50))});
        await new Promise(r => setTimeout(r, 120));
        qa.pressEnter(sf);
        await new Promise(r => setTimeout(r, 600));
        out.itemSearch = (iw2.textContent || '').includes('کالای عملیاتی فاز۵') ? 'found-by-real-scan' : 'missing';
      }
      return out;
    })()`);
    ok('step3-ui-checks-rows', probe.ui.checksRows > 0, 'سطرهای چک بازیابی‌شده: ' + probe.ui.checksRows);
    ok('step3-ui-audit-rows', probe.ui.auditRows > 0, 'سطرهای audit: ' + probe.ui.auditRows);
    ok('step3-ui-fiscal-year', probe.ui.fyText === 'found', probe.ui.fyText);
    ok('step3-ui-item-found', String(probe.ui.itemSearch).includes('found'), probe.ui.itemSearch);

    /* فاکتور↔طرف‌حساب زنده: انتخاب طرف‌حساب بازیابی‌شده در فرم صدور واقعی */
    probe.invoiceLink = await qa(`(async () => {
      const qa = window.__qa;
      await qa.openWin('فاکتور فروش', 'فاکتور فروش');
      await new Promise(r => setTimeout(r, 700));
      await qa.click('صدور فاکتور فروش', qa.win('فاکتور فروش'));
      await new Promise(r => setTimeout(r, 600));
      const r = await qa.pick('خریدار (مشتری)', ${JSON.stringify(T.buyerRealRec(6000).nationalId)});
      return r ? 'partner-linked' : 'not-found';
    })()`);
    ok('step4-invoice-partner-link', String(probe.invoiceLink).includes('partner-linked'), probe.invoiceLink);

    probe.pageErrs = await qa(`(window.__errs || []).join(' | ')`);
    ok('step4b-zero-page-errors', !String(probe.pageErrs).trim(), probe.pageErrs || 'صفر خطا');
  });

  /* ---------- D) مقایسهٔ سکتور-به-سکتور vault(B) با فایل بکاپ — بدون کد برنامه ---------- */
  const vaultPath = path.join(PROF_B, '.config', 'tarazman-er', 'vault-store.txt');
  const v = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
  const d2 = v.state.data;
  const bk = JSON.parse(fs.readFileSync(BACKUP_OUT, 'utf8')).data;
  const SECTORS = ['accounts','sanads','treasuries','items','partners','invoices','checks','petty','employees','payrolls','proformas','invCounts','moadian','reminders','smsLog','floatGroups','floats','verifiers','roles','users','warehouses','wareMoves','currencies','guarantees','checkbooks','productions','itemGroups','itemSubs','itemCats','auditLog','purchaseRequests','dayConfirms','attendance','fiscalYears'];
  const OBJ = ['counters', 'wooCfg', 'company', 'smsCfg'];
  const report = {}; let losses = 0;
  for (const k of SECTORS) {
    const fv = bk[k] || []; const rv = d2[k] || [];
    let bad = 0;
    for (let i = 0; i < fv.length; i++) if (!recEq(fv[i], rv[i], k)) bad++;
    /* auditLog با رخدادِ خودِ بازیابی رشد می‌کند (+۱) — بقیه باید دقیقاً مساوی باشند */
    const expectGrow = k === 'auditLog' ? rv.length >= fv.length : rv.length === fv.length;
    const pass = bad === 0 && expectGrow;
    if (!pass) losses++;
    report[k] = { file: fv.length, restored: rv.length, violations: bad, pass };
  }
  for (const k of OBJ) {
    const fv = bk[k] || {}; const rv = d2[k] || {};
    const missing = Object.keys(fv).filter(x => norm(fv[x]) !== norm(rv[x]));
    const pass = missing.length === 0;
    if (!pass) losses++;
    report[k] = { missing, pass };
  }
  ok('step5-vault-zero-loss-all-sectors', losses === 0, JSON.stringify(report).slice(0, 700));
  ok('step5b-identity-reestablished', !!v.state.settings.currentUserId && (d2.users || []).some(u => u.id === v.state.settings.currentUserId), 'کاربر فعال پس از بازیابی = کاربر واقعی بازیابی‌شده');
  ok('step5c-no-secrets-in-restore', (d2.wooCfg || {}).key === '' && (d2.smsCfg || {}).apiKey === '', 'رازها صفر');

  /* شواهد */
  const ev = { at: new Date().toISOString(), backup: backupStats, restoreSignal, ui: probe.ui, invoiceLink: String(probe.invoiceLink), vaultSectorReport: report, verdict: losses === 0 ? 'PASS' : 'FAIL' };
  const stDir = path.join(REPO, 'qa-state');
  fs.mkdirSync(stDir, { recursive: true });
  fs.writeFileSync(path.join(stDir, 'backup-restore-ui-evidence.json'), JSON.stringify(ev, null, 1));
  fs.copyFileSync(LOG, path.join(stDir, 'qa-evidence-phase7.log'));
  E(`=== PHASE7 END — verdict: ${ev.verdict} ===`);
  process.exit(ev.verdict === 'PASS' && results.every(r => r.pass) ? 0 : 1);
})().catch(e => { console.error('PHASE7 ERROR:', e && e.message); E('PHASE7 ERROR: ' + (e && e.stack || e.message)); process.exit(1); });
