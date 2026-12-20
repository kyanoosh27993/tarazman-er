/* هارنس QA ترازمان — کلاینت CDP بومی (بدون وابستگی جدید)
 * اتوماسیون فقط از مسیر DOM واقعی رندرر: کلیک/تایپ/انتخاب — مثل کاربر واقعی.
 * هیچ فراخوانی مستقیم Store یا IPC برای ثبت داده انجام نمی‌شود (قانون ۷ مأموریت). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

function getJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(new Error('bad-json from ' + url + ': ' + d.slice(0, 120))); } });
    });
    req.on('error', reject);
    req.setTimeout(5000, () => { req.destroy(new Error('timeout ' + url)); });
  });
}

class Cdp {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); this.dialogs = []; this.dialogLog = []; this.autoAcceptDialogs = false; this.onEvent = null; }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = () => rej(new Error('ws-error ' + this.wsUrl)); });
    this.ws.onmessage = (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch { return; }
      /* دیالوگ بومی window.confirm/alert — همان رفتار کلیک واقعی کاربر روی تأیید/انصراف */
      if (msg.method === 'Page.javascriptDialogOpening') {
        const d = { message: msg.params.message, type: msg.params.type, at: new Date().toISOString() };
        this.dialogs.push(d);
        if (this.autoAcceptDialogs) {
          this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
          this.dialogLog.push({ ...d, accepted: true });
        } else {
          this.dialogLog.push({ ...d, accepted: false });
        }
        return;
      }
      /* ممیزی v7.5.0 — هوک رویداد برای هارنس (مثلاً Page.fileChooserOpened برای فایل واقعی لوگو) */
      if (msg.method && typeof this.onEvent === 'function') { try { this.onEvent(msg); } catch {} }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error('CDP_ERROR: ' + JSON.stringify(msg.error))) : resolve(msg.result);
      }
    };
    await this.send('Runtime.enable');
    await this.send('Page.enable');
  }
  /** پاسخ دیالوگ باز — accept=true معادل کلیک «تأیید» کاربر واقعی */
  async handleDialog(accept = true) {
    return this.send('Page.handleJavaScriptDialog', { accept });
  }
  /** آخرین دیالوگ باز (برای خواندن متن پرسش) */
  lastDialog() { return this.dialogs.length ? this.dialogs[this.dialogs.length - 1] : null; }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      try { this.ws.send(JSON.stringify({ id, method, params })); } catch (e) { reject(e); }
    });
  }
  /** ارسال عبارت به رندرر واقعی؛ خطای صفحه با PAGE_ERROR مشخص می‌شود */
  async eval(expr, opts = {}) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: opts.awaitPromise !== false,
      userGesture: true,
    });
    if (r.exceptionDetails) {
      const ex = r.exceptionDetails;
      throw new Error('PAGE_ERROR: ' + ((ex.exception && ex.exception.description) || ex.text || 'unknown'));
    }
    return r.result ? r.result.value : undefined;
  }
  close() { try { this.ws.close(); } catch {} }
}

/** پیدا کردن endpoint صفحهٔ app://local در پورت دیباگ */
async function findPageTarget(port, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const list = await getJson(`http://127.0.0.1:${port}/json/list`);
      const arr = Array.isArray(list) ? list : [];
      const page = arr.find(t => t.type === 'page' && /app:\/\/local|index\.html/.test(t.url || ''))
        || arr.find(t => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page;
    } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('CDP page target not found on port ' + port);
}

/** خواندن/نوشتن وضعیت اجرا (resumable) */
function loadState(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
}
function saveState(file, st) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(st, null, 2));
}

module.exports = { getJson, Cdp, findPageTarget, loadState, saveState };
