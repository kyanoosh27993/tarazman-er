/* ممیزی v7.1.0 (A-04) — تزریق هش اسکریپت‌های inline در CSP
 * Next.js App Router در static export چند <script> inline (payload هاییدریشن self.__next_f)
 * تولید می‌کند که محتوایش با هر build عوض می‌شود؛ به‌جای 'unsafe-inline'،
 * این اسکریپت پس از build هش SHA-256 همه اسکریپت‌های inline هر فایل HTML را محاسبه
 * و در متای CSP همان فایل به script-src اضافه می‌کند (راهکار hash فرمان مرحله ۳.۵.۵).
 * اجرا: node scripts/csp-inline-hash.mjs  (به صورت خودکار پس از npm run build)
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const OUT = path.join(process.cwd(), 'out');
if (!fs.existsSync(OUT)) { console.error('پوشه out وجود ندارد — ابتدا next build را اجرا کنید'); process.exit(1); }

let totalHashes = 0;
let files = 0;
for (const file of fs.readdirSync(OUT)) {
  if (!file.endsWith('.html')) continue;
  const fp = path.join(OUT, file);
  let html = fs.readFileSync(fp, 'utf8');
  if (!html.includes('Content-Security-Policy')) continue; // بدون CSP کاری نداریم
  // همه اسکریپت‌های inline (بدون src) — با محتوای کامل تا انتهای تگ
  const hashes = new Set();
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const code = m[1];
    if (!code.trim()) continue;
    const h = crypto.createHash('sha256').update(code, 'utf8').digest('base64');
    hashes.add(`'sha256-${h}'`);
  }
  if (!hashes.size) continue;
  const hashStr = [...hashes].join(' ');
  const cspRe = /(<meta[^>]*(?:http-equiv|name)="Content-Security-Policy"[^>]*content=")([^"]*)(")/;
  const mm = html.match(cspRe);
  if (!mm) continue;
  let csp = mm[2];
  // script-src 'self' → script-src 'self' 'sha256-…' — بدون unsafe-inline
  csp = csp.replace(/script-src[^;]*/, (s) => `${s} ${hashStr}`);
  // محتوای متا HTML-encode شده (&#x27; برای ') — هش‌ها همان‌طور سالم می‌مانند
  html = html.replace(cspRe, (full, a, b, c) => a + csp.replace(/'/g, '&#x27;') + c);
  fs.writeFileSync(fp, html);
  totalHashes += hashes.size;
  files++;
  console.log(`CSP: ${file} — ${hashes.size} هش inline script`);
}
console.log(`CSP inline-hash نهایی: ${files} فایل، ${totalHashes} هش — بدون unsafe-inline در script-src`);
