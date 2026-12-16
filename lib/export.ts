/* صادرات گزارش‌ها — Excel (CSV با BOM) و PDF (چاپ با پنجره جدید)
   CSV با BOM تا Excel فارسی را درست نشان دهد؛ PDF از window.print استفاده می‌کند */

export function toCsv(headers: string[], rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(';'), ...rows.map(r => r.map(esc).join(';'))].join('\n');
}

/** دانلود CSV سازگار با Excel فارسی */
export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const csv = '\ufeff' + toCsv(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename.endsWith('.csv') ? filename : filename + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** چاپ PDF جدول گزارش — پنجره جدید با استایل چاپی RTL */
export function printTablePdf(title: string, subtitle: string, headers: string[], rows: (string | number)[][], foot?: { label: string; value: string }[]): void {
  const w = window.open('', '_blank', 'width=920,height=680');
  if (!w) return;
  const th = headers.map(h => `<th>${h}</th>`).join('');
  const trs = rows.map(r => `<tr>${r.map(c => `<td style="text-align:left;direction:ltr">${c}</td>`).join('')}</tr>`).join('');
  const tf = foot ? `<tfoot><tr>${foot.map(f => `<td colspan="${headers.length - 1}" style="text-align:right;font-weight:800">${f.label}</td><td style="text-align:left;direction:ltr;font-weight:800">${f.value}</td></tr>`.replace(/<\/td><td style="text-align:left[^"]*">$/, ''))}</tr></tfoot>` : '';
  w.document.write(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${title}</title>
<style>
  body { font-family: Vazirmatn, Tahoma, 'Iranian Sans', sans-serif; padding: 24px; color: #1a1a2e; }
  h1 { font-size: 19px; margin: 0 0 4px; }
  .sub { color: #555; font-size: 12px; margin-bottom: 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #999; padding: 6px 9px; text-align: right; }
  thead th { background: #eef1f6; font-weight: 800; }
  tfoot td { background: #f7f8fa; }
  @page { size: A4; margin: 12mm; }
</style></head><body>
<h1>${title}</h1><div class="sub">${subtitle}</div>
<table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody>${tf}</table>
<script>window.onload = () => setTimeout(() => window.print(), 250);<\/script>
</body></html>`);
  w.document.close();
}
