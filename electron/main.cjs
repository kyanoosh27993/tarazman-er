/**
 * ترازمان_ERP — نسخه دسکتاپ ویندوز (Electron)
 * اجرای کاملاً مستقل و آفلاین: محتوای export ایستا (پوشه out/) از طریق
 * پروتکل داخلی app:// سرو می‌شود تا localStorage و مسیرهای مطلق Next کار کنند.
 */
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const DIST = path.join(__dirname, '..', 'out');

// scheme استاندارد تا origin پایدار باشد و localStorage/persist کار کند
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#0b1020',
    autoHideMenuBar: true,
    title: 'ترازمان_ERP',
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
ipcMain.handle('pdf:save', async (_e, payload) => {
  let pw = null;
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
