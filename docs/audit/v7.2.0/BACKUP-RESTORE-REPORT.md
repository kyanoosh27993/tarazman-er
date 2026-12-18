# BACKUP-RESTORE-REPORT — v7.2.0 (P0-01 / P0-02 / P1-03 / P1-04)

## ۱. معماری پشتیبان/بازیابی پس از v7.2.0

```
Renderer (React)                    Main (Electron)                     دیسک
────────────────                    ───────────────                     ────
Desktop.tsx (هر ۲۴h)  ──autoSave──▶ backup:autoSave ─▶ validateSender
   await نتیجه ✓                          JSON pre-validate
   فقط ok → ثبت زمان                      سقف payload ۱۲۸MB
   fail → toast + retry ۱۵min             atomicWrite (tmp+rename)
                                          safeStorage.encrypt (DPAPI)  ─▶ auto-backups/tarazman-auto-*.json (enc:v1:...)
                                          rotate ۳۰ نسخه
                                          backup-status.json (lastOk/lastError)

Settings.tsx «بازیابی» ──read(name)─▶ backup:read ─▶ validateSender
   آمار + تأیید دومرحله‌ای                نام فقط tarazman-auto-*.json (regex)
   پشتیبان ایمنی اول                      resolve+relative مقید به پوشه
   validateRestorePayload                 سقف حجم ۱۲۸MB
   restoreAll اتمیک (۱ نوشتن)             decryptString (سازگاری plaintext)
                                          JSON+ساختار validate ──json──▶ renderer
vault:status ──▶ { hasData, encrypted, dpapi }  (فقط هدر ۷ نویسه — بدون افشای محتوا)
```

## ۲. سناریوهای فرمان P0-02 و نتیجهٔ واقعی هر یک

| سناریو | رفتار پیاده‌شده | اثبات |
|---|---|---|
| دیسک پر | `autoSave` → ok=false → toast قرمز + lastError در backup-status + retry ۱۵ دقیقه؛ هیچ ثبت «موفق» | منطق await نتیجه — vitest backupPolicy |
| قطع برنامه هنگام ذخیره | نوشتن اتمیک tmp+rename — فایل ناقص هرگز نام رسمی نمی‌گیرد | atomicWriteFileSync (حفظ v7.1.0) |
| JSON نامعتبر | رد پیش از نوشتن + lastError + ok=false | handler + smoke |
| payload بزرگ | سقف ۱۲۸MB رد می‌کند | handler + vitest A-05 (قدیمی) |
| خطای DPAPI | decrypt fail → `{ok:false, error:'رمزگشایی ناموفق...'}` — دادهٔ فعلی تغییر نمی‌کند | handler |
| ذخیرهٔ موفق | ok=true + lastOkAt فقط اینجا ثبت می‌شود | smoke BACKUP_SAVE/BACKUP_LIST |
| ذخیرهٔ ناموفق | پیام صریح کاربر + retry زودتر؛ localStorage فقط fallback خواندن | Desktop.tsx + vitest |

## ۳. لایه‌های دفاعی backup:read (تست هر لایه)

| لایه | تست |
|---|---|
| validateSender | vitest senderDecision (۸ حالت) + smoke IPC_SENDER_REJECT (پنجرهٔ بیگانهٔ واقعی → هر دو IPC جدید رد) |
| نام فایل (regex + مسیر/نویسهٔ تهی) | vitest validateBackupFilename (۶ تست) + smoke BACKUP_NAME_GUARD (۶ نام مخرب همگی رد) |
| مقید بودن به پوشه | isInsideDirectory در vitest + resolve در handler |
| سقف حجم | handler (۱۲۸MB) |
| رمزگشایی DPAPI + سازگاری plaintext | smoke ویندوز BACKUP_ROUNDTRIP (enc → decrypt → تطابق بایت‌به‌بایت) + BACKUP_PLAINTEXT_COMPAT (فایل legacy → encrypted=false) |
| اعتبارسنجی JSON/ساختار | handler + vitest validator |

## ۴. اعتبارسنجی بازیابی (P1-04) — ۲۴ تست

- ساختار کل / app / schemaVersion (جدیدتر=رد، قدیمی‌تر=مهاجرت با هشدار) / appVersion جدیدتر=رد
- آرایه‌های اصلی؛ ID تکراری در ۱۱ کلید؛ رکورد بدون ID
- ارتباط‌ها: ردیف سند↔حساب، فاکتور/چک↔طرف‌حساب، حواله↔کالا/انبار، کاربر↔نقش — هر ارجاع شکسته = رد مطلق بازیابی
- نقش/مجوز غیرمجاز: perms غیر آرایه/غیر رشته = رد
- sanitizeRestoredSettings: whitelist، حذف currentUserId، حذف کلید ناشناس/حساس، نوع ناهمخوان
- رندتریپ: payload ساخته‌شده با buildBackupPayload (بدون راز) از validator عبور می‌کند
- رازها (wooCfg.key/secret، smsCfg.apiKey) هرگز از فایل وارد نمی‌شوند

## ۵. اتمیک بودن (فرمان P1-04)

`restoreAll(nextSettings, nextData)` — یک `set()` واحد در Zustand → **یک نوشتن persist** → main با `atomicWriteFileSync` (tmp+rename) می‌نویسد. بسته‌شدن برنامه بین دو تغییر دیگر «تنظیمات جدید + دادهٔ قدیمی» نیمه‌کاره نمی‌گذارد.

## ۶. وضعیت رمزنگاری صادقانه (P1-03)

- `vault:status` فقط هدر را می‌خواند (بدون افشای محتوا)؛ UI: encrypted ✓ سبز / plaintext ⚠ قرمز / DPAPI در دسترس نیست = هشدار صریح
- نشان رمزنگاری روی «هر فایل» پشتیبان در فهرست (نه ادعای کلی)
- plaintext هرگز به‌عنوان رمزنگاری‌شده گزارش نمی‌شود — تست snapshot: `restoreStatsMessage(..., encrypted=false)` عبارت «بدون رمزنگاری ⚠» را برمی‌گرداند

## ۷. شواهد اجرا

- محلی (Linux، بدون DPAPI — مسیر plaintext): smoke **۱۷/۱۷ PASS exit 0** — BACKUP_ROUNDTRIP byteMatch=true (encrypted=false صادقانه)
- ویندوز واقعی (DPAPI): پس از release workflow، log نتیجه در TEST-EVIDENCE.md ثبت می‌شود؛ گیت‌های release.yml در صورت هر FAIL متوقف می‌شوند (انتشار خودکار بستهٔ معیوب ناممکن است)
- vitest: ۱۷۷/۱۷۷ (شامل ۳۷ تست جدید v7.2.0)
