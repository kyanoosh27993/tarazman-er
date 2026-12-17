"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WEEK = exports.MONTHS = void 0;
exports.todayJ = todayJ;
exports.jToG = jToG;
exports.gToJ = gToJ;
exports.toEnDigits = toEnDigits;
exports.toFaDigits = toFaDigits;
exports.fmtJ = fmtJ;
exports.fmtJDate = fmtJDate;
exports.parseJ = parseJ;
exports.monthLength = monthLength;
exports.firstWeekday = firstWeekday;
exports.todayStr = todayStr;
exports.longDate = longDate;
exports.cmpDate = cmpDate;
exports.lastMonths = lastMonths;
const jalaali_js_1 = require("jalaali-js");
exports.MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
exports.WEEK = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
function todayJ() {
    const d = (0, jalaali_js_1.toJalaali)(new Date());
    return { jy: d.jy, jm: d.jm, jd: d.jd };
}
function jToG(jy, jm, jd) {
    const g = (0, jalaali_js_1.toGregorian)(jy, jm, jd);
    return new Date(g.gy, g.gm - 1, g.gd);
}
function gToJ(date) {
    const d = (0, jalaali_js_1.toJalaali)(date);
    return { jy: d.jy, jm: d.jm, jd: d.jd };
}
const fa = '۰۱۲۳۴۵۶۷۸۹';
const en = '0123456789';
function toEnDigits(s) {
    return (s || '').replace(/[۰-۹]/g, (d) => String(en[fa.indexOf(d)])).replace(/[٠-٩]/g, (d) => String('0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]));
}
function toFaDigits(s) {
    return String(s ?? '').replace(/[0-9]/g, (d) => fa[en.indexOf(d)]);
}
/** format jy/jm/jd -> "1405/09/24" */
function fmtJ(jy, jm, jd) {
    return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}
function fmtJDate(j) { return fmtJ(j.jy, j.jm, j.jd); }
/** parse "1405/09/24" or "1405-9-24" (persian or latin digits) -> JDate or null */
function parseJ(str) {
    const s = toEnDigits((str || '').trim()).replace(/-/g, '/');
    const m = s.match(/^(\d{3,4})\/(\d{1,2})\/(\d{1,2})$/);
    if (!m)
        return null;
    const jy = +m[1], jm = +m[2], jd = +m[3];
    if (jm < 1 || jm > 12 || jd < 1 || jd > 31)
        return null;
    if (!(0, jalaali_js_1.isValidJalaaliDate)(jy, jm, jd))
        return null;
    return { jy, jm, jd };
}
function monthLength(jy, jm) {
    return (0, jalaali_js_1.jalaaliMonthLength)(jy, jm);
}
/** weekday index of first day of month (0 = شنبه) */
function firstWeekday(jy, jm) {
    const g = jToG(jy, jm, 1);
    return (g.getDay() + 1) % 7;
}
function todayStr() {
    return fmtJDate(todayJ());
}
/** long human format: شنبه ۲۴ آذر ۱۴۰۵ */
function longDate(j) {
    const g = jToG(j.jy, j.jm, j.jd);
    const dow = exports.WEEK[(g.getDay() + 1) % 7];
    return `${dow} ${toFaDigits(j.jd)} ${exports.MONTHS[j.jm - 1]} ${toFaDigits(j.jy)}`;
}
/** مقایسه تاریخ شمسی — موج ۷: نرمال‌سازی جداکننده (- و /) چون کاربر ممکن است در DateInput
 *  خط‌تیره تایپ کند؛ قبلاً localeCompare بود و مقایسه دو قالب با هم ناسازگار می‌شد (کشف با تست) */
function cmpDate(a, b) {
    const pa = (a || '').replace(/[-]/g, '/').split('/').map(x => parseInt(x, 10) || 0);
    const pb = (b || '').replace(/[-]/g, '/').split('/').map(x => parseInt(x, 10) || 0);
    for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) !== (pb[i] || 0))
            return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
}
/** last N months list as {jy, jm, label} */
function lastMonths(n) {
    const out = [];
    let { jy, jm } = todayJ();
    for (let i = 0; i < n; i++) {
        out.unshift({ jy, jm, label: exports.MONTHS[jm - 1] });
        jm--;
        if (jm === 0) {
            jm = 12;
            jy--;
        }
    }
    return out;
}
