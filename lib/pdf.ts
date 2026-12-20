/* بند ۱۳ اصلاحات ۲۳گانه — چاپ PDF با انتخاب محل ذخیره
 *
 * دو مسیر:
 *  1) Electron دسکتاپ: پل preload (window.tarazmanPDF) → IPC «pdf:save» در main.cjs
 *     پنجره مخفی همان HTML را رندر و با printToPDF تبدیل می‌کند و با دیالوگ
 *     «ذخیره فایل» ویندوز، محل ذخیره را از کاربر می‌پرسد.
 *  2) وب: پنجره چاپ مطمئن با نوار راهنمای «ذخیره به‌صورت PDF» در دیالوگ چاپ.
 *
 * سازنده HTML جدول RTL اینجا متمرکز شده تا همه گزارش‌ها و سند یک‌شکل چاپ شوند.
 */

export type PdfTableSpec = {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  foot?: { label: string; value: string }[];
  /** نام پیشنهادی فایل (بدون پسوند) */
  filename?: string;
  /** متن‌های اضافی سربرگ (مثلاً شرکت و شناسه ملی) */
  headerLines?: string[];
  /** ممیزی v7.5.0 فاز ۳ (GAP-02) — لوگوی رسمی سربرگ (data-URL — فقط PNG/JPEG/WebP با validateCompanyLogo اعتبارسنجی‌شده) */
  logoDataUrl?: string;
};

export type PdfBridge = {
  save: (p: { html: string; filename: string }) => Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
};

declare global {
  interface Window {
    tarazmanPDF?: PdfBridge;
  }
}

/** ساخت HTML چاپی RTL — هم در مسیر الکترون و هم در پنجره چاپ وب استفاده می‌شود */
export function buildPrintHtml(spec: PdfTableSpec, webGuide = false): string {
  const esc = (s: string | number) =>
    String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const th = spec.headers.map(h => `<th>${esc(h)}</th>`).join('');
  const trs = spec.rows
    .map(r => `<tr>${r.map(c => `<td style="text-align:left;direction:ltr">${esc(c)}</td>`).join('')}</tr>`)
    .join('');
  const tf = spec.foot && spec.foot.length
    ? `<tfoot><tr>${spec.foot.map(f =>
        `<td colspan="${Math.max(1, spec.headers.length - 1)}" style="text-align:right;font-weight:800">${esc(f.label)}</td>` +
        `<td style="text-align:left;direction:ltr;font-weight:800">${esc(f.value)}</td>`
      ).join('')}</tr></tfoot>`
    : '';
  const lines = (spec.headerLines || []).map(l => `<div class="hline">${esc(l)}</div>`).join('');
  /* GAP-02 — لوگو فقط با data-URL تصویری؛ src attr امن است (در مقصد اعتبارسنجی شده) */
  const logo = spec.logoDataUrl && /^data:image\/(png|jpe?g|webp);base64,/.test(spec.logoDataUrl)
    ? `<img class="hlogo" src="${spec.logoDataUrl}" alt="logo" style="max-height:64px;max-width:180px;object-fit:contain;margin-bottom:6px" />`
    : '';
  const guide = webGuide
    ? `<div class="guide">در پنجره چاپ، مقصد را «Save as PDF / ذخیره به‌صورت PDF» انتخاب کنید (بند ۱۳). در نسخه ویندوز، محل ذخیره مستقیم پرسیده می‌شود.</div>`
    : '';
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${esc(spec.title)}</title>
<style>
  body { font-family: Vazirmatn, Tahoma, 'Iranian Sans', sans-serif; padding: 24px; color: #1a1a2e; }
  h1 { font-size: 19px; margin: 0 0 4px; }
  .sub { color: #555; font-size: 12px; margin-bottom: 4px; }
  .hline { color: #666; font-size: 11px; }
  .guide { margin: 10px 0; padding: 8px 12px; background: #eef6ff; border: 1px dashed #7aa7d9; border-radius: 6px; font-size: 12px; color: #1c4d8f; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
  th, td { border: 1px solid #999; padding: 6px 9px; text-align: right; }
  thead th { background: #eef1f6; font-weight: 800; }
  tfoot td { background: #f7f8fa; }
  .brand { display:flex; justify-content:space-between; align-items:baseline; border-bottom: 2px solid #2a2a4a; padding-bottom: 6px; margin-bottom: 10px; }
  .brand b { font-size: 13px; }
  @page { size: A4; margin: 12mm; }
</style></head><body>${logo}
<div class="brand"><b>ترازمان_ERP</b><span>${esc(new Date().toLocaleDateString('fa-IR'))}</span></div>
<h1>${esc(spec.title)}</h1><div class="sub">${esc(spec.subtitle || '')}</div>${lines}${guide}
<table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody>${tf}</table>
<script>window.onload = () => setTimeout(() => window.print(), 250);<\/script>
</body></html>`;
}

export type SaveTablePdfResult = 'saved' | 'printed' | 'canceled';

/** چاپ/ذخیره جدول به PDF — در الکترون با دیالوگ ذخیره، در وب با پنجره چاپ (بند ۱۳) */
export async function saveTablePdf(spec: PdfTableSpec): Promise<SaveTablePdfResult> {
  // مسیر دسکتاپ: پل امن preload → ipcMain.handle('pdf:save')
  if (typeof window !== 'undefined' && window.tarazmanPDF && typeof window.tarazmanPDF.save === 'function') {
    const html = buildPrintHtml(spec, false);
    const filename = (spec.filename || spec.title || 'گزارش').replace(/[\\/:*?"<>|]/g, '-');
    const res = await window.tarazmanPDF.save({ html, filename });
    if (res && res.ok && res.path) return 'saved';
    if (res && res.canceled) return 'canceled';
    throw new Error(res?.error || 'ذخیره PDF ناموفق بود');
  }
  // مسیر وب: پنجره چاپ با راهنمای ذخیره به‌صورت PDF
  const html = buildPrintHtml(spec, true);
  const w = window.open('', '_blank', 'width=920,height=680');
  if (!w) throw new Error('پنجره چاپ توسط مرورگر مسدود شد — popup را مجاز کنید');
  w.document.open();
  w.document.write(html);
  w.document.close();
  return 'printed';
}
