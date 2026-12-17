/**
 * ترازمان_ERP — نسخه دسکتاپ ویندوز (Electron)
 * اجرای کاملاً مستقل و آفلاین: محتوای export ایستا (پوشه out/) از طریق
 * پروتکل داخلی app:// سرو می‌شود تا localStorage و مسیرهای مطلق Next کار کنند.
 */
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const DIST = path.join(__dirname, '..', 'out');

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

  // لینک‌های بیرونی در مرورگر پیش‌فرض باز شوند، نه داخل اپ
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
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

ipcMain.handle('vault:read', async () => {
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
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

ipcMain.handle('vault:write', async (_e, value) => {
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
    fs.writeFileSync(f, raw, 'utf8');
    return { ok: true, encrypted };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

/* ============================================================
   موج ۲ — پشتیبان خودکار دوره‌ای (DEC-10 — رفع بحرانی T-R50-1 + T-R50-2/3):
   renderer هر ۲۴ ساعت payload پشتیبانِ «بدون راز + مهر نسخه» (همان قالب خروجی دستی
   بازیابی‌پذیر از تنظیمات) را با IPC به اینجا می‌فرستد؛ اینجا در
   userData/auto-backups ذخیره و تا ۳۰ نسخه اخیر نگه‌داری می‌شود (چرخش).
   نسخه‌های قبلی با «بازگردانی از فایل» تنظیمات قابل بازیابی‌اند. */
const BACKUP_DIR = () => path.join(app.getPath('userData'), 'auto-backups');
const BACKUP_KEEP = 30;

function rotateBackups() {
  try {
    const dir = BACKUP_DIR();
    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.json'))
      .map(f => ({ f, m: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.m - a.m);
    for (const { f } of files.slice(BACKUP_KEEP)) {
      try { fs.unlinkSync(path.join(dir, f)); } catch {}
    }
    return files.length;
  } catch { return 0; }
}

ipcMain.handle('backup:autoSave', async (_e, json) => {
  try {
    const text = String(json || '');
    if (!text || text.length < 2) return { ok: false, error: 'payload خالی است' };
    const dir = BACKUP_DIR();
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const f = path.join(dir, `tarazman-auto-${stamp}.json`);
    fs.writeFileSync(f, text, 'utf8');
    const count = rotateBackups();
    return { ok: true, path: f, count };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

ipcMain.handle('backup:list', async () => {
  try {
    const dir = BACKUP_DIR();
    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const st = fs.statSync(path.join(dir, f));
        return { name: f, bytes: st.size, at: st.mtime.toISOString() };
      })
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    return { ok: true, dir, files };
  } catch {
    return { ok: true, dir: '', files: [] };
  }
});

ipcMain.handle('pdf:save', async (_e, payload) => {  let pw = null;
  let tmpFile = null;
  try {
    const html = String(payload?.html || '');
    const filename = String(payload?.filename || 'گزارش');
    if (!html) return { ok: false, error: 'محتوای چاپ خالی است' };
    tmpFile = path.join(app.getPath('temp'), `tarazman-print-${Date.now()}.html`);
    fs.writeFileSync(tmpFile, html, 'utf8');
    pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
    await pw.loadFile(tmpFile);
    const pdf = await pw.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { marginType: 'default' } });
    const parent = BrowserWindow.getFocusedWindow() || win;
    const res = await dialog.showSaveDialog(parent, {
      title: 'ذخیره PDF — بند ۱۳',
      defaultPath: path.join(app.getPath('documents'), `${filename}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(res.filePath, pdf);
    return { ok: true, path: res.filePath };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  } finally {
    if (pw) { try { pw.destroy(); } catch {} }
    if (tmpFile) { try { fs.unlinkSync(tmpFile); } catch {} }
  }
});

app.whenReady().then(() => {
  /* موج ۲ — هویت تسک‌بار ویندوز: هم‌ارز appId در package.json */
  if (process.platform === 'win32') app.setAppUserModelId('ir.tarazman.er');

  // سرو فایل‌های export ایستا از پوشه out/
  protocol.handle('app', (request) => {
    const u = new URL(request.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const fp = path.join(DIST, p);
    if (!fp.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
    if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
      return net.fetch(pathToFileURL(fp).href);
    }
    // fallback: SPA → index.html
    return net.fetch(pathToFileURL(path.join(DIST, 'index.html')).href);
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
