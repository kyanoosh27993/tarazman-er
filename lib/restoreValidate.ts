/* ============================================================
   ممیزی v7.2.0 (P1-04) — اعتبارسنجی کامل payload بازیابی
   عمداً خالص (بدون DOM/Zustand) تا در vitest قابل تست واحد باشد و
   هم برای «بازگردانی از فایل» و هم برای «بازیابی از پشتیبان خودکار» استفاده شود.
   لایه‌ها:
   ۱) ساختار کلاً: app / appVersion / schemaVersion / settings / data
   ۲) آرایه‌های اصلی باید array و شناسه‌ها یکتا باشند
   ۳) ارتباط‌ها: سند↔حساب، فاکتور/چک↔طرف‌حساب، حوالهٔ انبار↔کالا/انبار، کاربر↔نقش
   ۴) نقش/مجوز غیرمجاز رد می‌شود (perms باید آرایهٔ رشته باشد)
   ۵) نسخه schema: جدیدتر = رد؛ قدیمی‌تر = مجاز (مهاجرت fillMissing)
   ۶) تنظیمات با whitelist پاک‌سازی می‌شود (کلید ناشناس/حساس وارد نمی‌شود) */
import { SCHEMA_VERSION, APP_VERSION, semverGreater } from './dataStamp';
import { cmpDate } from './jalali';

export type RestoreValidationOk = {
  ok: true;
  data: Record<string, unknown>;
  rawSettings: Record<string, unknown> | null;
  warnings: string[];
  stats: { sanads: number; invoices: number; accounts: number; items: number; partners: number; checks: number; users: number; roles: number; wareMoves: number };
};
export type RestoreValidationBad = { ok: false; errors: string[] };

/** کلیدهای مجاز settings در بازیابی — هر کلید دیگر (ناشناس/حساس/آینده) حذف می‌شود */
const SETTINGS_WHITELIST: Record<string, 'string' | 'number' | 'boolean'> = {
  openMode: 'string',
  theme: 'string',
  bgId: 'string',
  customBg: 'string',
  blur: 'number',
  dim: 'number',
  animations: 'boolean',
  vatRate: 'number',
  eightLevel: 'boolean',
  lockSanads: 'boolean',
  perpetual: 'boolean',
  accent: 'string',
  currency: 'string',
  cogsMethod: 'string',
  allowNegativeStock: 'boolean', // ممیزی v7.5.0 فاز ۱ — سیاست موجودی منفی (boolean سخت‌گیرانه)
};

export const ARRAY_KEYS = [
  'accounts', 'sanads', 'treasuries', 'items', 'partners', 'invoices', 'checks', 'petty',
  'employees', 'payrolls', 'proformas', 'invCounts', 'moadian', 'reminders', 'smsLog',
  'floatGroups', 'floats', 'verifiers', 'roles', 'users', 'warehouses', 'wareMoves',
  'currencies', 'guarantees', 'checkbooks', 'productions', 'itemGroups', 'itemSubs',
  'itemCats', 'auditLog', 'purchaseRequests', 'dayConfirms', 'attendance',
  'fiscalYears', // ممیزی v7.5.0 گواهی سکتورها — پوشش اعتبارسنجی سکتور فاز ۳
] as const;

const ID_ARRAY_KEYS = [
  'accounts', 'sanads', 'invoices', 'items', 'partners', 'checks', 'users', 'roles',
  'warehouses', 'wareMoves', 'treasuries',
] as const;

function isArrayOf(x: unknown, pred?: (v: any) => boolean): x is unknown[] {
  if (!Array.isArray(x)) return false;
  return pred ? x.every(pred) : true;
}

function isPlainObject(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}

/** شناسه‌های تکراری در یک آرایه — نام کلید را برای پیام خطا برمی‌گرداند */
function firstDuplicateId(arr: unknown[]): string | null {
  const seen = new Set<string>();
  for (const it of arr) {
    const id = (isPlainObject(it) ? it.id : null);
    if (typeof id !== 'string' || !id) return '?'; // رکورد بدون id معتبر
    if (seen.has(id)) return id;
    seen.add(id);
  }
  return null;
}

/** پاک‌سازی تنظیمات بازیابی: whitelist + تبدیل نوع + حذف کلیدهای ناشناس و هویت فعال */
export function sanitizeRestoredSettings(raw: unknown): { settings: Record<string, unknown>; dropped: string[] } {
  const dropped: string[] = [];
  const out: Record<string, unknown> = {};
  if (!isPlainObject(raw)) return { settings: {}, dropped };
  for (const [k, v] of Object.entries(raw)) {
    const t = SETTINGS_WHITELIST[k];
    if (!t) { dropped.push(k); continue; }
    if (t === 'string' && typeof v === 'string') out[k] = v;
    else if (t === 'number' && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (t === 'boolean' && typeof v === 'boolean') out[k] = v;
    else dropped.push(k);
  }
  /* هویت کاربر فعال هرگز از فایل وارد نمی‌شود (ممیزی v7.1.0 A-07 — حفظ می‌شود) */
  if ('currentUserId' in out) { delete out.currentUserId; }
  return { settings: out, dropped };
}

/** اعتبارسنجی کامل payload بازیابی — خالص و بدون عوارض جانبی */
export function validateRestorePayload(parsed: unknown): RestoreValidationOk | RestoreValidationBad {
  const errors: string[] = [];
  const warnings: string[] = [];
  const j = parsed as any;
  if (!isPlainObject(j)) return { ok: false, errors: ['فایل پشتیبان ساختار معتبر ندارد (شیء JSON نیست)'] };
  if (j.app && j.app !== 'tarazman-er') return { ok: false, errors: ['این فایل پشتیبان ترازمان نیست'] };
  /* نسخه schema — جدیدتر از برنامه جاری رد می‌شود؛ قدیمی‌تر مجاز (مهاجرت fillMissing) */
  if (j.schemaVersion !== undefined && j.schemaVersion !== null) {
    if (typeof j.schemaVersion !== 'number' || !Number.isFinite(j.schemaVersion)) {
      errors.push('نسخهٔ schema نامعتبر است');
    } else if (j.schemaVersion > SCHEMA_VERSION) {
      errors.push(`نسخهٔ schema فایل (${j.schemaVersion}) از نسخهٔ برنامه (${SCHEMA_VERSION}) جدیدتر است — ابتدا برنامه را به‌روز کنید`);
    } else if (j.schemaVersion < SCHEMA_VERSION) {
      warnings.push(`نسخهٔ schema قدیمی (${j.schemaVersion}) — مهاجرت خودکار انجام می‌شود`);
    }
  } else {
    warnings.push('فایل بدون نسخهٔ schema (پشتیبان بسیار قدیمی) — مهاجرت خودکار انجام می‌شود');
  }
  if (typeof j.appVersion === 'string' && j.appVersion && semverGreater(j.appVersion, APP_VERSION)) {
    errors.push(`فایل با نسخهٔ جدیدتر برنامه (${j.appVersion}) ساخته شده است`);
  }
  const d = j.data;
  if (!isPlainObject(d)) return { ok: false, errors: ['داده در فایل موجود نیست یا ساختار معتبر ندارد'] };
  /* آرایه‌های اصلی — accounts باید خالی نباشد (ستون فقرات درخت حساب) */
  for (const k of ARRAY_KEYS) {
    if (d[k] === undefined) continue; // کلید اختیاری — fillMissing تکمیل می‌کند
    if (!Array.isArray(d[k])) { errors.push(`«${k}» باید آرایه باشد`); continue; }
    if (ID_ARRAY_KEYS.includes(k as any)) {
      const dup = firstDuplicateId(d[k]);
      if (dup) errors.push(dup === '?' ? `«${k}» شامل رکورد بدون شناسهٔ معتبر است` : `شناسهٔ تکراری «${dup}» در «${k}»`);
    }
  }
  if (!isArrayOf(d.accounts) || !d.accounts.length) errors.push('حساب‌ها در فایل موجود نیستند');
  if (d.sanads !== undefined && !isArrayOf(d.sanads)) errors.push('اسناد معتبر نیستند');
  /* رکوردهای ریشه — باید معتبر باشند */
  if (!isArrayOf(d.roles, (r) => isPlainObject(r) && typeof (r as any).id === 'string' && typeof (r as any).title === 'string')) {
    if (d.roles !== undefined) errors.push('نقش‌ها ساختار معتبر ندارند');
  }
  /* گواهی سکتورها — باگ: بدون گارد undefined، فایل قدیمیِ بدون roles به‌اشتباه رد می‌شد
     (roles سکتور اختیاری است — fillMissing آن را [] می‌کند) */
  if (d.roles !== undefined && !isArrayOf(d.roles, (r) => isPlainObject(r) && Array.isArray((r as any).perms) && (r as any).perms.every((p: unknown) => typeof p === 'string'))) {
    errors.push('مجوزهای نقش‌ها نامعتبر است (perms باید آرایهٔ رشته باشد) — ورود نقش یا مجوز غیرمجاز مسدود شد');
  }
  for (const k of ['counters', 'company', 'wooCfg', 'smsCfg'] as const) {
    if (d[k] !== undefined && !isPlainObject(d[k])) errors.push(`«${k}» باید شیء باشد`);
  }
  /* ممیزی v7.5.0 فاز ۳ (GAP-01) — اعتبارسنجی سال‌های مالی فایل واردشده:
     آرایه معتبر + شناسه یکتا + شروع<پایان + بدون هم‌پوشانی + وضعیت مجاز؛
     activeFiscalYearId باید به سال موجود اشاره کند وگرنه حذف می‌شود (هشدار) */
  if ((j.data as Record<string, unknown>).fiscalYears !== undefined && (j.data as Record<string, unknown>).fiscalYears !== null) {
    const fysRaw = (j.data as Record<string, unknown>).fiscalYears;
    if (!Array.isArray(fysRaw)) {
      errors.push('فهرست سال‌های مالی باید آرایه باشد');
    } else {
      const seen = new Set<string>();
      for (const fy of fysRaw) {
        if (!fy || typeof fy !== 'object' || typeof fy.id !== 'string' || !fy.id) { errors.push('سال مالی نامعتبر (شناسه)'); continue; }
        if (seen.has(fy.id)) errors.push(`شناسه تکراری سال مالی: ${fy.id}`);
        seen.add(fy.id);
        if (typeof fy.title !== 'string' || !fy.title.trim()) errors.push('عنوان سال مالی الزامی است');
        if (typeof fy.start !== 'string' || typeof fy.end !== 'string' || cmpDate(fy.start, fy.end) > 0) errors.push(`بازه سال مالی «${fy.title || fy.id}» نامعتبر است`);
        if (fy.status !== 'open' && fy.status !== 'closed') errors.push(`وضعیت سال مالی «${fy.title || fy.id}» نامعتبر است`);
      }
      const arr = (fysRaw as { id: string; start: string; end: string }[]);
      for (let i = 0; i < arr.length; i++) for (let k = i + 1; k < arr.length; k++) {
        const a = arr[i], b = arr[k];
        if (cmpDate(a.start, b.end) <= 0 && cmpDate(b.start, a.end) <= 0) errors.push(`هم‌پوشانی سال‌های مالی «${a.id}» و «${b.id}»`);
      }
      const act = (j.data as Record<string, unknown>).activeFiscalYearId;
      if (act !== undefined && act !== null) {
        if (typeof act !== 'string') { warnings.push('activeFiscalYearId نامعتبر — حذف شد'); (j.data as Record<string, unknown>).activeFiscalYearId = ''; }
        else if (act && !seen.has(act)) {
          warnings.push('سال مالی فعال در فایل یافت نشد — سال فعال خالی شد');
          (j.data as Record<string, unknown>).activeFiscalYearId = '';
        }
      }
    }
  }
  if (errors.length) return { ok: false, errors };
  /* ---------- ارتباط‌ها ---------- */
  const ids = (k: string) => new Set(((d[k] as unknown[]) || []).map((x: any) => x?.id).filter(Boolean));
  const accIds = ids('accounts');
  const partnerIds = ids('partners');
  const itemIds = ids('items');
  const wareIds = ids('warehouses');
  const roleIds = ids('roles');
  let sanadRows = 0;
  let brokenSanadRows = 0;
  for (const s of (d.sanads as unknown[]) || []) {
    if (!isPlainObject(s)) continue;
    for (const r of (s.rows as unknown[]) || []) {
      if (!isPlainObject(r)) continue;
      sanadRows++;
      const a = (r as any).accountId;
      if (typeof a === 'string' && a && !accIds.has(a)) brokenSanadRows++;
    }
  }
  if (brokenSanadRows) errors.push(`${brokenSanadRows} ردیف سند به حساب ناموجود ارجاع دارد`);
  if (isArrayOf(d.invoices) && partnerIds.size) {
    const bad = (d.invoices as any[]).filter(i => isPlainObject(i) && typeof i.partnerId === 'string' && i.partnerId && !partnerIds.has(i.partnerId)).length;
    if (bad) errors.push(`${bad} فاکتور به طرف‌حساب ناموجود ارجاع دارد`);
  } else if (isArrayOf(d.invoices) && !partnerIds.size && (d.invoices as unknown[]).length) {
    warnings.push('طرف‌حساب‌ها در فایل خالی‌اند؛ ارتباط فاکتورها با طرف‌حساب‌ها بررسی نشد');
  }
  if (isArrayOf(d.checks) && partnerIds.size) {
    const bad = (d.checks as any[]).filter(c => isPlainObject(c) && typeof c.partnerId === 'string' && c.partnerId && !partnerIds.has(c.partnerId)).length;
    if (bad) errors.push(`${bad} چک به طرف‌حساب ناموجود ارجاع دارد`);
  }
  if (isArrayOf(d.wareMoves) && itemIds.size) {
    const badItem = (d.wareMoves as any[]).filter(m => isPlainObject(m) && typeof m.itemId === 'string' && m.itemId && !itemIds.has(m.itemId)).length;
    if (badItem) errors.push(`${badItem} حوالهٔ انبار به کالای ناموجود ارجاع دارد`);
    if (wareIds.size) {
      const badWare = (d.wareMoves as any[]).filter(m => isPlainObject(m) && typeof m.warehouseId === 'string' && m.warehouseId && !wareIds.has(m.warehouseId)).length;
      if (badWare) errors.push(`${badWare} حوالهٔ انبار به انبار ناموجود ارجاع دارد`);
    } else {
      warnings.push('انبارها در فایل خالی‌اند؛ ارتباط حواله‌ها با انبار بررسی نشد');
    }
  }
  if (isArrayOf(d.users) && roleIds.size) {
    const badRole = (d.users as any[]).filter(u => isPlainObject(u) && typeof u.roleId === 'string' && u.roleId && !roleIds.has(u.roleId)).length;
    if (badRole) errors.push(`${badRole} کاربر به نقش ناموجود ارجاع دارد`);
  }
  if (isArrayOf(d.users)) {
    const names = new Set<string>();
    let dupUser = 0;
    for (const u of d.users as any[]) {
      if (!isPlainObject(u) || typeof u.username !== 'string' || !u.username) continue;
      if (names.has(u.username)) dupUser++;
      names.add(u.username);
    }
    if (dupUser) errors.push(`${dupUser} نام کاربری تکراری در کاربران`);
  }
  const countOf = (k: string) => (isArrayOf((d as any)[k]) ? (d as any)[k].length : 0);
  /* خطاهای ارتباط‌ها هم ردکنندهٔ مطلق‌اند — بازیابی با دادهٔ ناسازگار انجام نمی‌شود */
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    data: d,
    rawSettings: isPlainObject(j.settings) ? j.settings : null,
    warnings,
    stats: {
      sanads: countOf('sanads'),
      invoices: countOf('invoices'),
      accounts: countOf('accounts'),
      items: countOf('items'),
      partners: countOf('partners'),
      checks: countOf('checks'),
      users: countOf('users'),
      roles: countOf('roles'),
      wareMoves: countOf('wareMoves'),
    },
  };
}

/** پیام آمار بازیابی برای دیالوگ تأیید (P0-01 بند ۱۲ — آمار پیش از Restore) */
export function restoreStatsMessage(v: RestoreValidationOk, encrypted: boolean, source: string): string {
  const fa = (n: number) => String(n).replace(/[0-9]/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[+c]);
  const s = v.stats;
  return [
    `منبع: ${source} — ${encrypted ? 'رمزنگاری‌شده (DPAPI) ✓' : 'بدون رمزنگاری ⚠'}`,
    `اسناد: ${fa(s.sanads)} — فاکتورها: ${fa(s.invoices)} — حساب‌ها: ${fa(s.accounts)}`,
    `کالاها: ${fa(s.items)} — طرف‌حساب‌ها: ${fa(s.partners)} — چک‌ها: ${fa(s.checks)} — حواله‌ها: ${fa(s.wareMoves)}`,
    `کاربران: ${fa(s.users)} — نقش‌ها: ${fa(s.roles)}`,
    ...(v.warnings.length ? [`هشدارها: ${v.warnings.join(' | ')}`] : []),
  ].join('\n');
}
