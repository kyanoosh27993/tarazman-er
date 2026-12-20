/* ============================================================
   موج ۱۰ — سنجهٔ پذیرش عملکرد (بند ۱۰/۱۲ سند موج):
   «ثبت انبوه: میانگین هر ثبت < ۱s و مستقل از اندازهٔ داده
   (اندازه‌گیری در نقاط ۱۰/۵۰/۱۰۰٪ داده) — در برابر ~۳-۴s/رکورد v7.4.0»
   شبیه‌سازی سطح Main با همان مسیر واقعی: EntityCache.diff + db:apply (تراکنش اتمیک).
   اجرا: node scripts/db-perf-check.cjs [مسیر-vault-واقعی]
   ============================================================ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dbLayer = require('../electron/db.cjs');

const REAL = process.argv[2] || '/home/z/my-project/qa-state/Tarazman-ER-TestDB-vault-store.txt';

function makeBatch(n, tag, startIdx) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const id = `perf-${tag}-${startIdx + i}`;
    rows.push({
      id,
      code: 'PERF-' + String(startIdx + i).padStart(6, '0'),
      title: 'طرف آزمون عملکرد ' + (startIdx + i),
      type: 'customer',
      phone: '09120000000',
      nationalId: String(626000000000 + startIdx + i),
      address: 'نشانی آزمون عملکرد',
      personType: 'real',
    });
  }
  return rows;
}

async function main() {
  /* dbSchema.ts خالص است — Node 24 با type-stripping مستقیم import می‌کند */
  const { EntityCache, DATA_ENTITIES } = await import('../lib/dbSchema.ts');
  if (!fs.existsSync(REAL)) { console.error('real vault not found:', REAL); process.exit(1); }
  const raw = JSON.parse(fs.readFileSync(REAL, 'utf8'));
  const fullData = raw.state.data;
  const basePartners = fullData.partners.length;
  console.log('base partners =', basePartners);

  const results = [];
  for (const pct of [10, 50, 100]) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `taraz-perf-${pct}-`));
    /* دادهٔ کوتاه‌شده به pct — همهٔ موجودیت‌ها حفظ می‌شوند تا ساختار واقعی بماند */
    const data = { ...fullData };
    for (const e of DATA_ENTITIES) {
      if (Array.isArray(data[e])) {
        const list = data[e];
        data[e] = list.slice(0, Math.max(1, Math.round(list.length * pct / 100)));
      }
    }
    const vaultFile = path.join(tmp, 'vault-store.txt');
    fs.writeFileSync(vaultFile, JSON.stringify({ state: { settings: raw.state.settings, data }, version: 7, dataStamp: raw.dataStamp }));
    const t0 = Date.now();
    const st = dbLayer.init({ userData: path.join(tmp, 'userData'), vaultFile, safeStorage: null });
    const migrateMs = Date.now() - t0;
    if (!st.active) { console.error('init failed:', st.reason); process.exit(1); }

    /* سنجهٔ اصلی: سه دستهٔ ۱۵۰تایی متوالی — مثل هارنس واقعی */
    let cache = new EntityCache(data);
    const batchTimes = [];
    let idx = 0;
    for (let b = 0; b < 3; b++) {
      const next = { ...data, partners: [...data.partners, ...makeBatch(150, pct, idx)] };
      idx += 150;
      const t1 = Date.now();
      const { diff, commit } = cache.diff(next);
      const res = dbLayer.applyDiff({ upserts: diff.upserts, deletes: diff.deletes, objs: {}, stamp: { appVersion: '8.0.0', schemaVersion: 7, savedAt: new Date().toISOString(), instanceId: 'perf' } });
      const ms = Date.now() - t1;
      if (!res.ok) { console.error('apply failed', res.error); process.exit(1); }
      commit();
      cache = cache; /* مرجع‌ها پس از commit به‌روز شده‌اند */
      data.partners = next.partners;
      batchTimes.push({ ms, rows: diff.stats.upserts + diff.stats.deletes });
    }
    const after = dbLayer.readAll();
    const perRec = batchTimes.map((b) => (b.ms / Math.max(1, b.rows)).toFixed(1));
    results.push({ pct, dataPartners: after.counts.partners, migrateMs, batchTimes, perRec });
    console.log(`pct=${pct}%  partners=${after.counts.partners}  migrate=${migrateMs}ms  batches(ms/row)=${perRec.join(', ')}`);
    dbLayer.close();
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
  console.log('=== SUMMARY ===');
  for (const r of results) console.log(`pct=${r.pct}%  avg_ms_per_record=${(r.batchTimes.reduce((a, b) => a + b.ms, 0) / r.batchTimes.reduce((a, b) => a + Math.max(1, b.rows), 0)).toFixed(1)}`);
  console.log('verdict: all under 1000ms/record =', results.every((r) => r.batchTimes.every((b) => b.ms / Math.max(1, b.rows) < 1000)) ? 'PASS' : 'FAIL');
}

main().catch((e) => { console.error(e); process.exit(1); });
