/* ============================================================
   موج ۹ (v7.0.0) — DEC-30 بخش checksum: انتشار SHA-256 بسته‌های ریلیز
   اجرا پس از ساخت بسته‌ها روی ویندوز صاحب برنامه:
     npm run dist:win        ← می‌سازد release/Tarazman-ER-Setup-7.0.0.exe + Portable
     npm run release:checksum ← این اسکریپت
   خروجی: release/CHECKSUMS.txt (SHA-256) + راهنمای راستی‌آزمایی در README-INSTALL.md
   ============================================================ */
import { createHash } from 'crypto';
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'fs';
import path from 'path';

const ROOT = process.cwd();
const RELEASE = path.join(ROOT, 'release');

if (!existsSync(RELEASE)) {
  console.error('پوشه release/ یافت نشد — اول npm run dist:win را روی ویندوز اجرا کنید.');
  process.exit(1);
}

const files = readdirSync(RELEASE).filter(f => {
  const p = path.join(RELEASE, f);
  return statSync(p).isFile() && /\.(exe|zip|txt)$/i.test(f) && !/^CHECKSUMS/i.test(f);
}).sort();

if (!files.length) {
  console.error('هیچ بسته‌ای در release/ نیست — اول npm run dist:win');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lines = [
  `# ترازمان_ERP — CHECKSUMS (SHA-256) — نسخه ${pkg.version}`,
  `# تاریخ ساخت: ${new Date().toISOString()}`,
  `# راستی‌آزمایی در ویندوز (PowerShell): Get-FileHash <file> -Algorithm SHA256`,
  '',
];
for (const f of files) {
  const buf = readFileSync(path.join(RELEASE, f));
  const sha = createHash('sha256').update(buf).digest('hex');
  lines.push(`${sha}  ${f}  (${buf.length} bytes)`);
  console.log('SHA-256', f, '=', sha.slice(0, 16) + '…');
}
const outFile = path.join(RELEASE, 'CHECKSUMS.txt');
writeFileSync(outFile, lines.join('\n'), 'utf8');
console.log('نوشته شد:', outFile);
console.log('این فایل را در همان ریلیز گیت‌هاب کنار بسته‌ها آپلود کنید (DEC-30).');
