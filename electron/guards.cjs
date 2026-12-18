/**
 * ترازمان_ERP — گاردهای خالص امنیتی (ممیزی v7.2.0)
 * توابع خالص و بدون وابستگی به Electron تا در vitest قابل تست واحد باشند؛
 * electron/main.cjs از همین توابع استفاده می‌کند (تک‌منبع حقیقت).
 *
 * P0-01 — گارد نام فایل پشتیبان: ورودی IPC فقط «نام فایل» است، نه مسیر.
 * P1-06 — تصمیم‌گیر خالص validateSender برای پنج Handler.
 */
const path = require('path');

/** A-01 — آیا target داخل root است؟ (resolve+relative؛ برگرفته از main.cjs v7.1.0) */
function isInsideDirectory(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

/* P0-01 — الگوی مجاز نام پشتیبان خودکار: tarazman-auto-<stamp>.json
   فایل وضعیت (backup-status.json) و هر نام دیگر عمداً رد می‌شود. */
const BACKUP_NAME_RE = /^tarazman-auto-[0-9TZ:.+-]+\.json$/;

/**
 * اعتبارسنجی نام فایل پشتیبان — خالص:
 * فقط نام مجاز است؛ هرگونه جداکننده مسیر، «..»، نویسه تهی، مسیر مطلق یا
 * الگوی ناهمخوان رد می‌شود (دفاع اول قبل از path.resolve).
 * @returns {{ ok: true, name: string } | { ok: false, error: string }}
 */
function validateBackupFilename(name) {
  if (typeof name !== 'string') return { ok: false, error: 'نام فایل باید رشته باشد' };
  const n = String(name);
  if (!n || n.length > 200) return { ok: false, error: 'نام فایل نامعتبر است' };
  if (n.includes('/') || n.includes('\\')) return { ok: false, error: 'نام فایل نباید شامل جداکنندهٔ مسیر باشد' };
  if (n.includes('\0')) return { ok: false, error: 'نام فایل نامعتبر است (نویسهٔ تهی)' };
  if (n === '.' || n === '..' || n.includes('..')) return { ok: false, error: 'پیمایش مسیر در نام فایل مجاز نیست' };
  if (path.isAbsolute(n)) return { ok: false, error: 'مسیر مطلق مجاز نیست — فقط نام فایل' };
  if (!BACKUP_NAME_RE.test(n)) return { ok: false, error: 'نام فایل با الگوی پشتیبان خودکار (tarazman-auto-*.json) مطابقت ندارد' };
  return { ok: true, name: n };
}

/** سقف حجم فایل پشتیبان برای خواندن — هم‌سو با سقف payload IPC (۱۲۸MB) */
const BACKUP_READ_MAX_BYTES = 128 * 1024 * 1024;

/**
 * P1-06 — تصمیم‌گیر خالص فرستندهٔ IPC:
 * ورودی‌های واقعی از event در main.cjs استخراج می‌شود و این تابع فقط منطق را می‌سنجد:
 *  - پنجرهٔ اصلی زنده باشد و sender همان webContents پنجرهٔ اصلی باشد
 *  - senderFrame موجود و همان mainFrame پنجره باشد (نه iframe/فریم درختی)
 *  - origin فریم app://local باشد
 * @returns {{ ok: boolean, reason?: string }}
 */
function senderDecision(input) {
  const {
    winAlive = false,
    senderIsMainWindow = false,
    frameExists = false,
    frameUrl = '',
    mainFrameUrl = '',
  } = input || {};
  if (!winAlive) return { ok: false, reason: 'پنجرهٔ اصلی زنده نیست' };
  if (!senderIsMainWindow) return { ok: false, reason: 'sender پنجرهٔ اصلی نیست' };
  if (!frameExists) return { ok: false, reason: 'senderFrame موجود نیست' };
  const parseOrigin = (url) => {
    try {
      const u = new URL(String(url || ''));
      return { protocol: u.protocol, hostname: u.hostname, pathname: u.pathname };
    } catch { return null; }
  };
  const f = parseOrigin(frameUrl);
  if (!f || f.protocol !== 'app:' || f.hostname !== 'local') {
    return { ok: false, reason: 'origin فریم مجاز نیست (فقط app://local)' };
  }
  /* فریم فرستنده باید همان فریم ریشه باشد — فراخوانی از iframe درختی رد می‌شود */
  const mf = parseOrigin(mainFrameUrl);
  if (!mf || mf.protocol !== 'app:' || mf.hostname !== 'local' || frameUrl !== mainFrameUrl) {
    return { ok: false, reason: 'senderFrame با mainFrame پنجره یکی نیست' };
  }
  return { ok: true };
}

/** A-02 — فقط HTTPS بدون اطلاعات کاربری (تک‌منبع: main.cjs هم از این استفاده می‌کند) */
function validateExternalUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false; // جلوگیری از فریب نمایشی https://evil@x
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  isInsideDirectory,
  validateBackupFilename,
  BACKUP_NAME_RE,
  BACKUP_READ_MAX_BYTES,
  senderDecision,
  validateExternalUrl,
};
