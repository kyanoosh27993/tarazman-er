/**
 * ترازمان_ERP — پل امن preload (بند ۱۳)
 * فقط توابع مشخص و محدود به renderer داده می‌شود؛ contextIsolation حفظ می‌شود.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tarazmanVault', {
  /** موج ۱ — خواندن/نوشتن حالت ذخیره‌شده برنامه در vault رمزنگاری‌شده (DPAPI) */
  read: () => ipcRenderer.invoke('vault:read'),
  write: (value) => ipcRenderer.invoke('vault:write', value),
  /** PERF-QA-01 — خواندن سبک فقط-مهر برای تشخیص نوشتن نمونهٔ دیگر (بدون انتقال کل حامل) */
  stamp: () => ipcRenderer.invoke('vault:stamp'),
  /** ممیزی v7.2.0 (P1-03) — وضعیت رمزنگاری vault بدون افشای محتوا (dpapi/encrypted/hasData) */
  status: () => ipcRenderer.invoke('vault:status'),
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
  /** ممیزی v7.2.0 (P0-01) — خواندن امن یک نسخهٔ پشتیبان: ورودی فقط «نام فایل» است؛
      main فایل را مقید به auto-backups رمزگشایی (safeStorage) و اعتبارسنجی می‌کند */
  read: (name) => ipcRenderer.invoke('backup:read', name),
});

contextBridge.exposeInMainWorld('tarazmanDB', {
  /** موج ۱۰ (v8.0.0) — دیتابیس ردیفی SQLite (write-through).
      مرز ثابت پنج‌تایی: readAll/apply/stamp/status/checkpoint — جزئیات در electron/db.cjs.
      apply = تراکنش اتمیک upsert/delete ردیفی؛ شکست → ok=false (رندرر کش را commit نمی‌کند) */
  readAll: () => ipcRenderer.invoke('db:read-all'),
  apply: (diff) => ipcRenderer.invoke('db:apply', diff),
  stamp: () => ipcRenderer.invoke('db:stamp'),
  status: () => ipcRenderer.invoke('db:status'),
  checkpoint: () => ipcRenderer.invoke('db:checkpoint'),
});
