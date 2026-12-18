# BUG-REGISTER — v7.2.0 (ثبت ایرادهای ممیزی و وضعیت واقعی)

قرارداد وضعیت: 🔴 باز — 🟡 در حال بررسی — ✅ بسته با تست — ⚪ مؤجل آگاهانه — ⛔ نیازمند ورودی صاحب برنامه — 🔵 NOT TESTED (صادقانه)

## ایرادهای یافت‌شده در ممیزی v7.2.0 — همگی بسته

| شناسه | شدت | محل | شرح | اصلاح | تست بستن | وضعیت |
|---|---|---|---|---|---|---|
| R-01 | P0 | electron/main.cjs + preload.cjs + modules/Settings.tsx | پشتیبان DPAPI بازیابی‌پذیر نبود؛ هیچ IPC رمزگشایی وجود نداشت | IPC `backup:read` + گارد نام/مسیر/حجم/JSON + UI بازیابی مستقیم با پشتیبان ایمنی | vitest (guards ۶ حالت) + smoke ویندوز BACKUP_ROUNDTRIP (DPAPI واقعی) + BACKUP_PLAINTEXT_COMPAT | ✅ |
| R-02 | P0 | components/Desktop.tsx | نتیجهٔ autoSave await نمی‌شد؛ موفقیت کاذب ثبت و جبران عقب‌افتادگی فلج بود | run async + await + ثبت فقط با ok + retry ۱۵دقیقه + خواندن status واقعی Main | vitest backupPolicy (۲ حالت) + smoke BACKUP_SAVE/BACKUP_LIST | ✅ |
| R-03 | P1 | app/layout.tsx | ادعای نادرست v7.1.0: style attribute مشمول CSP است؛ SSR بدون layout می‌شد | style-src 'self' 'unsafe-inline' با توجیه مستند؛ کامنت نادرست اصلاح شد | smoke STYLE_ATTR_APPLIED + CSP_STYLE_DIRECTIVE (قبل/بعد Hydration) | ✅ |
| R-04 | P1 | electron/main.cjs | validateSender فریم درختی را رد نمی‌کرد؛ منطق مبهم و تست‌ناپذیر | senderDecision خالص در guards.cjs (senderFrame == mainFrame + origin) | vitest ۸ حالت + smoke IPC_SENDER_REJECT روی پنجرهٔ بیگانه واقعی | ✅ |
| R-05 | P2 | .github/workflows/ci.yml | YAML نامعتبر (`branches: ain, ...`) — CI عملاً خاموش بود از v7.1.0 | ترمیم branches + برچسب Node 22 | اعتبارسنجی YAML (pyyaml) + اجرای CI واقعی روی این برنچ | ✅ |
| R-06 | P1 | modules/Settings.tsx + lib/store.ts | بازیابی بدون بررسی ارتباط‌ها/ID تکراری/نقش غیرمجاز؛ جایگزینی data و settings دو نوشتن جدا (غیراتمیک) | validateRestorePayload + sanitizeRestoredSettings + restoreAll اتمیک + مهاجرت فوری fillMissing | vitest ۲۴ حالت validator | ✅ |
| S-01 | P1 | electron/main.cjs + electron/guards.cjs | خواندن پشتیبان با statSync/readFileSync دنبال Symbolic Link/Junction می‌رفت (لینک داخل پوشه به فایل بیرون خوانده می‌شد) و فایل می‌توانست میان اعتبارسنجی و خواندن عوض شود (TOCTOU) — شکاف مأموریت QA پس از انتشار | گارد `assertSafeBackupPath`/`readSafeBackupFile` (lstat + realpath واقعی + O_NOFOLLOW + تطبیق dev/ino در سه نقطه) در handler واقعی `backup:read` + گام smoke هجدهم `BACKUP_LINK_GUARD` + شغل تست ویندوز در ci.yml | vitest ۱۷ سناریو (`tests/backup-path-hardening.test.ts`) + smoke لینوکس ۱۸/۱۸ + تست Junction در runner ویندوزی | ✅ (هاردنینگ پس از انتشار — تگ v7.2.0 دست‌نخورده؛ انتشار با RC جدید) |

## وضعیت اقلام مؤجل v7.1.0

| شناسه | شرح | وضعیت v7.2.0 |
|---|---|---|
| D-01 | ارتقای major vitest (رفع Critical tinypool/vitest dev-chain) | ✅ در v7.2.0 انجام شد — vitest 3→5.1.2 با اجرای کامل ۱۷۷/۱۷۷ (بررسی سازگاری واقعی) |
| D-02 | ارتقای major Next (رفع high postcss در زنجیرهٔ build) | ⚪ مؤجل آگاهانه — ارتقای major Next 15→16 بدون بررسی سازگاری UI ممنوع (فرمان مأموریت)؛ آسیب‌پذیری postcss فقط build-time است و در بستهٔ شیده‌شده حضور ندارد |
| D-03 | E2E Playwright-Electron کامل | 🔵 بخش سناریوها طراحی و مستند شد (GUI-TEST-REPORT)؛ اجرای Playwright در این چرخه NOT TESTED — smoke ویندوز ۱۷ گامی جایگزین خودکار است |
| D-04 | مهاجرت IndexedDB/SQLite | ⛔ تصمیم صاحب برنامه |
| D-05 | امضای EXE (Code Signing) | ⛔ ورودی صاحب برنامه — بسته‌ها صادقانه unsigned منتشر می‌شوند |
| D-06 | اتصال واقعی مودیان | ⛔ نیازمند توکن رسمی صاحب برنامه |

## آسیب‌پذیری‌های npm audit — وضعیت پس از v7.2.0

- **قبل:** ۱۸ (۱۴ moderate، ۲ high، ۲ critical)
- **بعد:** **۱۵ (۱۳ moderate، ۲ high — صفر critical)** — حذف کامل tinypool/vitest با ارتقای آزمایش‌شده
- **باقی‌مانده:** postcss و tar و زنجیرهٔ electron-builder/next — همگی **dev/build-chain**؛ هیچ‌یک در بستهٔ نصبی/پرتابل شیده نمی‌شوند (runtime اپ فقط static export + electron است)
- high postcss (via next): مسیر استفاده فقط build-time (rendering استاتیک از محتوای خود پروژه) — ریسک اکسپلویت عملی نیازمند CSS متخاصم در build است که وجود ندارد
- high tar (via electron-builder): فقط در ماشین build CI — فایل‌های ورودی tar مخرب وجود ندارند

## قانون گزارش صادقانه
هیچ ایراد بسته‌ای باز گزارش نشده؛ هیچ ایراد تست‌نشده‌ای بسته اعلام نشده. موارد NOT TESTED صریحاً 🔵 علامت خورده‌اند.
