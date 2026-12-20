/* ممیزی v7.5.0 — فاز ۶: ماتریس UI همهٔ ماژول‌ها (بخش ۶.۵ فرمان) — بازشدن از منوی واقعی
 * برای هر ماژول: بازکردن از منو + اثبات محتوای واقعی (پنل/جدول/فرم) + صفر خطای صفحه + بستن
 * اجرا روی پروفایل موجود (دادهٔ بازیابی‌شدهٔ ۸.۶MB + دستهٔ فاز ۵) — node scripts/qa/phase6-uimatrix.cjs */
'use strict';
const path = require('path');
const fs = require('fs');
const { withSession, qlog } = require('./session.cjs');
const REPO = path.resolve(__dirname, '..', '..');
const QA_ROOT = '/home/z/my-project/qa-750';
const LOG = path.join(QA_ROOT, 'logs', 'qa-evidence.log');
const E = (l) => qlog(LOG, l);

const MODULES = [
  { label: 'داشبورد', title: 'داشبورد' },
  { label: 'یادآوری', title: 'یادآوری' },
  { label: 'دفتر رخدادها (Audit)', title: 'دفتر رخدادها — Audit Trail' },
  { label: 'منابع انسانی (HR)', title: 'لایه HR — پرونده/تسویه/بیمه' },
  { label: 'کدینگ حساب‌ها', title: 'کدینگ حساب‌ها' },
  { label: 'مرور حساب‌ها', title: 'مرور حساب‌ها' },
  { label: 'سند دستی', title: 'سند دستی' },
  { label: 'سند تجمیعی روزانه', title: 'سند تجمیعی روزانه (موج ۸)' },
  { label: 'دفتر روزنامه', title: 'دفتر روزنامه' },
  { label: 'تراز آزمایشی', title: 'تراز آزمایشی' },
  { label: 'صورت‌های مالی (ترازنامه/سود و زیان)', title: 'صورت‌های مالی استاندارد' },
  { label: 'بستن سال مالی', title: 'بستن سال مالی' },
  { label: 'مرکز مالیات', title: 'مرکز مالیات — چک‌لیست/۱۰۴/جرایم' },
  { label: 'مغایرت‌گیری بانکی', title: 'مغایرت‌گیری بانکی' },
  { label: 'خرید و تدارکات', title: 'درخواست خرید و مقایسه فروشندگان' },
  { label: 'هوشمندسازی', title: 'هوشمندسازی — ناهنجاری/پیشنهاد خرید/تکراری‌ها' },
  { label: 'دریافت', title: 'دریافت' },
  { label: 'پرداخت', title: 'پرداخت' },
  { label: 'چک‌های دریافتی', title: 'چک‌های دریافتی' },
  { label: 'چک‌های پرداختی', title: 'چک‌های پرداختی' },
  { label: 'دسته‌چک‌ها', title: 'دسته‌چک‌ها' },
  { label: 'اسناد تضمینی', title: 'اسناد تضمینی (انتظامی)' },
  { label: 'تنخواه', title: 'تنخواه' },
  { label: 'کالا و خدمات', title: 'کالا و خدمات' },
  { label: 'انبارها و حواله', title: 'انبارها و حواله انبار' },
  { label: 'تولید و ریسیپی', title: 'تولید و ریسیپی (بند ۲۲)' },
  { label: 'طرف حساب‌ها', title: 'طرف حساب‌ها' },
  { label: 'فاکتور فروش', title: 'فاکتور فروش' },
  { label: 'فاکتور خرید', title: 'فاکتور خرید' },
  { label: 'پیش‌فاکتور فروش', title: 'پیش‌فاکتور فروش' },
  { label: 'پیش‌فاکتور خرید', title: 'پیش‌فاکتور خرید' },
  { label: 'گردش حساب', title: 'گردش حساب' },
  { label: 'تراز تفصیلی دوگانه', title: 'تراز تفصیلی دوگانه' },
  { label: 'گزارش کامل چک‌ها', title: 'گزارش کامل چک‌ها' },
  { label: 'حقوق و دستمزد', title: 'حقوق و دستمزد' },
  { label: 'سامانه مودیان', title: 'سامانه مودیان' },
  { label: 'انبارگردانی', title: 'انبارگردانی' },
  { label: 'پیامک', title: 'پیامک' },
  { label: 'ووکامرس', title: 'ووکامرس' },
  { label: 'ارز و ثبات ارزی', title: 'ارز و ثبات ارزی' },
  { label: 'تأییدکنندگان خروجی', title: 'تأییدکنندگان خروجی' },
  { label: 'کاربران و نقش‌ها', title: 'کاربران و نقش‌ها' },
  { label: 'تنظیمات', title: 'تنظیمات' },
];

(async () => {
  E('=== PHASE6 UI-MATRIX START — ' + MODULES.length + ' modules on restored 8.63MB DB ===');
  let pass = 0, fail = 0; const fails = [];
  await withSession({ qaHome: path.join(QA_ROOT, 'profile'), cdpPort: 9247, repoDir: REPO, label: 'phase6-uimatrix', password: 'TarazmanQA1405' }, async (cdp) => {
    const qa = (expr) => cdp.eval(expr);
    await qa(`(() => { window.__errs = []; window.addEventListener('error', e => { const m = String(e.message||e); if (/ResizeObserver loop/i.test(m)) return; /* نویز شناخته‌شده و بی‌ضرر مرورگر */ window.__errs.push(m.slice(0,120)); }); return true; })()`);
    for (const m of MODULES) {
      const r = await qa(`(async () => {
        const qa = window.__qa;
        try {
          const existing = qa.win(__TITLE__);
          if (existing) { const x = existing.querySelector('button[title="بستن"]'); if (x) x.click(); await qa.sleep(250); }
          await qa.openWin(__TITLE__, __LABEL__);
          await new Promise(r2 => setTimeout(r2, 500));
          const w = qa.win(__TITLE__);
          if (!w) return { ok: false, why: 'window-not-found' };
          const panels = w.querySelectorAll('.panel').length;
          const tables = w.querySelectorAll('table.table').length;
          const inputs = w.querySelectorAll('input, select, textarea').length;
          const textLen = (w.textContent || '').length;
          if (panels === 0 && tables === 0 && inputs === 0) return { ok: false, why: 'empty-window', textLen };
          if (textLen < 80) return { ok: false, why: 'thin-content', textLen };
          const errs = (window.__errs || []).splice(0);
          if (errs.length) return { ok: false, why: 'page-errors: ' + errs.join(' | ').slice(0, 120) };
          const x = w.querySelector('button[title="بستن"]'); if (x) x.click();
          await new Promise(r2 => setTimeout(r2, 220));
          return { ok: true, panels, tables, inputs, textLen };
        } catch (e) { return { ok: false, why: String(e && e.message || e).slice(0, 110) }; }
      })()`.replace(/__TITLE__/g, JSON.stringify(m.title)).replace(/__LABEL__/g, JSON.stringify(m.label)));
      const rr = typeof r === 'string' ? { ok: false, why: r } : r;
      if (rr.ok) { pass++; E(`PASS PHASE6 ${m.label} — panels=${rr.panels} tables=${rr.tables} inputs=${rr.inputs} chars=${rr.textLen}`); }
      else { fail++; fails.push(m.label); E(`FAIL PHASE6 ${m.label} — ${JSON.stringify(rr).slice(0, 140)}`); }
    }
  });
  E(`=== PHASE6 UI-MATRIX END — PASS=${pass} FAIL=${fail}${fails.length ? ' — ' + fails.join(', ') : ''} ===`);
  try {
    const st = path.join(REPO, 'qa-state');
    fs.mkdirSync(st, { recursive: true });
    fs.writeFileSync(path.join(st, 'uimatrix-phase6.json'), JSON.stringify({ total: MODULES.length, pass, fail, fails, at: new Date().toISOString() }, null, 2));
    fs.copyFileSync(LOG, path.join(st, 'qa-evidence-phase6.log'));
  } catch (e) {}
  console.log(fail === 0 ? `PHASE6-UI-MATRIX: ALL PASS (${pass}/${MODULES.length})` : `PHASE6-UI-MATRIX: ${pass}/${MODULES.length} pass, fails: ${fails.join(', ')}`);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('PHASE6 ERROR:', e && e.message); E('PHASE6 ERROR: ' + (e && e.message)); process.exit(1); });
