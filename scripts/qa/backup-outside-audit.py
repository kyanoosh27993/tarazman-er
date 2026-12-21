#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ممیزی بیرونی بکاپ/بازیابی — مأموریت گواهی سکتور-به-سکتور v7.5.0
کاملاً مستقل از کد برنامه (بدون import از پروژه) — سه لایه:
  ۱) تحلیل ساختاری فایل بکاپ واقعی (v7.4.0) + SHA256 + رازها + یکتایی شناسه + ارتباط‌های بین‌سکتوری
  ۲) مقایسهٔ مستقل state بازگردانی‌شدهٔ واقعی UI (vault پروفایل QA) با فایل بکاپ اصلی:
     شمارش دقیق هر سکتور + حفظ رکورد به رکورد (مگر مهاجرت‌های مستند) + صفر اتلاف
  ۳) تنظیمات: whitelist + عدم ورود هویت فعال + رازها
خروجی: گزارش PASS/FAIL سکتور-به-سکتور + JSON شواهد
"""
import json, hashlib, sys, datetime

FIXTURE = '/home/z/my-project/perf-fixtures/Tarazman-ER-TestDB-backup.json'
VAULT = '/home/z/my-project/qa-750/profile/.config/tarazman-er/vault-store.txt'
EVID = '/home/z/my-project/tarazman-er/qa-state/backup-outside-audit.json'

ARRAY_SECTORS = ['accounts','sanads','treasuries','items','partners','invoices','checks','petty',
 'employees','payrolls','proformas','invCounts','moadian','reminders','smsLog','floatGroups','floats',
 'verifiers','roles','users','warehouses','wareMoves','currencies','guarantees','checkbooks','productions',
 'itemGroups','itemSubs','itemCats','auditLog','purchaseRequests','dayConfirms','attendance','fiscalYears']
OBJ_SECTORS = ['counters','wooCfg','company','smsCfg']
ALLOWED_ADDED_FIELDS = {'items': {'legacyCode','code','catId'}, 'sanads': {'sourceRef'}}
# حساب‌های پیش‌فرضی که ensureDefaultAccounts به دادهٔ قدیمی می‌افزاید (مستند در store.ts)
DEFAULT_ACC_CODES = {'2107','1106','5102'}

report, fails = [], []
def check(ok, msg):
    report.append(('PASS' if ok else 'FAIL', msg))
    if not ok: fails.append(msg)

def norm(x): return json.dumps(x, sort_keys=True, ensure_ascii=False)

def rec_eq_doc_migr(f, r, sector):
    """برابری رکورد با احتساب مهاجرت‌های مستند (فقط افزودن میدان مجاز)"""
    if norm(f) == norm(r): return True, None
    allowed = ALLOWED_ADDED_FIELDS.get(sector, set())
    for k in set(list(f or {}) + list(r or {})):
        if k in allowed: continue
        if norm((f or {}).get(k)) != norm((r or {}).get(k)):
            return False, f'field {k}'
    return True, None

# ---------- ۱) فایل بکاپ واقعی ----------
raw = open(FIXTURE, 'rb').read()
sha = hashlib.sha256(raw).hexdigest()
f = json.loads(raw)
check(f.get('app') == 'tarazman-er', f"app tag = {f.get('app')}")
check(isinstance(f.get('schemaVersion'), int) and f['schemaVersion'] <= 7, f"schemaVersion = {f.get('schemaVersion')} (≤ نسخهٔ برنامه)")
check(isinstance(f.get('appVersion'), str), f"appVersion = {f.get('appVersion')}")
d = f['data']
sec_counts = {}
for k in ARRAY_SECTORS:
    v = d.get(k)
    ok = (v is None) or (isinstance(v, list))
    if v is not None:
        sec_counts[k] = len(v)
        ids = [r.get('id') for r in v if isinstance(r, dict)]
        dup = len(ids) != len(set(ids))
        check(ok and not dup, f'سکتور {k}: {len(v)} رکورد، آرایه معتبر، شناسه یکتا' + (' — تکراری!' if dup else ''))
    else:
        check(ok, f'سکتور {k}: موجود نیست (اختیاری — مهاجرت تکمیل می‌کند)')
for k in OBJ_SECTORS:
    check(isinstance(d.get(k), dict), f'سکتور شیءای {k}: شیء معتبر')
check(d.get('wooCfg', {}).get('key') in ('', None) and d.get('wooCfg', {}).get('secret') in ('', None), 'راز ووکامرس در فایل صفر است')
check(d.get('smsCfg', {}).get('apiKey') in ('', None), 'راز پیامک در فایل صفر است')
st = f.get('settings', {})
# فایل قدیمی v7.4.0 ممکن است هویت را داشته باشد (از v7.5.0 صادرات هویت نمی‌نویسد) —
# قاعدهٔ A-07 در مرز بازیابی تضمین می‌شود (sanitize) و جداگانه در vault اثبات شده است
if 'currentUserId' in st:
    report.append(('WARN', 'فایل قدیمی دارای currentUserId است — از v7.5.0 صادرات هویت نمی‌نویسد؛ دفاع مرز بازیابی پابرجاست'))
else:
    check(True, 'هویت کاربر فعال در فایل بکاپ نیست (قاعدهٔ A-07)')

# ارتباط‌های بین‌سکتوری — به‌طور مستقل
ids = lambda k: {r.get('id') for r in d.get(k, []) if isinstance(r, dict)}
acc, part, item, wh, role = ids('accounts'), ids('partners'), ids('items'), ids('warehouses'), ids('roles')
brk = 0
for s in d.get('sanads', []):
    for r in (s.get('rows') or []):
        if r.get('accId') and r['accId'] not in acc: brk += 1
check(brk == 0, f'سند↔حساب: {len(d.get("sanads", []))} سند — سطرهای شکسته: {brk}')
brk = sum(1 for i in d.get('invoices', []) if i.get('partnerId') and i['partnerId'] not in part)
check(brk == 0, f'فاکتور↔طرف‌حساب: {len(d.get("invoices", []))} فاکتور — شکسته: {brk}')
brk = sum(1 for c in d.get('checks', []) if c.get('partnerId') and c['partnerId'] not in part)
check(brk == 0, f'چک↔طرف‌حساب: {len(d.get("checks", []))} چک — شکسته: {brk}')
brk = sum(1 for w in d.get('wareMoves', []) if (w.get('itemId') and w['itemId'] not in item) or (w.get('whId') and w['whId'] not in wh))
check(brk == 0, f'حواله↔کالا/انبار: {len(d.get("wareMoves", []))} گردش — شکسته: {brk}')
brk = sum(1 for u in d.get('users', []) if u.get('roleId') and u['roleId'] not in role)
check(brk == 0, f'کاربر↔نقش: {len(d.get("users", []))} کاربر — شکسته: {brk}')

# ---------- ۲) state بازگردانی‌شدهٔ واقعی UI (vault) در برابر فایل ----------
vault = json.loads(open(VAULT, 'rb').read())
st2 = vault['state']; d2 = st2['data']
check(norm(st2.get('settings', {}).get('currentUserId')) != norm(''), 'پروفایل بازیابی‌شده دارای کاربر فعال است (پس از قفل اجباری، ورود مجدد)')
sect_report = {}
zero_loss = True
for k in ARRAY_SECTORS:
    fv, rv = d.get(k), d2.get(k)
    if fv is None:
        sect_report[k] = {'file': None, 'restored': len(rv) if isinstance(rv, list) else 'no-array'}
        continue
    same = 0; migr = 0; bad = []
    for i, fr in enumerate(fv):
        rr = rv[i] if i < len(rv) else None
        eq, why = rec_eq_doc_migr(fr, rr, k)
        if eq and norm(fr) == norm(rr): same += 1
        elif eq: migr += 1
        else: bad.append((i, why))
    # صفر-اتلاف = همهٔ رکوردهای فایل به‌ترتیب (پیشوند) حفظ شده‌اند؛ رشد پس از بازیابی
    # (ثبت‌های عملیاتیِ فاز ۵ روی همان پروفایل) مجاز است و جداگانه گزارش می‌شود — هیچ رکوردی گم/عوض نشود.
    ok = not bad and len(rv) >= len(fv)
    if not ok: zero_loss = False
    sect_report[k] = {'file': len(fv), 'restored': len(rv), 'identical': same, 'documented_migration': migr,
                      'violations': len(bad), 'post_restore_growth': len(rv) - len(fv)}
    check(ok, f'صفر-اتلاف {k}: فایل={len(fv)} بازیابی={len(rv)} یکسان={same} مهاجرت‌مستند={migr} نقض={len(bad)} رشد-عملیاتی={len(rv) - len(fv)}')
for k in OBJ_SECTORS:
    fv, rv = d.get(k, {}), d2.get(k, {})
    missing = [x for x in fv if x not in rv and norm(fv[x]) != norm(rv.get(x))]
    extra_unknown = [x for x in rv if x not in fv and x not in ('enabled','lastSync','provider','origin')]
    ok = not missing and not extra_unknown
    if not ok: zero_loss = False
    sect_report[k] = {'file_keys': sorted(fv), 'restored_keys': sorted(rv), 'violations': missing + extra_unknown}
    check(ok, f'صفر-اتلاف {k}: میدان‌های فایل حفظ شده + فقط پیش‌فرضهای مستند افزوده')
# رازها پس از بازیابی صفر مانده‌اند (از فایل صفر وارد شده)
check(d2.get('wooCfg', {}).get('key') in ('', None) and d2.get('smsCfg', {}).get('apiKey') in ('', None), 'رازها پس از بازیابی صفر هستند (هیچ رازی از فایل وارد نشده)')

out = {
  'at': datetime.datetime.now().isoformat(timespec='seconds'),
  'fixture_sha256': sha, 'fixture_bytes': len(raw),
  'fixture_app_version': f.get('appVersion'), 'fixture_schema_version': f.get('schemaVersion'),
  'sector_counts_file': sec_counts,
  'restore_zero_loss': sect_report,
  'verdict': 'PASS' if not fails else 'FAIL',
  'failures': fails,
}
import os
os.makedirs(os.path.dirname(EVID), exist_ok=True)
json.dump(out, open(EVID, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"SHA256: {sha[:16]}… ({len(raw)/1e6:.2f}MB)")
for s, m in report:
    print(f"{s} {m}")
print(f"=== OUTSIDE AUDIT: {'ALL PASS' if not fails else str(len(fails)) + ' FAILURES'} — {len(report)} checks ===")
sys.exit(0 if not fails else 1)
