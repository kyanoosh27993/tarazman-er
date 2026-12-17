"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SMS_PROVIDER_LABEL = exports.CONSOL_KIND_LABEL = exports.ADMIN_PERMS = exports.VERIFIER_FORMS = exports.MOADIAN_LABELS = exports.DEFAULT_CODES = exports.TB_FORMATS = exports.GUAR_KIND_LABEL = exports.SAYAD_TRANSITIONS = exports.SAYAD_STATUS_KIND = exports.SAYAD_STATUS_LABEL = exports.SALARY_EXEMPT_MONTHLY = exports.SALARY_TAX_BRACKETS_1405 = exports.RATES_1405 = void 0;
exports.basketOfMonth = basketOfMonth;
exports.calcSalaryTax = calcSalaryTax;
exports.recipeCost = recipeCost;
exports.avgDailyUsage = avgDailyUsage;
exports.reorderPoint = reorderPoint;
exports.suggestedPrice = suggestedPrice;
exports.itemVatRate = itemVatRate;
exports.unit2ToBase = unit2ToBase;
exports.balanceUntil = balanceUntil;
exports.cashFlowStatement = cashFlowStatement;
exports.arAging = arAging;
exports.sayadFinancialEffect = sayadFinancialEffect;
exports.validSayadId = validSayadId;
exports.sanadRowsGuarantee = sanadRowsGuarantee;
exports.sanadRowsGuaranteeRelease = sanadRowsGuaranteeRelease;
exports.checkbookLeafCount = checkbookLeafCount;
exports.makeCheckbookLeaves = makeCheckbookLeaves;
exports.markLeafUsed = markLeafUsed;
exports.leafSummary = leafSummary;
exports.bankAccountsOf = bankAccountsOf;
exports.rowCalc = rowCalc;
exports.invoiceTotals = invoiceTotals;
exports.newSanadNo = newSanadNo;
exports.newAatf = newAatf;
exports.cmpSanadBook = cmpSanadBook;
exports.ensureAatf = ensureAatf;
exports.freeSanadNos = freeSanadNos;
exports.sortedUntilDate = sortedUntilDate;
exports.canCreateSanadOnDate = canCreateSanadOnDate;
exports.sortSanads = sortSanads;
exports.sanadFromDraft = sanadFromDraft;
exports.sanadRowsInvoiceSell = sanadRowsInvoiceSell;
exports.catAccResolver = catAccResolver;
exports.nextGroupCode = nextGroupCode;
exports.nextSubCode = nextSubCode;
exports.nextCatCode = nextCatCode;
exports.nextItemCode = nextItemCode;
exports.itemChain = itemChain;
exports.itemActive = itemActive;
exports.activeItems = activeItems;
exports.itemMonthlyUsage = itemMonthlyUsage;
exports.itemAnnualUsage = itemAnnualUsage;
exports.itemMinOrderQty = itemMinOrderQty;
exports.itemBuyPriceHistory = itemBuyPriceHistory;
exports.itemBuyPriceStats = itemBuyPriceStats;
exports.itemTopSupplier = itemTopSupplier;
exports.unit2ToUnit3Coef = unit2ToUnit3Coef;
exports.sanadRowsInvoiceBuy = sanadRowsInvoiceBuy;
exports.sanadRowsTreasury = sanadRowsTreasury;
exports.sanadRowsCheck = sanadRowsCheck;
exports.sanadRowsPetty = sanadRowsPetty;
exports.pettyLedger = pettyLedger;
exports.trialBalanceMulti = trialBalanceMulti;
exports.trialBalance = trialBalance;
exports.accountBalance = accountBalance;
exports.uid = uid;
exports.findAccByCode = findAccByCode;
exports.calcPayrollLine = calcPayrollLine;
exports.payrollTotals = payrollTotals;
exports.sanadRowsPayroll = sanadRowsPayroll;
exports.proformaExpired = proformaExpired;
exports.invCountTotals = invCountTotals;
exports.sanadRowsInvCount = sanadRowsInvCount;
exports.draftTaxNo = draftTaxNo;
exports.moadianJson = moadianJson;
exports.vatDeadline = vatDeadline;
exports.autoReminders = autoReminders;
exports.verifiersOf = verifiersOf;
exports.hasPerm = hasPerm;
exports.sanadRowsCogs = sanadRowsCogs;
exports.invoiceTaxNo = invoiceTaxNo;
exports.bookStock = bookStock;
exports.warehouseStock = warehouseStock;
exports.weightedAvgCost = weightedAvgCost;
exports.sanadRowsWareMove = sanadRowsWareMove;
exports.integrationAudit = integrationAudit;
exports.consolOriginSig = consolOriginSig;
exports.dailyConsolidation = dailyConsolidation;
exports.sanadRowsProduction = sanadRowsProduction;
exports.toRial = toRial;
exports.smsRealSend = smsRealSend;
exports.moadianSimResponse = moadianSimResponse;
exports.netProfit = netProfit;
exports.sanadRowsCloseYear = sanadRowsCloseYear;
exports.sanadRowsOpening = sanadRowsOpening;
exports.assertSanadRemovable = assertSanadRemovable;
exports.assertSanadBalanced = assertSanadBalanced;
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.userNeedsPasswordSetup = userNeedsPasswordSetup;
exports.attendanceWorkdays = attendanceWorkdays;
exports.storageUsage = storageUsage;
exports.movesForInvoiceRows = movesForInvoiceRows;
const jalali_1 = require("./jalali");
const format_1 = require("./format");
/* ============================================================
   قوانین مالی و مالیاتی ۱۴۰۵ — با استناد رسمی (موج ۱ — DEC-12/13، رفع T-R28-1 و T-R33-1)
   استنادهای ثابت‌ها (راستی‌آزمایی وب در ۱۴۰۵/۰۹/۲۶):
   - حداقل مزد ماهانه/روزانه و پایه سنوات: مصوبه شورای عالی کار ۱۴۰۵ (افزایش ۶۰٪):
     bimeh.com/mag/work-laws، fardadgroup.com (مزد روزانه ۵٬۵۴۱٬۸۵۰ — ماهانه ۱۶۶٬۲۵۵٬۵۰۰ ریال)،
     پایه سنوات روزانه ۱۶۶٬۶۶۷ ریال (ماه ۳۰ روزه = ۵٬۰۰۰٬۰۰۰ ریال): sepidarsystem.com/blog/calculate-the-years، blog.finto.ir/399
     (تفاوت گردکردن ۱۶۶٬۶۶۶/۷ بین منابع ثبت شد؛ رقم ماهانه ۵٬۰۰۰٬۰۰۰ مبنای مشترک منابع است)
   - حق مسکن: مصوبه هیئت وزیران جلسه ۱۴۰۵/۰۲/۰۶ به استناد ماده ۲ اصلاحی قانون طبقه‌بندی مشاغل مصوب ۱۳۷۰:
     «از ابتدای فروردین ۱۴۰۵ ماهانه ۳۰٬۰۰۰٬۰۰۰ ریال» (kartaban.com/blog/salary/workers-housing-and-food-allowance)
   - بن کارگری: بخشنامه حقوق و دستمزد ۱۴۰۵ = ۲۲٬۰۰۰٬۰۰۰ ریال (bidbarg.net/blog/worker-coupon، iranestekhdam.ir)؛
     مصوبه شورای عالی کار ۱۸ آذر ۱۴۰۵: از ۱ دی ۱۴۰۵ به ۵۲٬۰۰۰٬۰۰۰ ریال افزایش یافت (digikala.com/mag، bidbarg.net)
     → از طریق basketOfMonth(yearMonth) اعمال می‌شود
   - حق تاهل ۵٬۰۰۰٬۰۰۰ و حق اولاد ۱۰٪ حداقل مزد = ۱۶٬۶۲۵٬۵۵۰: جدول iranestekhdam.ir
   - پله‌های مالیات حقوق: قانون بودجه ۱۴۰۵ / ماده ۸۴ ق.م.م — معاف ماهانه ۴۰۰٬۰۰۰٬۰۰۰ ریال
     (جدول رسمی: sepidarsystem.com/blog/salary-tax؛ systemgroup.net؛ tadbirtp.ir)
   - معافیت حق مسکن و بن از مبنای مالیات: ماده ۹۲ ق.م.م (رفع T-R28-2 در calcPayrollLine)
   ============================================================ */
exports.RATES_1405 = {
    /** نرخ عمومی مالیات و عوارض ارزش افزوده ۱۴۰۵ = ۱۰٪ */
    vat: 10,
    /** بیمه تامین اجتماعی — ماده ۲۸ قانون تامین اجتماعی (کارگر ۷٪، کارفرما ۲۰٪، بیکاری ۳٪، سقف ماده ۳۶ = ۷× حداقل مزد) */
    insurance: { worker: 7, employer: 20, unemployment: 3, capMultiplier: 7 },
    /** حداقل مزد روزانه ۱۴۰۵ (ریال) — مصوبه شورای عالی کار ۱۴۰۵ */
    minDayWage: 5541850,
    /** حداقل مزد ماهانه ۱۴۰۵ (ریال — ماه ۳۰ روزه) — مصوبه شورای عالی کار ۱۴۰۵ */
    minMonthWage: 166255500,
    /** پایه سنوات روزانه ۱۴۰۵ (ریال) — مصوبه شورای عالی کار ۱۴۰۵: ۱۶۶٬۶۶۷ (ماه ۳۰ روزه = ۵٬۰۰۰٬۰۰۰) */
    baseSeniors: 166667,
    /** حق مسکن ماهانه ۱۴۰۵ (ریال) — مصوبه هیئت وزیران جلسه ۱۴۰۵/۰۲/۰۶ */
    housing: 30000000,
    /** بن کارگری ماهانه ۱۴۰۵ (ریال) — بخشنامه حقوق و دستمزد ۱۴۰۵ (فروردین تا آذر) */
    basket: 22000000,
    /** بن کارگری از ۱ دی ۱۴۰۵ (ریال) — مصوبه شورای عالی کار جلسه ۱۸ آذر ۱۴۰۵ */
    basketFromDey: 52000000,
    /** حق تاهل ماهانه ۱۴۰۵ (ریال) */
    marriage: 5000000,
    /** حق اولاد هر فرزند ۱۴۰۵ (ریال) = ۱۰٪ حداقل مزد ماهانه — سقف ۲ فرزند */
    child: 16625550,
};
/** بن کارگری هر ماه بر اساس مصوبه افزایش از ۱ دی ۱۴۰۵ (DEC-13 — بدون حدس؛ مصوبه ۱۸ آذر ۱۴۰۵)
 *  yearMonth قالب '1405-09' لاتین؛ سال‌های بعد از ۱۴۰۵ هم از رقم جدید استفاده می‌کنند تا
 *  تا اعلام مصوبه سال بعد، آخرین رقم رسمی مبنای محاسبه باشد (با برچسب در گزارش موج) */
function basketOfMonth(yearMonth) {
    if (yearMonth && yearMonth >= '1405-10')
        return exports.RATES_1405.basketFromDey;
    return exports.RATES_1405.basket;
}
/** پله‌های مالیات حقوق ۱۴۰۵ — ماهانه، ریال (ماده ۸۴ + قانون بودجه ۱۴۰۵)
 *  استناد جدول رسمی: sepidarsystem.com/blog/salary-tax (معاف تا ۴۰م تومان ماهانه؛ مازاد
 *  ۴۰-۸۰م → ۱۰٪؛ ۸۰-۱۰۰م → ۱۵٪؛ ۱۰۰-۱۲۰م → ۲۰٪؛ ۱۲۰-۱۴۰م → ۲۵٪؛ مازاد ۱۴۰م تومان → ۳۰٪) */
exports.SALARY_TAX_BRACKETS_1405 = [
    { from: 0, to: 400000000, rate: 0, label: 'معاف' },
    { from: 400000000, to: 800000000, rate: 10 },
    { from: 800000000, to: 1000000000, rate: 15 },
    { from: 1000000000, to: 1200000000, rate: 20 },
    { from: 1200000000, to: 1400000000, rate: 25 },
    { from: 1400000001, to: Infinity, rate: 30 },
];
/** سقف معافیت مالیات حقوق ماهانه — مشتق از پله اول (رفع T-R28-3: منبع یگانه) */
exports.SALARY_EXEMPT_MONTHLY = exports.SALARY_TAX_BRACKETS_1405[0].to;
function calcSalaryTax(monthlyIncome) {
    let tax = 0;
    for (const b of exports.SALARY_TAX_BRACKETS_1405) {
        if (monthlyIncome > b.from) {
            const upper = Math.min(monthlyIncome, b.to);
            tax += (upper - b.from) * (b.rate / 100);
        }
        if (monthlyIncome <= b.to)
            break;
    }
    return Math.round(tax);
}
/** بهای تمام‌شده یک واحد محصول از روی ریسیپی (موج ۹ — بند ۲۲):
 *  مواد = Σ(مقدار ماده × بهای میانگین ماده × (۱ + درصد ضایعات))؛ سربار = درصدی از بهای مواد */
function recipeCost(product, items, avgCost) {
    const byId = new Map(items.map(i => [i.id, i]));
    const rows = [];
    let materialCost = 0, complete = (product.recipe || []).length > 0;
    for (const r of product.recipe || []) {
        const m = byId.get(r.itemId);
        if (!m) {
            complete = false;
            continue;
        }
        const cost = r.qty * avgCost(r.itemId, m.buyPrice) * (1 + (r.wastePct || 0) / 100);
        materialCost += cost;
        rows.push({ item: m, qty: r.qty, wastePct: r.wastePct || 0, cost: Math.round(cost) });
    }
    const overhead = Math.round(materialCost * (product.overheadPct || 0) / 100);
    return { materialCost: Math.round(materialCost), overhead, unitCost: Math.round(materialCost) + overhead, rows, complete };
}
/** مصرف میانگین روزانه یک کالا از خروجی‌های انبار و فروش (موج ۹ — نقطه سفارش، نظر کارشناسان) */
function avgDailyUsage(data, itemId, months = 3) {
    const t = (0, jalali_1.todayJ)();
    const cutoffMonthsAgo = (() => {
        let m = t.jm - months, y = t.jy;
        while (m <= 0) {
            m += 12;
            y -= 1;
        }
        return (0, jalali_1.fmtJ)(y, m, 1);
    })();
    let out = 0;
    for (const i of data.invoices) {
        /* مصرف = فقط خروجی واقعی: فاکتور فروش (خرید مصرف نیست — باگ کشف‌شده در تست موج ۳) */
        if (i.kind !== 'sell')
            continue;
        if ((0, jalali_1.cmpDate)(i.date, cutoffMonthsAgo) < 0)
            continue;
        for (const r of i.rows)
            if (r.itemId === itemId)
                out += r.qty;
    }
    for (const m of data.wareMoves) {
        if (m.kind !== 'consume' && m.kind !== 'waste')
            continue;
        if ((0, jalali_1.cmpDate)(m.date, cutoffMonthsAgo) < 0)
            continue;
        if (m.itemId === itemId)
            out += m.qty;
    }
    return Math.round((out / (months * 30)) * 1000) / 1000;
}
/** نقطه سفارش فرمولی (نظر کارشناسان): مصرف میانگین روزانه × leadDays + موجودی احتیاطی */
function reorderPoint(item, usage) {
    return Math.round(usage * (item.leadDays || 0) + (item.safetyQty || 0));
}
/** قیمت پیشنهادی از ریسیپی + حاشیه هدف (موج ۹ — قیمت‌گذاری اتوماتیک) */
function suggestedPrice(unitCost, targetMargin) {
    return Math.round(unitCost * (1 + (targetMargin || 0) / 100));
}
/** نرخ VAT پیش‌فرض ردیف فاکتور از کالا (پیش‌فرض ۰) — موج ۷ بند ۲۲ */
function itemVatRate(item) {
    return item?.vatRate ?? 0;
}
/** تبدیل مقدار واحد دوم به واحد پایه با ضریب تبدیل (موج ۷ — بند ۲۲) */
function unit2ToBase(qty2, coef) {
    if (!coef || coef <= 0)
        return qty2;
    return Math.round(qty2 * coef * 1000) / 1000;
}
/* ---------------- داشبورد مالی (موج ۸ — بند ۲۱) ----------------
   مأخذ: docs/CORRECTIONS-PLAN-01.md بخش ۲ بند ۲۱:
   «صورت جریان وجوه نقد + موجودی نقد و بانک به تفکیک صندوق/بانک/تنخواه +
   بدهکاران با سن بدهی و مقایسه ماه قبل (نقطه‌ای و دوره‌ای)» */
/** مانده حساب فقط با اسنادِ تا تاریخ معین (برای مقایسه نقطه‌ای پایان ماه قبل) */
function balanceUntil(sanads, accountId, untilDate) {
    let bed = 0, bes = 0;
    for (const s of sanads) {
        if (untilDate && (0, jalali_1.cmpDate)(s.date, untilDate) > 0)
            continue;
        for (const r of s.rows)
            if (r.accountId === accountId) {
                bed += r.bed;
                bes += r.bes;
            }
    }
    return bed - bes;
}
/** صورت جریان وجوه نقد (موج ۸ — بند ۲۱):
 *  ردیف‌های غیرخزانه‌ای هر سند، جریان نقدی (بستانکار − بدهکار) تولید می‌کنند و
 *  بر اساس گروه/کد حساب طرف حساب دسته‌بندی می‌شوند:
 *  درآمد/هزینه/سرمایه در جریان (دریافتنی، پرداختنی، موجودی، چک، مالیات) → عملیاتی
 *  دارایی ثابت (کد 12x به‌جز 1201 موجودی کالا) → سرمایه‌گذاری
 *  سرمایه/تسهیلات (کد 22x) → تأمین مالی
 *  نقل‌وانتقال درون‌خزانه‌ای (صندوق↔بانک↔تنخواه) از جریان حذف می‌شود. */
function cashFlowStatement(sanads, accounts, treasuryIds, fromDate, toDate) {
    const accById = new Map(accounts.map(a => [a.id, a]));
    const isTreasury = new Set(treasuryIds);
    const catOf = (acc) => {
        if (!acc)
            return null;
        if (acc.group === 'income' || acc.group === 'expense')
            return 'operating';
        if (acc.group === 'equity')
            return 'financing';
        if (acc.group === 'liability')
            return acc.code.startsWith('22') ? 'financing' : 'operating';
        if (acc.group === 'asset')
            return (acc.code.startsWith('12') && acc.code !== '1201') ? 'investing' : 'operating';
        return null; // انتظامی (memo) — بدون جریان وجوه نقد
    };
    const agg = new Map();
    let intra = 0;
    for (const s of sanads) {
        if (fromDate && (0, jalali_1.cmpDate)(s.date, fromDate) < 0)
            continue;
        if (toDate && (0, jalali_1.cmpDate)(s.date, toDate) > 0)
            continue;
        const trRows = s.rows.filter(r => isTreasury.has(r.accountId));
        if (!trRows.length)
            continue;
        const others = s.rows.filter(r => !isTreasury.has(r.accountId));
        if (!others.length) {
            intra += trRows.reduce((x, r) => x + r.bed - r.bes, 0);
            continue;
        }
        for (const r of others) {
            const flow = r.bes - r.bed; // مثبت = ورود نقد، منفی = خروج نقد
            if (!flow)
                continue;
            const acc = accById.get(r.accountId);
            /* دسته‌بندی؛ انتظامی (memo) هم باعث جابه‌جایی نقد می‌شود — عملیاتی ثبت می‌شود تا
               تراز «ابتدای دوره + جریان = پایان دوره» همیشه برقرار بماند */
            const cat = catOf(acc) || 'operating';
            const label = acc?.title || 'سایر';
            const key = cat + '|' + label;
            const prev = agg.get(key) || { cat, label, amount: 0 };
            prev.amount += flow;
            agg.set(key, prev);
        }
    }
    const rows = [...agg.values()].sort((a, b) => b.amount - a.amount);
    const opening = fromDate
        ? treasuryIds.reduce((x, id) => x + balanceUntil(sanads, id, jalaliPrev(fromDate)), 0)
        : 0;
    const netFlow = rows.reduce((x, r) => x + r.amount, 0);
    const closing = treasuryIds.reduce((x, id) => x + balanceUntil(sanads, id, toDate), 0);
    return { opening, rows, netFlow, closing, intra };
}
/** روز قبل از تاریخ شمسی داده‌شده (برای محاسبه مانده ابتدای دوره) */
function jalaliPrev(date) {
    const p = (0, jalali_1.parseJ)(date);
    if (!p)
        return date;
    if (p.jd > 1)
        return (0, jalali_1.fmtJ)(p.jy, p.jm, p.jd - 1);
    const pm = p.jm === 1 ? 12 : p.jm - 1;
    const py = p.jm === 1 ? p.jy - 1 : p.jy;
    return (0, jalali_1.fmtJ)(py, pm, (0, jalali_1.monthLength)(py, pm));
}
/** سن بدهی بدهکاران (موج ۸ — بند ۲۱):
 *  مانده دریافتنی از دفتر (اسناد) به‌صورت FIFO روی قدیمی‌ترین فاکتورهای فروش تخصیص می‌شود
 *  (فرض استاندارد تسویه قدیم‌به‌جدید؛ جمع مانده تخصیص‌یافته دقیقاً برابر مانده دفتر است). */
function arAging(sanads, invoices, partners, arAccId, today) {
    const rawAr = accountBalance(sanads, arAccId); // حساب دریافتنی بدهکار-طبیعت است: مثبت = بدهی مشتری
    const creditBalance = Math.max(0, -rawAr); // مانده بستانکار = پیش‌دریافت مشتری (بدهی نیست)
    const totalAr = Math.max(0, rawAr);
    const custIds = new Set(partners.filter(p => p.type === 'customer' || p.type === 'both').map(p => p.id));
    const t = (0, jalali_1.parseJ)(today);
    const tG = t ? (0, jalali_1.jToG)(t.jy, t.jm, t.jd) : new Date();
    const sells = invoices.filter(i => i.kind === 'sell' && custIds.has(i.partnerId))
        .map(i => ({ inv: i, total: invoiceTotals(i).total }))
        .filter(x => x.total > 0)
        .sort((a, b) => (0, jalali_1.cmpDate)(a.inv.date, b.inv.date) || a.inv.no - b.inv.no);
    let remaining = totalAr;
    const perPartner = new Map();
    let unallocated = 0;
    for (const { inv, total } of sells) {
        if (remaining <= 0.5)
            break;
        const open = Math.min(total, remaining);
        remaining -= open;
        const p = (0, jalali_1.parseJ)(inv.date);
        const days = p ? Math.max(0, Math.floor((tG.getTime() - (0, jalali_1.jToG)(p.jy, p.jm, p.jd).getTime()) / 86400000)) : 0;
        const prev = perPartner.get(inv.partnerId);
        if (prev)
            prev.open += open;
        else
            perPartner.set(inv.partnerId, { open, oldest: inv.date, days });
    }
    unallocated = Math.max(0, remaining);
    const rows = [...perPartner.entries()]
        .map(([partnerId, v]) => ({ partnerId, partnerTitle: partners.find(p => p.id === partnerId)?.title || '—', open: v.open, oldestDate: v.oldest, days: v.days }))
        .sort((a, b) => b.open - a.open);
    const bucketOf = (d) => d <= 30 ? '۰ تا ۳۰ روز' : d <= 60 ? '۳۱ تا ۶۰ روز' : d <= 90 ? '۶۱ تا ۹۰ روز' : 'بیش از ۹۰ روز';
    const bAgg = new Map();
    for (const r of rows)
        bAgg.set(bucketOf(r.days), (bAgg.get(bucketOf(r.days)) || 0) + r.open);
    const order = ['۰ تا ۳۰ روز', '۳۱ تا ۶۰ روز', '۶۱ تا ۹۰ روز', 'بیش از ۹۰ روز'];
    const buckets = order.map(label => ({ label, amount: bAgg.get(label) || 0 }));
    if (unallocated > 0.5)
        buckets.push({ label: 'مانده بدون فاکتور باز', amount: unallocated });
    return { totalAr, rows, buckets, unallocated, creditBalance };
}
exports.SAYAD_STATUS_LABEL = {
    registered: 'ثبت‌شده',
    confirmed: 'تأییدشده',
    rejected: 'ردشده',
    returned: 'عودت‌داده‌شده',
    transferred: 'انتقال‌شده',
    collected: 'وصول‌شده',
    bounced: 'برگشتی',
    canceled: 'ابطال‌شده',
};
exports.SAYAD_STATUS_KIND = {
    registered: 'info',
    confirmed: 'ok',
    rejected: 'bad',
    returned: 'warn',
    transferred: 'warn',
    collected: 'ok',
    bounced: 'bad',
    canceled: 'dim',
};
/** روند مجاز صیاد: ثبت → تأیید/رد → (تأییدشده) انتقال/وصول/برگشت/ابطال/عودت —
 *  برای عمل‌پذیری، هر گذار به‌صورت دستی ثبت و در تاریخچه محفوظ می‌شود؛
 *  فقط گذارهای مالی سند صادر می‌کنند (sayadFinancialEffect) */
exports.SAYAD_TRANSITIONS = {
    registered: ['confirmed', 'rejected', 'canceled'],
    confirmed: ['transferred', 'collected', 'bounced', 'returned', 'canceled'],
    rejected: [],
    returned: [],
    transferred: [],
    collected: [],
    bounced: ['collected'], // برگشتی پس از رفع مغایرت می‌تواند وصول شود
    canceled: [],
};
/** اثر مالی وضعیت صیاد روی چرخه مالی چک (بند ۱۹):
 *  مقدار = وضعیت مالی جدید چک + نوع سند؛ null = بدون اثر مالی */
function sayadFinancialEffect(kind, st) {
    if (kind === 'incoming') {
        if (st === 'collected')
            return { fin: 'collected', action: 'collect' };
        if (st === 'bounced')
            return { fin: 'bounced', action: 'bounce' };
        if (st === 'transferred')
            return { fin: 'spent', action: 'transfer' }; // خرج چک دریافتی به غیر
        if (st === 'rejected' || st === 'returned' || st === 'canceled')
            return { fin: 'canceled', action: 'cancel' };
        return null; // ثبت‌شده/تأییدشده — بدون اثر مالی
    }
    // چک پرداختی (ما صادرکننده‌ایم)
    if (st === 'collected')
        return { fin: 'spent', action: 'collect' }; // پرداخت چک از بانک
    if (st === 'bounced')
        return { fin: 'bounced', action: 'bounce' };
    if (st === 'rejected' || st === 'returned' || st === 'canceled')
        return { fin: 'canceled', action: 'cancel' };
    return null;
}
/** اعتبارسنجی شناسه صیادی: دقیقاً ۱۶ رقم عددی */
function validSayadId(s) {
    return /^\d{16}$/.test((s || '').replace(/[\u06F0-\u06F9]/g, d => String('0123456789'.indexOf(d))));
}
exports.GUAR_KIND_LABEL = {
    cheque: 'چک تضمینی',
    promissory: 'سفته',
    letter: 'ضمانت‌نامه بانکی',
};
/** سند ثبت تضمین در حساب‌های انتظامی (بند ۱۸) — دریافتی: بدهکار 8101 / بستانکار 8103؛
 *  پرداختی: بدهکار 8103 / بستانکار 8102 (مانده بستانکار = تعهد ما) */
function sanadRowsGuarantee(g, acc) {
    const kindTitle = exports.GUAR_KIND_LABEL[g.kind];
    if (g.type === 'received') {
        return [
            { accountId: acc.guarRecv, desc: `${kindTitle} دریافتی شماره ${g.refNo}`, bed: g.amount },
            { accountId: acc.guarCounter, desc: `طرف حساب انتظامی — ${kindTitle} ${g.refNo}`, bes: g.amount },
        ];
    }
    return [
        { accountId: acc.guarCounter, desc: `طرف حساب انتظامی — ${kindTitle} پرداختی ${g.refNo}`, bed: g.amount },
        { accountId: acc.guarIssued, desc: `${kindTitle} پرداختی شماره ${g.refNo}`, bes: g.amount },
    ];
}
/** سند معکوس آزادسازی/برگشت تضمین (بند ۱۸ — §۱-۵) */
function sanadRowsGuaranteeRelease(g, acc) {
    return sanadRowsGuarantee(g, acc).map(r => ({
        accountId: r.accountId,
        desc: `آزادسازی — ${r.desc}`,
        bed: r.bes,
        bes: r.bed,
    }));
}
/** تعداد برگ از بازه از-تا (عددی) */
function checkbookLeafCount(fromNo, toNo) {
    const f = parseInt(fromNo, 10), t = parseInt(toNo, 10);
    if (!Number.isFinite(f) || !Number.isFinite(t) || t < f)
        return 0;
    return t - f + 1;
}
/** ساخت برگ‌های دسته‌چک از بازه — با حفظ ارقام پیش‌صفر */
function makeCheckbookLeaves(fromNo, toNo) {
    const f = parseInt(fromNo, 10), t = parseInt(toNo, 10);
    if (!Number.isFinite(f) || !Number.isFinite(t) || t < f || t - f > 4999)
        return [];
    const pad = fromNo.length;
    const out = [];
    for (let n = f; n <= t; n++)
        out.push({ no: String(n).padStart(pad, '0'), status: 'unused' });
    return out;
}
/** علامت‌گذاری برگ «استفاده‌شده» هنگام ثبت چک با شماره داخل بازه (بستن خودکار) */
function markLeafUsed(checkbooks, checkNo) {
    const n = parseInt(checkNo, 10);
    if (!Number.isFinite(n))
        return checkbooks;
    let hit = false;
    const out = checkbooks.map(cb => {
        const f = parseInt(cb.fromNo, 10), t = parseInt(cb.toNo, 10);
        if (!Number.isFinite(f) || !Number.isFinite(t) || n < f || n > t)
            return cb;
        const leaves = cb.leaves.map(l => (l.no === checkNo && l.status === 'unused' ? (hit = true, { ...l, status: 'used' }) : l));
        return hit ? { ...cb, leaves } : cb;
    });
    return hit ? out : checkbooks;
}
/** خلاصه وضعیت برگ‌های یک دسته‌چک */
function leafSummary(cb) {
    const s = { unused: 0, used: 0, void: 0 };
    for (const l of cb.leaves)
        s[l.status]++;
    return s;
}
/** حساب‌های بانک (تفصیلی زیرمجموعه 1102) برای انتخاب در دسته‌چک (بند ۱۹) */
function bankAccountsOf(accounts) {
    const bankMoein = accounts.find(a => a.code === '1102');
    if (!bankMoein)
        return accounts.filter(a => a.isLeaf && a.code.startsWith('1102'));
    return accounts.filter(a => a.isLeaf && a.parentId === bankMoein.id);
}
/* ---------------- محاسبات فاکتور ---------------- */
function rowCalc(r) {
    const gross = r.qty * r.price;
    const net = gross - r.discount;
    const vat = r.vatable ? Math.round(net * r.vatRate / 100) : 0;
    return { gross, net, vat, total: net + vat };
}
function invoiceTotals(inv) {
    let gross = 0, discount = 0, net = 0, vat = 0;
    for (const r of inv.rows) {
        const c = rowCalc(r);
        gross += c.gross;
        discount += r.discount;
        net += c.net;
        vat += c.vat;
    }
    return { gross, discount, net, vat, total: net + vat };
}
/* ---------------- توليد سند خودکار ---------------- */
function newSanadNo(sanads) {
    return sanads.reduce((m, s) => Math.max(m, s.no), 0) + 1;
}
/* ---------------- موتور شماره عطف و چرخه سند (موج ۲ — بندهای ۴ تا ۹) ----------------
   مأخذ: docs/CORRECTIONS-PLAN-01.md §۱-۲ (الگوی سپیدار) و §بخش ۲
   - عطف: سیستمی، غیرقابل تغییر، حذف با سند، مبنای ترتیب در (تاریخ، عطف)
   - مرتب‌سازی: شماره‌گذاری مجدد فقط اسناد پیش‌نویس، فقط در شماره‌های آزاد؛
     اسناد قطعی/قفل نقطه ثابت هستند و شماره‌شان نمی‌ماند
   - بازه مرتب‌شده: ثبت سند با تاریخ قبل از آخرین سند قطعی ممنوع است
     (ترتیب دفتر حفظ می‌ماند)؛ باز شدن با پرمیشن unlock.sanad */
/** عطف بعدی — اختصاص سیستمی (بند ۴ و ۷) */
function newAatf(sanads) {
    return sanads.reduce((m, s) => Math.max(m, s.aatf || 0), 0) + 1;
}
/** مقایسه ترتیب کتاب اسناد: اول تاریخ ثبت، بعد عطف (بند ۶) */
function cmpSanadBook(a, b) {
    return (0, jalali_1.cmpDate)(a.date, b.date) || (a.aatf || 0) - (b.aatf || 0);
}
/** مهاجرت: عطف نداشتن اسناد نسخه‌های قبل — تخصیص قطعی بر اساس (تاریخ، شماره) */
function ensureAatf(sanads) {
    if (!sanads.some(s => !s.aatf))
        return sanads;
    let k = 0;
    const ordered = [...sanads].map((s, i) => ({ s, i }))
        .sort((x, y) => (0, jalali_1.cmpDate)(x.s.date, y.s.date) || x.s.no - y.s.no || x.i - y.i);
    const aatfById = new Map();
    for (const { s } of ordered)
        aatfById.set(s.id, ++k);
    return sanads.map(s => ({ ...s, aatf: s.aatf || aatfById.get(s.id) || 0 }));
}
/** شماره‌های جاافتاده از ۱ تا بزرگ‌ترین شماره (بند ۸) */
function freeSanadNos(sanads) {
    const used = new Set(sanads.map(s => s.no));
    const max = sanads.reduce((m, s) => Math.max(m, s.no), 0);
    const out = [];
    for (let n = 1; n <= max; n++)
        if (!used.has(n))
            out.push(n);
    return out;
}
/** آخرین تاریخِ اسناد قطعی/قفل = انتهای بازه مرتب‌شده (زنده از داده محاسبه می‌شود تا هیچ ناهماهنگی حالت رخ ندهد) */
function sortedUntilDate(sanads) {
    let last = null;
    for (const s of sanads) {
        if (s.status === 'draft')
            continue;
        if (!last || (0, jalali_1.cmpDate)(s.date, last) > 0)
            last = s.date;
    }
    return last;
}
/** آیا ثبت سند با این تاریخ مجاز است؟ (بند ۵ — هیچ سند جدیدی داخل بازه مرتب‌شده قرار نمی‌گیرد) */
function canCreateSanadOnDate(sanads, date) {
    const last = sortedUntilDate(sanads);
    if (!last)
        return true;
    return (0, jalali_1.cmpDate)(date, last) >= 0;
}
/** عملیات مرتب‌سازی (بند ۵ و ۶): تا تاریخ X یا تا شماره Y —
 *  اسناد پیش‌نویسِ بازه بر اساس (تاریخ، عطف) در «شماره‌های آزاد» شماره‌گذاری مجدد و قطعی می‌شوند؛
 *  اسناد قطعی/قفل نقطه ثابت‌اند و شماره‌شان حفظ می‌شود */
function sortSanads(sanads, range) {
    const inRange = sanads.filter(s => range.untilDate ? (0, jalali_1.cmpDate)(s.date, range.untilDate) <= 0 : (range.untilNo !== undefined && s.no <= range.untilNo));
    const toSort = inRange.filter(s => s.status === 'draft').sort(cmpSanadBook);
    if (!toSort.length)
        return { sanads, count: 0 };
    // شماره‌های اشغال‌شده توسط همه اسنادِ غیر از پیش‌نویس‌های بازه (کل کتاب)
    const toSortIds = new Set(toSort.map(s => s.id));
    const occupied = new Set(sanads.filter(s => !toSortIds.has(s.id)).map(s => s.no));
    let n = 0;
    const nextFree = () => { do {
        n++;
    } while (occupied.has(n)); occupied.add(n); return n; };
    const noMap = new Map();
    for (const s of toSort)
        noMap.set(s.id, nextFree());
    const out = sanads.map(s => toSortIds.has(s.id) ? { ...s, no: noMap.get(s.id), status: 'final' } : s);
    return { sanads: out, count: toSort.length };
}
function sanadFromDraft(no, date, desc, drafts, auto, ref, opts) {
    return {
        id: uid(), no, date, desc,
        rows: drafts.filter(d => d.bed || d.bes).map(d => ({ id: uid(), accountId: d.accountId, desc: d.desc, bed: d.bed || 0, bes: d.bes || 0, float1Id: d.float1Id, float2Id: d.float2Id })),
        /* بخش ۴ پلن: همه اسناد خودکار از این نسخه «پیش‌نویس» صادر می‌شوند و در چرخه
           مرتب‌سازی/تائید قرار می‌گیرند؛ LOCK_SANADS همچنان می‌تواند قفل کند (بندهای ۱۹/۲۰) */
        status: opts?.locked ? 'locked' : (opts?.status ?? 'draft'), auto, ref, aatf: opts?.aatf ?? 0,
        sourceRef: opts?.sourceRef, createdBy: opts?.createdBy,
    };
}
/** سند فاکتور فروش: بدهکار دریافتنی (کل) / بستانکار فروش (خالص) + مالیات فروش */
function sanadRowsInvoiceSell(inv, acc, ctx) {
    const t = invoiceTotals(inv);
    /* سرفصل درست فروش از دسته کالا (بند ۵ پلن ۰۲) — تجمیع خالص هر ردیف در حساب فروش دسته خودش */
    const netBy = new Map();
    for (const r of inv.rows) {
        const h = ctx?.accOf?.(r.itemId);
        const key = h?.salesAccId || acc.sales;
        netBy.set(key, (netBy.get(key) || 0) + (r.qty * r.price - r.discount));
    }
    /* موج ۶ — برگشت از فروش: معکوس فاکتور فروش (قانون یکپارچگی ماده ۱) */
    if (inv.kind === 'sellReturn') {
        const rows = [
            ...[...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `برگشت از فروش — فاکتور برگشت شماره ${inv.no}`, bed: sum })),
            ...(t.vat ? [{ accountId: acc.vatOut, desc: `مالیات برگشت از فروش ${inv.no}`, bed: t.vat }] : []),
            { accountId: acc.ar, desc: `برگشت از فروش شماره ${inv.no}`, bes: t.total },
        ];
        return rows;
    }
    const rows = [
        { accountId: acc.ar, desc: `فاکتور فروش شماره ${inv.no}`, bed: t.total },
        ...[...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `فروش فاکتور شماره ${inv.no}`, bes: sum })),
        ...(t.vat ? [{ accountId: acc.vatOut, desc: `مالیات ارزش افزوده فروش فاکتور ${inv.no}`, bes: t.vat }] : []),
    ];
    return rows;
}
/** ساخت resolver سرفصل هر کالا از روی دسته آن — منبع یگانه اسناد اتوماتیک (بند ۵ پلن ۰۲) */
function catAccResolver(data) {
    const catById = new Map((data.itemCats || []).map(c => [c.id, c]));
    return (itemId) => {
        const it = data.items.find(i => i.id === itemId);
        if (!it?.catId)
            return undefined;
        const cat = catById.get(it.catId);
        if (!cat)
            return undefined;
        return { purchAccId: cat.purchAccId, invAccId: cat.invAccId, salesAccId: cat.salesAccId };
    };
}
/* ---- کدهای خودکار کدینگ سه‌سطحی کالا (بندهای ۳ و ۶) ---- */
/** کد گروه: کوچک‌ترین عدد دو رقمی آزاد از ۰۱ */
function nextGroupCode(groups) {
    const used = new Set(groups.map(g => g.code));
    for (let i = 1; i <= 99; i++) {
        const c = String(i).padStart(2, '0');
        if (!used.has(c))
            return c;
    }
    return String(groups.length + 1).padStart(3, '0');
}
/** کد زیرگروه: دو رقمی درون گروه */
function nextSubCode(subs, groupId) {
    const used = new Set(subs.filter(s => s.groupId === groupId).map(s => s.code));
    for (let i = 1; i <= 99; i++) {
        const c = String(i).padStart(2, '0');
        if (!used.has(c))
            return c;
    }
    return String(subs.length + 1).padStart(3, '0');
}
/** کد دسته: دو رقمی درون زیرگروه */
function nextCatCode(cats, subId) {
    const used = new Set(cats.filter(c => c.subId === subId).map(c => c.code));
    for (let i = 1; i <= 99; i++) {
        const c = String(i).padStart(2, '0');
        if (!used.has(c))
            return c;
    }
    return String(cats.length + 1).padStart(3, '0');
}
/** کد کالا = GGSSCC-NNN بر اساس گروه/زیرگروه/دسته و شماره تفضیلی (بند ۶) */
function nextItemCode(data, catId) {
    const cat = (data.itemCats || []).find(c => c.id === catId);
    const sub = cat ? (data.itemSubs || []).find(s => s.id === cat.subId) : undefined;
    const group = sub ? (data.itemGroups || []).find(g => g.id === sub.groupId) : undefined;
    const gg = group?.code || '00', ss = sub?.code || '00', cc = cat?.code || '00';
    const prefix = `${gg}${ss}${cc}`;
    const used = new Set(data.items.filter(i => (i.code || '').startsWith(prefix)).map(i => i.code));
    for (let i = 1; i <= 999; i++) {
        const code = `${prefix}-${String(i).padStart(3, '0')}`;
        if (!used.has(code))
            return code;
    }
    return `${prefix}-${String(data.items.length + 1).padStart(4, '0')}`;
}
/** زنجیره ساختاری کالا */
function itemChain(data, item) {
    const cat = item.catId ? (data.itemCats || []).find(c => c.id === item.catId) : undefined;
    const sub = cat ? (data.itemSubs || []).find(s => s.id === cat.subId) : undefined;
    const group = sub ? (data.itemGroups || []).find(g => g.id === sub.groupId) : undefined;
    return { group, sub, cat };
}
/** فعال بودن کامل کالا: خودش + کل زنجیره بالادست (غیرفعال‌سازی آبشاری — بندهای ۴/۵) */
function itemActive(data, item) {
    if (item.active === false)
        return false;
    const { group, sub, cat } = itemChain(data, item);
    if (cat?.active === false || sub?.active === false || group?.active === false)
        return false;
    return true;
}
/** فقط کالاهای فعال — برای همه انتخاب‌کننده‌های ماژول‌های دیگر */
function activeItems(data) {
    return data.items.filter(i => itemActive(data, i));
}
/* ---- موج ۳ پلن ۰۲ — محاسبات هوشمند کالا (بند ۶) ---- */
/** مصرف یک ماه اخیر کالا (خروجی‌ها: فروش + حواله مصرف/ضایعات) */
function itemMonthlyUsage(data, itemId) {
    return Math.round(avgDailyUsage(data, itemId, 1) * 30 * 1000) / 1000;
}
/** مصرف سالانه کالا (۱۲ ماه اخیر) */
function itemAnnualUsage(data, itemId) {
    return Math.round(avgDailyUsage(data, itemId, 12) * 365 * 1000) / 1000;
}
/** حداقل سفارش خرید هوشمند: پوشش ۳۰ روز مصرف + احتیاطی − موجودی دفتری؛ گرد به مضرب واحد دوم (در صورت تعریف) */
function itemMinOrderQty(data, item) {
    const usage = avgDailyUsage(data, item.id, 3);
    const need = Math.max(0, Math.ceil(usage * 30 + (item.safetyQty || 0) - bookStock(data, item.id)));
    if (item.unit2Coef && item.unit2Coef > 1)
        return Math.ceil(need / item.unit2Coef) * item.unit2Coef;
    return need;
}
/** تاریخچه بهای خرید کالا از فاکتورهای خرید (قدیم به جدید) با طرف حساب */
function itemBuyPriceHistory(data, itemId) {
    const pById = new Map(data.partners.map(p => [p.id, p]));
    const rows = [];
    for (const inv of data.invoices) {
        if (inv.kind !== 'buy')
            continue;
        for (const r of inv.rows) {
            if (r.itemId !== itemId)
                continue;
            rows.push({ price: r.price, qty: r.qty, date: inv.date, partnerId: inv.partnerId, partnerTitle: pById.get(inv.partnerId)?.title || '؟', no: inv.no });
        }
    }
    return rows.sort((a, b) => (0, jalali_1.cmpDate)(a.date, b.date));
}
/** آخرین و قبل‌آخرین بهای خرید + درصد تغییر آخرین خرید نسبت به قبلی (بند ۶) */
function itemBuyPriceStats(data, itemId) {
    const h = itemBuyPriceHistory(data, itemId);
    const last = h[h.length - 1], prev = h[h.length - 2];
    const changePct = last && prev && prev.price > 0 ? Math.round(((last.price - prev.price) / prev.price) * 1000) / 10 : 0;
    return { last, prev, changePct };
}
/** فروشنده برتر کالا: بیشترین مقدار خرید ثبت‌شده (بند ۶) */
function itemTopSupplier(data, itemId) {
    const agg = new Map();
    for (const inv of data.invoices) {
        if (inv.kind !== 'buy')
            continue;
        for (const r of inv.rows) {
            if (r.itemId !== itemId)
                continue;
            agg.set(inv.partnerId, (agg.get(inv.partnerId) || 0) + r.qty);
        }
    }
    if (!agg.size)
        return null;
    const [partnerId, qty] = [...agg.entries()].sort((a, b) => b[1] - a[1])[0];
    return { partnerId, qty, title: data.partners.find(p => p.id === partnerId)?.title || '؟' };
}
/** ضریب تبدیل واحد دوم به سوم (۲→۳) — محاسبه‌ای از دو ضریب پایه */
function unit2ToUnit3Coef(item) {
    if (!item.unit2Coef || !item.unit3Coef)
        return null;
    return Math.round((item.unit3Coef / item.unit2Coef) * 1000) / 1000;
}
/** سند فاکتور خرید: بدهکار خرید (خالص) + مالیات خرید / بستانکار پرداختنی (کل) */
function sanadRowsInvoiceBuy(inv, acc, ctx) {
    const t = invoiceTotals(inv);
    /* سرفصل درست هر ردیف از دسته کالای آن ردیف (بند ۵ پلن ۰۲) — بدون دسته، حساب خرید پیش‌فرض کدینگ */
    const netBy = new Map();
    for (const r of inv.rows) {
        const h = ctx?.accOf?.(r.itemId);
        const key = h?.purchAccId || acc.purchases;
        netBy.set(key, (netBy.get(key) || 0) + (r.qty * r.price - r.discount));
    }
    /* موج ۶ — برگشت از خرید: معکوس فاکتور خرید (قانون یکپارچگی ماده ۱) */
    if (inv.kind === 'buyReturn') {
        const rows = [
            { accountId: acc.ap, desc: `برگشت از خرید شماره ${inv.no}`, bed: t.total },
            ...[...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `برگشت خرید — فاکتور برگشت شماره ${inv.no}`, bes: sum })),
            ...(t.vat ? [{ accountId: acc.vatIn, desc: `مالیات برگشت از خرید ${inv.no}`, bes: t.vat }] : []),
        ];
        return rows;
    }
    const rows = [...netBy.entries()].map(([accountId, sum]) => ({ accountId, desc: `خرید فاکتور شماره ${inv.no}`, bed: sum }));
    if (t.vat)
        rows.push({ accountId: acc.vatIn, desc: `مالیات ارزش افزوده خرید فاکتور ${inv.no}`, bed: t.vat });
    rows.push({ accountId: acc.ap, desc: `فاکتور خرید شماره ${inv.no}`, bes: t.total });
    return rows;
}
/** سند دریافت/پرداخت خزانه‌داری */
function sanadRowsTreasury(t) {
    if (t.type === 'receive') {
        return [
            { accountId: t.treasuryAccId, desc: `دریافت شماره ${t.no}`, bed: t.amount },
            { accountId: t.counterAccId, desc: t.desc || `طرف حساب دریافت ${t.no}`, bes: t.amount },
        ];
    }
    return [
        { accountId: t.counterAccId, desc: t.desc || `طرف حساب پرداخت ${t.no}`, bed: t.amount },
        { accountId: t.treasuryAccId, desc: `پرداخت شماره ${t.no}`, bes: t.amount },
    ];
}
/** سند چک در چرخه مالی (بند ۱۹): issue ثبت، collect وصول/پرداخت، bounce برگشت،
 *  transfer خرج چک دریافتی به غیر، cancel ابطال/رد/عودت (معکوس ثبت — طلب/بدهی به حالت اول) */
/* موج ۱ — رفع T-R23-04 (DEC-02): حساب طرف سند چک به‌جای همیشه ۱۱۰۴/۲۱۰۱؛
   حساب واقعی طرف (سایر دریافتنی‌ها، شرکا...) از c.counterAccId خوانده می‌شود */
function sanadRowsCheck(c, kind, acc) {
    const party = c.counterAccId || (c.kind === 'incoming' ? acc.ar : acc.ap);
    if (c.kind === 'incoming') {
        if (kind === 'issue')
            return [
                { accountId: acc.checksIn, desc: `چک دریافتی شماره ${c.checkNo}`, bed: c.amount },
                { accountId: party, desc: `طرف حساب چک دریافتی`, bes: c.amount },
            ];
        if (kind === 'collect')
            return [
                { accountId: acc.bank, desc: `وصول چک شماره ${c.checkNo}`, bed: c.amount },
                { accountId: acc.checksIn, desc: `چک دریافتی وصول شد`, bes: c.amount },
            ];
        if (kind === 'transfer')
            return [
                { accountId: acc.ap, desc: `خرج چک دریافتی شماره ${c.checkNo} به غیر`, bed: c.amount },
                { accountId: acc.checksIn, desc: `چک دریافتی خرج شد`, bes: c.amount },
            ];
        return [
            { accountId: party, desc: `${kind === 'cancel' ? 'ابطال/عودت' : 'برگشت'} چک شماره ${c.checkNo}`, bed: c.amount },
            { accountId: acc.checksIn, desc: `چک دریافتی از جریان خارج شد`, bes: c.amount },
        ];
    }
    // outgoing
    if (kind === 'issue')
        return [
            { accountId: party, desc: `طرف حساب چک پرداختی`, bed: c.amount },
            { accountId: acc.checksOut, desc: `چک پرداختی شماره ${c.checkNo}`, bes: c.amount },
        ];
    if (kind === 'collect')
        return [
            { accountId: acc.checksOut, desc: `پرداخت چک شماره ${c.checkNo}`, bed: c.amount },
            { accountId: acc.bank, desc: `چک پرداختی از بانک خارج شد`, bes: c.amount },
        ];
    if (kind === 'transfer')
        return []; // انتقال برای چک پرداختی موضوع ندارد
    return [
        { accountId: acc.checksOut, desc: `${kind === 'cancel' ? 'ابطال' : 'برگشت'} چک پرداختی شماره ${c.checkNo}`, bed: c.amount },
        { accountId: party, desc: `${kind === 'cancel' ? 'ابطال' : 'برگشت'} چک پرداختی`, bes: c.amount },
    ];
}
/** سند تنخواه */
function sanadRowsPetty(p, acc) {
    if (p.type === 'allocate')
        return [
            { accountId: acc.petty, desc: `تخصیص تنخواه شماره ${p.no}`, bed: p.amount },
            { accountId: acc.cash, desc: `پرداخت تنخواه از صندوق`, bes: p.amount },
        ];
    if (p.type === 'spend')
        return [
            { accountId: p.accountId, desc: `هزینه تنخواه شماره ${p.no}`, bed: p.amount },
            { accountId: acc.petty, desc: `هزینه تنخواه`, bes: p.amount },
        ];
    return [
        { accountId: acc.cash, desc: `برگشت مابقی تنخواه`, bed: p.amount },
        { accountId: acc.petty, desc: `تسویه تنخواه شماره ${p.no}`, bes: p.amount },
    ];
}
function pettyLedger(docs, sanads) {
    const bySanadId = new Map(sanads.map(s => [s.id, s]));
    const ordered = [...docs].sort((a, b) => {
        const sa = a.sanadId ? bySanadId.get(a.sanadId) : undefined;
        const sb = b.sanadId ? bySanadId.get(b.sanadId) : undefined;
        return (0, jalali_1.cmpDate)(sa?.date || a.date, sb?.date || b.date)
            || (sa?.aatf || 0) - (sb?.aatf || 0)
            || a.no - b.no;
    });
    let run = 0;
    return ordered.map(doc => {
        const sanad = doc.sanadId ? bySanadId.get(doc.sanadId) : undefined;
        let lawful = true, reason;
        if (doc.type !== 'allocate' && doc.amount > run) {
            lawful = false;
            reason = doc.type === 'spend'
                ? 'خلاف روال: هزینه از تنخواه بیش از مانده در لحظه ثبت'
                : 'خلاف روال: برگشت/تسویه بیش از مانده تنخواه';
        }
        run += doc.type === 'allocate' ? doc.amount : -doc.amount;
        return { doc, sanad, run, lawful, reason };
    });
}
function trialBalanceMulti(sanads, accounts, level, fromDate, toDate, onlyFinal = false) {
    const byId = new Map(accounts.map(a => [a.id, a]));
    const agg = new Map();
    const bump = (id, k, amt) => {
        const cur = agg.get(id) || { openBed: 0, openBes: 0, preBed: 0, preBes: 0, bed: 0, bes: 0 };
        cur[k] += amt;
        agg.set(id, cur);
    };
    const rollup = (accountId) => {
        let a = byId.get(accountId);
        if (!a)
            return '';
        while (a && a.level > level) {
            const parent = byId.get(a.parentId || '');
            if (!parent)
                break;
            a = parent;
        }
        return a ? a.id : '';
    };
    for (const s of sanads) {
        if (onlyFinal && s.status !== 'final' && s.status !== 'locked')
            continue;
        for (const r of s.rows) {
            const id = rollup(r.accountId);
            if (!id)
                continue;
            const before = fromDate && (0, jalali_1.cmpDate)(s.date, fromDate) < 0;
            const inPeriod = (!fromDate || (0, jalali_1.cmpDate)(s.date, fromDate) >= 0) && (!toDate || (0, jalali_1.cmpDate)(s.date, toDate) <= 0);
            if (before) {
                bump(id, 'preBed', r.bed);
                bump(id, 'preBes', r.bes);
            }
            else if (inPeriod) {
                bump(id, 'bed', r.bed);
                bump(id, 'bes', r.bes);
            }
            /* اسناد بعد از toDate به هیچ ستونی نمی‌روند */
        }
    }
    const out = [];
    for (const [id, v] of agg) {
        const a = byId.get(id);
        /* مانده افتتاحیه = خالص گردش پیش از دوره */
        const openNet = v.preBed - v.preBes;
        const openBed = openNet > 0 ? openNet : 0, openBes = openNet < 0 ? -openNet : 0;
        const net = openNet + v.bed - v.bes;
        const balBed = net > 0 ? net : 0, balBes = net < 0 ? -net : 0;
        /* سود و زیان از طبیعت حساب‌های اعتباری/بدهکاری */
        const loss = a.group === 'expense' ? balBed : 0;
        const profit = a.group === 'income' ? balBes : 0;
        out.push({ accountId: id, code: a.code, title: a.title, openBed, openBes, preBed: v.preBed, preBes: v.preBes, bed: v.bed, bes: v.bes, balBed, balBes, loss, profit });
    }
    out.sort((x, y) => x.code.localeCompare(y.code));
    return out;
}
/** ستون‌های هر قالب تراز آزمایشی — برای DataList و PDF/Excel */
exports.TB_FORMATS = {
    '4col': { label: '۴ ستونه', cols: [
            { key: 'bed', label: 'گردش بدهکار' }, { key: 'bes', label: 'گردش بستانکار' },
            { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
        ] },
    '6open': { label: '۶ ستونه با سند افتتاحیه', cols: [
            { key: 'openBed', label: 'افتتاحیه بدهکار' }, { key: 'openBes', label: 'افتتاحیه بستانکار' },
            { key: 'bed', label: 'گردش بدهکار' }, { key: 'bes', label: 'گردش بستانکار' },
            { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
        ] },
    '6period': { label: '۶ ستونه دوره‌ای', cols: [
            { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
            { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
            { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
        ] },
    '8open': { label: '۸ ستونه با سند افتتاحیه', cols: [
            { key: 'openBed', label: 'افتتاحیه بدهکار' }, { key: 'openBes', label: 'افتتاحیه بستانکار' },
            { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
            { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
            { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
        ] },
    '8period': { label: '۸ ستونه دوره‌ای', cols: [
            { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
            { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
            { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
            { key: 'loss', label: 'زیان' }, { key: 'profit', label: 'سود' },
        ] },
    '10open': { label: '۱۰ ستونه با سند افتتاحیه', cols: [
            { key: 'openBed', label: 'افتتاحیه بدهکار' }, { key: 'openBes', label: 'افتتاحیه بستانکار' },
            { key: 'preBed', label: 'گردش تا ابتدای دوره بدهکار' }, { key: 'preBes', label: 'گردش تا ابتدای دوره بستانکار' },
            { key: 'bed', label: 'گردش دوره بدهکار' }, { key: 'bes', label: 'گردش دوره بستانکار' },
            { key: 'balBed', label: 'مانده بدهکار' }, { key: 'balBes', label: 'مانده بستانکار' },
            { key: 'loss', label: 'زیان' }, { key: 'profit', label: 'سود' },
        ] },
};
function trialBalance(sanads, accounts, level = 4, onlyFinal = false) {
    const byId = new Map(accounts.map(a => [a.id, a]));
    // roll-up: aggregate at chosen level
    const agg = new Map();
    for (const s of sanads) {
        if (onlyFinal && s.status !== 'final' && s.status !== 'locked')
            continue;
        for (const r of s.rows) {
            let a = byId.get(r.accountId);
            if (!a)
                continue;
            while (a && a.level > level) {
                const parent = byId.get(a.parentId || '');
                if (!parent)
                    break;
                a = parent;
            }
            if (!a)
                continue;
            const cur = agg.get(a.id) || { bed: 0, bes: 0 };
            cur.bed += r.bed;
            cur.bes += r.bes;
            agg.set(a.id, cur);
        }
    }
    const out = [];
    for (const [id, v] of agg) {
        const a = byId.get(id);
        const bal = v.bed - v.bes;
        out.push({
            accountId: id, code: a.code, title: a.title,
            bed: v.bed, bes: v.bes,
            balBed: bal > 0 ? bal : 0, balBes: bal < 0 ? -bal : 0,
        });
    }
    out.sort((x, y) => x.code.localeCompare(y.code));
    return out;
}
function accountBalance(sanads, accountId) {
    let bed = 0, bes = 0;
    for (const s of sanads)
        for (const r of s.rows) {
            if (r.accountId === accountId) {
                bed += r.bed;
                bes += r.bes;
            }
        }
    return bed - bes;
}
/* ---------------- utility ---------------- */
function uid() {
    return typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
/** پیدا کردن حساب پیش‌فرض بر اساس کد معین (ساختار کدینگ استاندارد)
 *  کد معین ۴ رقمی (مثل ۵۲۰۱) به اولین حساب تفصیلی ۶ رقمی زیرمجموعه (مثل ۵۲۰۱۰۱) نگاشت می‌شود */
function findAccByCode(accounts, code) {
    const exact = accounts.find(x => x.code === code && x.isLeaf);
    if (exact)
        return exact.id;
    const leaf = accounts.find(x => x.isLeaf && x.code.startsWith(code));
    return leaf ? leaf.id : '';
}
exports.DEFAULT_CODES = {
    cash: '1101', bank: '1102', petty: '1103',
    ar: '1104', checksIn: '1105', ap: '2101', checksOut: '2102',
    vatIn: '2103', vatOut: '2104',
    sales: '4101', purchases: '5101',
    inventory: '1201', salaryExp: '5201', insEmpExp: '5202', adminExp: '5203',
    salaryTaxPay: '2105', insPayable: '2106', cogs: '5102',
    wasteExp: '5204', carriageExp: '5205', ovhAbsorbed: '5103', // موج ۹ — بند ۲۲: ضایعات/حمل/سربار جذب‌شده
    transIn: '8105', transOut: '8104', convertDiff: '5206', // موج ۶ — انتقال انتظامی + اختلاف بهای تبدیل
    guarRecv: '8101', guarIssued: '8102', guarCounter: '8103', // انتظامی تضمینی (بند ۱۸)
    otherDedPay: '2107', // سایر کسورات پرداختنی (مساعده/وام کارکنان) — موج ۱: رفع T-R34-01
};
/** ساعت عادی ماهانه = ۲۲۰ ساعت (۳۰ روز × ۷:۲۰) — مبنا: قانون کار */
function calcPayrollLine(emp, inp, R = exports.RATES_1405, yearMonth) {
    const days = Math.max(0, Math.min(30, inp.days));
    const hourly = emp.baseSalary / 220;
    const base = Math.round(emp.baseSalary / 30 * days);
    const overtime = Math.round(hourly * 1.4 * inp.overtimeHours);
    const nightAdd = Math.round(hourly * 0.35 * inp.nightHours);
    const shiftRate = emp.shiftType === 'me' ? 0.10 : emp.shiftType === 'mn' ? 0.225 : emp.shiftType === 'three' ? 0.15 : 0;
    const shiftAdd = Math.round(emp.baseSalary * shiftRate * (days / 30));
    const seniors = Math.round(R.baseSeniors * days);
    /* مصوبه افزایش بن کارگری از ۱ دی ۱۴۰۵ (شورای عالی کار ۱۸ آذر ۱۴۰۵) — DEC-13 */
    const basketRate = basketOfMonth(yearMonth);
    const housing = days >= 20 ? R.housing : Math.round(R.housing * days / 30);
    const basket = days >= 20 ? basketRate : Math.round(basketRate * days / 30);
    const marriage = emp.married && days >= 20 ? R.marriage : 0;
    const child = R.child * Math.min(emp.kids, 2) * (days >= 20 ? 1 : days / 30);
    // عائله‌مندی (تاهل/اولاد) مشمول بیمه و مالیات نیست
    const insBaseRaw = base + overtime + nightAdd + shiftAdd + seniors + inp.fixedAllow + housing + basket + inp.bonus;
    const cap = R.minMonthWage * R.insurance.capMultiplier;
    const capped = insBaseRaw > cap; // پرچم اعمال سقف ماده ۳۶ (رفع T-R33-2)
    const insBase = Math.min(insBaseRaw, cap);
    const insWorker = Math.round(insBase * R.insurance.worker / 100);
    /* ماده ۹۲ ق.م.م (رفع بحرانی T-R28-2): حق مسکن و خواربار (بن) مشمول مالیات حقوق نیست؛
       مبنای مالیات = مزایای مشمول منهای مسکن/بن، سپس کسر بیمه سهم کارگر */
    const taxFree92 = housing + basket;
    const taxBase = Math.max(0, insBaseRaw - taxFree92 - insWorker);
    const tax = calcSalaryTax(taxBase);
    const gross = insBaseRaw + marriage + child;
    const net = gross - insWorker - tax - inp.otherDed;
    return { ...inp, title: emp.title, nationalId: emp.nationalId,
        base, overtime, nightAdd, shiftAdd, seniors, housing, basket, marriage, child,
        insBase, insWorker, taxBase, tax, gross, net, capped };
}
function payrollTotals(run) {
    let gross = 0, net = 0, insWorker = 0, tax = 0, otherDed = 0;
    for (const l of run.lines) {
        gross += l.gross;
        net += l.net;
        insWorker += l.insWorker;
        tax += l.tax;
        otherDed += l.otherDed;
    }
    const insEmp = Math.round(run.lines.reduce((s, l) => s + l.insBase, 0) * exports.RATES_1405.insurance.employer / 100)
        + Math.round(run.lines.reduce((s, l) => s + l.insBase, 0) * exports.RATES_1405.insurance.unemployment / 100);
    return { gross, net, insWorker, tax, otherDed, insEmp, insTotal: insWorker + insEmp };
}
/** سند لیست حقوق: بدهکار هزینه حقوق + بیمه کارفرما / بستانکار بیمه + مالیات حقوق + بانک + سایر کسورات
 *  رفع بحرانی T-R34-01/T-R23-01 (DEC-02/03): بستانکار «سایر کسورات پرداختنی» (مساعده/وام — حساب ۲۱۰۷)
 *  به مبلغ ΣotherDed اضافه شد؛ بدون آن سند به همان اندازه ناتراز بود. Assert تراز در addSanadAuto. */
function sanadRowsPayroll(run, codes) {
    const t = payrollTotals(run);
    const rows = [
        { accountId: codes.salary, desc: `هزینه حقوق و دستمزد ${run.yearMonth}`, bed: t.gross },
        { accountId: codes.insEmp, desc: `بیمه سهم کارفرما ${run.yearMonth}`, bed: t.insEmp },
        { accountId: codes.insPay, desc: `بیمه پرداختنی ${run.yearMonth}`, bes: t.insTotal },
        { accountId: codes.taxSal, desc: `مالیات حقوق پرداختنی ${run.yearMonth}`, bes: t.tax },
        { accountId: codes.bank, desc: `خالص پرداخت حقوق ${run.yearMonth}`, bes: t.net },
    ];
    if (t.otherDed > 0 && codes.otherDedPay) {
        rows.push({ accountId: codes.otherDedPay, desc: `سایر کسورات پرداختنی (مساعده/وام کارکنان) ${run.yearMonth}`, bes: t.otherDed });
    }
    return rows;
}
/** وضعیت اعتبار پیش‌فاکتور بر اساس تقویم شمسی */
function proformaExpired(p) {
    if (p.status !== 'pending')
        return false;
    const today = (0, jalali_1.todayStr)();
    return p.validUntil < today;
}
function invCountTotals(rows) {
    let shortage = 0, surplus = 0;
    for (const r of rows) {
        const diff = r.countedQty - r.sysQty;
        const val = Math.abs(diff) * r.unitPrice;
        if (diff < 0)
            shortage += val;
        else if (diff > 0)
            surplus += val;
    }
    return { shortage, surplus };
}
/** سند اصلاحیه انبارگردانی */
function sanadRowsInvCount(ic, codes) {
    const t = invCountTotals(ic.rows);
    const rows = [];
    if (t.surplus)
        rows.push({ accountId: codes.inventory, desc: `افزایش موجودی انبارگردانی ${ic.no}`, bed: t.surplus });
    if (t.surplus)
        rows.push({ accountId: codes.adminExp, desc: `اصلاح هزینه انبارگردانی ${ic.no}`, bes: t.surplus });
    if (t.shortage)
        rows.push({ accountId: codes.adminExp, desc: `کاهش موجودی انبارگردانی ${ic.no}`, bed: t.shortage });
    if (t.shortage)
        rows.push({ accountId: codes.inventory, desc: `کاهش موجودی انبارگردانی ${ic.no}`, bes: t.shortage });
    return rows;
}
const MOADIAN_KIND_LABEL = {
    first: 'نوع اول — مصرف‌کننده بی‌حد و حصر (شخص حقیقی)',
    second: 'نوع دوم — بنگاه به بنگاه (شخص حقوقی)',
    third: 'نوع سوم — بنگاه به مصرف‌کننده',
};
exports.MOADIAN_LABELS = {
    kind: MOADIAN_KIND_LABEL,
    subject: { main: 'اصلی', edit: 'اصلاحی', cancel: 'ابطالی', return: 'برگشت از فروش' },
    status: { draft: 'پیش‌نویس', sent: 'ارسال‌شده', pending: 'در انتظار واکنش خریدار', accepted: 'تأیید خریدار', rejected: 'رد خریدار', canceled: 'ابطال‌شده' },
};
/** شماره مالیاتی پیش‌نویس — الگوی ۷.۹ ماده ۹۶: شناسه یکتا + سال + سریال
 *  در اتصال واقعی به سامانه مودیان، شماره نهایی از سرور اخذ می‌شود. */
function draftTaxNo(nationalId, jy, serial) {
    const nid = (nationalId || '0000000000').padStart(11, '0');
    const year = String(jy);
    const ser = String(serial).padStart(4, '0');
    return `${nid}${year}${ser}00`;
}
/** خروجی JSON صورتحساب الکترونیکی (زیرمجموعه اسکیمای سامانه مودیان)
 *  موج ۱ — رفع بحرانی T-R46-1 (DEC-11):
 *  - tins (شناسه ملی فروشنده) از مشخصات شرکت پر می‌شود نه خریدار — پیش‌تر هر دو فیلد
 *    از partner.nationalId پر می‌شد و فایل برای سامانه واقعی معتبر نبود
 *  - ins مطابق موضوع سند: اصلی=۱، اصلاحی=۲، ابطالی=۳، برگشت از فروش=۴ (پیش‌تر برگشت=۳ ابطالی می‌شد)
 *  - کلیدها با ساختار مستند الگو هم‌نام شده‌اند (bid/bidtype)؛ خروجی دارای برچسب شبیه‌ساز */
function moadianJson(doc, inv, partner, totals, seller, items) {
    const insOf = { main: 1, edit: 2, cancel: 3, return: 4 };
    return {
        serial: doc.taxNo || '',
        ind: inv.date, // تاریخ صدور شمسی
        ins: insOf[doc.subject], // نوع سند: اصلی/اصلاحی/ابطالی/برگشت از فروش
        tins: seller.nationalId || '', // شناسه ملی فروشنده = شرکت
        bid: partner?.nationalId || '', // شناسه ملی خریدار
        bidtype: doc.kind === 'second' ? 2 : 1,
        inno: String(inv.no),
        tprdis: totals.gross, // مبلغ کل قبل از تخفیف
        tdis: totals.discount, // جمع تخفیف
        tadis: totals.net, // مبلغ کل پس از تخفیف
        tvam: totals.vat, // جمع مالیات و عوارض
        tbill: totals.total, // مبلغ کل صورتحساب
        sbc: '',
        simulated: true, // خروجی در حالت شبیه‌ساز است (اتصال واقعی DEC-31 نیازمند توکن)
        items: inv.rows.map(r => {
            const c = rowCalc(r);
            return {
                sstid: items?.find(i => i.id === r.itemId)?.itemTaxId || '', // شناسه مالیاتی کالا
                am: r.qty,
                mu: r.vatable ? 'مشمول' : 'معاف',
                fee: r.price,
                prdis: c.gross,
                dis: r.discount,
                adis: c.net,
                vra: r.vatRate,
                vam: c.vat,
                tot: c.total,
            };
        }),
    };
}
/** مهلت اظهارنامه ارزش افزوده: تا ۱۵ روز پس از پایان فصل */
function vatDeadline(jy, jm) {
    // فصلها: فروردین-خرداد، تیر-شهریور، مهر-آذر، دی-اسفند
    const q = Math.ceil(jm / 3); // فصل جاری
    const endMonth = q * 3;
    const next = { jy, jm: endMonth + 1 };
    if (next.jm > 12) {
        next.jm = 1;
        next.jy += 1;
    }
    const days = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29]; // طول ماه‌های شمسی
    const dl = (0, jalali_1.fmtJ)(next.jy, next.jm, 15);
    return { label: `مهلت اظهارنامه ارزش افزوده فصل ${(0, format_1.faNum)(q)} (${jalali_1.MONTHS[endMonth - 1]})`, date: dl };
}
/** لیست یادآوری خودکار از داده‌های فعلی */
function autoReminders(data, t) {
    const out = [];
    const today = (0, jalali_1.fmtJ)(t.jy, t.jm, t.jd);
    const addDays = (d, n) => {
        const p = (0, jalali_1.parseJ)(d);
        if (!p)
            return d;
        const g = (0, jalali_1.jToG)(p.jy, p.jm, p.jd);
        g.setDate(g.getDate() + n);
        return (0, jalali_1.fmtJDate)((0, jalali_1.gToJ)(g));
    };
    for (const c of data.checks) {
        if (c.status !== 'flow')
            continue;
        const late = c.dueDate < today;
        const soon = c.dueDate >= today && c.dueDate <= addDays(today, 10);
        if (late || soon)
            out.push({
                id: 'chk-' + c.id, date: c.dueDate,
                title: `${late ? 'سررسید گذشته — چک' : 'سررسید نزدیک — چک'} شماره ${c.checkNo} (${c.kind === 'incoming' ? 'دریافتی' : 'پرداختی'})`,
                note: `مبلغ: ${(0, format_1.faNum)(c.amount)} ریال — بانک ${c.bank}`,
                source: 'auto', done: false, refModule: 'checks',
            });
    }
    for (const p of data.proformas) {
        if (p.status !== 'pending')
            continue;
        const expired = p.validUntil < today;
        const soon = p.validUntil >= today && p.validUntil <= addDays(today, 7);
        if (expired || soon)
            out.push({
                id: 'prof-' + p.id, date: p.validUntil,
                title: `${expired ? 'اعتبار گذشته — پیش‌فاکتور' : 'انقضای نزدیک — پیش‌فاکتور'} شماره ${p.no}`,
                note: 'در صورت تمایل مشتری، آن را به فاکتور فروش تبدیل کنید',
                source: 'auto', done: false, refModule: 'invoice',
            });
    }
    const { label, date } = vatDeadline(t.jy, t.jm);
    out.push({ id: 'vat-' + t.jy + '-' + t.jm, title: label, date, note: 'ارسال اظهارنامه و پرداخت مالیات ارزش افزوده از طریق سامانه efarakesh', source: 'auto', done: false, refModule: 'reports' });
    out.push({ id: 'sal-' + t.jy + '-' + t.jm, title: 'مهلت پرداخت مالیات حقوق ماه قبل', date: (0, jalali_1.fmtJ)(t.jy, t.jm, (0, jalali_1.monthLength)(t.jy, t.jm)), note: 'مالیات حقوق تا پایان ماه بعد (ماده ۸۶ ق.م.م)', source: 'auto', done: false, refModule: 'payroll' });
    out.push({ id: 'ins-' + t.jy + '-' + t.jm, title: 'مهلت ارسال لیست بیمه و پرداخت حق بیمه ماه قبل', date: (0, jalali_1.fmtJ)(t.jy, t.jm, (0, jalali_1.monthLength)(t.jy, t.jm)), note: 'سامانه Tamin.ir — تا پایان ماه بعد', source: 'auto', done: false, refModule: 'payroll' });
    if (t.jm === 4)
        out.push({ id: 'dz-' + t.jy, title: 'مهلت ارسال اظهارنامه مالیاتی عملکرد سال ' + (0, format_1.faNum)(t.jy - 1), date: (0, jalali_1.fmtJ)(t.jy, 4, 31), note: 'طبق ماده ۱۱۰ ق.م.م — سه ماه پس از پایان سال مالی', source: 'auto', done: false, refModule: 'reports' });
    return out.sort((a, b) => a.date.localeCompare(b.date));
}
exports.VERIFIER_FORMS = {
    sanad: 'سند حسابداری',
    invoiceSell: 'فاکتور فروش',
    invoiceBuy: 'فاکتور خرید',
    proformaSell: 'پیش‌فاکتور فروش',
    proformaBuy: 'پیش‌فاکتور خرید',
    treasury: 'دریافت/پرداخت',
    payroll: 'لیست حقوق',
    invCount: 'انبارگردانی',
    report: 'گزارش‌ها',
};
/** تأییدکنندگان یک فرم به ترتیب ثبت */
function verifiersOf(verifiers, form) {
    return verifiers.filter(v => v.form === form);
}
/** موتور hasPerm — مطابق مدل مرجع پرمیشن (docs/15 §9):
 *  codename = action.model  یا  actionOwn.model  یا  action.* (همه‌چیز) یا *.*
 *  قوانین مدل مرجع:
 *  ۱) codename بدون Own → همیشه پاس
 *  ۲) actionOwn هم در چک hasPerm(action, model) بدون رکورد پاس می‌شود؛
 *     محدودیت فقط وقتی رکورد پاس داده شود اعمال می‌گردد (محدود به createdBy خود کاربر) */
function hasPerm(perms, action, model, userId, item) {
    for (const cn of perms || []) {
        const dot = cn.indexOf('.');
        if (dot < 0)
            continue;
        const a = cn.slice(0, dot), m = cn.slice(dot + 1);
        if (m !== model && m !== '*')
            continue;
        if (a === '*')
            return true; // مثلا *.* — همه اقدامات روی همه مدل‌ها
        if (a === action)
            return true; // پرمیشن کامل
        if (a === action + 'Own') { // نسخه Own — طبق نکته ۲ مدل مرجع
            if (!item)
                return true;
            if (!userId || item.createdBy === userId)
                return true;
        }
    }
    return false;
}
/** نقش پیش‌فرض مدیریتی — همه‌چیز */
exports.ADMIN_PERMS = ['*.*'];
/* ---------------- حسابداری معکوس (COGS) فاکتور فروش ---------------- */
/** سند بهای تمام‌شده فروش‌رفته — سیستم انبار دائمی (perpetual inventory):
 *  بدهکار «بهای تمام شده کالای فروش رفته و خدمات ارائه شده» / بستانکار «موجودی کالا»
 *  مبنا: بهای خرید کالا (میانگین در نسخه‌های بعد) */
function sanadRowsCogs(inv, items, codes, costOf) {
    const itemById = new Map(items.map(i => [i.id, i]));
    let cost = 0;
    for (const r of inv.rows) {
        const c = costOf ? costOf(r.itemId) : (itemById.get(r.itemId)?.buyPrice || 0);
        cost += c * r.qty;
    }
    if (!cost)
        return [];
    return [
        { accountId: codes.cogs, desc: `بهای تمام‌شده کالای فروش‌رفته فاکتور ${inv.no}`, bed: cost },
        { accountId: codes.inventory, desc: `کاهش موجودی کالا فاکتور ${inv.no}`, bes: cost },
    ];
}
/** شماره مالیاتی خروجی رسمی — ماده ۹۶ الگوی ۷.۹ (پیش‌نویس تا اتصال واقعی) */
function invoiceTaxNo(company, inv) {
    const jy = (0, jalali_1.parseJ)(inv.date)?.jy ?? (0, jalali_1.todayJ)().jy;
    return draftTaxNo(company.nationalId, jy, inv.no);
}
/** موجودی دفتری هر کالا در همه انبارها: خرید (+) فروش (−) رسید (+) مصرف (−) */
function bookStock(data, itemId) {
    let q = 0;
    for (const inv of data.invoices) {
        /* قانون یکپارچگی ماده ۴: فاکتور مبدأ شمرده می‌شود؛ فاکتور ساخته‌شده از رسید، نمایشی است (حواله شمرده می‌شود) */
        if (inv.fromMoveId)
            continue;
        if (inv.kind === 'buy')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q += r.qty;
        if (inv.kind === 'sell')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q -= r.qty;
        if (inv.kind === 'buyReturn')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q -= r.qty; // برگشت به فروشنده
        if (inv.kind === 'sellReturn')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q += r.qty; // برگشت از مشتری
    }
    for (const m of data.wareMoves) {
        /* حواله ساخته‌شده از فاکتور، نمایشی است (فاکتور مبدأ شمرده می‌شود) */
        if (m.fromInvoiceId && (m.kind === 'in' || m.kind === 'out'))
            continue;
        if (m.itemId === itemId) {
            if (m.kind === 'in')
                q += m.qty;
            if (m.kind === 'out' || m.kind === 'consume' || m.kind === 'waste' || m.kind === 'carriage')
                q -= m.qty;
            if (m.kind === 'transfer') {
                q += 0;
            } // انتقال، موجودی کل را عوض نمی‌کند
            if (m.kind === 'convert')
                q -= m.qty; // تبدیل: خروج کالای مبدأ
        }
        /* تبدیل کالا: ورود کالای مقصد با ضریب */
        if (m.kind === 'convert' && m.toItemId === itemId)
            q += (m.toQty || 0);
    }
    return q;
}
/** موجودی کالا در یک انبار مشخص: فاکتورها به انبار اول (مرکزی) می‌روند + جابجایی‌ها */
function warehouseStock(data, whId, itemId) {
    const mainWh = data.warehouses[0];
    let q = 0;
    /* موج ۱ — رفع T-R38-5: تعلق فاکتور به «انبار تعلق» (انبار گروه کالا هنگام ثبت در destWarehouseId)
       و در نبود آن انبار مرکزی — پیش‌تر فاکتورها همیشه به مرکزی تعلق داشتند و انبار گروه صفر می‌ماند */
    const isMain = whId === mainWh?.id;
    for (const inv of data.invoices) {
        if (inv.fromMoveId)
            continue; // قانون یکپارچگی ماده ۴
        const home = inv.destWarehouseId || mainWh?.id;
        if (whId !== home)
            continue;
        if (inv.kind === 'buy')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q += r.qty;
        if (inv.kind === 'sell')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q -= r.qty;
        if (inv.kind === 'buyReturn')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q -= r.qty;
        if (inv.kind === 'sellReturn')
            for (const r of inv.rows)
                if (r.itemId === itemId)
                    q += r.qty;
    }
    for (const m of data.wareMoves) {
        if (m.fromInvoiceId && (m.kind === 'in' || m.kind === 'out'))
            continue;
        if (m.itemId === itemId) {
            if (m.kind === 'in' && m.warehouseId === whId)
                q += m.qty;
            if ((m.kind === 'out' || m.kind === 'consume' || m.kind === 'waste' || m.kind === 'carriage') && m.warehouseId === whId)
                q -= m.qty;
            /* موج ۱ — رفع بحرانی T-R38-1 (DEC-05): شرط سوم Legacy «خروج از مرکزی» حذف شد —
               با شرط اول هم‌پوشانی داشت و وقتی مبدأِ انتقال خودِ مرکزی بود، موجودی مرکزی
               دو برابر مقدار انتقال کم می‌شد (اثبات اجرایی ممیزی: رسید ۱۰ + انتقال ۳ → مرکزی ۴ به‌جای ۷) */
            if (m.kind === 'transfer') {
                if (m.warehouseId === whId)
                    q -= m.qty;
                if (m.toWarehouseId === whId)
                    q += m.qty;
            }
            if (m.kind === 'convert' && m.warehouseId === whId)
                q -= m.qty;
        }
        if (m.kind === 'convert' && m.toItemId === itemId && m.warehouseId === whId)
            q += (m.toQty || 0);
    }
    return q;
}
/** میانگین موزون بهای تمام‌شده — مبنا: خریدها و رسیدهای انبار (Σqty×price ÷ Σqty) */
function weightedAvgCost(data, itemId, fallback = 0) {
    let qty = 0, val = 0;
    for (const inv of data.invoices) {
        if (inv.kind !== 'buy')
            continue;
        /* موج ۱ — رفع T-R38-2 (DEC-07): فاکتور نمایشیِ رسید مبدأ رد می‌شود — قاعده مبدأ ماده ۴؛
           بدون این فیلتر، وزن خریدِ زوج «رسید مبدأ + فاکتور نمایشی» دوبار شمرده می‌شد
           (اثبات اجرایی ممیزی: ۱۳۳ به‌جای ۱۵۰) */
        if (inv.fromMoveId)
            continue;
        for (const r of inv.rows) {
            if (r.itemId !== itemId)
                continue;
            qty += r.qty;
            val += r.qty * r.price;
        }
    }
    for (const m of data.wareMoves) {
        if (m.itemId !== itemId || m.kind !== 'in')
            continue;
        if (m.fromInvoiceId)
            continue; // رسید نمایشی فاکتور — بهای خرید از فاکتور مبدأ شمرده می‌شود
        qty += m.qty;
        val += m.qty * m.unitPrice;
    }
    return qty > 0 ? Math.round(val / qty) : fallback;
}
/** سند خودکار حواله انبار */
function sanadRowsWareMove(m, acc, counterAccId) {
    /* موج ۶ — انتقال بین انبارها: سند انتظامی ۸۱۰۴/۸۱۰۵ (بدون اثر بر سود و زیان — قانون یکپارچگی ماده ۱) */
    if (m.kind === 'transfer') {
        return [
            { accountId: acc.transIn, desc: `انتقال به انبار مقصد — حواله ${m.no}`, bed: m.qty * m.unitPrice },
            { accountId: acc.transOut, desc: `انتقال از انبار مبدأ — حواله ${m.no}`, bes: m.qty * m.unitPrice },
        ];
    }
    /* موج ۶ — تبدیل کالا به کالا: بدهکار موجودی مقصد / بستانکار موجودی مبدأ + اختلاف به ۵۲۰۶ */
    if (m.kind === 'convert') {
        const outVal = m.qty * m.unitPrice;
        const inVal = (m.toQty || 0) * (m.toUnitPrice || 0);
        const diff = inVal - outVal; // مثبت = بهای ورود بیشتر → بستانکار اختلاف؛ منفی = هزینه اختلاف
        const rows = [
            { accountId: acc.inventory, desc: `ورود کالای تبدیل‌شده — حواله تبدیل ${m.no}`, bed: inVal },
            { accountId: acc.inventory, desc: `خروج کالای مبدأ — حواله تبدیل ${m.no}`, bes: outVal },
        ];
        /* باگ کشف‌شده در تست واقعی موج ۶: جهت اختلاف معکوس بود و سند متوازن نمی‌شد */
        if (diff > 0)
            rows.push({ accountId: acc.convertDiff, desc: `اختلاف بهای تبدیل کالا — حواله ${m.no}`, bes: diff });
        if (diff < 0)
            rows.push({ accountId: acc.convertDiff, desc: `اختلاف بهای تبدیل کالا — حواله ${m.no}`, bed: -diff });
        return rows;
    }
    if (m.kind === 'in') {
        return [
            { accountId: acc.inventory, desc: `رسید انبار شماره ${m.no}`, bed: m.qty * m.unitPrice },
            { accountId: counterAccId, desc: m.desc || `طرف حساب رسید انبار ${m.no}`, bes: m.qty * m.unitPrice },
        ];
    }
    /* موج ۷ پلن ۰۲ — حواله خروج مستقل (بدون فاکتور فروش متناظر):
       خروج غیرفروشی با حساب طرف‌حساب (مثل مصرف)؛ حواله‌ای که از فاکتور فروش ساخته شده
       یا فاکتور فروش متناظر دارد، سند فاکتور را دارد و وارد این شاخه نمی‌شود (ماده ۴) */
    if (m.kind === 'out') {
        return [
            { accountId: counterAccId || acc.adminExp, desc: `حواله خروج شماره ${m.no}`, bed: m.qty * m.unitPrice },
            { accountId: acc.inventory, desc: `کاهش موجودی حواله خروج ${m.no}`, bes: m.qty * m.unitPrice },
        ];
    }
    if (m.kind === 'consume') {
        return [
            { accountId: counterAccId || acc.adminExp, desc: `حواله مصرفی شماره ${m.no}`, bed: m.qty * m.unitPrice },
            { accountId: acc.inventory, desc: `کاهش موجودی حواله مصرفی ${m.no}`, bes: m.qty * m.unitPrice },
        ];
    }
    /* موج ۹ — بند ۲۲ (نظر کارشناسان): حواله ضایعات غیرعادی → حساب جدا ۵۲۰۴؛ حواله حمل → ۵۲۰۵ */
    if (m.kind === 'waste') {
        return [
            { accountId: acc.wasteExp, desc: `حواله ضایعات شماره ${m.no}`, bed: m.qty * m.unitPrice },
            { accountId: acc.inventory, desc: `کاهش موجودی حواله ضایعات ${m.no}`, bes: m.qty * m.unitPrice },
        ];
    }
    if (m.kind === 'carriage') {
        return [
            { accountId: acc.carriageExp, desc: `حواله حمل و نقل شماره ${m.no}`, bed: m.qty * m.unitPrice },
            { accountId: acc.inventory, desc: `کاهش موجودی حواله حمل ${m.no}`, bes: m.qty * m.unitPrice },
        ];
    }
    return []; // انتقال بین انبارها سند حسابداری ندارد (فقط جابجایی انباری — مطابق رویه مرجع)
}
const WM_AUDIT_LABEL = {
    in: 'رسید انبار', out: 'حواله خروج', consume: 'حواله مصرفی',
    transfer: 'انتقال انبار', waste: 'حواله ضایعات', carriage: 'حواله حمل', convert: 'تبدیل کالا',
};
function integrationAudit(data) {
    const issues = [];
    const sanadIds = new Set(data.sanads.map(s => s.id));
    const invById = new Map(data.invoices.map(i => [i.id, i]));
    const moveById = new Map(data.wareMoves.map(m => [m.id, m]));
    const prodById = new Map(data.productions.map(p => [p.id, p]));
    const invLabel = (inv) => `فاکتور ${inv.no} (${inv.kind === 'sell' ? 'فروش' : inv.kind === 'buy' ? 'خرید' : inv.kind === 'sellReturn' ? 'برگشت از فروش' : 'برگشت از خرید'})`;
    const moveLabel = (m) => `${WM_AUDIT_LABEL[m.kind]} شماره ${m.no}`;
    /* ---- فاکتورها: سند مالی + حواله‌های متناظر ماده ۱ ---- */
    for (const inv of data.invoices) {
        if (!inv.sanadId || !sanadIds.has(inv.sanadId)) {
            issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'سند مالی فاکتور یافت نشد یا ارجاع شکسته است (ماده ۸)' });
        }
        if (inv.fromMoveId) {
            /* فاکتورِ ساخته‌شده از حواله مبدأ — نمایشی؛ حواله متناظر جداگانه ندارد */
            const m = moveById.get(inv.fromMoveId);
            if (!m)
                issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'حواله/رسید مبدأ یافت نشد (ارجاع شکسته — ماده ۸)' });
            else if (m.linkedInvoiceId !== inv.id)
                issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'ارجاع دوسویه با مبدأ ناهمسان است' });
            continue;
        }
        const linked = (inv.wareMoveIds || []).map(id => moveById.get(id)).filter(Boolean);
        if (!linked.length) {
            issues.push({ severity: 'block', scope: 'فاکتور', docLabel: invLabel(inv), message: 'حواله/رسید متناظر انبار ساخته نشده است (ماده ۱)' });
        }
        for (const m of linked) {
            if (m.fromInvoiceId !== inv.id)
                issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'ارجاع حواله به فاکتور مبدأ ناهمسان است' });
            if (m.sanadId !== inv.sanadId)
                issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'حواله به سند فاکتور مبدأ ارجاع نمی‌گیرد — خطر دوبار صدور سند (ماده ۴)' });
        }
    }
    /* ---- حواله‌ها: مبدأ سالم + سند درست ---- */
    for (const m of data.wareMoves) {
        if (m.sanadId && !sanadIds.has(m.sanadId)) {
            issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'سند ارجاع‌شده حواله یافت نشد (ارجاع شکسته — ماده ۸)' });
        }
        if (m.fromInvoiceId && m.linkedInvoiceId) {
            issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'هم‌زمان «ناشی از فاکتور» و «دارای فاکتور متناظر» است — دوبارشماری (ماده ۸)' });
        }
        if (m.fromInvoiceId && !invById.get(m.fromInvoiceId)) {
            issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'فاکتور مبدأ یافت نشد (ارجاع شکسته — ماده ۸)' });
        }
        if (m.linkedInvoiceId) {
            const inv = invById.get(m.linkedInvoiceId);
            if (!inv)
                issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'فاکتور متناظر یافت نشد (ارجاع شکسته — ماده ۸)' });
            else if (inv.fromMoveId !== m.id)
                issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'فاکتور متناظر به این حواله ارجاع نمی‌گیرد (ارجاع دوسویه ناقص)' });
        }
        else if (m.productionId) {
            const p = prodById.get(m.productionId);
            if (!p)
                issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'دستور تولید مبدأ یافت نشد (ارجاع شکسته — ماده ۸)' });
            else if (!p.sanadId || !sanadIds.has(p.sanadId))
                issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'سند مالی دستور تولید یافت نشد (ماده ۱)' });
        }
        else {
            /* حواله مستقل: باید سند مالی خودش را داشته باشد (ماده ۱) — انتقال هم سند انتظامی ۸۱۰۴/۸۱۰۵ دارد */
            if (!m.sanadId || !sanadIds.has(m.sanadId)) {
                issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: m.kind === 'transfer' ? 'انتقال بین انبارها بدون سند انتظامی ۸۱۰۴/۸۱۰۵ (ماده ۱)' : 'حواله مستقل بدون سند مالی خود (ماده ۱)' });
            }
        }
    }
    /* ---- تولید: سند + حواله مواد + رسید محصول با ارجاع دوسویه ---- */
    for (const p of data.productions) {
        if (!p.sanadId || !sanadIds.has(p.sanadId)) {
            issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'سند مالی دستور تولید یافت نشد (ماده ۱)' });
        }
        const mats = (p.materialMoveIds || []).map(id => moveById.get(id)).filter(Boolean);
        if (!mats.length) {
            issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'حواله مصرف مواد ساخته نشده است (ماده ۱)' });
        }
        for (const m of mats) {
            if (m.productionId !== p.id)
                issues.push({ severity: 'block', scope: 'انبار', docLabel: moveLabel(m), message: 'حواله ماده به دستور تولید ارجاع ندارد' });
        }
        if (!p.productMoveId || !moveById.get(p.productMoveId)) {
            issues.push({ severity: 'block', scope: 'تولید', docLabel: `تولید ${p.no}`, message: 'رسید محصول در انبار مقصد ساخته نشده است (ماده ۱)' });
        }
    }
    /* ---- اسناد خودکار با sourceRef: مبدأ باید زنده باشد (ماده ۴ — حذف مبدأ = حذف سند) ---- */
    const prodIds = new Set(data.productions.map(p => p.id));
    for (const s of data.sanads) {
        if (!s.auto || !s.sourceRef)
            continue;
        if (s.sourceRef.module === 'production' && !prodIds.has(s.sourceRef.docId)) {
            issues.push({ severity: 'block', scope: 'سند', docLabel: `سند ${s.no}`, message: 'سند خودکار تولید، مبدأ زنده ندارد (ماده ۴)' });
        }
    }
    return issues;
}
exports.CONSOL_KIND_LABEL = {
    buy: 'خرید', sell: 'فروش', sellReturn: 'برگشت از فروش', buyReturn: 'برگشت از خرید',
    warehouse: 'انبار (رسید/حواله مستقل)', treasury: 'خزانه‌داری', checks: 'چک‌ها', petty: 'تنخواه', production: 'تولید',
};
/** امضای گروه تجمیعی برای تشخیص تغییر مبدأها پس از تائید روز */
function consolOriginSig(origins) {
    return origins.map(o => `${o.docId}:${o.amount}`).sort().join('|');
}
function dailyConsolidation(data, date) {
    const sanadById = new Map(data.sanads.map(s => [s.id, s]));
    const accById = new Map(data.accounts.map(a => [a.id, a]));
    const invKindLabel = { sell: 'فاکتور فروش', buy: 'فاکتور خرید', sellReturn: 'برگشت از فروش', buyReturn: 'برگشت از خرید' };
    const wmLabel = { in: 'رسید انبار', out: 'حواله خروج', consume: 'حواله مصرفی', transfer: 'انتقال انبار', waste: 'حواله ضایعات', carriage: 'حواله حمل', convert: 'تبدیل کالا' };
    /* جمع‌بندی سطرهای سندهای یک گروه به تفکیک حساب با نگه‌داشتن مبدأها */
    const build = (kind, origins) => {
        const byAcc = new Map();
        for (const o of origins) {
            const s = o.sanadId ? sanadById.get(o.sanadId) : undefined;
            if (!s)
                continue;
            for (const r of s.rows) {
                const acc = accById.get(r.accountId);
                const row = byAcc.get(r.accountId) || {
                    accountId: r.accountId, code: acc?.code || '—', title: acc?.title || '—',
                    bed: 0, bes: 0, origins: [],
                };
                row.bed += r.bed;
                row.bes += r.bes;
                if (!row.origins.some(x => x.docId === o.docId))
                    row.origins.push(o);
                byAcc.set(r.accountId, row);
            }
        }
        const rows = [...byAcc.values()].sort((a, b) => a.code.localeCompare(b.code, 'en'));
        const bedTotal = rows.reduce((t, r) => t + r.bed, 0);
        const besTotal = rows.reduce((t, r) => t + r.bes, 0);
        return { kind, label: exports.CONSOL_KIND_LABEL[kind], origins, rows, bedTotal, besTotal, balanced: bedTotal === besTotal };
    };
    /* مبدأهای هر نوع: رکوردهایی که سند مالی خودکارشان در این تاریخ است (ثبت لحظه‌ای — ماده ۵) */
    const invOrigins = (kinds) => data.invoices.filter(i => kinds.includes(i.kind) && i.sanadId && sanadById.get(i.sanadId)?.date === date)
        .map(i => ({ module: 'invoice', docId: i.id, no: i.no, label: `${invKindLabel[i.kind]} شماره ${i.no}`, sanadId: i.sanadId, amount: sanadById.get(i.sanadId).rows.reduce((t, r) => t + r.bed, 0) }));
    const groups = [];
    const gBuy = build('buy', invOrigins(['buy']));
    if (gBuy.origins.length)
        groups.push(gBuy);
    const gSell = build('sell', invOrigins(['sell']));
    if (gSell.origins.length)
        groups.push(gSell);
    const gSR = build('sellReturn', invOrigins(['sellReturn']));
    if (gSR.origins.length)
        groups.push(gSR);
    const gBR = build('buyReturn', invOrigins(['buyReturn']));
    if (gBR.origins.length)
        groups.push(gBR);
    /* انبار: فقط حواله‌های مستقل (حواله نمایشی فاکتور و حواله‌های تولید سند مشترک دارند و در گروه خودشان تجمیع می‌شوند — ضد دوبارشماری ماده ۴) */
    const wmOrigins = data.wareMoves
        .filter(m => !m.fromInvoiceId && !m.linkedInvoiceId && !m.productionId && m.sanadId && sanadById.get(m.sanadId)?.date === date)
        .map(m => ({ module: 'warehouses', docId: m.id, no: m.no, label: `${wmLabel[m.kind]} شماره ${m.no}`, sanadId: m.sanadId, amount: sanadById.get(m.sanadId).rows.reduce((t, r) => t + r.bed, 0) }));
    const gWh = build('warehouse', wmOrigins);
    if (gWh.origins.length)
        groups.push(gWh);
    const trOrigins = data.treasuries
        .filter(t => t.sanadId && sanadById.get(t.sanadId)?.date === date)
        .map(t => ({ module: 'treasury', docId: t.id, no: t.no, label: `${t.type === 'receive' ? 'دریافت' : 'پرداخت'} شماره ${t.no}`, sanadId: t.sanadId, amount: t.amount }));
    const gTr = build('treasury', trOrigins);
    if (gTr.origins.length)
        groups.push(gTr);
    const chOrigins = data.checks
        .filter(c => c.sanadId && sanadById.get(c.sanadId)?.date === date)
        .map(c => ({ module: 'checks', docId: c.id, no: c.no, label: `چک ${c.kind === 'incoming' ? 'دریافتی' : 'پرداختی'} شماره ${c.checkNo}`, sanadId: c.sanadId, amount: c.amount }));
    const gCh = build('checks', chOrigins);
    if (gCh.origins.length)
        groups.push(gCh);
    const ptOrigins = data.petty
        .filter(p => p.sanadId && sanadById.get(p.sanadId)?.date === date)
        .map(p => ({ module: 'petty', docId: p.id, no: p.no, label: `تنخواه شماره ${p.no}`, sanadId: p.sanadId, amount: p.amount }));
    const gPt = build('petty', ptOrigins);
    if (gPt.origins.length)
        groups.push(gPt);
    const prOrigins = data.productions
        .filter(p => p.sanadId && sanadById.get(p.sanadId)?.date === date)
        .map(p => ({ module: 'production', docId: p.id, no: p.no, label: `دستور تولید شماره ${p.no}`, sanadId: p.sanadId, amount: sanadById.get(p.sanadId).rows.reduce((t, r) => t + r.bed, 0) }));
    const gPr = build('production', prOrigins);
    if (gPr.origins.length)
        groups.push(gPr);
    return groups;
}
/* ---------------- تولید و ریسیپی (موج ۹ — بند ۲۲ بخش دوم) ----------------
   سند دستور تولید: بدهکار موجودی محصول (بهای محاسبه‌شده) / بستانکار موجودی هر ماده
   (به بهای میانگین × (۱+ضایعات)) + بستانکار سربار تولید جذب‌شده (۵۱۰۳).
   مأخذ: EXPERT-PANEL-22.md — سند خودکار پیش‌نویس (موجودی 1201 ← مواد/سربار) */
function sanadRowsProduction(p, acc, materialRows) {
    const total = p.qty * p.unitCost;
    const materialTotal = materialRows.reduce((s, m) => s + m.qty * m.unitCost, 0);
    const overhead = Math.round(materialTotal * p.overheadPct / 100);
    const rows = [
        { accountId: acc.inventory, desc: `رسید محصول دستور تولید شماره ${p.no} (${p.qty} واحد)`, bed: total },
    ];
    for (const m of materialRows) {
        rows.push({ accountId: acc.inventory, desc: m.desc, bes: Math.round(m.qty * m.unitCost) });
    }
    if (overhead > 0)
        rows.push({ accountId: acc.ovhAbsorbed, desc: `سربار تولید دستور شماره ${p.no} (${p.overheadPct}٪ از بهای مواد)`, bes: overhead });
    return rows;
}
/** معادل ریالی مبلغ ارزی با نرخ لحظه سند */
function toRial(amount, rate) {
    return Math.round(amount * rate);
}
exports.SMS_PROVIDER_LABEL = {
    kavenegar: 'کاوه‌نگار (REST v1)',
    melipayamak: 'ملی‌پیامک (REST)',
    sim: 'شبیه‌ساز داخلی',
};
/** ارسال واقعی با وب‌سرویس — در محیط مرورگر ممکن است CORS مسدود کند؛ خطا لاگ می‌شود */
async function smsRealSend(cfg, phone, text) {
    try {
        if (cfg.provider === 'kavenegar') {
            const url = `https://api.kavenegar.com/v1/${encodeURIComponent(cfg.apiKey)}/sms/send.json?receptor=${encodeURIComponent(phone)}&message=${encodeURIComponent(text)}${cfg.sender ? `&sender=${encodeURIComponent(cfg.sender)}` : ''}`;
            const res = await fetch(url, { method: 'GET' });
            const j = await res.json().catch(() => null);
            return { ok: res.ok, detail: j ? JSON.stringify(j).slice(0, 200) : `HTTP ${res.status}` };
        }
        if (cfg.provider === 'melipayamak') {
            const res = await fetch(`https://rest.payamak-panel.com/api/SendSMS/SendSMS`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: cfg.apiKey.split(':')[0] || '', password: cfg.apiKey.split(':')[1] || '', to: phone, from: cfg.sender, text }),
            });
            const j = await res.json().catch(() => null);
            return { ok: res.ok, detail: j ? JSON.stringify(j).slice(0, 200) : `HTTP ${res.status}` };
        }
        return { ok: true, detail: 'شبیه‌ساز داخلی' };
    }
    catch (e) {
        return { ok: false, detail: e?.message || 'خطای شبکه (احتمال CORS در مرورگر)' };
    }
}
/* ---------------- شبیه‌ساز ابری سامانه مودیان ---------------- */
/** پاسخ استعلام کارپوشه — موج ۱ (رفع T-R46-2، DEC-11):
 *  استعلام با Math.random وضعیت مالیاتی کاربر را «قطعی» می‌کرد — حذف شد.
 *  بدون شبکه واقعی (توکن سامانه مودیان — DEC-31)، پیام صریح برمی‌گردد و وضعیت تغییر نمی‌کند.
 *  تعیین دستی وضعیت واکنش خریدار در ماژول با برچسب «شبیه‌ساز» باقی است (آزمون گردش کار). */
function moadianSimResponse(doc) {
    if (doc.status !== 'pending')
        return { status: doc.status, note: 'برای استعلام، صورتحساب باید ارسال‌شده باشد' };
    return {
        status: doc.status,
        note: 'استعلام واقعی نیازمند اتصال به سامانه مودیان است (توکن/گواهی — تصمیم DEC-31). در حالت شبیه‌ساز، وضعیت با دکمه «ثبت واکنش خریدار (شبیه‌ساز)» به‌صورت دستی و با برچسب شبیه‌سازی ثبت می‌شود.',
    };
}
/* ============================================================
   فاز ۵ — نسخه ۳.۱: بستن سال مالی (عملیات close.financialYear مدل مرجع)
   - حساب سود و زیان انباشته: کد 3102 (زیرمجموعه سرمایه)
   - بستن حساب‌های موقت: درآمد/هزینه → سود و زیان انباشته
   - سند افتتاحیه سال جدید: مانده حساب‌های ترازنامه پس از بستن
   ============================================================ */
/** سود (مثبت) یا زیان (منفی) تا پایان دوره از اسناد قطعی */
function netProfit(sanads, accounts) {
    const byId = new Map(accounts.map(a => [a.id, a]));
    let income = 0, expense = 0;
    for (const s of sanads) {
        if (s.status !== 'final' && s.status !== 'locked')
            continue;
        for (const r of s.rows) {
            const a = byId.get(r.accountId);
            if (!a)
                continue;
            if (a.group === 'income')
                income += r.bes - r.bed;
            if (a.group === 'expense')
                expense += r.bed - r.bes;
        }
    }
    return income - expense;
}
/** سند بستن حساب‌های موقت: بستن درآمدها (بدهکار) و هزینه‌ها (بستانکار) در برابر 3102 */
function sanadRowsCloseYear(sanads, accounts, closeAccId) {
    const byId = new Map(accounts.map(a => [a.id, a]));
    const bal = new Map();
    for (const s of sanads) {
        if (s.status !== 'final' && s.status !== 'locked')
            continue;
        for (const r of s.rows) {
            const a = byId.get(r.accountId);
            if (!a || (a.group !== 'income' && a.group !== 'expense'))
                continue;
            bal.set(r.accountId, (bal.get(r.accountId) || 0) + r.bed - r.bes);
        }
    }
    const rows = [];
    let net = 0;
    for (const [accId, b] of bal) {
        const a = byId.get(accId);
        if (a.group === 'income' && b < 0)
            rows.push({ accountId: accId, desc: `بستن حساب درآمد — ${a.title}`, bed: -b });
        if (a.group === 'expense' && b > 0)
            rows.push({ accountId: accId, desc: `بستن حساب هزینه — ${a.title}`, bes: b });
        net += -b; // مثبت = سود: سهم سود هر حساب = بستانکار − بدهکار = −(bed−bes)
    }
    if (!rows.length)
        return rows;
    if (net >= 0)
        rows.push({ accountId: closeAccId, desc: 'سود دوره مالی — انتقال به سود و زیان انباشته', bes: net });
    else
        rows.push({ accountId: closeAccId, desc: 'زیان دوره مالی — انتقال به سود و زیان انباشته', bed: -net });
    return rows;
}
/** سند افتتاحیه سال جدید: مانده حساب‌های ترازنامه (دارایی/بدهی/سرمایه — بدون حساب‌های موقت) */
function sanadRowsOpening(sanads, accounts) {
    const byId = new Map(accounts.map(a => [a.id, a]));
    const bal = new Map();
    for (const s of sanads) {
        if (s.status !== 'final' && s.status !== 'locked')
            continue;
        for (const r of s.rows) {
            const a = byId.get(r.accountId);
            if (!a || a.group === 'income' || a.group === 'expense')
                continue;
            bal.set(r.accountId, (bal.get(r.accountId) || 0) + r.bed - r.bes);
        }
    }
    const rows = [];
    for (const [accId, b] of bal) {
        const a = byId.get(accId);
        if (b > 0)
            rows.push({ accountId: accId, desc: `مانده بدهکار ${a.title}`, bed: b });
        else if (b < 0)
            rows.push({ accountId: accId, desc: `مانده بستانکار ${a.title}`, bes: -b });
    }
    return rows;
}
/* ============================================================
   موج ۱ — گاردهای مرکزی (DEC-01/02، T-R22-01، T-R35-003، T-R04-01 گارد)
   ============================================================ */
/** گارد حذف مبدأ بر اساس وضعیت سند (رفع بحرانی T-R22-01 — قانون یکپارچگی ماده ۶):
 *  حذف مبدأ فقط وقتی مجاز است که سند آن پیش‌نویس باشد؛ قطعی → بازگشت به پیش‌نویس؛ قفل → بازگشایی با پرمیشن */
function assertSanadRemovable(s, canUnlock) {
    if (!s)
        return { ok: true };
    if (s.status === 'locked')
        return { ok: false, msg: canUnlock
                ? 'سند قفل است — ابتدا بازگشایی/بازگشت به پیش‌نویس انجام دهید'
                : 'سند قفل است — بازگشایی نیازمند پرمیشن unlock است' };
    if (s.status === 'final')
        return { ok: false, msg: 'سند قطعی حذف نمی‌شود (ماده ۶ قانون) — ابتدا بازگشت به پیش‌نویس در ماژول سند انجام دهید' };
    return { ok: true };
}
/** گارد تراز سند خودکار (رفع DEC-02): هر سند خودکار باید متوازن باشد؛ در غیر این صورت ثبت ممنوع */
function assertSanadBalanced(drafts) {
    let bed = 0, bes = 0;
    for (const d of drafts) {
        bed += d.bed || 0;
        bes += d.bes || 0;
    }
    return { ok: bed === bes, bed, bes };
}
const PBKDF2_ITERS = 150000;
function bufToHex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function randomSaltHex() {
    const b = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues)
        crypto.getRandomValues(b);
    else
        for (let i = 0; i < b.length; i++)
            b[i] = Math.floor(Math.random() * 256);
    return bufToHex(b.buffer);
}
async function pbkdf2(password, saltHex, iters) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const salt = Uint8Array.from({ length: saltHex.length / 2 }, (_, i) => parseInt(saltHex.slice(i * 2, i * 2 + 2), 16));
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' }, key, 256);
    return bufToHex(bits);
}
async function hashPassword(password) {
    const salt = randomSaltHex();
    const hash = await pbkdf2(password, salt, PBKDF2_ITERS);
    return `pbkdf2$${PBKDF2_ITERS}$${salt}$${hash}`;
}
async function verifyPassword(password, stored) {
    if (!stored)
        return false;
    const parts = stored.split('$');
    if (parts.length !== 4 || parts[0] !== 'pbkdf2')
        return false;
    const iters = Number(parts[1]);
    if (!Number.isFinite(iters) || iters < 1)
        return false;
    const hash = await pbkdf2(password, parts[2], iters);
    return hash === parts[3];
}
/** کاربر بدون رمز (داده‌های قبل از موج ۱): باید در قفل اول برنامه رمز بسازد — بدون رمز ورود ممکن نیست */
function userNeedsPasswordSetup(u) {
    return !u?.passwordHash;
}
/** روز کارکرد مزدبگیر از حضور: همه انواع جز مرخصی بدون حقوق و غیبت (مبنای ماده ۲۷ قانون کار) */
function attendanceWorkdays(a) {
    if (!a)
        return undefined;
    return a.present + a.leavePaid + a.leaveSick + a.mission;
}
/* ---------------- گارد سقف حجم localStorage (رفع T-R04-01 بخش گارد — موج ۱) ---------------- */
function storageUsage(key = 'tarazman-er-v1') {
    if (typeof localStorage === 'undefined')
        return { bytes: 0, warn: false, share: 0 };
    const raw = localStorage.getItem(key) || '';
    const bytes = raw.length * 2; // UTF-16
    const QUOTA = 5 * 1024 * 1024;
    return { bytes, warn: bytes > QUOTA * 0.7, share: bytes / QUOTA };
}
/* ---------------- حواله‌سازی مشترک فاکتور (رفع T-R40-1 — DEC-08) ----------------
 *  منطق حواله متناظر فاکتور یک‌بار تعریف می‌شود و مسیر مستقیم فاکتور و مسیر تبدیل
 *  پیش‌فاکتور هر دو از آن استفاده می‌کنند تا قانون یکپارچگی ماده ۱ در هر دو مسیر برقرار باشد */
function movesForInvoiceRows(data, rows, opts) {
    const moves = [];
    let no = opts.startNo;
    for (const r of rows) {
        const it = data.items.find(i => i.id === r.itemId);
        if (!it)
            continue;
        /* انبار تعلق: انبار گروه کالا (بند ۳ پلن ۰۲) → انبار تعلق فاکتور → انبار مرکزی */
        const chain = itemChain(data, it);
        const whId = opts.destWarehouseId
            || (chain.group?.warehouseId && data.warehouses.some(w => w.id === chain.group.warehouseId) ? chain.group.warehouseId : '')
            || data.warehouses[0]?.id;
        if (!whId)
            continue;
        const finalKind = opts.invKind === 'buy' || opts.invKind === 'sellReturn' ? 'in' : 'out';
        moves.push({
            id: uid(), no: no++, date: opts.invDate, kind: finalKind,
            warehouseId: whId, itemId: r.itemId, qty: r.qty, unitPrice: r.price,
            desc: `${opts.kindLabel} شماره ${opts.invNo} — ${it.title}`,
            sanadId: opts.sanadId, fromInvoiceId: opts.invId, createdBy: opts.createdBy,
        });
    }
    return { moves, nextNo: no };
}
