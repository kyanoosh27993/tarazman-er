/* ممیزی v7.5.0 — فاز ۲: تست‌های فایل‌سیستم واقعی خواندن امن پشتیبان (S-01 ادامه)
 * چک‌لیست اجباری بخش ۳.۴ فرمان — سناریوهای واقعی روی فایل‌سیستم لینوکس
 * (Junction/Reparse ویندوزی در job ویندوز CI اجرا می‌شود — ci.yml unit-tests-windows).
 * نتیجه هر سناریو جداگانه ثبت می‌شود (بند ۳.۴ فرمان). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, symlinkSync, renameSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execSync } from 'child_process';
import {
  assertSafeBackupPath, readSafeBackupFile, validateBackupContent, BACKUP_READ_MAX_BYTES,
} from '../electron/guards.cjs';

const NAME_OK = 'tarazman-auto-20261220T000000Z.json';

let root = '';
let outside = '';
const SEED = JSON.stringify({ app: 'tarazman-er', data: { accounts: [] } });

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'tzm-backup-'));
  outside = mkdtempSync(join(tmpdir(), 'tzm-outside-'));
  mkdirSync(join(root, 'auto-backups'));
});
afterAll(() => {
  try { rmSync(root, { recursive: true, force: true }); } catch {}
  try { rmSync(outside, { recursive: true, force: true }); } catch {}
});


/** ساخت symlink با گارد پلتفرم: ویندوز بدون مجوز Developer/Admin → EPERM → سناریو صادقانه skip
 *  (پوشش Junction/Reparse ویندوزی در job اختصاصی ویندوز CI با تست‌های S-01 انجام می‌شود) */
function trySymlink(target: string, path: string): boolean {
  try { symlinkSync(target, path); return true; } catch { return false; }
}

describe('چک‌لیست ۳.۴ — خواندن امن پشتیبان روی فایل‌سیستم واقعی', () => {
  it('۱) نام فایل عادی داخل پوشه → خوانده می‌شود', () => {
    const dir = join(root, 'auto-backups');
    writeFileSync(join(dir, NAME_OK), SEED);
    const buf = readSafeBackupFile(dir, NAME_OK);
    expect(buf.toString('utf8')).toBe(SEED);
  });

  it('۴) Symbolic Link به فایل بیرون پوشه → رد (lstat + realpath دوباره)', () => {
    const dir = join(root, 'auto-backups');
    const secret = join(outside, 'secret.txt');
    writeFileSync(secret, 'TOP-SECRET');
    const linkName = 'tarazman-auto-20261220T000001Z.json';
    if (!trySymlink(secret, join(dir, linkName))) { console.log('[skip] symlink without privilege on this platform'); return; }
    expect(() => assertSafeBackupPath(dir, linkName)).toThrow(/Symbolic Link مجاز نیست|یافت نشد/);
    expect(() => readSafeBackupFile(dir, linkName)).toThrow();
    unlinkSync(join(dir, linkName));
  });

  it('۴-ب) لینک داخل پوشه به فایل بیرون با مسیر نسبی → رد', () => {
    const dir = join(root, 'auto-backups');
    const secret2 = join(outside, 'secret2.txt');
    writeFileSync(secret2, 'TOP-SECRET-2');
    const rel = '../../tzm-outside-' + outside.split('tzm-outside-')[1] + '/secret2.txt';
    const ln = 'tarazman-auto-20261220T000002Z.json';
    if (!trySymlink(rel, join(dir, ln))) { console.log('[skip] symlink without privilege on this platform'); return; }
    expect(() => assertSafeBackupPath(dir, ln)).toThrow();
    try { unlinkSync(join(dir, ln)); } catch {}
  });

  it('۶) فایل غیرمعمول (FIFO) → رد (isFile=false)', () => {
    if (process.platform === 'win32') { console.log('[skip-win] FIFO is POSIX-specific — covered on Linux CI'); return; }
    const dir = join(root, 'auto-backups');
    const fifo = join(dir, 'tarazman-auto-20261220T000003Z.json');
    try { execSync(`mkfifo "${fifo}"`); } catch { return; } /* در نبود mkfifo رد محیطی */
    expect(() => assertSafeBackupPath(dir, 'tarazman-auto-20261220T000003Z.json')).toThrow(/فایل معمولی نیست/);
    try { execSync(`rm -f "${fifo}"`); } catch {}
  });

  it('۷) پوشه به جای فایل → رد (isFile=false)', () => {
    const dir = join(root, 'auto-backups');
    mkdirSync(join(dir, 'tarazman-auto-20261220T000004Z.json'));
    expect(() => assertSafeBackupPath(dir, 'tarazman-auto-20261220T000004Z.json')).toThrow(/فایل معمولی نیست/);
  });

  it('۸) فایل بزرگ‌تر از سقف → رد در خواندن (چک حجم پیش از open — محل واقعی گارد)', () => {
    const dir = join(root, 'auto-backups');
    const big = join(dir, 'tarazman-auto-20261220T000005Z.json');
    writeFileSync(big, Buffer.alloc(BACKUP_READ_MAX_BYTES + 1, 0x41));
    expect(() => readSafeBackupFile(dir, 'tarazman-auto-20261220T000005Z.json')).toThrow(/حد مجاز است/);
    unlinkSync(big);
  });

  it('۹) فایل خالی → خواندن امن انجام می‌شود؛ اعتبارسنجی محتوا رد می‌کند (JSON نامعتبر)', () => {
    const dir = join(root, 'auto-backups');
    const empty = join(dir, 'tarazman-auto-20261220T000006Z.json');
    writeFileSync(empty, '');
    const buf = readSafeBackupFile(dir, 'tarazman-auto-20261220T000006Z.json');
    expect(buf.length).toBe(0);
    const c = validateBackupContent(buf.toString('utf8'));
    expect(c.ok).toBe(false);
    if (c.ok === false) expect(c.error).toContain('JSON معتبر نیست');
  });

  it('۱۰) JSON خراب → validateBackupContent رد می‌کند', () => {
    const c = validateBackupContent('{ "app": "tarazman-er", "data": ');
    expect(c.ok).toBe(false);
    if (c.ok === false) expect(c.error).toContain('JSON معتبر نیست');
  });

  it('۱۲) plaintext قدیمی معتبر → ساختار تأیید می‌شود (سازگاری نسخه‌های قبل)', () => {
    const c = validateBackupContent(SEED);
    expect(c.ok).toBe(true);
  });

  it('۱۵-الف) ساختار ناقص (بدون data) → رد', () => {
    const c = validateBackupContent('{"app":"tarazman-er"}');
    expect(c.ok).toBe(false);
    if (c.ok === false) expect(c.error).toContain('ساختار پشتیبان');
  });

  it('۱۵-ب) data آرایه (نه شیء) → رد', () => {
    const c = validateBackupContent('{"app":"tarazman-er","data":[]}');
    expect(c.ok).toBe(false);
  });

  it('۱۵-ج) محتوای رمزگشایی‌شده بزرگ‌تر از سقف → رد', () => {
    const c = validateBackupContent('x'.repeat(BACKUP_READ_MAX_BYTES + 1));
    expect(c.ok).toBe(false);
    if (c.ok === false) expect(c.error).toContain('سقف');
  });

  it('TOCTOU: جایگزینی واقعی فایل (rename = اینوی جدید) در فراخوانی بعدی اعتبارسنجی تازه می‌گیرد', () => {
    const dir = join(root, 'auto-backups');
    const name = 'tarazman-auto-20261220T000007Z.json';
    const target = join(dir, name);
    writeFileSync(target, SEED);
    const s1 = assertSafeBackupPath(dir, name);
    /* جایگزینی واقعی با rename از فایل موقت → اینوی جدید (swap واقعی حمله‌گر) */
    const tmp = join(outside, 'swap-tmp.json');
    writeFileSync(tmp, SEED + ' ');
    renameSync(tmp, target);
    const s2 = assertSafeBackupPath(dir, name);
    expect(s2.ino).not.toBe(s1.ino); /* اینوی تازه — هر فراخوانی اعتبارسنجی کامل خودش را دارد */
    expect(s2.size).toBe(s1.size + 1);
    /* ویرایش درجا (truncate همان فایل) اینو را عوض نمی‌کند — پنجرهٔ این حالت با
       تطبیق size در پایان خواندن (fstat نهایی در readSafeBackupFile) کنترل می‌شود؛
       محدودیت مستند در گزارش فاز: تطبیق dev/ino اثبات کامل ضد TOCTOU نیست */
    writeFileSync(target, SEED);
    const s3 = assertSafeBackupPath(dir, name);
    expect(s3.ino).toBe(s2.ino); /* درجا = اینو ثابت */
    expect(s3.size).toBe(s1.size); /* محتوای تازه خوانده می‌شود (اعتبارسنجی تازه در هر فراخوانی) */
  });

  it('TOCTOU-ب: بعد از اعتبارسنجی فایل به symlink تبدیل شود → فراخوانی خواندنِ بعدی رد می‌کند', () => {
    const dir = join(root, 'auto-backups');
    const name = 'tarazman-auto-20261220T000008Z.json';
    writeFileSync(join(dir, name), SEED);
    assertSafeBackupPath(dir, name); /* اعتبارسنجی اول سالم */
    unlinkSync(join(dir, name));
    if (!trySymlink(join(outside, 'secret.txt'), join(dir, name))) { console.log('[skip] symlink without privilege on this platform'); return; }
    expect(() => readSafeBackupFile(dir, name)).toThrow(); /* خواندنِ بعدی روی وضعیت فعلی اعتبارسنجی می‌شود */
    unlinkSync(join(dir, name));
  });
});
