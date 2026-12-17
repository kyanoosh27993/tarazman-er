"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.faNum = faNum;
exports.faNumOpt = faNumOpt;
exports.parseFaNum = parseFaNum;
exports.faMoney = faMoney;
exports.faToman = faToman;
exports.faPct = faPct;
exports.numFa = numFa;
exports.amountForCurrency = amountForCurrency;
const jalali_1 = require("./jalali");
function faNum(n) {
    if (n === null || n === undefined || n === '')
        return '';
    const num = typeof n === 'string' ? parseFloat(n.replace(/,/g, '')) : n;
    if (isNaN(num))
        return '';
    return (0, jalali_1.toFaDigits)(num.toLocaleString('en-US', { maximumFractionDigits: 2 }));
}
/** بدون جداکننده — برای کد حساب‌ها */
function faNumOpt(s) {
    return (0, jalali_1.toFaDigits)(String(s ?? ''));
}
function parseFaNum(s) {
    const v = parseFloat((0, jalali_1.toEnDigits)(s).replace(/,/g, ''));
    return isNaN(v) ? 0 : v;
}
function faMoney(n) {
    return faNum(Math.round(n)) + ' ریال';
}
function faToman(n) {
    return faNum(Math.round(n / 10)) + ' تومان';
}
function faPct(n) {
    return (0, jalali_1.toFaDigits)(n) + '٪';
}
function numFa(s) { return (0, jalali_1.toFaDigits)(s); }
/** موج ۳ (DEC-17 — رفع T-R48-1): مبلغ نمایشی/چاپی طبق واحد پول تنظیمات کاربر —
 *  تومان = ریال ÷ ۱۰ (گرد به نزدیک‌ترین تومان). خالص و قابل تست واحد */
function amountForCurrency(rial, currency) {
    return currency === 'تومان' ? Math.round(rial / 10) : rial;
}
