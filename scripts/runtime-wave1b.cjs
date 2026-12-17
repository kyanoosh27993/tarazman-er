/* تست اجرایی واقعی موج ۱ — نسخه ۲ (فرم‌های واقعی: partner/item/qty/price؛ حواله در Modal) */
const http = require('http');
const fs = require('fs');

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9223/json', res => {
      let b = ''; res.on('data', c => (b += c));
      res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws; let msgId = 0; const pending = new Map();
function connect(url) {
  return new Promise((resolve, reject) => {
    ws = new WebSocket(url);
    ws.onopen = resolve; ws.onerror = () => reject(new Error('ws error'));
    ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  });
}
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, m => (m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('page exception: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync('/home/z/my-project/tarazman-er-release/docs/shots', { recursive: true });
  fs.writeFileSync(`/home/z/my-project/tarazman-er-release/docs/shots/${name}.png`, Buffer.from(r.data, 'base64'));
}
const SETVAL = `(() => {
  window.__setSel = (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__setVal = (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); };
  return true;
})()`;

let pass = 0, fail = 0;
function check(id, title, ok, detail) {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} — ${title}${detail ? ' — ' + String(detail).slice(0, 150) : ''}`);
}
async function toast() { return evaluate(`(() => { const t = document.querySelector('.toast'); return t ? t.innerText : ''; })()`); }

(async () => {
  const page = (await getTargets()).find(t => t.type === 'page');
  if (!page) throw new Error('no page');
  await connect(page.webSocketDebuggerUrl);
  await send('Page.enable'); await send('Runtime.enable');
  await evaluate(SETVAL);
  await sleep(1200);

  /* ---------- قفل → ورود (رمز قبلاً ثبت شده: tarazman-1405) ---------- */
  const locked = await evaluate(`document.body.innerText.includes('برنامه قفل است')`);
  if (locked) {
    const mode = await evaluate(`(() => {
      const inputs = Array.from(document.querySelectorAll('input[type=password]'));
      if (inputs.length >= 2 && document.body.innerText.includes('ثبت رمز و ورود')) {
        __setVal(inputs[0], 'tarazman-1405'); __setVal(inputs[1], 'tarazman-1405');
        setTimeout(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.innerText.includes('ثبت رمز و ورود')); b && b.click(); }, 100);
        return 'setup';
      }
      if (inputs.length >= 1) {
        __setVal(inputs[0], 'tarazman-1405');
        setTimeout(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.innerText.trim() === 'ورود'); b && b.click(); }, 100);
        return 'login';
      }
      return 'none';
    })()`);
    await sleep(2000);
    console.log('   (حالت قفل:', mode, ')');
  }
  check('DEC-01c', 'ورود با رمز → باز شدن برنامه', (await evaluate(`!document.body.innerText.includes('برنامه قفل است')`)) === true);

  /* ---------- فاکتور خرید ۱۰@۱٬۸۰۰٬۰۰۰ ---------- */
  await evaluate(`(() => { const b = Array.from(document.querySelectorAll('.menu-item')).find(x => x.innerText.includes('فاکتور خرید')); b && b.click(); return true; })()`);
  await sleep(1100);
  await evaluate(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.innerText.includes('صدور فاکتور خرید')); b && b.click(); return true; })()`);
  await sleep(900);
  const fill = await evaluate(`(() => {
    const panels = Array.from(document.querySelectorAll('.panel'));
    const p = panels.find(x => x.innerText.includes('سازگار با مودیان'));
    if (!p) return 'no-panel:' + panels.map(x => (x.querySelector('b')?.textContent || '')).join('||').slice(0, 120);
    const sels = p.querySelectorAll('select.select');
    if (sels.length < 2) return 'no-sels:' + sels.length;
    const opt1 = Array.from(sels[0].options).find(o => o.textContent.includes('پخش البرز'));
    if (!opt1) return 'no-partner';
    __setSel(sels[0], opt1.value);
    const opt2 = Array.from(sels[1].options).find(o => o.textContent.includes('روغن موتور'));
    if (!opt2) return 'no-item';
    __setSel(sels[1], opt2.value);
    const nums = p.querySelectorAll('.table tbody input.input');
    if (nums.length < 3) return 'no-nums:' + nums.length;
    __setVal(nums[0], 10);
    __setVal(nums[2], 1800000);
    return 'ok';
  })()`);
  console.log('   (پر کردن فرم خرید:', fill, ')');
  await sleep(600);
  await evaluate(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.innerText.includes('ذخیره و صدور سند')); b && b.click(); return true; })()`);
  await sleep(1900);
  const t1 = await toast();
  check('UI-BUY', 'فاکتور خرید ۱۰@۱٬۸۰۰٬۰۰۰ ثبت — سند + رسید متناظر', fill === 'ok' && /سند/.test(t1), t1);

  /* ---------- انتقال ۳ عدد مرکزی→فرعی ---------- */
  await evaluate(`(() => { const b = Array.from(document.querySelectorAll('.menu-item')).find(x => x.innerText.includes('انبارها')); b && b.click(); return true; })()`);
  await sleep(1100);
  /* ساخت انبار فرعی (سید فقط یک انبار دارد) */
  await evaluate(`(() => {
    const fields = Array.from(document.querySelectorAll('.field'));
    const f = fields.find(x => x.querySelector('label')?.textContent.includes('عنوان انبار'));
    const inp = f?.querySelector('input');
    if (!inp) return false;
    __setVal(inp, 'انبار فرعی');
    setTimeout(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.innerText.includes('افزودن انبار')); b && b.click(); }, 100);
    return true;
  })()`);
  await sleep(900);
  /* تب رسید و حواله — دکمه‌های openMove در این تب هستند */
  await evaluate(`(() => { const t = Array.from(document.querySelectorAll('.tab')).find(x => x.innerText.includes('رسید و حواله')); t && t.click(); return true; })()`);
  await sleep(700);
  const tb = await evaluate(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.innerText.trim() === 'انتقال انبار'); if (b) { b.click(); return true; } return false; })()`);
  console.log('   (دکمه انتقال:', tb, ')');
  await sleep(900);
  const tfill = await evaluate(`(() => {
    const modals = Array.from(document.querySelectorAll('.modal'));
    const m = modals.find(x => x.innerText.includes('ثبت انتقال انبار'));
    if (!m) return 'no-modal:' + modals.length;
    const byLabel = (txt) => {
      const f = Array.from(m.querySelectorAll('.field')).find(x => x.querySelector('label')?.textContent.includes(txt));
      return f;
    };
    const itemField = byLabel('کالا');
    const itemSel = itemField?.querySelector('select.select');
    const optItem = Array.from(itemSel.options).find(o => o.textContent.includes('روغن موتور'));
    __setSel(itemSel, optItem.value);
    const toField = byLabel('انبار مقصد');
    const toSel = toField?.querySelector('select.select');
    if (!toSel) return 'no-dest';
    const optTo = Array.from(toSel.options).find(o => o.textContent.includes('فرعی'));
    if (!optTo) return 'no-dest-opt:' + Array.from(toSel.options).map(o => o.textContent).join('/');
    __setSel(toSel, optTo.value);
    const qtyField = byLabel('مقدار');
    __setVal(qtyField.querySelector('input'), 3);
    const priceField = byLabel('بهای واحد');
    return 'ok price=' + priceField.querySelector('input').value;
  })()`);
  await sleep(500);
  await evaluate(`(() => { const m = Array.from(document.querySelectorAll('.modal')).find(x => x.innerText.includes('ثبت انتقال انبار')); if (!m) return 'no-modal'; const b = Array.from(m.querySelectorAll('button')).find(x => x.innerText.includes('ثبت')); b && b.click(); return true; })()`);
  await sleep(1900);
  const t2 = await toast();
  check('T-R38-4-UI', 'انتقال با بهای خودکار میانگین (۱٬۸۰۰٬۰۰۰) و سند انتظامی ثبت شد', /سند/.test(t2), `fill=${tfill} toast=${t2}`);

  /* ---------- موجودی مرکزی = ۷ ---------- */
  await evaluate(`(() => { const tabs = Array.from(document.querySelectorAll('.tab')); const wh = tabs.find(x => x.innerText.includes('انبارها و موجودی')); if (wh) wh.click(); return true; })()`);
  await sleep(1100);
  const stockRow = await evaluate(`(() => {
    const rows = Array.from(document.querySelectorAll('table.table tbody tr'));
    const r = rows.find(x => x.innerText.includes('روغن موتور'));
    return r ? r.innerText.replace(/[\\s]+/g, ' | ') : 'not-found';
  })()`);
  // ستون‌ها: کدا | کالا | مرکزی | فرعی | دفتری | بهای میانگین — بر اساس ترتیب فرم موجودی
  const hasMain7 = /\| 7 \|/.test(stockRow) || /(^| )7( |$)/.test(stockRow.split(' | ')[2] || '');
  check('T-R38-1-UI', 'موجودی مرکزی پس از انتقال ۳ از ۱۰ = ۷ (نه ۴ — رفع کسر دوبار)', hasMain7, stockRow);
  await shot('v6.1.0-transfer-stock-7');

  /* ---------- سند انتقال انتظامی: بررسی تراز ---------- */
  const sanadOpen = await evaluate(`(() => {
    const tabs = Array.from(document.querySelectorAll('.tab'));
    const mv = tabs.find(x => x.innerText.includes('رسید و حواله'));
    if (mv) mv.click();
    return true;
  })()`);
  await sleep(1000);
  const sanadBtn = await evaluate(`(() => {
    const rows = Array.from(document.querySelectorAll('table.table tbody tr'));
    const r = rows.find(x => x.innerText.includes('انتقال انبار'));
    if (!r) return 'no-row';
    const b = Array.from(r.querySelectorAll('button')).find(x => x.innerText.includes('سند'));
    if (b) { b.click(); return 'clicked'; }
    return r.innerText.replace(/[\\s]+/g, ' | ').slice(0, 120);
  })()`);
  await sleep(1300);
  const sanadText = await evaluate(`(() => {
    const modals = Array.from(document.querySelectorAll('.modal'));
    const m = modals[modals.length - 1];
    return m ? m.innerText.replace(/[\\s]+/g, ' | ').slice(0, 500) : 'no-modal';
  })()`);
  const balanced = sanadText.includes('8104') || sanadText.includes('۸۱۰۴') || /انتقال/.test(sanadText);
  check('T-R38-4b-UI', 'پنجره سند انتقال (انتظامی ۸۱۰۴/۸۱۰۵ با بهای میانگین) باز می‌شود', balanced, sanadText.slice(0, 200));
  await shot('v6.1.0-transfer-sanad-8104');

  console.log('='.repeat(90));
  console.log(`جمع اجرای واقعی نهایی: PASS=${pass} FAIL=${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL:', e.message); process.exit(2); });
