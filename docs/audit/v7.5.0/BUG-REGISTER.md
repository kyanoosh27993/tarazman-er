# دفتر باگ‌های مأموریت v7.5.0 (BUG-REGISTER)

> الگوی ۱۲ فیلدی بخش ۱۴ فرمان · شدت: P0 (داده/مالی/امنیت) · P1 (اختلال عملیات اصلی) · P2 (راهکار جایگزین) · P3 (کم‌اثر)

## BUG-750-01

- **BUG-ID:** BUG-750-01 (همان QA-04 دفتر v7.4.0 — ارتقا به P0 در این مأموریت)
- **Title:** امکان ثبت فروش/مصرف/انتقال/اصلاحیه بیش از موجودی و تولید موجودی منفی بدون خطا/هشدار
- **Severity:** P0 (اثر مالی: بهای تمام‌شده و تراز انبار فاسد؛ الزام صریح کارفرما بند ۲)
- **Affected Version:** v7.4.0 و همهٔ نسخه‌های قبلی
- **Affected Module:** `movesForInvoiceRows` (فاکتور فروش/برگشت خرید/تبدیل پیش‌فاکتور)، `Production.tsx` (مصرف)، `InventoryCount.tsx` (اصلاحیه)، حذف اسناد ورودی (اثر معکوس)؛ حوالهٔ دستی فقط با کنترل در کامپوننت (خلاف لایهٔ دامنه)
- **Reproduction Steps:** (واقعی از QA v7.4.0 فاز ۴) فروش پیوسته بدون سد موجودی → موجودی «ماده اولیه شیمیایی آزمون ۲» به −۱۶ رسید (کشف از تطبیق purchased−sold حقیقت UI)
- **Expected Result:** هر عملیات خروجی بیش از موجودی رد شود با پیام صریح (کالا/انبار/موجودی/درخواستی)؛ هیچ سند/گردش یتیم ایجاد نشود
- **Actual Result:** ثبت کامل انجام و موجودی منفی شد؛ کاردکس و بهای تمام‌شده فاسد
- **Root Cause:** کنترل موجودی در لایهٔ دامنه وجود نداشت؛ فقط حوالهٔ دستی یک چک UI داشت؛ حذف اسناد ورودی اثر معکوس کنترل‌نشده
- **Fix:** لایهٔ دامنهٔ `lib/stockPolicy.ts` + گاردهای `assertStockDeltasAllowed` / `assertMovesRemovalAllowed` / `assertInvoicesRemovalAllowed` در rules.ts؛ سیم‌کشی همهٔ ۶ مسیر ثبت + ۳ مسیر حذف؛ سیاست `allowNegativeStock` پیش‌فرض false با فعال‌سازی صریح مدیر + Audit + هشدار؛ پیام فارسی کامل؛ گزارش رسمی: `PHASE-01-INVENTORY.md`
- **Regression Tests:** `tests/stock-policy-v750.test.ts` — ۲۳ تست (بخش ۲.۷ فرمان کامل) · vitest ۲۳۴/۲۳۴ · رگرسیون ۲۳/۲۳
- **Evidence:** تست UI واقعی ۸/۸ PASS از فرم‌های برنامه (`scripts/qa/phase1-negstock.cjs`، لاگ qa-750) — toast رد با متن کامل ثبت شده
- **Commit:** `92f598c` — https://github.com/kyanoosh27993/tarazman-er/commit/92f598c
- **Status:** ✅ CLOSED

## باقی‌مانده‌های باز (ورودی فازهای بعد)

| شناسه | موضوع | شدت | وضعیت |
|---|---|---|---|
| BUG-750-02 | npm audit runtime: 1 high + 1 moderate — postcss فقط build-chain، در EXE نیست (`build.files` بدون node_modules) | P1→ASSESSED | ✅ CLOSED (RISK-ASSESSED) — فاز ۲ |
| GAP-01 | فرم مدیریت سال مالی وجود نداشت | P1 | ✅ CLOSED — فاز ۳ (پنل + گارد مرکزی + Restore؛ UI واقعی PASS) |
| GAP-02 | فیلد لوگوی شرکت وجود نداشت | P1 | ✅ CLOSED — فاز ۳ (فرم + اعتبارسنجی + سربرگ چاپ + Restart؛ UI واقعی PASS) |
| PERF-QA-01 | ریشه O(داده) در ذخیره — **با اندازه‌گیری فاز ۴ بسته شد**: ≤۹۰ms در ۸.۶MB، گزارش‌ها/boot تخت | P1→CLOSED | ✅ فاز ۴ |
| BUG-750-03 | در همان نشستِ بلافاصله پس از restore اتمیک، ثبت فرم‌ها بی‌صدا رد می‌شد | P2 | ✅ CLOSED — ریشه: کاربر فعال پس از جایگزینی در پایگاه کاربر جدید یتیم می‌شد (صفر پرمیشن). رفع امن: closeAllWindows + **قفل اجباری** پس از restore تا هویت علیه پایگاه جدید احراز شود (بدون جعل هویت). اثبات: phase5 کامل ALL PASS درون‌نشست (۳۲/۳۲ شامل ۳ خرید+۴ فروش+گارد+یکپارچگی) |
| C-04 | toast بدون aria-live | P2 | فاز ۶ |
| CERT-01 | سکتور fiscalYears در ARRAY_KEYS اعتبارسنج بازیابی نبود | Medium | ✅ CLOSED — افزوده + تست پوشش ابدی |
| CERT-02 | فایل قدیمی بدون roles به‌اشتباه رد می‌شد (چک perms بدون گارد undefined) | Medium | ✅ CLOSED — گارد + تست سازگاری |
| CERT-03 | فایل بکاپ currentUserId را نگه می‌داشت (بهداشت صادرات) | Low | ✅ CLOSED — حذف هویت از مبدأ + تست |
| D-02 | ارتقای major next 16 | P3 | DEFERRED (سازگاری) |
| D-03 | E2E کامل ۴۰ ماژول | P3 | فاز ۵/۶ |
| DEC-30/31 | گواهی امضا / توکن مودیان | BLOCKED | NEEDS OWNER INPUT |
