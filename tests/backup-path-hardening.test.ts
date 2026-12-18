/* S-01 (مأموریت QA v7.2.0) — تست‌های اجباری گارد خواندن امن پشتیبان
 * هر ۱۵ سناریوی فرمان مأموریت، روی کد واقعی electron/guards.cjs (تک‌منبع):
 * عادی / Symbolic Link / لینک بیرون پوشه / لینک به پوشهٔ دیگر / Junction ویندوزی
 * / مسیر مطلق / ../ / ..\\ / نویسهٔ تهی / بیش از ۱۲۸MB / Directory / تغییر میان
 * اعتبار‌سنجی و بازکردن / تغییر هنگام خواندن / سازگاری plaintext قدیمی.
 * تست ویندوز Junction/Reparse در runner واقعی ویندوز (ci.yml و release.yml) اجرا می‌شود.
 * شبیه‌سازی رقابت TOCTOU با vi.spyOn روی fs واقعی انجام می‌شود (بدون تغییر کد تولیدی). */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { assertSafeBackupPath, readSafeBackupFile, BACKUP_READ_MAX_BYTES } from '../electron/guards.cjs';

let tmp = '';
let dir = '';
const NAME_OK = 'tarazman-auto-2026-01-01T00-00-00-000Z.json';
const PAYLOAD = JSON.stringify({ app: 'tarazman-er', settings: {}, data: { accounts: [{ id: 'a1', code: '1101', title: 'صندوق' }], sanads: [] } });

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tarazman-s01-'));
  dir = path.join(tmp, 'auto-backups');
  fs.mkdirSync(dir, { recursive: true });
});

afterAll(() => {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
});

describe('S-01 — خواندن امن فایل پشتیبان (assertSafeBackupPath/readSafeBackupFile)', () => {
  it('۱) خواندن فایل پشتیبان عادی موفق است و هویت واقعی برمی‌گردد', () => {
    fs.writeFileSync(path.join(dir, NAME_OK), PAYLOAD, 'utf8');
    const safe = assertSafeBackupPath(dir, NAME_OK);
    expect(safe.size).toBe(Buffer.byteLength(PAYLOAD, 'utf8'));
    expect(fs.realpathSync.native(path.join(dir, NAME_OK))).toBe(safe.realPath);
    const buf = readSafeBackupFile(dir, NAME_OK);
    expect(buf.toString('utf8')).toBe(PAYLOAD);
    // رگرسیون: خواندن با مسیر پشتیبانِ رسیده از symlink دایرکتوری هم باید کار کند
    const dirLink = path.join(tmp, 'auto-backups-link');
    try { fs.symlinkSync(dir, dirLink, 'dir'); } catch { /* ویندوز بدون مجوز لینک — محدودیت واقعی */ }
    if (fs.existsSync(dirLink)) {
      expect(readSafeBackupFile(dirLink, NAME_OK).toString('utf8')).toBe(PAYLOAD);
    }
  });

  it('۲) ردکردن Symbolic Link حتی به فایل داخل پوشه', () => {
    const target = path.join(dir, 'tarazman-auto-2026-02-01T00-00-00-000Z.json');
    fs.writeFileSync(target, PAYLOAD, 'utf8');
    const linkName = 'tarazman-auto-2026-02-02T00-00-00-000Z.json';
    fs.symlinkSync(target, path.join(dir, linkName));
    expect(() => assertSafeBackupPath(dir, linkName)).toThrow('Symbolic Link');
    expect(() => readSafeBackupFile(dir, linkName)).toThrow('Symbolic Link');
  });

  it('۳) ردکردن لینک به فایل خارج از پوشه', () => {
    const outsideDir = path.join(tmp, 'outside');
    fs.mkdirSync(outsideDir, { recursive: true });
    const outside = path.join(outsideDir, 'secret.json');
    fs.writeFileSync(outside, '{"data":{"evil":true}}', 'utf8');
    const linkName = 'tarazman-auto-2026-03-01T00-00-00-000Z.json';
    fs.symlinkSync(outside, path.join(dir, linkName));
    expect(() => readSafeBackupFile(dir, linkName)).toThrow(/Symbolic Link|خارج از پوشه/);
  });

  it('۴) ردکردن لینک به فایل داخل پوشهٔ دیگر زیر مجموعه', () => {
    const sub = path.join(dir, 'sub2');
    fs.mkdirSync(sub, { recursive: true });
    const inner = path.join(sub, 'x.json');
    fs.writeFileSync(inner, '{"data":{}}', 'utf8');
    const linkName = 'tarazman-auto-2026-04-01T00-00-00-000Z.json';
    fs.symlinkSync(inner, path.join(dir, linkName));
    expect(() => assertSafeBackupPath(dir, linkName)).toThrow(/Symbolic Link|خارج از پوشه/);
    expect(() => readSafeBackupFile(dir, linkName)).toThrow(/Symbolic Link|خارج از پوشه/);
  });

  const itWin = process.platform === 'win32' ? it : it.skip;
  itWin('۵) ردکردن Junction ویندوزی (Reparse Point) به دایرکتوری بیرون پوشه', () => {
    const outsideDir = path.join(tmp, 'junction-out');
    fs.mkdirSync(outsideDir, { recursive: true });
    const jn = path.join(dir, 'tarazman-auto-2026-05-01T00-00-00-000Z.json');
    execSync(`cmd /c mklink /J "${jn}" "${outsideDir}"`);
    expect(() => assertSafeBackupPath(dir, path.basename(jn))).toThrow(/Symbolic Link/);
  });

  itWin('۵-۲) ردکردن Symbolic Link فایل ویندوزی به فایل بیرون پوشه', () => {
    const outsideDir = path.join(tmp, 'symout-win');
    fs.mkdirSync(outsideDir, { recursive: true });
    const target = path.join(outsideDir, 'secret.json');
    fs.writeFileSync(target, '{"data":{"evil":true}}', 'utf8');
    const sl = path.join(dir, 'tarazman-auto-2026-05-02T00-00-00-000Z.json');
    execSync(`cmd /c mklink "${sl}" "${target}"`);
    expect(() => readSafeBackupFile(dir, path.basename(sl))).toThrow(/Symbolic Link|خارج از پوشه/);
  });

  it('۶) ردکردن مسیر مطلق', () => {
    expect(() => assertSafeBackupPath(dir, 'C:\\Users\\x\\tarazman-auto-2026-01-01T00-00-00-000Z.json')).toThrow('نام فایل پشتیبان مجاز نیست');
    expect(() => readSafeBackupFile(dir, '/etc/tarazman-auto-2026-01-01T00-00-00-000Z.json')).toThrow('نام فایل پشتیبان مجاز نیست');
  });

  it('۷) ردکردن "../"', () => {
    expect(() => readSafeBackupFile(dir, '../tarazman-auto-2026-01-01T00-00-00-000Z.json')).toThrow('نام فایل پشتیبان مجاز نیست');
  });

  it('۸) ردکردن "..\\"', () => {
    expect(() => readSafeBackupFile(dir, '..\\tarazman-auto-2026-01-01T00-00-00-000Z.json')).toThrow('نام فایل پشتیبان مجاز نیست');
  });

  it('۹) ردکردن نام دارای نویسهٔ تهی (Null Byte)', () => {
    expect(() => readSafeBackupFile(dir, 'tarazman-auto-2026-01-01T00-00-00-000Z.json\0.txt')).toThrow('نام فایل پشتیبان مجاز نیست');
  });

  it('۱۰) ردکردن فایل بیش از ۱۲۸MB (فایل sparse واقعی)', () => {
    const big = path.join(dir, 'tarazman-auto-2026-06-01T00-00-00-000Z.json');
    const fd = fs.openSync(big, 'w');
    fs.ftruncateSync(fd, BACKUP_READ_MAX_BYTES + 1);
    fs.closeSync(fd);
    expect(() => readSafeBackupFile(dir, path.basename(big))).toThrow('بیش از حد مجاز');
    expect(() => assertSafeBackupPath(dir, path.basename(big))).not.toThrow(); // اعتبارسنجی مسیر مستقل از حجم است
    fs.unlinkSync(big);
  });

  it('۱۱) ردکردن مسیر غیرمعمولی مانند Directory با نام مجاز', () => {
    const dname = 'tarazman-auto-2026-07-01T00-00-00-000Z.json';
    fs.mkdirSync(path.join(dir, dname));
    expect(() => readSafeBackupFile(dir, dname)).toThrow('فایل معمولی نیست');
  });

  it('۱۲) تغییر فایل میان اعتبار‌سنجی و بازکردن (TOCTOU) کشف می‌شود', () => {
    const name = 'tarazman-auto-2026-08-01T00-00-00-000Z.json';
    fs.writeFileSync(path.join(dir, name), PAYLOAD, 'utf8');
    /* فایل جایگزین باید «inode متفاوت» داشته باشد؛ چون تخصیص‌دهنده inode ممکن است
     * همان شمارهٔ آزادشده را فوراً دوباره بدهد، از hardlink به فایل موجودِ دیگر
     * استفاده می‌شود — هویت (dev/ino) قطعاً با فایل اصلی متفاوت است. */
    const swapSrc = path.join(tmp, 'swap-source.json');
    fs.writeFileSync(swapSrc, '{"data":{"swapped":true}}', 'utf8');
    expect(fs.statSync(swapSrc).ino).not.toBe(fs.statSync(path.join(dir, name)).ino);
    const realOpen = fs.openSync.bind(fs);
    const spy = vi.spyOn(fs, 'openSync').mockImplementation(((p: any, flags: any) => {
      // بین اعتبارسنجی و open، فایل اصلی حذف و ورودی مسیر به فایل دیگر hardlink می‌شود
      fs.unlinkSync(p);
      fs.linkSync(swapSrc, p);
      return realOpen(p, flags);
    }) as any);
    try {
      expect(() => readSafeBackupFile(dir, name)).toThrow('فایل پس از اعتبارسنجی تغییر کرده است');
    } finally {
      spy.mockRestore();
      try { fs.unlinkSync(path.join(dir, name)); } catch {}
    }
  });

  it('۱۳) تغییر فایل هنگام خواندن (size نهایی متفاوت) کشف می‌شود', () => {
    const name = 'tarazman-auto-2026-09-01T00-00-00-000Z.json';
    fs.writeFileSync(path.join(dir, name), PAYLOAD, 'utf8');
    const realFstat = fs.fstatSync.bind(fs);
    let calls = 0;
    const spy = vi.spyOn(fs, 'fstatSync').mockImplementation(((fd: any) => {
      const st = realFstat(fd);
      calls += 1;
      if (calls === 2) return { ...st, size: st.size + 7 }; // آمار دوم «تغییر کرده» گزارش می‌شود
      return st;
    }) as any);
    try {
      expect(() => readSafeBackupFile(dir, name)).toThrow('فایل هنگام خواندن تغییر کرده است');
    } finally {
      spy.mockRestore();
    }
  });

  it('۱۴) پشتیبان معتبر plaintext قدیمی همچنان کامل بازیابی می‌شود', () => {
    const legacy = 'tarazman-auto-2024-01-01T00-00-00-000Z.json';
    fs.writeFileSync(path.join(dir, legacy), PAYLOAD, 'utf8');
    const buf = readSafeBackupFile(dir, legacy);
    const parsed = JSON.parse(buf.toString('utf8'));
    expect(parsed.app).toBe('tarazman-er');
    expect(parsed.data.accounts[0].code).toBe('1101');
  });

  it('۱۵) فایل ناموجود و پوشهٔ ناموجود پیام کنترل‌شده می‌دهند (بدون crash)', () => {
    expect(() => readSafeBackupFile(dir, 'tarazman-auto-2099-01-01T00-00-00-000Z.json')).toThrow('یافت نشد');
    expect(() => readSafeBackupFile(path.join(tmp, 'no-such-dir'), NAME_OK)).toThrow('پوشهٔ پشتیبان موجود نیست');
  });

  it('رگرسیون سقف حجم: فایل زیر سقف ۱۲۸MB کامل خوانده می‌شود', () => {
    const name = 'tarazman-auto-2026-10-01T00-00-00-000Z.json';
    const body = PAYLOAD + 'x'.repeat(1024); // ~۱KB — خیلی زیر سقف
    fs.writeFileSync(path.join(dir, name), body, 'utf8');
    expect(readSafeBackupFile(dir, name).toString('utf8')).toBe(body);
  });
});
