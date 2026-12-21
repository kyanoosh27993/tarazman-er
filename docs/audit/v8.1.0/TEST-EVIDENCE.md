# ممیزی v8.1.0 — TEST-EVIDENCE (شواهد تست)

قانون ثبت (بند ۱.۳ سند مالک): هر تست باید «Test ID / Test Name / Test Environment / Commit SHA / Result / Evidence / Date» داشته باشد. اعلام PASS بدون اجرا ممنوع؛ عدم امکان اجرا = «NOT VERIFIED».

---

## محیط اجرا

- **محیط A (سندباکس لینوکس):** کلون مستقیم مخزن + `npm ci` (Node 22, better-sqlite3 13.x native OK) — اجرای واقعی `vitest` و `tsc`.
- **محیط B (CI GitHub):** `ci.yml` روی ubuntu-latest + windows-latest (Node 22) — نتیجه به Commit SHA گره می‌خورد (لینک در انتهای همین فایل بعد از اجرا).
- **NOT VERIFIED (این چرخه):** اجرای دستی GUI/الکترون روی Windows واقعی دسکتاپ — فاز ۱۰ Roadmap.

## شواهد مبنا (قبل از تغییر) — Commit `5c64771` (v8.0.0)

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| BASE-001 | `npx vitest run` کل مجموعه | A | 5c64771 | PASS ۲۹۸/۶اسکیپ | خروجی اجرا در سندباکس: `Test Files 13 passed | 1 skipped · Tests 298 passed | 6 skipped` | ۲۰۲۶-۱۲-۲۱ |
| BASE-002 | فیکسچر واقعی v7.4.0 (۸.۶MB) `tests/db-real-fixture.test.ts` با `TARAZ_REAL_VAULT` | A | 5c64771 | PASS ۴/۴ (۵۷۹ms) | خروجی اجرا | ۲۰۲۶-۱۲-۲۱ |
| BASE-003 | `npx tsc --noEmit` | A | 5c64771 | PASS (صفر خطا) | خروجی اجرا | ۲۰۲۶-۱۲-۲۱ |

## شواهد فاز ۱ — اصلاح P0 سال مالی (شاخه `fix/v8.1.0-sqlite-fiscal-years`)

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| FY-001 | قرارداد schema خالص: `fiscalYears` ∈ DATA_ENTITIES + جدول/ایندکس در DDL | A | شاخه fix | PASS | `tests/db-fiscal-v810.test.ts` — «قرارداد schema خالص» | ۲۰۲۶-۱۲-۲۱ |
| FY-002 | `activeFiscalYearId` ∈ DATA_OBJECTS (kv) و **نه** Entity ردیفی | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| FY-003 | قفل ترتیب: `DATA_KEY_ORDER == Object.keys(fillMissing({}))` (بایت‌یکسانی پشتیبان) | A | شاخه fix | PASS | همان فایل — این تست از این پس هر انحراف ترتیب کلید را قفل می‌کند | ۲۰۲۶-۱۲-۲۱ |
| FY-004 | آینه db.cjs ↔ dbSchema (فهرست‌ها + `SCHEMA_DB_VERSION=2` + DDL) | A | شاخه fix | PASS | همان فایل + `tests/db-schema.test.ts` (۱۹/۱۹) | ۲۰۲۶-۱۲-۲۱ |
| FY-005 | رفت‌وبرگشت کامل SQLite واقعی: مهاجرت vault با ۳ سال مالی → read-all → بایت‌یکسان | A | شاخه fix | PASS | `tests/db-fiscal-v810.test.ts` — «رفت‌وبرگشت سکتورهای سال مالی در SQLite واقعی» | ۲۰۲۶-۱۲-۲۱ |
| FY-006 | apply ردیفی: افزودن سال + تغییر سال فعال → پایدار پس از close/reopen | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| FY-007 | ارتقای شبیه‌سازی‌شده v8.0.0→v8.1.0: بازیابی ۳ سال مالی + سال فعال از `.migrated-v7` — بایت‌یکسان | A | شاخه fix | PASS | همان فایل — «ارتقای v8.0.0→v8.1.0» | ۲۰۲۶-۱۲-۲۱ |
| FY-008 | idempotence ارتقا: init مجدد → بدون تکرار/بازنویسی + مهر `fiscalRecoveryAt/Counts` در meta | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| FY-009 | نصب تازه بدون vault: no-op بدون خطا، schemaDbVersion=2 | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| MIG-001 | مهاجرت فایل فیکسچر v7.5.1: شمارش همه موجودیت‌ها == JSON مبدأ (fiscalYears=۳) | A | شاخه fix | PASS | `tests/db-migrate-v751-fixture.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| MIG-002 | بازسازی read-all بایت‌یکسان کل شیء data + هر موجودیت جداگانه | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| MIG-003 | سال‌های مالی: مقدار دقیق + **Hash کانونی SHA-256** (نرمال‌شده ترتیب‌مستقل) + باز/بسته/سال فعال | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| MIG-004 | **Audit یکپارچگی روی داده بازیابی‌شده از SQLite** (بند ۳.۳ سند مالک): `integrationAudit(fillMissing(buildDataFromRows(readAll)))` = **صفر block** | A | شاخه fix | PASS | همان فایل — خروجی کنسول: `integration issues: 0 \| blocks: 0` | ۲۰۲۶-۱۲-۲۱ |
| MIG-005 | مسیر نوشتن سال مالی از فیکسچر واقعی: افزودن ۱۴۰۶ → Restart → پایدار | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| MIG-006 | ارتقای v8.0.0→v8.1.0 روی فیکسچر واقعی + idempotence | A | شاخه fix | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| REG-001 | کل مجموعه پس از تغییر: `npx vitest run` | A | شاخه fix | **PASS ۳۲۰/۶اسکیپ** (۲۲ تست جدید) | خروجی اجرا: `Test Files 15 passed | 1 skipped · Tests 320 passed | 6 skipped` | ۲۰۲۶-۱۲-۲۱ |
| REG-002 | فیکسچر واقعی v7.4.0 با کد جدید (سازگاری رو به عقب): ۵/۵ PASS | A | شاخه fix | PASS (۶۴۳ms) | `TARAZ_REAL_VAULT=… npx vitest run tests/db-real-fixture.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| REG-003 | `npx tsc --noEmit` | A | شاخه fix | PASS (صفر خطا) | خروجی اجرا | ۲۰۲۶-۱۲-۲۱ |

---

## راستی‌آزمایی مستقل (نشست دوم — بازبینی از صفر، بند ۱.۱ سند مالک)

نشست دوم بدون اعتماد به نشست اول شروع شد: وضعیت مخزن fetch و کامیت `cef966c` بایت‌به‌بایت و اجرایی بازبینی شد.

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| RE-001 | بازبینی مستقل کل تغییرات کامیت فاز ۱ (dbSchema/db.cjs/main.cjs/تست‌ها/فیکسچر/مستندات) | A | cef966c | تایید — تغییرات با بندهای ۲.۲ تا ۲.۵ سند مالک منطبق | `git diff origin/main..HEAD` + خوانش کامل فایل‌ها | ۲۰۲۶-۱۲-۲۱ |
| RE-002 | `npm test` — کل مجموعه | A | cef966c | **PASS ۳۲۰/۷اسکیپ** | خروجی اجرا: `Test Files 15 passed \| 1 skipped · Tests 320 passed \| 7 skipped (327)` — Node 24.23، vitest 5.1.2 | ۲۰۲۶-۱۲-۲۱ |
| RE-003 | فیکسچر واقعی v7.4.0 (۸.۶MB) با کد فاز ۱ | A | cef966c | PASS ۵/۵ (۶۹۰ms) | `TARAZ_REAL_VAULT=qa-state/… npx vitest run tests/db-real-fixture.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| RE-004 | `npx tsc --noEmit` | A | cef966c | PASS (صفر خطا) | خروجی اجرا | ۲۰۲۶-۱۲-۲۱ |
| RE-005 | `npm audit` از صفر | A | cef966c | ۱۵ مورد: ۲ High / ۱۳ Moderate / ۰ Critical — هر دو High فقط زنجیره Build (postcss←next@15.5.29 برای build؛ tar@7.5.24←electron-builder برای ساخت نصب‌کننده) — هیچ‌کدام در Runtime محصول توزیع نمی‌شوند | خروجی JSON کامل npm audit | ۲۰۲۶-۱۲-۲۱ |
| RE-006 | اعتبار `ci.yml` بایت‌به‌بایت (ردیابی CI-001) | A | cef966c | تایید — `branches: [main, 'audit/**']` معتبر (dump کاراکتربه‌کاراکتر + PyYAML: push=[main, audit/**]، PR=[main]) | «branches: ain…» فقط آرتیفکت نمایش لایه خروجی بود؛ `git show HEAD:` همان md5 | ۲۰۲۶-۱۲-۲۱ |

> تفاوت شمارش اسکیپ RE-002 (۷) با REG-001 (۶) نشست اول: در اجرای نشست دوم ۲ اسکیپ ویندوزی (backup-path-hardening) + ۵ اسکیپ env-محور (db-real-fixture بدون TARAZ_REAL_VAULT) شمرده شد — با اجرای مستقل RE-003 هر ۵ مورد واقعی پاس شدند؛ هیچ تستی گم نشده است.

## CI-001 — گیت CI (پس از Push/PR این فاز)

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| CI-001 | GitHub Actions روی PR #1 (فاز ۰+۱) — ubuntu (tsc+vitest+build) + windows (vitest+S-01) | B | c6108b2 | **PASS هر دو Job** | check-runs API: build-test=success، unit-tests-windows=success | ۲۰۲۶-۱۲-۲۱ |
| CI-002 | CI فاز ۲ (سناریوهای مهاجرت) | B | c0bee20 | **PASS هر دو Job** | همان روش | ۲۰۲۶-۱۲-۲۱ |
| CI-003 | CI فاز ۳ (Backup/Restore) | B | 6f753a0 | **PASS هر دو Job** | همان روش | ۲۰۲۶-۱۲-۲۱ |
| CI-004 | CI فاز ۴ (تراکنش/Persistence) | B | 482a791 | **PASS هر دو Job** | همان روش | ۲۰۲۶-۱۲-۲۱ |
| CI-005 | CI فاز ۵ (مستندات/نگاشت) | B | 3accc32 | **PASS هر دو Job** | همان روش | ۲۰۲۶-۱۲-۲۱ |

> نکته صادقانه: تست‌های GUI واقعی (Electron) و ویندوز دستی در این فاز اجرا نشده‌اند — آن‌ها NOT VERIFIED محسوب می‌شوند و در فازهای ۸/۱۰ تعیین تکلیف می‌شوند. مهاجرت و رفت‌وبرگشت SQLite با کتابخانه native واقعی (`better-sqlite3`) در فرایند Node واقعی اجرا شده‌اند — صوری نیستند.

---

## شواهد فاز ۲ — سناریوهای اجباری مهاجرت (نشست دوم)

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| S3 | ارتقا از v7.5.0 — سال مالی کامل + audit صفر | A | شاخه fix (فاز۲) | PASS | `tests/db-migration-scenarios.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| S5 | DB ناقص — سکتور غایب → خالی؛ نه خطا نه حذف گروهی | A | شاخه fix (فاز۲) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| S6 | داده قدیمی فاقد فیلد — ردیف حذف نمی‌شود؛ بایت‌یکسان | A | شاخه fix (فاز۲) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| S7 | آرایه‌های خالی — no-op | A | شاخه fix (فاز۲) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| S11/S18 | vault خراب (JSON شکسته) — fail-safe؛ DB قبلی دست‌نخورده (شمارش قبل=بعد) | A | شاخه fix (فاز۲) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| S13 | Restart بین عملیات — سه چرخه close/reopen؛ پایداری هر مرحله | A | شاخه fix (فاز۲) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| S15/S16 | مهاجرت→read-all→مهاجرت مجدد از همان خروجی — بایت‌یکسان | A | شاخه fix (فاز۲) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| S17 | DB با schemaDbVersion=99 (جدیدتر از برنامه) — نسخه پایین نمی‌آید؛ داده محفوظ | A | شاخه fix (فاز۲) | PASS | همان فایل + meta مستقیم | ۲۰۲۶-۱۲-۲۱ |
| S19 | فایل مهاجرت truncate — fail-safe؛ DB قبلی محفوظ | A | شاخه fix (فاز۲) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| S20 | ۳۰۰۰ سند + ۳۰۰۰ طرف‌حساب — شمارش/بایت‌یکسان/سال مالی دقیق | A | شاخه fix (فاز۲) | PASS | خروجی کنسول: rows=6000+ | ۲۰۲۶-۱۲-۲۱ |
| REG-P2 | Regression کل مجموعه پس از فاز ۲ | A | شاخه fix (فاز۲) | **PASS ۳۳۰/۷اسکیپ** | `Test Files 16 passed \| 1 skipped · Tests 330 passed \| 7 skipped` | ۲۰۲۶-۱۲-۲۱ |

> S1/S2/S4/S8..S10/S12 در فاز ۱ با شواهد FY/MIG/REG پوشش و ثبت شده‌اند؛ S14 (Restore رسمی) در فاز ۳ با چرخه کامل Backup/Restore تعیین تکلیف می‌شود.

---

## شواهد فاز ۳ — Backup/Restore دایرهٔ کامل (نشست دوم)

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| BR-001 | دایرهٔ کامل: Create→Insert→Backup→Modify(تخریب)→Restore→Restart→بایت‌یکسان snapshot + audit صفر | A | شاخه fix (فاز۳) | PASS | `tests/backup-restore-fiscal-v810.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| BR-002 | Restore دوم متوالی — دلتای خالی (idempotent)؛ سال فعال پایدار | A | شاخه fix (فاز۳) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| REG-P3 | Regression کل پس از فاز ۳ | A | شاخه fix (فاز۳) | **PASS ۳۳۲/۷اسکیپ** | `Test Files 17 passed \| 1 skipped · Tests 332 passed \| 7 skipped` | ۲۰۲۶-۱۲-۲۱ |

---

## شواهد فاز ۴ — تراکنش و Persistence (نشست دوم)

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| T-01 | شکست واقعی: قفل EXCLUSIVE → applyDiff ok:false → rollback → Retry موفق | A | شاخه fix (فاز۴) | PASS (۵.۰s — قفل واقعی) | `tests/db-transaction-persistence-v810.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| T-02 | دو تغییر غیرهم‌پوشان — دو تراکنش اتمیک؛ بدون تداخل | A | شاخه fix (فاز۴) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| T-03 | Crash recovery: کپی خام db+wal → بازگشایی → WAL داده‌های commit شده را بازمی‌گرداند | A | شاخه fix (فاز۴) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| T-04 | checkpoint موفق + status اندازه‌ها + دوام close/reopen | A | شاخه fix (فاز۴) | PASS | همان فایل | ۲۰۲۶-۱۲-۲۱ |
| REG-P4 | Regression کل | A | شاخه fix (فاز۴) | **PASS ۳۳۶/۷اسکیپ** | `Test Files 18 passed \| 1 skipped · Tests 336 passed \| 7 skipped` + tsc صفر | ۲۰۲۶-۱۲-۲۱ |

---

## شواهد فاز ۵ — راستی‌آزمایی حسابداری/انبار (لایه منطق، نشست دوم)

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| ACC-001 | نگاشت الزامات بند ۶ (موجودی منفی) به تست‌های موجود | A | شاخه fix | ۱۰/۱۰ الزام پوشش تستی | `06-ACCOUNTING-INVENTORY-QA.md` §۱ + stock-policy-v750 (۲۳ سبز) | ۲۰۲۶-۱۲-۲۱ |
| ACC-002 | نگاشت الزامات بند ۷ (سال مالی لایه منطق) | A | شاخه fix | ۵/۵ الزام پوشش تستی | fiscal-v750 (۱۳ سبز) — گارد مرکزی «هیچ فرمی دور نزند» | ۲۰۲۶-۱۲-۲۱ |
| ACC-003 | QA-04 همچنان ریشه‌دار پس از تغییرات SQLite | A | شاخه fix | Regression ۳۳۶/۰ شامل همه تست‌های انبار | خروجی اجرا | ۲۰۲۶-۱۲-۲۱ |

---

## شواهد فاز ۶ — زنجیرهٔ پایان سال + گزارش‌های سال‌محدود + مقایسه بین سال‌ها (نشست سوم)

مأخذ مأموریت: پرامپت مالک ۲۰۲۶-۱۲-۲۱ (سال مالی مجزا/زنجیرهٔ سود و زیان→اختتامیه→افتتاحیه/گزارش‌های سال‌محدود/مقایسهٔ بین سال‌ها) — شرح کامل: `07-FISCAL-WORKFLOW-REPORTS.md`

| Test ID | Test Name | Environment | Commit | Result | Evidence | Date |
|---|---|---|---|---|---|---|
| FW-001..021 | زنجیرهٔ پایان سال: گاردهای ترتیب (بدون سال قبل/بدون سود و زیان/پیش‌نویس/سال بسته/قبلاً صادرشده) + سند اختتامیه (متوازن/صفرشدن کامل/حذف موقت و انتظامی/untilDate) + افتتاحیه از آینهٔ اختتامیه + رفت‌وبرگشت دقیق مانده‌ها (سود و زیان هر دو علامت) | A | شاخه feat | **PASS ۲۱/۲۱** | `tests/fiscal-workflow-v820.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| YC-001..015 | مقایسه بین سال‌ها: تفکیک ۱۲ماه/۴فصل/۲نیم‌سال/کل/دلخواه + clip + کبیسه + طول ماه‌ها + سنجه‌ها (فروش/خرید/برگشت/درآمد/هزینه/سود/خزانه/شمارش — حذف اسناد ماشین‌کاری و پیش‌نویس) + ماتریس چندساله + بازهٔ نسبی جابجاشده | A | شاخه feat | **PASS ۱۵/۱۵** | `tests/year-compare-v820.test.ts` | ۲۰۲۶-۱۲-۲۱ |
| REG-P6 | Regression کامل پس از فاز ۶ | A | شاخه feat | **PASS ۳۷۲/۰ شکست (۷اسکیپ)** + tsc صفر + build سبز | خروجی اجرا | ۲۰۲۶-۱۲-۲۱ |
