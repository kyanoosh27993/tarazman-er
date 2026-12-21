/**
 * ترازمان_ERP — نسخه دسکتاپ ویندوز (Electron)
 * اجرای کاملاً مستقل و آفلاین: محتوای export ایستا (پوشه out/) از طریق
 * پروتکل داخلی app:// سرو می‌شود تا localStorage و مسیرهای مطلق Next کار کنند.
 *
 * ممیزی v7.1.0 (P0):
 *  - A-01 سرو app:// با resolve+relative+realpath در برابر path traversal
 *  - A-02 openExternal فقط https + بدون username/password + پیام خطا
 *  - A-03 will-navigate/setWindowOpenHandler/did-navigate قفل origin داخلی
 *  - A-05 validateSender برای تمام IPC (senderFrame + origin app://local + سقف payload)
 *  - A-06 پشتیبان خودکار رمزنگاری‌شده (DPAPI) + نوشتن اتمیک + ثبت خطا + شمارش معتبر
 *  - A-10 pdf:save با سقف طول HTML + قفل navigation پنجره چاپ
 *
 * ممیزی v7.2.0:
 *  - P0-01 IPC جدید backup:read — بازیابی امن پشتیبان‌های رمزنگاری‌شده از Settings
 *    (ورودی فقط نام فایل با الگوی tarazman-auto-*.json؛ مقید به پوشهٔ auto-backups؛
 *    رمزگشایی safeStorage + سازگاری plaintext قدیمی + سقف حجم + اعتبارسنجی JSON)
 *  - P1-03 IPC جدید vault:status — وضعیت رمزنگاری vault بدون افشای محتوا
 *  - P1-06 validateSender تقویت‌شده: senderFrame باید همان mainFrame پنجرهٔ اصلی
 *    باشد (فریم درختی/iframe رد می‌شود) — منطق خالص در electron/guards.cjs و تست واحد دارد
 */
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, dialog, safeStorage, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const guards = require('./guards.cjs'); // پسوند صریح — require در CJS پسوند .cjs را خودکار حل نمی‌کند
/* موج ۱۰ (v8.0.0) — لایهٔ SQLite: ثبت ردیفی write-through (ریشه‌کن‌کردن PERF-QA-01).
   شکست هر گام → مسیر قدیمی vault بدون هیچ سکوتی ادامه می‌یابد و db:status صادقانه گزارش می‌دهد */
const dbLayer = require('./db.cjs');

const DIST = path.join(__dirname, '..', 'out');
const ALLOWED_ORIGIN = 'app://local';

// scheme استاندارد تا origin پایدار باشد و localStorage/persist کار کند
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let win = null;

/* موج ۲ — لوگوی رسمی: آیکن اجرای برنامه و آیکن تسک‌بار ویندوز از build/icon.ico
   (electron-builder) و electron/icons/icon.png (BrowserWindow) می‌آید.
   AppUserModelId باید با appId در package.json یکی باشد تا آیکن تسک‌بار
   و نوتیفیکیشن‌ها به EXE واقعی گره بخورد. */
const APP_ICON = path.join(__dirname, 'icons', 'icon.png');

/* ============================================================
   A-05 + ممیزی v7.2.0 (P1-06) — اعتبارسنجی فرستنده IPC:
   همه handlerها فقط از پنجرهٔ معتبر برنامه و فریم «ریشه» (mainFrame) با origin
   app://local می‌پذیرند؛ فریم درختی/iframe/پنجرهٔ ناشناس رد می‌شود.
   منطق تصمیم خالص در electron/guards.cjs (senderDecision) است و حالت‌های آن
   در vitest پوشش داده می‌شود؛ اینجا فقط استخراج ورودی واقعی از event است. */
function validateSender(event) {
  try {
    if (!event) return false;
    let frameUrl = '';
    let mainFrameUrl = '';
    try {
      frameUrl = event.senderFrame?.url || '';
      mainFrameUrl = event.sender?.mainFrame?.url || '';
    } catch { frameUrl = ''; mainFrameUrl = ''; }
    const d = guards.senderDecision({
      winAlive: !!win && !win.isDestroyed(),
      senderIsMainWindow: !!win && !win.isDestroyed() && event.sender === win.webContents,
      frameExists: !!event.senderFrame,
      frameUrl,
      mainFrameUrl,
    });
    if (!d.ok) { console.error('[ipc-sender-reject]', d.reason); return false; }
    return true;
  } catch {
    return false;
  }
}

/** سقف حجم payloadهای IPC — داده مالی بزرگ اما محدود (۱۲۸MB خیال‌آسوده برای JSON persisted) */
const IPC_MAX_BYTES = 128 * 1024 * 1024;
function validatePayloadSize(value) {
  try {
    const size = typeof value === 'string' ? Buffer.byteLength(value, 'utf8') : Buffer.byteLength(JSON.stringify(value || ''), 'utf8');
    return size <= IPC_MAX_BYTES;
  } catch {
    return false;
  }
}

/* ============================================================
   A-02 — فقط HTTPS بدون اطلاعات کاربری به مرورگر خارجی می‌رود؛
   javascript:/file:/data:/app: و URL نامعتبر رد می‌شوند (رفع بحرانی T-R09-02). */
function validateExternalUrl(rawUrl) {
  return guards.validateExternalUrl(rawUrl);
}

/** قفل ناوبری: هر پنجره فقط داخل origin داخلی می‌ماند (A-03) */
function lockNavigation(wc, label) {
  const isInternal = (url) => {
    if (!url) return true; // about:blank در لحظه ساخت
    try { const u = new URL(url); return u.protocol === 'app:' && u.hostname === 'local'; } catch { return false; }
  };
  wc.on('will-navigate', (e, url) => { if (!isInternal(url)) { console.error(`[nav-block:${label}]`, url); e.preventDefault(); } });
  wc.on('will-attach-webview', (e) => { e.preventDefault(); }); // هیچ webview/محتوای خارجی
  wc.setWindowOpenHandler(({ url }) => {
    if (validateExternalUrl(url)) { shell.openExternal(url).catch((err) => console.error('[openExternal]', err)); }
    else console.error('[openExternal denied]', url);
    return { action: 'deny' };
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#0b1020',
    autoHideMenuBar: true,
    title: 'ترازمان_ERP',
    icon: APP_ICON,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  // منوی پیش‌فرض را حذف می‌کنیم تا ظاهر اپ تمیز بماند
  Menu.setApplicationMenu(null);
  win.loadURL('app://local/index.html');

  // لینک‌های بیرونی (فقط https معتبر) در مرورگر پیش‌فرض باز شوند، نه داخل اپ (A-02/A-03)
  lockNavigation(win.webContents, 'main');
}

/**
 * بند ۱۳ — ذخیره PDF با انتخاب محل ذخیره
 * renderer با پل preload امن (window.tarazmanPDF.save) HTML چاپی را می‌فرستد؛
 * اینجا در پنجره مخفی رندر و با printToPDF تبدیل و با دیالوگ ویندوز ذخیره می‌شود.
 */
/* ============================================================
   موج ۱ — vault داده مالی (رفع بحرانی T-R11-01 — مسیر دسکتاپ):
   کل persisted-state برنامه با safeStorage (DPAPI ویندوز) رمزنگاری و
   در فایل vault-store.txt زیر userData ذخیره می‌شود؛ localStorage دیگر
   حامل داده مالی نیست. در نبود DPAPI (سایر پلتفرم‌ها) با برچسب صادقانه
   plaintext ذخیره می‌شود و UI هشدار می‌دهد (هیچ ادعای امنیت بدون DPAPI نمی‌شود).
   بازیابی قدیمی: اگر vault خالی است، مقدار legacy از localStorage خوانده و مهاجرت می‌شود. */
const VAULT_FILE = () => path.join(app.getPath('userData'), 'vault-store.txt');

/* PERF-QA-01 فاز ۲ — وضعیت نوشتن vault برای کش مهر و مهلت خروج تمیز */
let vaultStampCache = { key: '', stamp: null, encrypted: false };
let vaultWritesInFlight = 0;
let lastVaultWriteDoneAt = 0;

/* موج ۱۰ — شمارندهٔ apply ردیفی برای مهلت خروج تمیز (checkpoint + close بعد از پایان) */
let dbAppliesInFlight = 0;

/** نوشتن اتمیک: اول temp، بعد rename — قطع برنامه وسط نوشتن فایل ناقص نمی‌گذارد (A-06) */
function atomicWriteFileSync(filePath, data) {
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, filePath);
}

ipcMain.handle('vault:read', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  try {
    const f = VAULT_FILE();
    if (!fs.existsSync(f)) return { ok: true, data: null, encrypted: false, migrated: false };
    const raw = fs.readFileSync(f, 'utf8');
    if (raw.startsWith('enc:v1:')) {
      const buf = Buffer.from(raw.slice(7), 'base64');
      const plain = safeStorage.decryptString(buf);
      return { ok: true, data: plain, encrypted: true, migrated: false };
    }
    return { ok: true, data: raw, encrypted: false, migrated: false }; // fallback بدون DPAPI
  } catch (e2) {
    return { ok: false, error: String(e2 && e2.message || e2) };
  }
});

/* PERF-QA-01 — خواندن «فقط مهر» vault برای تشخیص نوشتن نمونهٔ دیگر:
 * قبل از هر ذخیره، رندرر کل payload را از Main می‌گرفت و JSON.parse کامل می‌کرد فقط
 * برای استخراج dataStamp — همه O(اندازهٔ داده) در هر ذخیره (داغ‌ترین مسیر پروفایل).
 * اینجا Main خودش مهر را استخراج و فقط یک آبجکت کوچک برمی‌گرداند؛ معنا همان است. */
ipcMain.handle('vault:stamp', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  try {
    const f = VAULT_FILE();
    if (!fs.existsSync(f)) return { ok: true, stamp: null, encrypted: false };
    /* PERF-QA-01 فاز ۲ — کش مهر بر اساس mtime+size: با debounce رندرر، تعداد فراخوانی‌های
       مهر کم شده، اما هر فراخوانی هنوز خواندن کامل فایل + رمزگشایی کامل بود — برای حامل
       چند ده مگابایتی در پایان ثبت انبوه سنگین است. اگر فایل از آخرین خواندن تغییر نکرده،
       همان مهر کش‌شده برگردانده می‌شود (معنا یکسان — فایل همان است) */
    const st = fs.statSync(f);
    const cacheKey = `${st.mtimeMs}:${st.size}`;
    if (vaultStampCache.key === cacheKey) {
      return { ok: true, stamp: vaultStampCache.stamp, encrypted: vaultStampCache.encrypted };
    }
    const raw = fs.readFileSync(f, 'utf8');
    let plain = raw;
    let encrypted = false;
    if (raw.startsWith('enc:v1:')) {
      plain = safeStorage.decryptString(Buffer.from(raw.slice(7), 'base64'));
      encrypted = true;
    }
    let stamp = null;
    try {
      const j = JSON.parse(plain);
      if (j && typeof j === 'object' && j.dataStamp && typeof j.dataStamp.savedAt === 'string') stamp = j.dataStamp;
    } catch { stamp = null; }
    vaultStampCache = { key: cacheKey, stamp, encrypted };
    return { ok: true, stamp, encrypted };
  } catch (e2) {
    return { ok: false, error: String(e2 && e2.message || e2) };
  }
});

ipcMain.handle('vault:write', async (e, value) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  if (!validatePayloadSize(value)) return { ok: false, error: 'payload بزرگ‌تر از سقف مجاز' };
  /* PERF-QA-01 فاز ۲ — شمارندهٔ نوشتن در جریان برای مهلت خروج تمیز (window-all-closed) */
  vaultWritesInFlight += 1;
  try {
    const f = VAULT_FILE();
    if (!value) { try { fs.unlinkSync(f); } catch {} return { ok: true, encrypted: false }; }
    let raw;
    let encrypted = false;
    if (safeStorage.isEncryptionAvailable()) {
      raw = 'enc:v1:' + safeStorage.encryptString(String(value)).toString('base64');
      encrypted = true;
    } else {
      raw = String(value); // صادقانه: بدون DPAPI رمزنگاری نمی‌شود
    }
    atomicWriteFileSync(f, raw);
    return { ok: true, encrypted };
  } catch (e2) {
    return { ok: false, error: String(e2 && e2.message || e2) };
  } finally {
    vaultWritesInFlight -= 1;
    lastVaultWriteDoneAt = Date.now();
    vaultStampCache = { key: '', stamp: null, encrypted: false }; /* کش مهر بعد از هر نوشتن باطل */
  }
});

/* ============================================================
   موج ۱۰ (v8.0.0) — IPCهای دیتابیس ردیفی — مرز ثابت (Rust-ready):
   فقط پنج endpoint: read-all / apply / stamp / status / checkpoint.
   همه با همان validateSender و سقف payload (A-05) — payload بزرگ‌تر از سقف رد می‌شود.
   apply در Main تراکنش اتمیک better-sqlite3 است؛ شکست → پاسخ ok=false و رندرر
   کش را commit نمی‌کند (flush بعدی همان تغییرها را دوباره می‌فرستد). */
ipcMain.handle('db:read-all', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  return dbLayer.readAll();
});

ipcMain.handle('db:apply', async (e, diff) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  if (!validatePayloadSize(diff)) return { ok: false, error: 'payload بزرگ‌تر از سقف مجاز' };
  dbAppliesInFlight += 1;
  try {
    return dbLayer.applyDiff(diff);
  } finally {
    dbAppliesInFlight -= 1;
  }
});

ipcMain.handle('db:stamp', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  return dbLayer.getStamp();
});

ipcMain.handle('db:status', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  return dbLayer.status();
});

ipcMain.handle('db:checkpoint', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  return dbLayer.checkpoint();
});

/* ============================================================
   موج ۲ — پشتیبان خودکار دوره‌ای (DEC-10 — رفع بحرانی T-R50-1 + T-R50-2/3):
   renderer هر ۲۴ ساعت payload پشتیبانِ «بدون راز + مهر نسخه» (همان قالب خروجی دستی
   بازیابی‌پذیر از تنظیمات) را با IPC به اینجا می‌فرستد؛ اینجا در
   userData/auto-backups ذخیره و تا ۳۰ نسخه اخیر نگه‌داری می‌شود (چرخش).
   نسخه‌های قبلی با «بازگردانی از فایل» تنظیمات قابل بازیابی‌اند.
   ممیزی v7.1.0 (A-06): نسخه‌های پشتیبان با safeStorage رمزنگاری می‌شوند تا داده مالی
   plaintext روی دیسک نماند (header enc: → سازگاری خواندن قدیمی حفظ می‌شود)؛ نوشتن اتمیک؛
   زمان آخرین موفقیت/خطا در backup-status.json ثبت می‌شود تا UI گزارش کاذب ندهد. */
const BACKUP_DIR = () => path.join(app.getPath('userData'), 'auto-backups');
const BACKUP_STATUS = () => path.join(BACKUP_DIR(), 'backup-status.json');
const BACKUP_KEEP = 30;

function readBackupStatus() {
  try { return JSON.parse(fs.readFileSync(BACKUP_STATUS(), 'utf8')); } catch { return { lastOkAt: null, lastErrorAt: null, lastError: null, validCount: 0 }; }
}
function writeBackupStatus(patch) {
  try {
    fs.mkdirSync(BACKUP_DIR(), { recursive: true });
    const cur = readBackupStatus();
    atomicWriteFileSync(BACKUP_STATUS(), JSON.stringify({ ...cur, ...patch }));
  } catch (e) { console.error('[backup-status write]', e && e.message); }
}

function rotateBackups() {
  try {
    const dir = BACKUP_DIR();
    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.json') && f.startsWith('tarazman-auto-'))
      .map(f => ({ f, m: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.m - a.m);
    for (const { f } of files.slice(BACKUP_KEEP)) {
      try { fs.unlinkSync(path.join(dir, f)); } catch {}
    }
    return files.length;
  } catch { return 0; }
}

ipcMain.handle('backup:autoSave', async (e, json) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  try {
    const text = String(json || '');
    if (!text || text.length < 2) { writeBackupStatus({ lastErrorAt: new Date().toISOString(), lastError: 'payload خالی' }); return { ok: false, error: 'payload خالی است' }; }
    if (!validatePayloadSize(text)) { writeBackupStatus({ lastErrorAt: new Date().toISOString(), lastError: 'payload بزرگ‌تر از سقف' }); return { ok: false, error: 'payload بزرگ‌تر از سقف مجاز' }; }
    /* اعتبار JSON پیش از نوشتن — پشتیبان ناقص/مخرب ذخیره نمی‌شود */
    try { JSON.parse(text); } catch { writeBackupStatus({ lastErrorAt: new Date().toISOString(), lastError: 'JSON نامعتبر' }); return { ok: false, error: 'JSON پشتیبان معتبر نیست' }; }
    const dir = BACKUP_DIR();
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const f = path.join(dir, `tarazman-auto-${stamp}.json`);
    let raw = text;
    let encrypted = false;
    if (safeStorage.isEncryptionAvailable()) {
      raw = 'enc:v1:' + safeStorage.encryptString(text).toString('base64');
      encrypted = true;
    } // بدون DPAPI: صادقانه plaintext با همان هشدار UI موجود
    atomicWriteFileSync(f, raw);
    const count = rotateBackups();
    writeBackupStatus({ lastOkAt: new Date().toISOString(), lastErrorAt: null, lastError: null, validCount: count, encrypted });
    return { ok: true, path: f, count, encrypted };
  } catch (e2) {
    writeBackupStatus({ lastErrorAt: new Date().toISOString(), lastError: String(e2 && e2.message || e2) });
    return { ok: false, error: String(e2 && e2.message || e2) };
  }
});

ipcMain.handle('backup:list', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  try {
    const dir = BACKUP_DIR();
    const status = readBackupStatus();
    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.json') && f.startsWith('tarazman-auto-'))
      .map(f => {
        const st = fs.statSync(path.join(dir, f));
        const head = fs.readFileSync(path.join(dir, f), 'utf8').slice(0, 7);
        return { name: f, bytes: st.size, at: st.mtime.toISOString(), encrypted: head === 'enc:v1:' };
      })
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    return { ok: true, dir, files, status };
  } catch {
    return { ok: true, dir: '', files: [], status: readBackupStatus() };
  }
});

/* ============================================================
   P0-01 (ممیزی v7.2.0) + S-01 (مأموریت QA v7.2.0) — backup:read:
   خواندن امن یک نسخهٔ پشتیبان خودکار
   مشکل v7.1.0: پشتیبان‌ها با DPAPI رمزنگاری می‌شدند اما رابط بازیابی هیچ راهی
   برای رمزگشایی نداشت (فایل enc:v1 مستقیم به JSON.parse می‌رسید و شکست می‌خورد).
   قرارداد: type BackupReadResult = { ok: true; json: string; encrypted: boolean }
                                      | { ok: false; error: string };
   لایه‌های دفاعی (به‌ترتیب):
   ۱) validateSender  ۲) نام فقط «نام فایل» با الگوی tarazman-auto-*.json (guards)
   ۳) S-01: assertSafeBackupPath — lstat (رد Symbolic Link/Junction)،
      realpath واقعی مقید به پوشهٔ auto-backups، فایل معمولی، تطبیق dev/ino
   ۴) readSafeBackupFile — open با O_NOFOLLOW (لینوکس) + fstat fd + خواندن کامل
      + بررسی نهایی تغییر فایل (TOCTOU بسته می‌شود)؛ سقف حجم ۱۲۸MB
   ۵) رمزگشایی safeStorage با fallback plaintext قدیمی
   ۶) اعتبارسنجی JSON و ساختار payload پیش از تحویل به renderer
   خطاهای امنیتی در Main ثبت می‌شوند (فقط پیام — بدون محتوای پشتیبان). */
ipcMain.handle('backup:read', async (e, name) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  try {
    const dir = BACKUP_DIR();
    let encryptedBuffer;
    try {
      /* S-01 — خواندن امن: لینک/Junction/مسیر بیرون/TOCTOU همگی همین‌جا رد می‌شوند */
      encryptedBuffer = guards.readSafeBackupFile(dir, name);
    } catch (pathErr) {
      const msg = String(pathErr && pathErr.message || pathErr);
      console.error('[backup:read security]', msg); // بدون هیچ محتوایی از پشتیبان
      return { ok: false, error: msg || 'خطای خواندن پشتیبان' };
    }
    const raw = encryptedBuffer.toString('utf8');
    let plain;
    let encrypted = false;
    if (raw.startsWith('enc:v1:')) {
      if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'رمزگشایی ممکن نیست — DPAPI در این دستگاه در دسترس نیست' };
      try {
        plain = safeStorage.decryptString(Buffer.from(raw.slice(7), 'base64'));
      } catch (decErr) {
        return { ok: false, error: 'رمزگشایی پشتیبان ناموفق بود: ' + String(decErr && decErr.message || decErr) };
      }
      encrypted = true;
    } else {
      plain = raw; // سازگاری با نسخه‌های قدیمی plaintext (بدون DPAPI)
    }
    /* ممیزی v7.5.0 (فاز ۲) — اعتبارسنجی JSON+ساختار+سقف به لایهٔ خالص منتقل شد (تست‌پذیر) */
    const contentCheck = guards.validateBackupContent(plain);
    if (!contentCheck.ok) return { ok: false, error: contentCheck.error };
    return { ok: true, json: plain, encrypted };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
});

/* P1-03 (ممیزی v7.2.0) — وضعیت رمزنگاری vault بدون افشای محتوا:
   فقط هدر فایل خوانده می‌شود (۷ نویسهٔ اول)؛ محتوای مالی به renderer نمی‌رود.
   UI با این پاسخ باید هشدار plaintext را صادقانه نشان دهد، نه آن را پنهان کند. */
ipcMain.handle('vault:status', async (e) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  try {
    const f = VAULT_FILE();
    let exists = false;
    let size = 0;
    let head = '';
    try {
      const st = fs.statSync(f);
      exists = st.isFile();
      size = st.size;
      if (exists && size > 0) {
        const fd = fs.openSync(f, 'r');
        try {
          const buf = Buffer.alloc(Math.min(7, size));
          fs.readSync(fd, buf, 0, buf.length, 0);
          head = buf.toString('utf8');
        } finally { fs.closeSync(fd); }
      }
    } catch { exists = false; }
    return { ok: true, hasData: exists && size > 0, encrypted: head.startsWith('enc:v1:'), dpapi: safeStorage.isEncryptionAvailable() };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
});

/* ============================================================
   A-10 — pdf:save: سقف طول HTML (۳۲MB) + قفل ناوبری پنجره چاپ + sender مجاز فقط.
   پنجره مخفی به هیچ URL خارجی نمی‌رود (lockNavigation) و بعد از رندر بسته می‌شود. */
const PDF_MAX_HTML_BYTES = 32 * 1024 * 1024;

ipcMain.handle('pdf:save', async (e, payload) => {
  if (!validateSender(e)) return { ok: false, error: 'sender رد شد' };
  let pw = null;
  let tmpFile = null;
  try {
    const html = String(payload?.html || '');
    const filename = String(payload?.filename || 'گزارش').replace(/[\\/:*?"<>|]/g, '-').slice(0, 120);
    if (!html) return { ok: false, error: 'محتوای چاپ خالی است' };
    if (Buffer.byteLength(html, 'utf8') > PDF_MAX_HTML_BYTES) return { ok: false, error: 'محتوای چاپ بزرگ‌تر از سقف مجاز است' };
    tmpFile = path.join(app.getPath('temp'), `tarazman-print-${Date.now()}.html`);
    fs.writeFileSync(tmpFile, html, 'utf8');
    pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
    lockNavigation(pw.webContents, 'pdf');
    await pw.loadFile(tmpFile);
    const pdf = await pw.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { marginType: 'default' } });
    const parent = BrowserWindow.getFocusedWindow() || win;
    const res = await dialog.showSaveDialog(parent, {
      title: 'ذخیره PDF — بند ۱۳',
      defaultPath: path.join(app.getPath('documents'), `${filename}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    atomicWriteFileSync(res.filePath, pdf);
    return { ok: true, path: res.filePath };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  } finally {
    if (pw) { try { pw.destroy(); } catch {} }
    if (tmpFile) { try { fs.unlinkSync(tmpFile); } catch {} }
  }
});

/* ============================================================
   A-01 — سرو فایل‌های static با گارد کامل path traversal:
   decode → parse مسیر → normalize → resolve → relative → (realpath إن وجد)؛
   مسیر خارج از out (با ..، backslash، encoding، symlink) → 403 بدون fallback. */
function isInsideDirectory(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

app.whenReady().then(() => {
  /* موج ۲ — هویت تسک‌بار ویندوز: هم‌ارز appId در package.json */
  if (process.platform === 'win32') app.setAppUserModelId('ir.tarazman.er');

  /* موج ۱۰ — راه‌اندازی دیتابیس + مهاجرت یک‌باره vault→SQLite قبل از باز شدن پنجره؛
     در شکست، همه‌چیز مثل نسخهٔ ۷ ادامه می‌یابد (vault دست‌نخورده می‌ماند) */
  try {
    const st = dbLayer.init({ userData: app.getPath('userData'), vaultFile: VAULT_FILE(), safeStorage });
    /* v8.1.0 — fiscalRecovery: نتیجهٔ بازیابی سکتورهای سال مالی از vault تغییرنام‌یافتهٔ v8.0.0 (DB-001/DB-002) */
    console.log('[db] init:', JSON.stringify({ active: st.active, reason: st.reason || '-', migrated: !!st.migratedFromVault, fiscalRecovery: st.fiscalRecovery ? { recovered: st.fiscalRecovery.recovered, fiscalYears: st.fiscalRecovery.fiscalYears } : null }));
  } catch (e0) {
    console.error('[db] init crashed:', e0 && e0.message);
  }

  /* QA-01 (مأموریت QA v7.2.0 — باگ واقعی با بازتولید) — «خروجی JSON» تنظیمات هیچ
     فایلی نمی‌داد: anchor-click با blob: پس از قفل ناوبری A-03 مسیر دانلود را از
     دست می‌داد و هیچ will-download handler وجود نداشت. Main مالک دانلود می‌شود:
     ذخیره بدون dialog در پوشهٔ Downloads واقعی کاربر + بدون overwrite + ثبت خطا در Main
     (مسیر فایل ثبت می‌شود — محتوای مالی در Log نوشته نمی‌شود). */
  session.defaultSession.on('will-download', (event, item) => {
    try {
      const dir = app.getPath('downloads');
      fs.mkdirSync(dir, { recursive: true });
      const base = item.getFilename();
      const ext = path.extname(base);
      const stem = path.basename(base, ext);
      let target = path.join(dir, base);
      let k = 1;
      while (fs.existsSync(target)) { target = path.join(dir, `${stem} (${k++})${ext}`); }
      item.setSavePath(target);
      item.once('done', (_e, state) => {
        if (state === 'completed') console.log('[download] saved:', target);
        else console.error('[download] not-completed:', state, base);
      });
    } catch (e3) {
      console.error('[download] handler error:', e3 && e3.message);
    }
  });

  const realDist = fs.existsSync(DIST) ? fs.realpathSync(DIST) : DIST;

  // سرو فایل‌های export ایستا از پوشه out/
  protocol.handle('app', (request) => {
    try {
      /* A-01 — بررسی «..» روی URL خام قبل از هر normalize: new URL خودش ../.. را
         حذف می‌کند (به / تبدیل می‌شود) و گارد پایین‌دست هرگز آزموده نمی‌شد.
         URL خام را با regex خودمان می‌سنجیم تا همه شکل‌های .. / %2e%2e مسدود شوند. */
      const rawUrl = String(request.url || '');
      const rawPath = rawUrl.replace(/^app:\/\/local/, '').split('?')[0].split('#')[0];
      let rawDecoded;
      try { rawDecoded = decodeURIComponent(rawPath); } catch { return new Response('Bad encoding', { status: 400 }); }
      if (rawDecoded.split('/').includes('..') || rawPath.includes('..')) {
        return new Response('Forbidden', { status: 403 });
      }
      const u = new URL(request.url);
      let p;
      try { p = decodeURIComponent(u.pathname); } catch { return new Response('Bad encoding', { status: 400 }); }
      if (p === '/' || p === '') p = '/index.html';
      if (p.includes('\\') || p.includes('\0')) return new Response('Forbidden', { status: 403 });
      /* هر «..» در هر جای مسیر رد می‌شود (حتی normalize-safe) — ادامه با resolve+relative */
      if (p.split('/').includes('..')) return new Response('Forbidden', { status: 403 });
      const fp = path.resolve(realDist, '.' + path.posix.normalize('/' + p));
      if (!isInsideDirectory(realDist, fp)) return new Response('Forbidden', { status: 403 });
      let real = fp;
      try { real = fs.realpathSync(fp); } catch { /* مسیر ناموجود → fallback SPA در پایین */ }
      if (real !== fp && !isInsideDirectory(realDist, real)) return new Response('Forbidden', { status: 403 });
      if (real !== fp && fs.existsSync(real) && fs.statSync(real).isFile()) {
        return net.fetch(pathToFileURL(real).href);
      }
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        return net.fetch(pathToFileURL(fp).href);
      }
      // fallback: SPA → index.html
      return net.fetch(pathToFileURL(path.join(realDist, 'index.html')).href);
    } catch (err) {
      console.error('[app protocol]', err && err.message);
      return new Response('Internal error', { status: 500 });
    }
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    /* PERF-QA-01 فاز ۲ — مهلت خروج: نوشتن debounce-شدهٔ آخرِ رندرر ممکن است همین لحظه
       در جریان باشد (flush روی pagehide آغاز شده)؛ تا پایان آن چند صدم ثانیه صبر می‌کنیم.
       نوشتن اتمیک است، پس خطر خرابی فایل نیست — فقط جلوگیری از ازدست‌رفتن آخرین flush.
       موج ۱۰ — درس هارنس (بند ۱۲ سند موج): با SQLite/WAL، خروج تمیز باید منتظر apply
       در جریان بماند، سپس checkpoint کند و اتصال را ببندد. */
    const tryQuit = () => {
      if (vaultWritesInFlight > 0 || dbAppliesInFlight > 0) { setTimeout(tryQuit, 100); return; }
      try { dbLayer.close(); } catch {}
      app.quit();
    };
    setTimeout(tryQuit, 60);
  }
});
