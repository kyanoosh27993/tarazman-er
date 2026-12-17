/**
 * ترازمان_ERP — پل امن preload (بند ۱۳)
 * فقط توابع مشخص و محدود به renderer داده می‌شود؛ contextIsolation حفظ می‌شود.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tarazmanVault', {
  /** موج ۱ — خواندن/نوشتن حالت ذخیره‌شده برنامه در vault رمزنگاری‌شده (DPAPI) */
  read: () => ipcRenderer.invoke('vault:read'),
  write: (value) => ipcRenderer.invoke('vault:write', value),
});

contextBridge.exposeInMainWorld('tarazmanPDF', {
  /** ذخیره PDF: main پنجره مخفی را رندر، printToPDF و با دیالوگ ویندوز محل ذخیره را می‌پرسد */
  save: (payload) => ipcRenderer.invoke('pdf:save', payload),
});

contextBridge.exposeInMainWorld('tarazmanBackup', {
  /** موج ۲ — پشتیبان خودکار دوره‌ای (DEC-10): ذخیره payload پشتیبان در userData/auto-backups + چرخش ۳۰ نسخه */
  autoSave: (json) => ipcRenderer.invoke('backup:autoSave', json),
  /** فهرست نسخه‌های پشتیبان خودکار (نمایش وضعیت در تنظیمات) */
  list: () => ipcRenderer.invoke('backup:list'),
});
