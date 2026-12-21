/* ============================================================
   موج ۱۰ (v8.0.0) — لایهٔ SQLite در Main (write-through ردیفی)
   v8.1.0 (ممیزی DB-001/DB-002) — ارتقای نسخه‌دار schema v1→v2:
     «fiscalYears» به DATA_ENTITIES و «activeFiscalYearId» به کلیدهای kv اضافه شدند؛
     upgradeFiscalSectors سکتورهای سال مالی جاافتاده در DBهای v8.0.0 را از
     vault تغییرنام‌یافته (vault-store.txt.migrated-v7) به‌صورت idempotent بازیابی می‌کند.
   ------------------------------------------------------------
   ریشه‌کن‌کردن PERF-QA-01: حامل JSON هر ذخیره = stringify کل + IPC کل + نوشتن کل فایل
   (O(اندازهٔ داده))؛ اینجا هر تغییر = INSERT/DELETE همان رکوردها در تراکنش واحد
   (O(رکوردهای تغییرکرده)) با WAL و ایندکس‌های داغ.
   مرز ثابت IPC (قرارداد Rust-ready — کارفرما ۱۴۰۵/۱۰/۰۱):
     db:read-all / db:apply / db:stamp / db:status / db:checkpoint — فقط همین پنج.
   مهاجرت یک‌باره: اولین اجرای v8 اگر vault موجود باشد آن را می‌خواند، به جدول‌ها
   می‌ریزد، vault را به vault-store.txt.migrated-v7 تغییرنام می‌دهد (بدون حذف —
   بازگشت ممکن؛ بند ۱۲ سند موج ۱۰) و meta.seed را می‌نویسد.
   اگر better-sqlite3 در دسترس نباشد یا هر گام شکست بخورد، برنامه با مسیر قدیمی vault
   ادامه می‌دهد و db:status صادقانه active=false گزارش می‌کند — هیچ سکوتی نیست.
   DDL و فهرست موجودیت‌ها آینهٔ lib/dbSchema.ts است؛ تست هم‌ارزی برابری این دو را
   قفل می‌کند (tests/db-schema.test.ts). */

const fs = require('fs');
const path = require('path');

/* بارگذاری نرم — نبود ماژول native هرگز Main را نمی‌بندد */
let Database = null;
try { Database = require('better-sqlite3'); } catch (e) { Database = null; }

/* آینهٔ lib/dbSchema.ts — تست برابری قفل می‌کند */
const DATA_ENTITIES = [
  'accounts', 'sanads', 'treasuries', 'items', 'partners', 'invoices', 'checks', 'petty',
  'employees', 'payrolls', 'proformas', 'invCounts', 'moadian', 'reminders', 'smsLog',
  'floatGroups', 'floats', 'verifiers', 'roles', 'users', 'warehouses', 'wareMoves',
  'currencies', 'guarantees', 'checkbooks', 'productions', 'itemGroups', 'itemSubs',
  'itemCats', 'auditLog', 'purchaseRequests', 'dayConfirms', 'attendance', 'fiscalYears',
];
/* v8.1.0 — «activeFiscalYearId» کلید kv سطح‌بالا (DB-002)؛ settings جداگانه از state.settings می‌آید */
const APPLY_OBJ_KEYS = ['settings', 'company', 'wooCfg', 'smsCfg', 'counters', 'activeFiscalYearId'];
const SCHEMA_DB_VERSION = 2;

const tableFor = (e) => `t_${e}`;
const sOrNull = (v) => {
  if (v === undefined || v === null) return null;
  const t = String(v);
  return t.length ? t.slice(0, 512) : null;
};
/* آینهٔ PROJECTIONS در dbSchema.ts — برای مهاجرت (رندرر هنوز بالا نیامده) */
const PROJ = {
  accounts: (r) => [null, null, sOrNull(r.code), sOrNull(r.parentId), null],
  sanads: (r) => [sOrNull(r.date), null, sOrNull(r.no), sOrNull(r.aatf), null],
  treasuries: (r) => [sOrNull(r.date), sOrNull(r.type), sOrNull(r.no), sOrNull(r.treasuryAccId), sOrNull(r.counterAccId)],
  items: (r) => [null, null, sOrNull(r.code), sOrNull(r.catId), sOrNull(r.barcode)],
  partners: (r) => [null, sOrNull(r.type), sOrNull(r.code), sOrNull(r.nationalId), null],
  invoices: (r) => [sOrNull(r.date), sOrNull(r.kind), sOrNull(r.no), sOrNull(r.partnerId), null],
  checks: (r) => [sOrNull(r.dueDate), sOrNull(r.kind), sOrNull(r.no), sOrNull(r.partnerId), sOrNull(r.status)],
  petty: (r) => [sOrNull(r.date), sOrNull(r.type), sOrNull(r.no), sOrNull(r.accountId), null],
  employees: (r) => [null, null, sOrNull(r.code), sOrNull(r.nationalId), null],
  payrolls: (r) => [sOrNull(r.date), null, sOrNull(r.yearMonth), null, null],
  proformas: (r) => [sOrNull(r.date), sOrNull(r.kind), sOrNull(r.no), sOrNull(r.partnerId), null],
  invCounts: (r) => [sOrNull(r.date), null, sOrNull(r.no), null, null],
  moadian: (r) => [sOrNull(r.date), sOrNull(r.kind), sOrNull(r.no), sOrNull(r.invoiceId), null],
  reminders: (r) => [sOrNull(r.date), sOrNull(r.source), null, null, null],
  smsLog: (r) => [sOrNull(r.date), null, null, sOrNull(r.phone), null],
  floatGroups: null,
  floats: (r) => [null, null, sOrNull(r.code), sOrNull(r.groupId), null],
  verifiers: null,
  roles: null,
  users: (r) => [null, r.active ? 'active' : 'off', sOrNull(r.username), sOrNull(r.roleId), null],
  warehouses: (r) => [null, null, sOrNull(r.code), null, null],
  wareMoves: (r) => [sOrNull(r.date), sOrNull(r.kind), sOrNull(r.no), sOrNull(r.warehouseId), sOrNull(r.itemId)],
  currencies: (r) => [sOrNull(r.date), null, sOrNull(r.code), null, null],
  guarantees: (r) => [sOrNull(r.date), sOrNull(r.type), sOrNull(r.no), sOrNull(r.kind), null],
  checkbooks: (r) => [sOrNull(r.date), null, sOrNull(r.no), sOrNull(r.bankAccId), null],
  productions: (r) => [sOrNull(r.date), null, sOrNull(r.no), sOrNull(r.productItemId), null],
  itemGroups: (r) => [null, null, sOrNull(r.code), sOrNull(r.warehouseId), null],
  itemSubs: (r) => [null, null, sOrNull(r.code), sOrNull(r.groupId), null],
  itemCats: (r) => [null, null, sOrNull(r.code), sOrNull(r.subId), null],
  auditLog: (r) => [sOrNull(r.at), sOrNull(r.action), null, sOrNull(r.entity), null],
  purchaseRequests: (r) => [sOrNull(r.date), sOrNull(r.status), sOrNull(r.no), sOrNull(r.itemId), null],
  dayConfirms: (r) => [sOrNull(r.date), sOrNull(r.kind), null, null, null],
  attendance: (r) => [null, null, sOrNull(r.yearMonth), sOrNull(r.empId), null],
  /* v8.1.0 (DB-001) — سال مالی: date=شروع، kind=وضعیت باز/بسته */
  fiscalYears: (r) => [sOrNull(r.start), sOrNull(r.status), null, null, null],
};

const recIdCjs = (r, entity, ord) => {
  if (r && typeof r === 'object' && typeof r.id === 'string' && r.id) return r.id;
  return `idx:${entity}:${ord}`;
};

function buildDdl() {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    ...DATA_ENTITIES.map((e) =>
      `CREATE TABLE IF NOT EXISTS ${tableFor(e)} (id TEXT PRIMARY KEY, ord INTEGER NOT NULL, date TEXT, kind TEXT, no TEXT, ref1 TEXT, ref2 TEXT, payload TEXT NOT NULL)`),
  ];
  for (const e of DATA_ENTITIES) {
    if (!PROJ[e]) continue;
    stmts.push(`CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_date ON ${tableFor(e)}(date)`);
    stmts.push(`CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_kind ON ${tableFor(e)}(kind)`);
    stmts.push(`CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_no ON ${tableFor(e)}(no)`);
    stmts.push(`CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_ref1 ON ${tableFor(e)}(ref1)`);
    stmts.push(`CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_ref2 ON ${tableFor(e)}(ref2)`);
  }
  stmts.push(`CREATE INDEX IF NOT EXISTS ix_t_sanads_aatf ON t_sanads(ref1)`);
  return stmts;
}

/* ---------------- وضعیت لایه ---------------- */
let db = null;
let dbPath = '';
let status = { active: false, reason: 'init نشده', path: '', bytes: 0, walBytes: 0, schemaDbVersion: 0, migratedFromVault: null };
let stmtCache = new Map();

function logErr(scope, err) {
  try { console.error('[db]', scope, err && err.message || err); } catch {}
}

function prep(sql) {
  let st = stmtCache.get(sql);
  if (!st) { st = db.prepare(sql); stmtCache.set(sql, st); }
  return st;
}

function metaGet(key) {
  const row = prep('SELECT value FROM meta WHERE key = ?').get(key);
  return row ? row.value : null;
}
function metaSet(key, value) {
  prep('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

/* ---------------- مهاجرت از vault ---------------- */
function readVaultPlain(vaultFile, safeStorage) {
  let raw;
  try { raw = fs.readFileSync(vaultFile, 'utf8'); } catch { return null; }
  try {
    if (raw.startsWith('enc:v1:')) {
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) return { err: 'رمزگشایی vault ممکن نیست — DPAPI در دسترس نیست' };
      return { plain: safeStorage.decryptString(Buffer.from(raw.slice(7), 'base64')) };
    }
    return { plain: raw }; // سازگاری plaintext قدیمی
  } catch (e) {
    return { err: String(e && e.message || e) };
  }
}

function migrateFromVault(vaultFile, safeStorage) {
  const r = readVaultPlain(vaultFile, safeStorage);
  if (r.err || !r.plain) {
    if (r.err) logErr('migrate:vault-read', r.err);
    return { migrated: false, reason: r.err || 'vault خوانده نشد' };
  }
  let payload;
  try { payload = JSON.parse(r.plain); } catch (e) { logErr('migrate:parse', e); return { migrated: false, reason: 'JSON vault نامعتبر است' }; }
  const data = payload && payload.state && payload.state.data;
  if (!data || typeof data !== 'object') return { migrated: false, reason: 'ساختار vault بدون state.data' };

  const counts = {};
  const tx = db.transaction(() => {
    for (const e of DATA_ENTITIES) {
      const list = Array.isArray(data[e]) ? data[e] : [];
      const proj = PROJ[e] || (() => [null, null, null, null, null]);
      const ins = prep(`INSERT INTO ${tableFor(e)} (id, ord, date, kind, no, ref1, ref2, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET ord = excluded.ord, date = excluded.date, kind = excluded.kind, no = excluded.no, ref1 = excluded.ref1, ref2 = excluded.ref2, payload = excluded.payload`);
      for (let i = 0; i < list.length; i++) {
        const rec = list[i];
        const [date, kind, no, ref1, ref2] = proj(rec || {});
        ins.run(recIdCjs(rec, e, i), i, date, kind, no, ref1, ref2, JSON.stringify(rec ?? null));
      }
      counts[e] = list.length;
    }
    if (payload.state && payload.state.settings) metaSet('obj:settings', JSON.stringify(payload.state.settings));
    /* v8.1.0 — همهٔ کلیدهای kv (شامل activeFiscalYearId) از خودِ فهرست آینه می‌آیند؛
       settings جداگانه است چون از state.settings می‌آید نه data */
    for (const o of APPLY_OBJ_KEYS) {
      if (o === 'settings') continue;
      if (data[o] !== undefined) metaSet('obj:' + o, JSON.stringify(data[o] ?? null));
    }
    if (payload.dataStamp && typeof payload.dataStamp === 'object') metaSet('dataStamp', JSON.stringify(payload.dataStamp));
    metaSet('migratedFromVaultAt', new Date().toISOString());
    metaSet('migratedCounts', JSON.stringify(counts));
    metaSet('schemaDbVersion', String(SCHEMA_DB_VERSION));
    metaSet('seed', '1');
  });
  tx();
  /* بازگشت ممکن — vault حذف نمی‌شود، فقط تغییرنام (بند ۱۲ سند موج ۱۰) */
  let renamed = false;
  try { fs.renameSync(vaultFile, vaultFile + '.migrated-v7'); renamed = true; } catch (e) { logErr('migrate:rename', e); }
  return { migrated: true, counts, renamed };
}

/* ---------------- راه‌اندازی ---------------- */
function init({ userData, vaultFile, safeStorage }) {
  stmtCache = new Map();
  dbPath = path.join(userData, 'tarazman-er.db');
  status = { active: false, reason: '', path: dbPath, bytes: 0, walBytes: 0, schemaDbVersion: 0, migratedFromVault: null, fiscalRecovery: null };
  if (!Database) {
    status.reason = 'ماژول better-sqlite3 در دسترس نیست — ادامه با حامل JSON (مسیر قدیمی)';
    logErr('init', status.reason);
    return status;
  }
  try {
    fs.mkdirSync(userData, { recursive: true });
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    for (const st of buildDdl()) db.exec(st); /* DDL idempotent — جدول t_fiscalYears در DBهای قدیمی هم اینجا ساخته می‌شود */

    const seeded = metaGet('seed') === '1';
    if (!seeded) {
      const existsVault = vaultFile && fs.existsSync(vaultFile);
      if (existsVault) {
        const m = migrateFromVault(vaultFile, safeStorage);
        if (m.migrated) {
          status.migratedFromVault = { at: metaGet('migratedFromVaultAt'), counts: m.counts, renamed: m.renamed };
          try { console.log('[db] migration OK —', JSON.stringify({ tables: Object.keys(m.counts).length, rows: Object.values(m.counts).reduce((a, b) => a + b, 0), renamed: m.renamed })); } catch {}
        } else {
          /* مهاجرت شکست خورد — vault دست‌نخورده می‌ماند و مسیر قدیمی کار می‌کند */
          status.reason = 'مهاجرت vault شکست خورد: ' + (m.reason || 'نامعلوم');
          try { db.close(); } catch {}
          db = null;
          return status;
        }
      }
    }

    /* v8.1.0 — ارتقای نسخه‌دار (v1→v2): DBهای v8.0.0 سکتورهای سال مالی را ندارند؛
       upgradeFiscalSectors آن‌ها را از vault تغییرنام‌یافته بازیابی می‌کند (idempotent).
       نسخه schema فقط وقتی بالا می‌رود که ارتقا بدون خطا تمام شده باشد. */
    const storedVerRaw = metaGet('schemaDbVersion');
    const storedVer = storedVerRaw === null ? 0 : (parseInt(storedVerRaw, 10) || 0);
    if (storedVer < SCHEMA_DB_VERSION) {
      const up = upgradeFiscalSectors(vaultFile, safeStorage);
      status.fiscalRecovery = up;
      if (up.error) { try { console.error('[db] fiscal upgrade deferred:', up.error); } catch {} }
      else metaSet('schemaDbVersion', String(SCHEMA_DB_VERSION));
    } else if (storedVerRaw === null) {
      metaSet('schemaDbVersion', String(SCHEMA_DB_VERSION));
    }
    status.schemaDbVersion = parseInt(String(metaGet('schemaDbVersion') || '0'), 10) || SCHEMA_DB_VERSION;
    status.active = true;
    status.reason = '';
    refreshSizes();
    return status;
  } catch (e) {
    logErr('init', e);
    status.reason = 'بازکردن دیتابیس ناموفق بود: ' + String(e && e.message || e);
    try { db && db.close(); } catch {}
    db = null;
    return status;
  }
}

function refreshSizes() {
  try {
    status.bytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
    const wal = dbPath + '-wal';
    status.walBytes = fs.existsSync(wal) ? fs.statSync(wal).size : 0;
  } catch {}
}

/* ---------------- عملیات ---------------- */
function applyDiff(diff) {
  if (!db) return { ok: false, error: 'db غیرفعال است' };
  try {
    const up = diff && diff.upserts || {};
    const del = diff && diff.deletes || {};
    const objs = diff && diff.objs || null; /* {settings?/company?/...: مقدار} — فقط تغییرکرده‌ها */
    const run = db.transaction(() => {
      for (const e of Object.keys(up)) {
        if (!DATA_ENTITIES.includes(e)) continue;
        const proj = PROJ[e] || (() => [null, null, null, null, null]);
        const ins = prep(`INSERT INTO ${tableFor(e)} (id, ord, date, kind, no, ref1, ref2, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET ord = excluded.ord, date = excluded.date, kind = excluded.kind, no = excluded.no, ref1 = excluded.ref1, ref2 = excluded.ref2, payload = excluded.payload`);
        for (const row of up[e]) {
          if (!row || typeof row.id !== 'string' || !row.id || typeof row.payload !== 'string') continue;
          const p = row.proj && typeof row.proj === 'object' && !Array.isArray(row.proj)
            ? [row.proj.date, row.proj.kind, row.proj.no, row.proj.ref1, row.proj.ref2]
            : null;
          const seq = p || proj(safeParse(row.payload) || {});
          ins.run(row.id, Number(row.ord) || 0, seq[0], seq[1], seq[2], seq[3], seq[4], row.payload);
        }
      }
      for (const e of Object.keys(del)) {
        if (!DATA_ENTITIES.includes(e)) continue;
        const d = prep(`DELETE FROM ${tableFor(e)} WHERE id = ?`);
        for (const id of del[e]) if (typeof id === 'string') d.run(id);
      }
      if (objs && typeof objs === 'object') {
        for (const k of Object.keys(objs)) {
          if (!APPLY_OBJ_KEYS.includes(k)) continue;
          metaSet('obj:' + k, JSON.stringify(objs[k] ?? null));
        }
      }
      if (diff && diff.stamp && typeof diff.stamp === 'object') metaSet('dataStamp', JSON.stringify(diff.stamp));
    });
    run();
    refreshSizes();
    return { ok: true };
  } catch (e) {
    logErr('apply', e);
    return { ok: false, error: String(e && e.message || e) };
  }
}

function safeParse(t) { try { return JSON.parse(t); } catch { return null; } }

function readAll() {
  if (!db) return { ok: false, error: 'db غیرفعال است' };
  try {
    const entities = {};
    const counts = {};
    for (const e of DATA_ENTITIES) {
      const rows = prep(`SELECT ord, payload FROM ${tableFor(e)} ORDER BY ord`).all();
      entities[e] = rows;
      counts[e] = rows.length;
    }
    const objs = {};
    for (const k of APPLY_OBJ_KEYS) {
      const v = metaGet('obj:' + k);
      if (v !== null) objs[k] = safeParse(v);
    }
    const stampRaw = metaGet('dataStamp');
    return {
      ok: true,
      seeded: metaGet('seed') === '1',
      schemaDbVersion: SCHEMA_DB_VERSION,
      entities,
      objs,
      counts,
      stamp: stampRaw ? safeParse(stampRaw) : null,
      migratedFromVault: status.migratedFromVault,
    };
  } catch (e) {
    logErr('readAll', e);
    return { ok: false, error: String(e && e.message || e) };
  }
}

function getStamp() {
  if (!db) return { ok: false, error: 'db غیرفعال است' };
  try {
    const raw = metaGet('dataStamp');
    return { ok: true, stamp: raw ? safeParse(raw) : null };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function checkpoint() {
  if (!db) return { ok: false, error: 'db غیرفعال است' };
  try { db.pragma('wal_checkpoint(TRUNCATE)'); refreshSizes(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

/* ---------------- v8.1.0 — ارتقای نسخه‌دار v1→v2 (DB-001/DB-002) ----------------
   بازیابی سکتورهای سال مالی از vault تغییرنام‌یافتهٔ v8.0.0:
   مهاجرت v8.0.0 چون fiscalYears/activeFiscalYearId را در فهرست‌ها نداشت، این دو سکتور
   را در SQLite نمی‌نوشت؛ دادهٔ اصلی در فایل vault-store.txt.migrated-v7 دست‌نخورده مانده
   است. این تابع (فقط وقتی DB فاقد سکتور است) آن را بازیابی می‌کند:
   • idempotent — اجرای مجدد هیچ داده‌ای را بازنویسی/تکرار نمی‌کند (گارد: سکتور موجود؟)
   • اتمیک — همهٔ درج‌ها + مهر بازیابی در یک تراکنش؛ شکست = rollback کامل
   • بدون پرتاب — خطا فقط در خروجی ثبت می‌شود تا init و برنامه هرگز به‌خاطر ارتقا نماند
   • سکوت صفر — نتیجه در status.fiscalRecovery و لاگ گزارش می‌شود */
function upgradeFiscalSectors(vaultFile, safeStorage) {
  const out = { ran: true, recovered: false, fiscalYears: 0, activeFiscalYearId: null, source: null, error: null };
  if (!db) { out.ran = false; out.error = 'db غیرفعال است'; return out; }
  try {
    const tx = db.transaction(() => {
      const hasRows = prep('SELECT COUNT(*) AS c FROM t_fiscalYears').get().c > 0;
      const hasActive = metaGet('obj:activeFiscalYearId') !== null;
      if (hasRows || hasActive) return; /* سکتور موجود — بازنویسی ممنوع (idempotence) */
      const legacy = vaultFile ? vaultFile + '.migrated-v7' : '';
      if (!legacy || !fs.existsSync(legacy)) return; /* DB تازه یا vault قدیمی حذف شده — no-op */
      const r = readVaultPlain(legacy, safeStorage);
      if (r.err || !r.plain) { out.error = 'بازیابی vault قدیمی ممکن نشد: ' + (r.err || 'خوانده نشد'); return; }
      let payload;
      try { payload = JSON.parse(r.plain); } catch (e) { out.error = 'JSON vault قدیمی نامعتبر است'; return; }
      const data = payload && payload.state && payload.state.data;
      if (!data || typeof data !== 'object') { out.error = 'ساختار vault قدیمی بدون state.data'; return; }
      const fys = Array.isArray(data.fiscalYears) ? data.fiscalYears : [];
      const act = typeof data.activeFiscalYearId === 'string' ? data.activeFiscalYearId : '';
      const proj = PROJ.fiscalYears || (() => [null, null, null, null, null]);
      const ins = prep(`INSERT INTO t_fiscalYears (id, ord, date, kind, no, ref1, ref2, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET ord = excluded.ord, date = excluded.date, kind = excluded.kind, no = excluded.no, ref1 = excluded.ref1, ref2 = excluded.ref2, payload = excluded.payload`);
      for (let i = 0; i < fys.length; i++) {
        const rec = fys[i];
        const [date, kind, no, ref1, ref2] = proj(rec || {});
        ins.run(recIdCjs(rec, 'fiscalYears', i), i, date, kind, no, ref1, ref2, JSON.stringify(rec ?? null));
      }
      metaSet('obj:activeFiscalYearId', JSON.stringify(act)); /* رشته هم در kv meta ذخیره می‌شود (JSON رفت‌وبرگشت دقیق) */
      metaSet('fiscalRecoveryAt', new Date().toISOString());
      metaSet('fiscalRecoveryCounts', JSON.stringify({ fiscalYears: fys.length, activeFiscalYearId: act }));
      out.recovered = true; out.fiscalYears = fys.length; out.activeFiscalYearId = act; out.source = legacy;
    });
    tx();
  } catch (e) {
    out.error = String(e && e.message || e);
    logErr('upgrade:fiscal', e);
  }
  return out;
}

function close() {
  if (!db) return;
  try { db.pragma('wal_checkpoint(TRUNCATE)'); } catch {}
  try { db.close(); } catch {}
  db = null;
  status.active = false;
}

function currentStatus() {
  refreshSizes();
  return { ...status };
}

module.exports = {
  available: !!Database,
  DATA_ENTITIES,
  APPLY_OBJ_KEYS,
  SCHEMA_DB_VERSION,
  buildDdl,
  init,
  applyDiff,
  readAll,
  getStamp,
  checkpoint,
  close,
  status: currentStatus,
};
