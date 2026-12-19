/* لایهٔ کمکی صفحه (تزریق‌شونده به رندرر واقعی برنامه)
 * همهٔ تعامل‌ها DOM واقعی هستند: کلیک دکمه، تایپ در input، انتخاب از select/listbox،
 * خواندن toast و فهرست‌ها — دقیقاً همان مسیر کاربر واقعی.
 * ممنوع: فراخوانی مستقیم اکشن‌های Store یا IPC برای «ثبت» داده (فقط خواندن برای کنترل داخلی). */
'use strict';

/** نرمال‌سازی ارقام فارسی/عربی به لاتین */
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function toEn(s) {
  return String(s).replace(/[۰-۹٠-٩]/g, d => {
    const i = FA_DIGITS.indexOf(d);
    if (i >= 0) return String(i);
    return String(AR_DIGITS.indexOf(d));
  });
}

const SOURCE = `(function(){
  if (window.__qa) return 'already';
  const FA='۰۱۲۳۴۵۶۷۸۹', AR='٠١٢٣٤٥٦٧٨٩';
  const toEn = s => String(s).replace(/[۰-۹٠-٩]/g, d => {
    const i = FA.indexOf(d); if (i>=0) return String(i); return String(AR.indexOf(d));
  });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const setVal = (el, value) => {
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    desc.set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const setSel = (el, value) => { el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); };
  const norm = t => String(t||'').replace(/\\s+/g,' ').trim();

  window.confirm = () => true; // پاسخ خودکار به Confirm واقعی برنامه (معادل acceptDialogs در Playwright)

  const qa = {
    toEn, sleep, setVal, setSel, norm,
    /* ---------- صبر شرطی ---------- */
    wait: async (condFn, timeout=15000, poll=150) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) {
        let v; try { v = condFn(); } catch {}
        if (v) return v;
        await sleep(poll);
      }
      throw new Error('qa.wait timeout');
    },
    /* ---------- منو و پنجره ---------- */
    menu: async (label) => {
      const btn = [...document.querySelectorAll('button.menu-item')].find(b => norm(b.querySelector('span')?.textContent) === label);
      if (!btn) throw new Error('menu-not-found: ' + label);
      btn.click();
      await sleep(450);
      return true;
    },
    win: (title) => [...document.querySelectorAll('.win')].find(w => norm(w.querySelector('.win-title')?.textContent) === title),
    openWin: async (title, menuLabel) => {
      let w = qa.win(title);
      if (!w) {
        await qa.menu(menuLabel);
        await qa.wait(() => qa.win(title), 8000, 200);
        w = qa.win(title);
      }
      if (!w) throw new Error('window-not-opened: ' + title);
      return true;
    },
    /* ---------- toast ---------- */
    toast: () => norm(document.querySelector('.toast')?.textContent || ''),
    toastKind: () => {
      const t = document.querySelector('.toast'); if (!t) return '';
      const c = t.style.color || '';
      if (c.includes('--ok')) return 'ok';
      if (c.includes('--danger')) return 'bad';
      if (c.includes('--accent-2')) return 'info';
      return 'other';
    },
    toastWait: async (sub, timeout=3500) => {
      const t0 = Date.now(); let last='';
      while (Date.now() - t0 < timeout) {
        last = qa.toast();
        if (last && (!sub || last.includes(sub))) return { text: last, kind: qa.toastKind() };
        await sleep(120);
      }
      throw new Error('toast-timeout "' + (sub||'') + '" — آخرین toast: ' + last);
    },
    /* ---------- فیلدها ---------- */
    field: (label, root) => {
      const R = root || document;
      const fld = [...R.querySelectorAll('.field')].find(f => norm(f.querySelector(':scope > label')?.textContent) === label);
      if (!fld) return null;
      return fld.querySelector('input, select, button.select, textarea');
    },
    setInput: (label, value, root) => {
      const el = qa.field(label, root);
      if (!el) throw new Error('field-not-found: ' + label);
      setVal(el, String(value));
      return true;
    },
    setSelect: (label, value, root) => {
      const el = qa.field(label, root);
      if (!el || el.tagName !== 'SELECT') throw new Error('select-not-found: ' + label);
      setSel(el, value);
      return true;
    },
    selectByText: (label, text, root) => {
      const el = qa.field(label, root);
      if (!el || el.tagName !== 'SELECT') throw new Error('select-not-found: ' + label);
      const opt = [...el.options].find(o => norm(o.textContent).includes(text));
      if (!opt) throw new Error('option-not-found "' + text + '" in ' + label);
      setSel(el, opt.value);
      return opt.textContent.trim();
    },
    /* SearchableSelect: کلیک trigger → جستجو → کلیک گزینه */
    pick: async (label, text, root, exactFirst=true) => {
      const R = root || document;
      const el = qa.field(label, R);
      if (!el) throw new Error('pick-field-not-found: ' + label);
      if (el.tagName === 'SELECT') return qa.selectByText(label, text, R);
      el.click();
      await sleep(180);
      const dd = [...document.querySelectorAll('div[role="listbox"]')].pop();
      if (!dd) throw new Error('no-listbox for ' + label);
      const inp = dd.querySelector('input.input');
      if (inp && text) { setVal(inp, text); await sleep(230); }
      let opts = [...dd.querySelectorAll('div[role="option"]')];
      let opt = null;
      if (exactFirst) {
        opt = opts.find(o => norm(o.textContent) === norm(text)) || opts.find(o => norm(o.textContent).includes(text));
      } else {
        opt = opts.find(o => norm(o.textContent).includes(text));
      }
      if (!opt) opt = opts[0];
      if (!opt) throw new Error('option-not-found "' + text + '" for ' + label);
      opt.click();
      await sleep(150);
      return norm(opt.textContent);
    },
    /* Enter واقعی روی فیلد (برای اسکن بارکد فاکتور — onKeyDown برنامه) */
    pressEnter: (el) => {
      if (!el) throw new Error('pressEnter: no element');
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
      return true;
    },
    /* ---------- دکمه‌ها ---------- */
    btn: (text, root, byTitle) => {
      const R = root || document;
      return [...R.querySelectorAll('button')].find(b => {
        if (b.offsetParent === null) return false;
        if (byTitle) return (b.title || '') === byTitle || (b.getAttribute('aria-label') || '') === byTitle;
        return norm(b.textContent).includes(text);
      });
    },
    click: async (text, root, byTitle) => {
      const b = qa.btn(text, root, byTitle);
      if (!b) throw new Error('btn-not-found: ' + (byTitle || text));
      b.click();
      await sleep(220);
      return true;
    },
    /* ---------- جدول DataList ---------- */
    dlRows: (root) => { const R = root || document; return R.querySelectorAll('table.table tbody tr').length; },
    dlFooter: (root) => { const R = root || document; const t=[...R.querySelectorAll('div,span,td')].map(x=>x.textContent||'').find(x=>x.includes('ردیف') && /جمع بازه/.test(x)); return t ? norm(t).slice(0,120) : ''; },
    dlCount: (root) => {
      const f = qa.dlFooter(root);
      const m = toEn(f).match(/\\((\\d+)\\s*ردیف\\)/) || toEn(f).match(/(\\d+)\\s*ردیف/);
      return m ? parseInt(m[1], 10) : null;
    },
    panel: (title, root) => {
      const R = root || document;
      return [...R.querySelectorAll('.panel')].find(p => norm(p.querySelector('.panel-head')?.textContent).includes(title));
    },
    modal: () => [...document.querySelectorAll('.modal')].pop() || null,
    waitModal: async (title, timeout=6000) => {
      return qa.wait(() => {
        const m = qa.modal();
        return m && (!title || norm(m.textContent).includes(title)) ? m : null;
      }, timeout, 200);
    },
    closeModal: async () => { const m = qa.modal(); if (m) { const x = m.querySelector('button[title="بستن"]'); if (x) x.click(); await sleep(300); } },
  };
  window.__qa = qa;
  return 'installed';
})()`;

module.exports = { SOURCE, toEn };
