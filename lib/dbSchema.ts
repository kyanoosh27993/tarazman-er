/* ============================================================
   موج ۱۰ (v8.0.0) — طرح schema خالص SQLite + موتور diff ردیفی
   v8.1.0 — ارتقای نسخه‌دار schema (v1→v2):
     DB-001/DB-002 (ممیزی v8.1.0): «fiscalYears» موجودیت ردیفی و «activeFiscalYearId»
     کلید kv سطح‌بالا در v8.0.0 غایب بودند و مسیر SQLite آن‌ها را نمی‌نوشت/نمی‌خواند —
     این نسخه هر دو سکتور را در قرارداد ذخیره‌سازی پوشش می‌دهد (SCHEMA_DB_VERSION=2)
     و db.cjs مهاجرت نسخه‌دار v1→v2 برای بازیابی سکتورهای جاافتاده از vault تغییرنام‌یافته دارد.
   ------------------------------------------------------------
   منشأ: docs/roadmap/wave-10-sqlite.md — ریشه‌کن‌کردن PERF-QA-01 برای همیشه:
   حامل JSON یکپارچه هر ذخیره = stringify کامل + IPC کامل + نوشتن کامل فایل
   (O(اندازهٔ داده))؛ در SQLite ثبت هر رکورد O(همان رکورد) است.
   قرارداد معماری (Rust-ready — تصمیم کارفرما ۱۴۰۵/۱۰/۰۱):
     • کل منطق DB در مرز db.cjs/IPC ثابت است (db:read-all / db:apply / db:stamp /
       db:status / db:checkpoint) — اگر روزی بایندینگ Rust جایگزین better-sqlite3
       شود فقط داخل db.cjs عوض می‌شود؛ renderer و schema و تست‌ها دست‌نخورده می‌مانند.
   طراحی جدول‌ها (تصمیم مستند در WAVE-10-REPORT):
     جدول‌به‌جدول معادل Data با ستون‌های (id, ord, date, kind, no, ref1, ref2, payload) —
     payload = JSON.stringify دقیق رکورد (بایت‌یکسان ماندن خروجی پشتیبان را تضمین می‌کند)
     و ستون‌های date/kind/no/ref1/ref2 «پیش‌تصویر ایندکس‌شده» همان فیلدهای داغ‌اند
     (تاریخ/نوع/شماره/طرف‌حساب/کالا) — ایندکس‌های SQL برای گزارش‌ها.
   این ماژول عمداً خالص (بدون DOM/Electron/better-sqlite3) است تا در vitest تست شود.
   امنیت: payload فقط JSON است؛ id فقط رشته؛ هیچ interp مسیر/SQL از ورودی کاربر نیست —
   نام جدول‌ها فقط از فهرست ثابت DATA_ENTITIES می‌آید. */

/** نسخه schema دیتابیس — با هر تغییر DDL باید بالا برود و مسیر مهاجرت داشته باشد
 *  v1 = موج ۱۰ (v8.0.0) — ۳۳ جدول موجودیت
 *  v2 = v8.1.0 — افزودن t_fiscalYears + کلید kv «activeFiscalYearId» + مهاجرت بازیابی (db.cjs upgradeFiscalSectors) */
export const SCHEMA_DB_VERSION = 2;

/** فهرست ثابت و مرتب موجودیت‌های آرایه‌ای Data — ترتیب = ترتیب جدول‌ها در read-all
 *  v8.1.0 (DB-001): «fiscalYears» آرایه‌ای سطح‌بالا در Data است (lib/store.ts) و مانند هر
 *  موجودیت آرایه‌ای دیگر باید جدول ردیفی اختصاصی داشته باشد — غایب‌بودنش در v8.0.0 یعنی
 *  مهاجرت vault→SQLite این سکتور را می‌ریخت و diff هیچ‌وقت تغییر آن را نمی‌نوشت. */
export const DATA_ENTITIES = [
  'accounts', 'sanads', 'treasuries', 'items', 'partners', 'invoices', 'checks', 'petty',
  'employees', 'payrolls', 'proformas', 'invCounts', 'moadian', 'reminders', 'smsLog',
  'floatGroups', 'floats', 'verifiers', 'roles', 'users', 'warehouses', 'wareMoves',
  'currencies', 'guarantees', 'checkbooks', 'productions', 'itemGroups', 'itemSubs',
  'itemCats', 'auditLog', 'purchaseRequests', 'dayConfirms', 'attendance', 'fiscalYears',
] as const;

export type DataEntity = (typeof DATA_ENTITIES)[number];

/** کلیدهای آبجکتی/اسکالری Data — به‌صورت kv در جدول meta ذخیره می‌شوند (کلید = 'obj:<key>')
 *  v8.1.0 (DB-002): «activeFiscalYearId» فیلد سطح‌بالا و رشته‌ای است (owner مستقیم: Data)
 *  و مالک آن هیچ آبجکتی نیست — لذا به‌عنوان کلید kv مستقل ذخیره می‌شود؛ JSON.stringify رشته
 *  رفت‌وبرگشت دقیق دارد و fillMissing مقدار غایب را '' پیش‌فرض می‌کند. */
export const DATA_OBJECTS = ['company', 'wooCfg', 'smsCfg', 'counters', 'activeFiscalYearId'] as const;
export type DataObject = (typeof DATA_OBJECTS)[number];

/** پیش‌تصویر ایندکس‌شدهٔ یک رکورد — ستون‌های جستجوی داغ */
export type Proj = { date: string | null; kind: string | null; no: string | null; ref1: string | null; ref2: string | null };

const s = (v: unknown): string | null => {
  if (v === undefined || v === null) return null;
  const t = String(v);
  return t.length ? t.slice(0, 512) : null;
};

type AnyRec = Record<string, unknown>;

/** استخراج ستون‌های ایندکس از رکورد — فقط برای موجودیت‌های داخلی/داغ؛ بقیه null projection */
export const PROJECTIONS: Record<DataEntity, ((r: AnyRec) => Proj) | null> = {
  accounts: (r) => ({ date: null, kind: null, no: s(r.code), ref1: s(r.parentId), ref2: null }),
  sanads: (r) => ({ date: s(r.date), kind: null, no: s(r.no), ref1: s(r.aatf), ref2: null }),
  treasuries: (r) => ({ date: s(r.date), kind: s(r.type), no: s(r.no), ref1: s(r.treasuryAccId), ref2: s(r.counterAccId) }),
  items: (r) => ({ date: null, kind: null, no: s(r.code), ref1: s(r.catId), ref2: s(r.barcode) }),
  partners: (r) => ({ date: null, kind: s(r.type), no: s(r.code), ref1: s(r.nationalId), ref2: null }),
  invoices: (r) => ({ date: s(r.date), kind: s(r.kind), no: s(r.no), ref1: s(r.partnerId), ref2: null }),
  checks: (r) => ({ date: s(r.dueDate), kind: s(r.kind), no: s(r.no), ref1: s(r.partnerId), ref2: s(r.status) }),
  petty: (r) => ({ date: s(r.date), kind: s(r.type), no: s(r.no), ref1: s(r.accountId), ref2: null }),
  employees: (r) => ({ date: null, kind: null, no: s(r.code), ref1: s(r.nationalId), ref2: null }),
  payrolls: (r) => ({ date: s(r.date), kind: null, no: s(r.yearMonth), ref1: null, ref2: null }),
  proformas: (r) => ({ date: s(r.date), kind: s(r.kind), no: s(r.no), ref1: s(r.partnerId), ref2: null }),
  invCounts: (r) => ({ date: s(r.date), kind: null, no: s(r.no), ref1: null, ref2: null }),
  moadian: (r) => ({ date: s(r.date), kind: s(r.kind), no: s(r.no), ref1: s(r.invoiceId), ref2: null }),
  reminders: (r) => ({ date: s(r.date), kind: s(r.source), no: null, ref1: null, ref2: null }),
  smsLog: (r) => ({ date: s(r.date), kind: null, no: null, ref1: s(r.phone), ref2: null }),
  floatGroups: null,
  floats: (r) => ({ date: null, kind: null, no: s(r.code), ref1: s(r.groupId), ref2: null }),
  verifiers: null,
  roles: null,
  users: (r) => ({ date: null, kind: r.active ? 'active' : 'off', no: s(r.username), ref1: s(r.roleId), ref2: null }),
  warehouses: (r) => ({ date: null, kind: null, no: s(r.code), ref1: null, ref2: null }),
  wareMoves: (r) => ({ date: s(r.date), kind: s(r.kind), no: s(r.no), ref1: s(r.warehouseId), ref2: s(r.itemId) }),
  currencies: (r) => ({ date: s(r.date), kind: null, no: s(r.code), ref1: null, ref2: null }),
  guarantees: (r) => ({ date: s(r.date), kind: s(r.type), no: s(r.no), ref1: s(r.kind), ref2: null }),
  checkbooks: (r) => ({ date: s(r.date), kind: null, no: s(r.no), ref1: s(r.bankAccId), ref2: null }),
  productions: (r) => ({ date: s(r.date), kind: null, no: s(r.no), ref1: s(r.productItemId), ref2: null }),
  itemGroups: (r) => ({ date: null, kind: null, no: s(r.code), ref1: s(r.warehouseId), ref2: null }),
  itemSubs: (r) => ({ date: null, kind: null, no: s(r.code), ref1: s(r.groupId), ref2: null }),
  itemCats: (r) => ({ date: null, kind: null, no: s(r.code), ref1: s(r.subId), ref2: null }),
  auditLog: (r) => ({ date: s(r.at), kind: s(r.action), no: null, ref1: s(r.entity), ref2: null }),
  purchaseRequests: (r) => ({ date: s(r.date), kind: s(r.status), no: s(r.no), ref1: s(r.itemId), ref2: null }),
  dayConfirms: (r) => ({ date: s(r.date), kind: s(r.kind), no: null, ref1: null, ref2: null }),
  attendance: (r) => ({ date: null, kind: null, no: s(r.yearMonth), ref1: s(r.empId), ref2: null }),
  /* v8.1.0 (DB-001) — سال مالی: پیش‌تصویر داغ = تاریخ شروع (date) و وضعیت باز/بسته (kind) */
  fiscalYears: (r) => ({ date: s(r.start), kind: s(r.status), no: null, ref1: null, ref2: null }),
};

/** شناسه رکورد — همهٔ موجودیت‌های Data فیلد id رشته‌ای دارند (قرارداد uid)؛
 *  رکورد ناقص/مخرب با شناسه جایگاهی ذخیره می‌شود تا هیچ ردیفی گم نشود (بند ۱۲ سند موج) */
export function recId(r: unknown, entity: string, ord: number): string {
  if (r && typeof r === 'object' && typeof (r as AnyRec).id === 'string' && (r as AnyRec).id) return (r as AnyRec).id as string;
  return `idx:${entity}:${ord}`;
}

function project(entity: DataEntity, r: AnyRec): Proj {
  const f = PROJECTIONS[entity];
  const zero: Proj = { date: null, kind: null, no: null, ref1: null, ref2: null };
  if (!f) return zero;
  try { return f(r) || zero; } catch { return zero; }
}

export type RowUpsert = { id: string; ord: number; payload: string; proj: Proj };
export type DataDiff = {
  upserts: Partial<Record<DataEntity, RowUpsert[]>>;
  deletes: Partial<Record<DataEntity, string[]>>;
  /** کلیدهای آبجکتی تغییرکرده — مقدارشان از next گرفته می‌شود */
  objs: DataObject[];
  /** شمارش برای لاگ/آشتی‌دهی */
  stats: { upserts: number; deletes: number; objs: number };
};

type CacheEntry = { ref: unknown; ord: number; payload: string; proj: Proj };

/** کش مرجع‌محورِ آخرین وضعیت اعمال‌شده — قلب write-through:
 *  اگر مرجع آبجکت رکورد و جایگاهش تغییری نکرده باشد، payload بدون stringify دوباره
 *  استفاده می‌شود (الگوی immutable در همهٔ setterهای store تضمین‌شده است) —
 *  یعنی هزینهٔ هر flush فقط O(رکوردهای واقعاً تغییرکرده) است، نه O(کل داده). */
export class EntityCache {
  private rows = new Map<DataEntity, Map<string, CacheEntry>>();
  private objs = new Map<DataObject, { ref: unknown; payload: string }>();
  private base: Record<string, unknown> | null = null;

  constructor(initial?: Record<string, unknown> | null) { if (initial) this.load(initial); }

  /** بارگذاری کامل وضعیت به‌عنوان مبدأ diff (بعد از hydrate یا بعد از هر apply) */
  load(d: Record<string, unknown>): void {
    this.rows.clear();
    this.objs.clear();
    this.base = d;
    for (const e of DATA_ENTITIES) {
      const list = Array.isArray(d[e]) ? (d[e] as unknown[]) : [];
      const m = new Map<string, CacheEntry>();
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        const id = recId(r, e, i);
        const payload = JSON.stringify(r ?? null);
        m.set(id, { ref: r, ord: i, payload, proj: project(e, (r && typeof r === 'object' ? r : {}) as AnyRec) });
      }
      this.rows.set(e, m);
    }
    for (const o of DATA_OBJECTS) {
      const v = d[o];
      this.objs.set(o, { ref: v, payload: JSON.stringify(v ?? null) });
    }
  }

  /** diff وضعیت بعدی نسبت به وضعیت اعمال‌شدهٔ فعلی — خالص و بدون side-effect.
   *  خروجی «commit» تا زمان تأیید apply نباید اجرا شود: اگر نوشتن شکست بخورد، کش
   *  دست‌نخورده می‌ماند و flush بعدی دوباره همان تغییرها را محاسبه و اعمال می‌کند.
   *  موجودیت‌هایی که در next کلیدشان تعریف نشده عمداً skip می‌شوند (هیچ حذف گروهی
   *  ناخواسته‌ای رخ نمی‌دهد — دفاع در برابر داده ناقص). */
  diff(next: Record<string, unknown> | null | undefined): { diff: DataDiff; commit: () => void } {
    const out: DataDiff = { upserts: {}, deletes: {}, objs: [], stats: { upserts: 0, deletes: 0, objs: 0 } };
    if (!next || typeof next !== 'object') return { diff: out, commit: () => {} };
    const nextRows = new Map<DataEntity, Map<string, CacheEntry>>();
    const nextObjs = new Map<DataObject, { ref: unknown; payload: string }>();
    for (const e of DATA_ENTITIES) {
      if (!Array.isArray(next[e])) continue; /* کلید غایب → skip */
      const nextList = next[e] as unknown[];
      const prev = this.rows.get(e) || new Map<string, CacheEntry>();
      const nextMap = new Map<string, CacheEntry>();
      const upserts: RowUpsert[] = [];
      for (let i = 0; i < nextList.length; i++) {
        const r = nextList[i];
        const id = recId(r, e, i);
        const cached = prev.get(id);
        const sameRef = cached && cached.ref === r && cached.ord === i;
        const payload = sameRef ? cached.payload : JSON.stringify(r ?? null);
        const proj = sameRef ? cached.proj : project(e, (r && typeof r === 'object' ? r : {}) as AnyRec);
        const entry: CacheEntry = { ref: r, ord: i, payload, proj };
        nextMap.set(id, entry);
        if (!cached || cached.payload !== payload || cached.ord !== i) {
          upserts.push({ id, ord: i, payload, proj });
        }
      }
      const deletes: string[] = [];
      for (const id of prev.keys()) if (!nextMap.has(id)) deletes.push(id);
      if (upserts.length) { out.upserts[e] = upserts; out.stats.upserts += upserts.length; }
      if (deletes.length) { out.deletes[e] = deletes; out.stats.deletes += deletes.length; }
      nextRows.set(e, nextMap);
    }
    for (const o of DATA_OBJECTS) {
      const v = next[o];
      const cached = this.objs.get(o);
      if (!cached || cached.ref !== v) {
        const payload = JSON.stringify(v ?? null);
        nextObjs.set(o, { ref: v, payload });
        if (!cached || cached.payload !== payload) { out.objs.push(o); out.stats.objs += 1; }
      } else {
        nextObjs.set(o, cached);
      }
    }
    const commit = () => {
      for (const [e, m] of nextRows) this.rows.set(e, m);
      for (const [o, entry] of nextObjs) this.objs.set(o, entry);
      this.base = next;
    };
    return { diff: out, commit };
  }
}

/** بازسازی Data از خروجی read-all — ترتیب آرایه‌ها با ord حفظ می‌شود و
 *  payload دقیقاً همان رکورد اصلی است → خروجی بایت‌یکسان با مبدأ (بند ۱۲).
 *  ترتیب کلیدهای سطح بالا = ترتیب emptyData در store.ts تا JSON.stringify کل شیء data
 *  نیز بایت‌یکسان خروجی دهد (پذیرش بند ۱۲ سند موج — به‌جز exportedAt مهر زمانی پشتیبان). */
export const DATA_KEY_ORDER: string[] = [
  'accounts', 'sanads', 'treasuries', 'items', 'partners', 'invoices', 'checks', 'petty',
  'employees', 'payrolls', 'proformas', 'invCounts', 'moadian', 'reminders', 'smsLog',
  'wooCfg', 'floatGroups', 'floats', 'verifiers', 'roles', 'users', 'company',
  'warehouses', 'wareMoves', 'currencies', 'smsCfg', 'fiscalYears', 'activeFiscalYearId',
  'guarantees', 'checkbooks',
  'productions', 'dayConfirms', 'itemGroups', 'itemSubs', 'auditLog',
  'purchaseRequests', 'itemCats', 'attendance', 'counters',
];

export function buildDataFromRows(rowsByEntity: Record<string, unknown[]>, objs: Record<string, unknown> | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const entitySet = new Set<string>(DATA_ENTITIES);
  const objSet = new Set<string>(DATA_OBJECTS);
  for (const k of DATA_KEY_ORDER) {
    if (entitySet.has(k)) {
      const rows = Array.isArray(rowsByEntity[k]) ? (rowsByEntity[k] as unknown[]) : [];
      const arr: unknown[] = new Array(rows.length);
      const leftovers: unknown[] = [];
      const usedSlots = new Set<number>();
      for (const row of rows) {
        const rr = row as { ord?: number; payload?: string };
        let rec: unknown = null;
        try { rec = JSON.parse(String(rr?.payload ?? 'null')); } catch { rec = null; }
        const ord = typeof rr?.ord === 'number' && Number.isInteger(rr.ord) && rr.ord >= 0 && rr.ord < rows.length && !usedSlots.has(rr.ord)
          ? rr.ord
          : -1;
        if (ord >= 0) { arr[ord] = rec; usedSlots.add(ord); }
        else leftovers.push(rec); /* ord خراب/تکراری — ردیف حذف نمی‌شود، در انتها می‌آید */
      }
      out[k] = [...arr.filter((x) => x !== undefined), ...leftovers];
    } else if (objSet.has(k)) {
      if (objs && typeof objs === 'object' && k in objs) out[k] = objs[k];
      else out[k] = null; /* کلید آبجکتی در DB نبود — fillMissing بعداً پیش‌فرض می‌گذارد */
    }
  }
  return out;
}

/* ---------------- DDL — منبع یگانه در dbSchema (خالص)؛ db.cjs همان را اجرا می‌کند
   و تست هم‌ارزی برابری این دو فهرست را قفل می‌کند ---------------- */

export function tableFor(e: DataEntity): string { return `t_${e}`; }

export const DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  ...DATA_ENTITIES.map((e) =>
    `CREATE TABLE IF NOT EXISTS ${tableFor(e)} (id TEXT PRIMARY KEY, ord INTEGER NOT NULL, date TEXT, kind TEXT, no TEXT, ref1 TEXT, ref2 TEXT, payload TEXT NOT NULL)`,
  ),
  /* ایندکس‌ها فقط برای جدول‌های projection-دار — گزارش‌های داغ: تاریخ/نوع/شماره/طرف/کالا */
  ...DATA_ENTITIES.filter((e) => PROJECTIONS[e] !== null).flatMap((e) => [
    `CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_date ON ${tableFor(e)}(date)`,
    `CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_kind ON ${tableFor(e)}(kind)`,
    `CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_no ON ${tableFor(e)}(no)`,
    `CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_ref1 ON ${tableFor(e)}(ref1)`,
    `CREATE INDEX IF NOT EXISTS ix_${tableFor(e)}_ref2 ON ${tableFor(e)}(ref2)`,
  ]),
  `CREATE INDEX IF NOT EXISTS ix_t_sanads_aatf ON t_sanads(ref1)`,
];
