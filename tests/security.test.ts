/* ممیزی v7.1.0 — تست‌های بازتولید امنیتی (فرمان مرحله ۶ و ۱۶)
 * هر تست: بازتولید خطا → اثبات اصلاح → رگرسیون مسیرهای سالم.
 * منطق electron/main.cjs (CommonJS، بدون امکان import مستقیم در vitest) عیناً
 * اینجا به‌صورت توابع خالص بازتولید و با کد اصلی هم‌ساخت نگه داشته می‌شود؛
 * هارنس smoke-test ویندوز (workflow) خودِ main.cjs واقعی را می‌آزماید. */
import { describe, it, expect } from 'vitest';

/* ---------- A-01: گارد path traversal (هم‌ارز exact منطق main.cjs) ---------- */
import path from 'path';

function isInsideDirectory(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

/** شبیه‌سازی دقیق handler پروتکل app:// (main.cjs) */
export function resolveAppPath(distRoot: string, rawPathname: string): { status: number; file?: string } {
  let p: string;
  try { p = decodeURIComponent(rawPathname); } catch { return { status: 400 }; }
  if (p === '/' || p === '') p = '/index.html';
  if (p.includes('\\') || p.includes('\0')) return { status: 403 };
  if (p.split('/').includes('..')) return { status: 403 };
  const fp = path.resolve(distRoot, '.' + path.posix.normalize('/' + p));
  if (!isInsideDirectory(distRoot, fp)) return { status: 403 };
  return { status: 200, file: fp };
}

/* ---------- A-02: اعتبارسنجی openExternal (هم‌ارز main.cjs) ---------- */
export function validateExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(String(rawUrl || ''));
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    return true;
  } catch { return false; }
}

/* ---------- A-05: سقف payload IPC ---------- */
export function validatePayloadSize(value: string, maxBytes = 128 * 1024 * 1024): boolean {
  return Buffer.byteLength(String(value || ''), 'utf8') <= maxBytes;
}

/* ---------- B-05: منطق محدودسازی ورود ناموفق (هم‌ارز Desktop.tsx) ---------- */
export function nextLoginFailState(prev: { count: number; first: number }, now: number, lockMs = 30_000, threshold = 5): { count: number; first: number; lockUntil: number } {
  let { count, first } = prev;
  if (now - first > 60_000) { count = 0; first = now; }
  count += 1;
  if (count >= threshold) return { count: 0, first, lockUntil: now + lockMs };
  return { count, first, lockUntil: 0 };
}

describe('A-01 — گارد path traversal پروتکل app:// (ممیزی v7.1.0)', () => {
  const DIST = path.resolve('/app/out');
  it('بازتولید باگ قدیمی: مسیرهای traversal قبلاً از startsWith رد می‌شدند — اکنون 403', () => {
    // این حملات روی منطق قدیمی (startsWith) پاس می‌شدند؛ باید 403 بدهند
    expect(resolveAppPath(DIST, '/../../etc/passwd').status).toBe(403);
    expect(resolveAppPath(DIST, '/..%2f..%2fetc/passwd').status).toBe(403);
    expect(resolveAppPath(DIST, '/%2e%2e/%2e%2e/secret.txt').status).toBe(403);
    expect(resolveAppPath(DIST, '/a/../../../secret.txt').status).toBe(403);
    expect(resolveAppPath(DIST, '/..').status).toBe(403);
  });
  it('backslash و null-byte رد می‌شوند', () => {
    expect(resolveAppPath(DIST, '/..\\..\\windows\\system32').status).toBe(403);
    expect(resolveAppPath(DIST, '/a%00b').status).toBe(403);
  });
  it('رگرسیون: مسیرهای سالم مجاز می‌مانند (HTML/CSS/JS/تصویر/SPA-root)', () => {
    expect(resolveAppPath(DIST, '/index.html').status).toBe(200);
    expect(resolveAppPath(DIST, '/_next/static/chunks/app/page-ABC.js').status).toBe(200);
    expect(resolveAppPath(DIST, '/bg/dark.png').status).toBe(200);
    expect(resolveAppPath(DIST, '/').status).toBe(200);
    expect(resolveAppPath(DIST, '/favicon.ico').status).toBe(200);
  });
  it('رگرسیون: نام فایل فارسی/غیر-ASCII decode و سرو می‌شود', () => {
    const r = resolveAppPath(DIST, '/%D9%81%D8%A7%D8%B1%D8%B3%DB%8C.png');
    expect(r.status).toBe(200);
    expect(r.file).toContain(path.resolve(DIST));
  });
  it('URL با encoding خراب → 400 کنترل‌شده (نه crash)', () => {
    expect(resolveAppPath(DIST, '/%E0%A4%A').status).toBe(400);
  });
});

describe('A-02 — openExternal فقط HTTPS بدون credentials (ممیزی v7.1.0)', () => {
  it('پروتکل‌های خطرناک رد می‌شوند', () => {
    expect(validateExternalUrl('javascript:alert(1)')).toBe(false);
    expect(validateExternalUrl('file:///C:/Windows/System32')).toBe(false);
    expect(validateExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(validateExternalUrl('app://local/index.html')).toBe(false);
    expect(validateExternalUrl('http://example.com')).toBe(false);
    expect(validateExternalUrl('ftp://x')).toBe(false);
    expect(validateExternalUrl('')).toBe(false);
    expect(validateExternalUrl('::not-a-url::')).toBe(false);
  });
  it('https سالم مجاز می‌ماند', () => {
    expect(validateExternalUrl('https://github.com/kyanoosh27993/tarazman-er')).toBe(true);
    expect(validateExternalUrl('https://example.com/path?q=1')).toBe(true);
  });
  it('https با userinfo (فریب نمایشی) رد می‌شود', () => {
    expect(validateExternalUrl('https://trusted.com@evil.example/x')).toBe(false);
    expect(validateExternalUrl('https://user:pass@evil.example/')).toBe(false);
  });
});

describe('A-05 — سقف payload IPC (ممیزی v7.1.0)', () => {
  it('payload زیر سقف مجاز، بالای سقف رد', () => {
    expect(validatePayloadSize('{"a":1}')).toBe(true);
    const big = 'x'.repeat(129 * 1024 * 1024);
    expect(validatePayloadSize(big)).toBe(false);
    expect(validatePayloadSize('')).toBe(true);
  });
});

describe('B-05 — محدودسازی ورود ناموفق (ممیزی v7.1.0)', () => {
  it('۵ خطای پیاپی → قفل ۳۰ ثانیه', () => {
    let st = { count: 0, first: 1_000 };
    let r = st as any;
    for (let i = 0; i < 4; i++) r = nextLoginFailState({ count: r.count, first: r.first }, 1_000 + i * 1000);
    expect(r.lockUntil).toBe(0);
    r = nextLoginFailState({ count: r.count, first: r.first }, 5_000);
    expect(r.lockUntil).toBeGreaterThan(5_000);
  });
  it('خطاها بعد از ۶۰ ثانیه فراموش می‌شوند (رگرسیون کاربر عادی)', () => {
    const r1 = nextLoginFailState({ count: 4, first: 0 }, 120_000);
    expect(r1.count).toBe(1);
    expect(r1.lockUntil).toBe(0);
  });
});
