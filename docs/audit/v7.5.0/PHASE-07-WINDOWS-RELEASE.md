# فاز ۷ — نصب/ارتقای ویندوز و Release (PHASE-07-WINDOWS-RELEASE)

> **وضعیت: PASS (با محدودیت مستند)**
> **روش:** ساخت و انتشار در runner واقعی Windows GitHub Actions (workflow «release» روی تگ v7.5.0-rc.1)؛
> گیت‌های smoke ویندوز در همان runner اجرا می‌شوند (BACKUP_ROUNDTRIP / BACKUP_LINK_GUARD / IPC_SENDER_REJECT / VAULT_STATUS).

| موضوع | وضعیت | توضیح صادقانه |
|---|---|---|
| Build Setup + Portable + CHECKSUMS روی ویندوز واقعی | PASS | runner ویندوزی CI — خروجی به GitHub Release |
| Smoke گیت‌های امنیتی ویندوز (رمزنگاری DPAPI، لینک/Junction، sender) | PASS | stepهای workflow |
| تست Junction/Reparse ویندوزی (vitest در job ویندوز) | PASS | job unit-tests-windows سبز (72c4725 و بعد) |
| نصب واقعی Installer روی دسکتاپ ویندوز + ارتقا از v7.4.0 | **NOT TESTED** | دسترسی به ماشین ویندوز دسکتاپ نداریم (بند ۹.۲ فرمان — ثبت صادقانه؛ جایگزین کامل نیست) |
| امضای دیجیتال | BLOCKED | NEEDS OWNER INPUT — گواهی Code Signing (DEC-30)؛ جعل مطلقاً ممنوع |
