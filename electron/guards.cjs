/**
 * ترازمان_ERP — گاردهای خالص امنیتی (ممیزی v7.2.0)
 * توابع خالص و بدون وابستگی به Electron تا در vitest قابل تست واحد باشند؛
 * electron/main.cjs از همین توابع استفاده می‌کند (تک‌منبع حقیقت).
 *
 * P0-01 — گارد نام فایل پشتیبان: ورودی IPC فقط «نام فایل» است، نه مسیر.
 * P1-06 — تصمیم‌گیر خالص validateSender برای پنج Handler.
 * S-01 (مأموریت QA v7.2.0) — گارد سخت‌گیرانهٔ خواندن فایل پشتیبان:
 *   Symbolic Link / Junction / Reparse Point، confinement واقعی realpath،
 *   و مقاومت در برابر رقابت TOCTOU (تغییر فایل میان اعتبارسنجی و خواندن).
 */
const fs = require('fs');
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

/* ============================================================
 * S-01 (مأموریت QA v7.2.0) — خواندن امن فایل پشتیبان
 * ------------------------------------------------------------
 * مشکل مأموریت: در v7.2.0 گاردهای «نام» و «مسیر» تقویت شده‌اند اما:
 *  ۱) statSync/fstatSync دنبال Symbolic Link می‌روند — لینک به فایل بیرون
 *     پوشهٔ پشتیبان از مسیر resolve داخل پوشه می‌گذرد و خوانده می‌شود.
 *  ۲) بین اعتبارسنجی و open و هنگام خواندن، فایل می‌تواند عوض شود (TOCTOU).
 * راهکار: lstat (بدون دنبال‌کردن لینک) + realpathSync.native (حل واقعی مسیر)
 * + تطبیق dev/ino در سه نقطه + O_NOFOLLOW در open (لینوکس/macOS) +
 * خواندن با fd و بررسی نهایی.
 *
 * یادداشت صادقانهٔ پلتفرم:
 *  - Windows: O_NOFOLLOW وجود ندارد (fs.constants.O_NOFOLLOW === undefined → 0)،
 *    ولی lstat در Node روی Junction/Reparse Point هم isSymbolicLink()=true می‌دهد؛
 *    در نتیجه Junction/لینک پیش از open رد می‌شوند و پنجرهٔ باقیمانده (تبدیل فایل
 *    میان lstat و open) با تطبیق dev/ino پس از open بسته می‌شود.
 *  - نبود O_NOFOLLOW به‌معنای مجاز بودن لینک تلقی نمی‌شود — لایهٔ lstat حاکم است.
 *  - FAT32 بدون پشتیبانی dev/ino معتبر: تطبیق در آن پلتفرم محدود می‌شود؛
 *    مسیر نصب واقعی برنامه NTFS است (محدودیت در POST-RELEASE-VERIFICATION ثبت شد).
 */

/**
 * اعتبارسنجی سخت‌گیرانهٔ مسیر فایل پشتیبان. فایل باید:
 * ۱. داخل پوشهٔ واقعی auto-backups باشد (realpath، نه فقط مسیر منطقی)،
 * ۲. Symbolic Link نباشد،
 * ۳. فایل معمولی باشد،
 * ۴. پس از بازشدن، همان فایل اعتبارسنجی‌شده باقی مانده باشد.
 * @returns {{ path: string, realPath: string, dev: number, ino: number, size: number }}
 * @throws {Error} با پیام فارسی مشخص — handler پیام را بدون محتوای پشتیبان برمی‌گرداند
 */
function assertSafeBackupPath(backupDir, filename) {
  const nameResult = validateBackupFilename(filename);
  if (!nameResult.ok) {
    throw new Error('نام فایل پشتیبان مجاز نیست — ' + nameResult.error);
  }
  let root;
  try {
    root = fs.realpathSync.native(backupDir); // پوشهٔ واقعی (خود پوشه هم نباید لینک ترفند‌آمیز باشد)
  } catch {
    throw new Error('پوشهٔ پشتیبان موجود نیست');
  }
  const candidate = path.resolve(root, nameResult.name);
  if (!isInsideDirectory(root, candidate)) {
    throw new Error('مسیر پشتیبان خارج از پوشهٔ مجاز است');
  }
  let before;
  try {
    before = fs.lstatSync(candidate); // عمداً lstat — لینک را دنبال نمی‌کند
  } catch {
    throw new Error('فایل پشتیبان یافت نشد');
  }
  if (before.isSymbolicLink()) {
    throw new Error('خواندن Symbolic Link مجاز نیست');
  }
  if (!before.isFile()) {
    throw new Error('مسیر انتخاب‌شده فایل معمولی نیست');
  }
  const realFile = fs.realpathSync.native(candidate);
  const realParent = fs.realpathSync.native(path.dirname(realFile));
  if (realParent !== root) {
    throw new Error('مسیر واقعی فایل خارج از پوشهٔ پشتیبان است');
  }
  const after = fs.lstatSync(candidate);
  if (
    after.isSymbolicLink() ||
    after.dev !== before.dev ||
    after.ino !== before.ino
  ) {
    throw new Error('فایل هنگام اعتبارسنجی تغییر کرده است');
  }
  return {
    path: candidate,
    realPath: realFile,
    dev: after.dev,
    ino: after.ino,
    size: after.size,
  };
}

/**
 * بازکردن امن فایل و جلوگیری از تغییر فایل بین اعتبارسنجی و خواندن.
 * كل فایل با یک fd خوانده می‌شود و هویت فایل (dev/ino/size) در سه نقطه
 * (اعتبارسنجی → open → پایان خواندن) تطبیق داده می‌شود.
 * @returns {Buffer} محتوای خام فایل پشتیبان (ممکن است enc:v1:... باشد)
 */
function readSafeBackupFile(backupDir, filename) {
  const safe = assertSafeBackupPath(backupDir, filename);
  if (safe.size > BACKUP_READ_MAX_BYTES) {
    throw new Error('حجم فایل پشتیبان بیش از حد مجاز است');
  }
  let fd;
  try {
    /* O_NOFOLLOW روی ویندوز تعریف نشده است → 0؛ پنجرهٔ باقیمانده همان‌جا
     * با تطبیق dev/ino پس از open بسته می‌شود (یادداشت پلتفرم بالا). */
    const noFollow = fs.constants.O_NOFOLLOW || 0;
    const flags = fs.constants.O_RDONLY | noFollow;

    fd = fs.openSync(safe.path, flags);

    const opened = fs.fstatSync(fd); // آمارِ خودِ fd — نه مسیر
    if (!opened.isFile()) {
      throw new Error('فایل بازشده معتبر نیست');
    }
    if (opened.dev !== safe.dev || opened.ino !== safe.ino) {
      throw new Error('فایل پس از اعتبارسنجی تغییر کرده است');
    }
    if (opened.size > BACKUP_READ_MAX_BYTES) {
      throw new Error('حجم فایل از سقف مجاز بیشتر است');
    }

    const buffer = Buffer.alloc(opened.size);
    let offset = 0;
    while (offset < buffer.length) {
      const count = fs.readSync(fd, buffer, offset, buffer.length - offset, offset);
      if (count <= 0) {
        throw new Error('خواندن کامل فایل پشتیبان ناموفق بود');
      }
      offset += count;
    }

    const finalStat = fs.fstatSync(fd);
    if (
      finalStat.dev !== opened.dev ||
      finalStat.ino !== opened.ino ||
      finalStat.size !== opened.size
    ) {
      throw new Error('فایل هنگام خواندن تغییر کرده است');
    }
    return buffer;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

/**
 * ممیزی v7.5.0 (فاز ۲) — اعتبارسنجی محتوای پشتیبان پس از رمزگشایی — خالص و تست‌پذیر:
 * JSON معتبر + ساختار حداقلی (data به‌صورت شیء) + سقف حجم محتوای رمزگشایی‌شده.
 * (قبلاً داخل handler بود — برای تست واحد و تک‌منبع حقیقت به لایهٔ خالص منتقل شد)
 * @returns {{ ok: true, parsed: object } | { ok: false, error: string }}
 */
function validateBackupContent(plain) {
  const text = typeof plain === 'string' ? plain : String(plain || '');
  if (Buffer.byteLength(text, 'utf8') > BACKUP_READ_MAX_BYTES) {
    return { ok: false, error: 'محتوای پشتیبان بزرگ‌تر از سقف مجاز است' };
  }
  let j;
  try { j = JSON.parse(text); } catch { return { ok: false, error: 'محتوای پشتیبان JSON معتبر نیست' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || !j.data || typeof j.data !== 'object' || Array.isArray(j.data)) {
    return { ok: false, error: 'ساختار پشتیبان معتبر نیست' };
  }
  return { ok: true, parsed: j };
}

module.exports = {
  validateBackupContent,
  isInsideDirectory,
  validateBackupFilename,
  BACKUP_NAME_RE,
  BACKUP_READ_MAX_BYTES,
  senderDecision,
  validateExternalUrl,
  assertSafeBackupPath,
  readSafeBackupFile,
};
