/* مولد داده‌های آزمون — همه ساختگی، یکتا، با رقم کنترلی واقعی و خود-اعتبارسنجی
 * الگوریتم کد ملی ۱۰ رقمی: وزن‌های ۱۰..۲ — باقیمانده mod 11 — رقم کنترل (تأییدشده با بردار 0012345679)
 * الگوریتم شناسه ملی حقوقی ۱۱ رقمی (تأییدشده با ۳ پیاده‌سازی مستقل گیت‌هاب):
 *   گاردها: طول ۱۱، مقدار ≠ صفر، ارقام مواضع ۴..۹ همگی صفر نباشند
 *   c = رقم[10]؛ d = رقم[9] + 2؛ z=[29,27,23,19,17]
 *   s = Σ (d + رقم[i]) × z[i%5] برای i=0..9 → s = s % 11 → اگر 10 شد 0 → رقم کنترل = s
 * هیچ داده واقعی اشخاص استفاده نمی‌شود؛ همه نام‌ها ساختگی آزمون است. */
'use strict';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const toFa = (s) => String(s).replace(/\d/g, d => FA_DIGITS[+d]);

/* ---------- کد ملی ۱۰ رقمی (اشخاص حقیقی) ---------- */
function checkDigitMelli9(first9) {
  const d = String(first9).split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += d[i] * (10 - i);
  const rem = sum % 11;
  return rem < 2 ? rem : 11 - rem;
}
function validateMelli10(code) {
  const c = String(code);
  if (!/^\d{10}$/.test(c)) return false;
  if (/^(\d)\1{9}$/.test(c)) return false;
  return +c[9] === checkDigitMelli9(c.slice(0, 9));
}
function genMelli10(i) {
  // پایه پایدار: 100-xxx-… — با i یکتا؛ رقم کنترل واقعی محاسبه می‌شود
  const base = String(100000000 + (i * 7919) % 899999999); // ۹ رقم، یکتا با گام اول
  const code = base + checkDigitMelli9(base);
  if (!validateMelli10(code)) throw new Error('melli-self-check failed: ' + code);
  return code;
}

/* ---------- شناسه ملی ۱۱ رقمی (اشخاص حقوقی) ---------- */
function validateCompany11(code) {
  const v = String(code);
  if (!/^\d{11}$/.test(v) || parseInt(v, 10) === 0) return false;
  if (parseInt(v.slice(3, 9), 10) === 0) return false; // مواضع ۴..۹ همگی صفر ممنوع
  const c = +v[10];
  const d = +v[9] + 2;
  const z = [29, 27, 23, 19, 17];
  let s = 0;
  for (let i = 0; i < 10; i++) s += (d + +v[i]) * z[i % 5];
  s = s % 11; if (s === 10) s = 0;
  return c === s;
}
function genCompany11(i) {
  // نوع شرکت: رقم اول ۱ (سهامی خاص/مسئولیت محدود خانواده‌ای) — ساختگی
  // ساختار: d0..d6 = head (۷ رقم)، d7/d8 = '1'، d9 ∈ [2..8] (کد نوع فعالیت)، سپس رقم کنترل
  const head = String(1000000 + (i * 104729) % 8999999); // ۷ رقم اول
  const ten = head + '1' + '1' + String(2 + (i % 7));    // ۱۰ رقم پیش از رقم کنترل
  const d = ten.split('').map(Number);
  const dd = +d[9] + 2;
  const z = [29, 27, 23, 19, 17];
  let s = 0;
  for (let i2 = 0; i2 < 10; i2++) s += (dd + d[i2]) * z[i2 % 5];
  s = s % 11; if (s === 10) s = 0;
  const code = ten + String(s);
  if (!validateCompany11(code)) throw new Error('company-self-check failed: ' + code);
  return code;
}

/* ---------- نام‌های ساختگی فارسی ---------- */
const CITY = ['تهران', 'اصفهان', 'مشهد', 'شیراز', 'تبریز', 'کرج', 'اهواز', 'قم', 'رشت', 'یزد'];
const FAMILY = ['محمدی', 'رضایی', 'کریمی', 'حسینی', 'موسوی', 'نوری', 'صادقی', 'جعفری', 'قاسمی', 'اکبری', 'احمدی', 'شریفی', 'کاظمی', 'مرادی', 'حیدری', 'امینی', 'فرهادی', 'سلطانی', 'نجفی', 'بهرامی'];
const GIVEN = ['علی', 'محمد', 'رضا', 'حسین', 'امیر', 'سارا', 'مریم', 'زهرا', 'فاطمه', 'نگار', 'پویا', 'آرش', 'سینا', 'مهسا', 'نیما', 'برنا', 'کیانا', 'رویا'];
const BRAND = ['پارس', 'آریا', 'ایران', 'کاوه', 'سیمرغ', 'دنا', 'البرز', 'زاگرس', 'خاوران', 'تابان', 'رهام', 'بهسا', 'گلستان', 'آسمان', 'مهتاب'];

const pad = (n, w = 5) => String(n).padStart(w, '0');
const fa = (n) => toFa(String(n));

function supplierName(i) { return `تأمین‌کننده آزمون ${BRAND[i % BRAND.length]} — فروشگاه صنایع ${CITY[i % CITY.length]} شماره ${fa(i)}`; }
function buyerRealName(i) { return `مشتری آزمون ${GIVEN[i % GIVEN.length]} ${FAMILY[i % FAMILY.length]} — شماره ${fa(i)}`; }
function buyerLegalName(i) { return `شرکت خریدار آزمون ${BRAND[(i + 3) % BRAND.length]} (${CITY[(i + 2) % CITY.length]}) شماره ${fa(i)}`; }

function supplierRec(i) {
  return {
    title: supplierName(i),
    type: 'supplier',
    kind: 'legal',
    nationalId: genCompany11(i),
    economicCode: '411' + pad(100000 + i * 97, 9),
    phone: '021' + pad(33000000 + (i * 101) % 9999999, 8),
    address: `${CITY[i % CITY.length]}، خیابان صنعت آزمایشی، پلاک ${fa((i * 13) % 900 + 10)}، طبقه ${fa((i % 5) + 1)}`,
    postalCode: '138' + pad((i * 37) % 10000000, 7),
  };
}
function buyerRealRec(i) {
  return {
    title: buyerRealName(i),
    type: 'customer',
    kind: 'real',
    nationalId: genMelli10(i),
    economicCode: '',
    phone: '0912' + pad(1000000 + (i * 131) % 8999999, 7),
    address: `${CITY[(i + 4) % CITY.length]}، محله آزمایشی ${fa((i % 40) + 1)}، کوچه ${fa((i * 7) % 90 + 1)}`,
    postalCode: '139' + pad((i * 53) % 10000000, 7),
  };
}
function buyerLegalRec(i) {
  return {
    title: buyerLegalName(i),
    type: 'customer',
    kind: 'legal',
    nationalId: genCompany11(10000 + i),
    economicCode: '412' + pad(200000 + i * 89, 9),
    phone: '021' + pad(36000000 + (i * 113) % 9999999, 8),
    address: `${CITY[(i + 6) % CITY.length]}، بلوار تجاری آزمایشی، برج ${fa((i % 25) + 1)}، واحد ${fa((i % 300) + 1)}`,
    postalCode: '148' + pad((i * 61) % 10000000, 7),
  };
}

/* ---------- بارکد EAN-13 با رقم کنترلی واقعی (پیشوند 626 ایران — ساختگی) ---------- */
function ean13CheckDigit(d12) {
  const d = String(d12).split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += d[i] * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}
function genEan13(i) {
  const base12 = '626' + pad(100000000 + (i * 65537) % 899999999, 9); // ۱۲ رقم
  const code = base12 + ean13CheckDigit(base12);
  if (ean13CheckDigit(code.slice(0, 12)) !== +code[12]) throw new Error('ean self-check failed: ' + code);
  return code;
}

/* ---------- تاریخ‌های پراکنده در سال ۱۴۰۵ (شمسی، قالب 1405/MM/DD) ---------- */
/* ۱۴۰۵ کبیسه نیست — اسفند ۲۹ روز (از jalaali-js در برنامه چک می‌شود) */
function date1405(frac) {
  // frac ∈ [0,1) → روزِ متناظر از سال (0..364)
  const dayOfYear = Math.max(0, Math.min(364, Math.floor(frac * 365)));
  const ML = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];
  let m = 0, d = dayOfYear;
  while (d >= ML[m]) { d -= ML[m]; m++; }
  return `1405/${String(m + 1).padStart(2, '0')}/${String(d + 1).padStart(2, '0')}`;
}

/* ---------- خود-آزمایی مولد (اجباری هنگام require) ---------- */
(function selfTest() {
  if (!validateMelli10('0012345679')) throw new Error('melli vector failed');
  if (validateMelli10('0012345678')) throw new Error('melli negative vector failed');
  for (let i = 0; i < 50; i++) {
    if (!validateMelli10(genMelli10(i))) throw new Error('gen melli failed i=' + i);
    if (!validateCompany11(genCompany11(i))) throw new Error('gen company failed i=' + i);
  }
  if (!validateCompany11(genCompany11(10000))) throw new Error('gen company legal 10000 failed');
  if (date1405(0) !== '1405/01/01') throw new Error('date start failed: ' + date1405(0));
  if (date1405(0.999) !== '1405/12/29') throw new Error('date end failed: ' + date1405(0.999));
})();

module.exports = { toFa, validateMelli10, genMelli10, validateCompany11, genCompany11, genEan13, supplierRec, buyerRealRec, buyerLegalRec, date1405, fa };

/* ---------- فاز ۴ — کالاهای ۱۲گانه آزمون (همان تعریف فاز ۲) ----------
 * ۱۰ کالای کالایی (گردش انبار می‌سازند) + ۲ خدمت (بدون گردش انبار).
 * بارکد = genEan13(300+idx) — همان فرمول phase2-items.cjs */
const QA_ITEMS = [
  { idx: 0,  cat: 'مواد اولیه عمومی',        group: 'مواد اولیه عمومی',       title: 'ماده اولیه پلیمری آزمون ۱',    unit: 'کیلوگرم', buy: 450000,  sell: 520000,  vat: 10 },
  { idx: 1,  cat: 'مواد اولیه عمومی',        group: 'مواد اولیه عمومی',       title: 'ماده اولیه شیمیایی آزمون ۲',   unit: 'کیلوگرم', buy: 780000,  sell: 890000,  vat: 10 },
  { idx: 2,  cat: 'مواد اولیه عمومی',        group: 'مواد اولیه عمومی',       title: 'ماده اولیه فلزی آزمون ۳',      unit: 'عدد',     buy: 1200000, sell: 1350000, vat: 10 },
  { idx: 3,  cat: 'مواد اولیه عمومی',        group: 'مواد اولیه عمومی',       title: 'ماده اولیه بسته‌بندی آزمون ۴',  unit: 'عدد',     buy: 60000,   sell: 75000,   vat: 10 },
  { idx: 4,  cat: 'مواد اولیه عمومی',        group: 'مواد اولیه عمومی',       title: 'ماده اولیه رنگ و پوشش آزمون ۵', unit: 'لیتر',    buy: 320000,  sell: 380000,  vat: 10 },
  { idx: 5,  cat: 'مواد اولیه عمومی',        group: 'مواد اولیه عمومی',       title: 'ماده اولیه الکترونیکی آزمون ۶', unit: 'عدد',     buy: 2100000, sell: 2400000, vat: 0  },
  { idx: 6,  cat: 'نیمه‌ساخته عمومی',         group: 'نیمه‌ساخته عمومی',        title: 'نیمه‌ساخته بدنه آزمون ۷',       unit: 'عدد',     buy: 900000,  sell: 1050000, vat: 10 },
  { idx: 7,  cat: 'محصول نهایی عمومی',       group: 'محصول نهایی عمومی',      title: 'محصول نهایی تجهیز آزمون ۸',    unit: 'عدد',     buy: 0,       sell: 5500000, vat: 10 },
  { idx: 8,  cat: 'محصول نهایی عمومی',       group: 'محصول نهایی عمومی',      title: 'محصول نهایی کیت آزمون ۹',      unit: 'بسته',    buy: 0,       sell: 3900000, vat: 10 },
  { idx: 9,  cat: 'محصول نهایی عمومی',       group: 'محصول نهایی عمومی',      title: 'محصول نهایی معاف آزمون ۱۰',    unit: 'عدد',     buy: 0,       sell: 2200000, vat: 0  },
  { idx: 10, cat: 'خدمات نصب و تعمیر آزمون', group: 'خدمات نصب و تعمیر آزمون', title: 'خدمات نصب و راه‌اندازی آزمون',  unit: 'خدمت',    buy: 0,       sell: 4800000, vat: 10 },
  { idx: 11, cat: 'خدمات نصب و تعمیر آزمون', group: 'خدمات نصب و تعمیر آزمون', title: 'خدمات تعمیر ژنراتور آزمون',    unit: 'خدمت',    buy: 0,       sell: 2600000, vat: 0  },
];
const GOODS = QA_ITEMS.filter(x => x.idx <= 9);
const SERVICES = QA_ITEMS.filter(x => x.idx >= 10);
function itemBarcode(idx) { return genEan13(300 + idx); }
/* مقدار قطعی ۱..۱۲ از هش سبک ایندکس‌ها */
function rowQty(a, b) { return 1 + ((a * 7 + b * 13 + 5) % 12); }
module.exports = { toFa, validateMelli10, genMelli10, validateCompany11, genCompany11, genEan13, supplierRec, buyerRealRec, buyerLegalRec, date1405, fa, QA_ITEMS, GOODS, SERVICES, itemBarcode, rowQty };
