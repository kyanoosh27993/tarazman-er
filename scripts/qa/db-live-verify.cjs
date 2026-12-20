/* موج ۱۰ — آزمون زندهٔ پل DB در اجرای واقعی الکترون (CDP)
   ۱) window.tarazmanDB.readAll از رندرر واقعی → شمارش‌ها == حقیقت مأموریت QA
   ۲) apply یک رکورد آزمونی واقعی از مسیر رندرر → readAll → count رشد می‌کند
   ۳) پاک‌سازی رکورد آزمونی
   ۴) Browser.close → خروج تمیز (window-all-closed → checkpoint + db.close)
   اجرا: node scripts/qa/db-live-verify.cjs [port] */
'use strict';
const { Cdp, findPageTarget } = require('./cdp.cjs');

const PORT = Number(process.argv[2] || 9223);

(async () => {
  const target = await findPageTarget(PORT);
  if (!target) { console.error('NO-PAGE-TARGET'); process.exit(1); }
  const c = new Cdp(target.webSocketDebuggerUrl);
  await c.connect();
  await c.send('Runtime.enable');

  const evalJs = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('EVAL-ERR ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result && r.result.value;
  };

  /* ۱ — readAll واقعی از رندرر */
  const counts = await evalJs(`window.tarazmanDB.readAll().then(r => JSON.stringify({ ok: r.ok, seeded: r.seeded, partners: r.counts.partners, sanads: r.counts.sanads, checks: r.counts.checks, wareMoves: r.counts.wareMoves, treasuries: r.counts.treasuries, petty: r.counts.petty, productions: r.counts.productions, checkbooks: r.counts.checkbooks, stamp: r.stamp && r.stamp.savedAt })).catch(e => 'ERR:' + e)`);
  console.log('READ-ALL:', counts);
  const c1 = JSON.parse(counts);
  const ok1 = c1.ok && c1.partners === 5509 && c1.sanads === 5248 && c1.checks === 3000 && c1.wareMoves === 2102 && c1.treasuries === 600 && c1.petty === 62 && c1.productions === 20 && c1.checkbooks === 20;
  console.log('MISSION-TRUTH:', ok1 ? 'PASS' : 'FAIL');

  /* ۲ — apply واقعی از رندرر (رکورد آزمونی — نه دادهٔ مأموریت) */
  const stamp = new Date().toISOString();
  const rec = { id: 'w10-live-test', code: 'W10-TEST', title: 'آزمون زنده موج ۱۰', type: 'customer', nationalId: '6269999999999', phone: '', address: '' };
  const applyRes = await evalJs(`window.tarazmanDB.apply({ upserts: { partners: [{ id: 'w10-live-test', ord: 999999, payload: ${JSON.stringify(JSON.stringify(rec))}, proj: { date: null, kind: 'customer', no: 'W10-TEST', ref1: '6269999999999', ref2: null } }] }, deletes: [], objs: {}, stamp: { appVersion: '8.0.0', schemaVersion: 7, savedAt: ${JSON.stringify(stamp)}, instanceId: 'w10-live' } }).then(r => JSON.stringify(r)).catch(e => 'ERR:' + e)`);
  console.log('APPLY:', applyRes);
  const c2 = await evalJs(`window.tarazmanDB.readAll().then(r => JSON.stringify({ partners: r.counts.partners, stamp: r.stamp && r.stamp.savedAt }))`);
  console.log('AFTER-APPLY:', c2);
  const c2p = JSON.parse(c2);
  console.log('LIVE-WRITE:', (c2p.partners === 5510 && c2p.stamp === stamp) ? 'PASS' : 'FAIL');

  /* ۳ — پاک‌سازی */
  const cleanRes = await evalJs(`window.tarazmanDB.apply({ upserts: {}, deletes: { partners: ['w10-live-test'] }, objs: {}, stamp: { appVersion: '8.0.0', schemaVersion: 7, savedAt: ${JSON.stringify(new Date().toISOString())}, instanceId: 'w10-live' } }).then(r => JSON.stringify(r)).catch(e => 'ERR:' + e)`);
  console.log('CLEAN:', cleanRes);
  const c3 = await evalJs(`window.tarazmanDB.readAll().then(r => r.counts.partners)`);
  console.log('CLEAN-VERIFIED:', c3 === 5509 ? 'PASS (partners=5509)' : 'FAIL partners=' + c3);

  /* ۴ — خروج تمیز */
  await c.send('Browser.close').catch(() => c.send('Page.close').catch(() => {}));
  console.log('CLOSE-REQUESTED — watching graceful shutdown (checkpoint + db.close)');
  process.exit(ok1 ? 0 : 1);
})().catch((e) => { console.error('LIVE-VERIFY-ERROR', e && e.message); process.exit(1); });
