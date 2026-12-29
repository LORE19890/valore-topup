'use strict';
const BASE = 'http://127.0.0.1:3000';
let jar = '';
const results = [];
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra: extra === undefined ? '' : JSON.stringify(extra) });
}
async function call(method, path, body, cookie) {
  const headers = { 'content-type': 'application/json' };
  if (jar || cookie) headers.cookie = 'valore_sid=' + (cookie || jar);
  const r = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const sc = r.headers.get('set-cookie');
  if (sc && /valore_sid=([^;]+)/.exec(sc)) jar = RegExp.$1;
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch (e) { }
  return { status: r.status, body: j };
}
const post = (path, body) => call('POST', path, body);
const get = (path, cookie) => call('GET', path, undefined, cookie);

(async () => {
  // register customer
  let r = await post('/api/register', { name: 'Admin Tester', phone: '08039998888', password: 'secret1', pin: '5678', deviceId: 'devB' });
  check('register', r.status === 201, r);
  r = await post('/api/login', { phone: '08039998888', password: 'secret1', deviceId: 'devB' });
  check('login ok', r.status === 200 && r.body.ok, r);
  const custCookie = jar;
  // fund
  r = await post('/api/funding', { amountNaira: 50000, method: 'Paystack' });
  check('funding', r.status === 201, r);
  const fid = r.body.funding.id;
  r = await call('POST', `/api/funding/${fid}/confirm`, { method: 'Paystack' });
  check('funding confirmed', r.status === 200, r);
  // data order (MTN 1GB 350) -> pending
  r = await post('/api/purchase/data', { network: 'MTN', planId: 'mtn-1', phone: '08039998888' });
  check('data order', r.status === 201, r);
  const orderId = r.body.transaction.id;
  // gift card code sale (Steam UK 20)
  const code = 'S' + 'B'.repeat(14);
  r = await post('/api/giftcards', { brand: 'Steam', country: 'UK', faceValue: 20, quantity: 1, cardCode: code });
  check('giftcard sale', r.status === 201 && r.body.trade.status === 'pending', r);
  // admin setup
  r = await post('/api/admin/setup', { email: 'owner@valore.topup', password: 'adminpass1' });
  check('admin setup', r.status === 201, r);
  r = await post('/api/admin/login', { email: 'owner@valore.topup', password: 'adminpass1' });
  check('admin login', r.status === 200, r);
  // order still pending -> mark failed (refund 350)
  r = await post('/api/admin/transactions/' + orderId + '/decision', { status: 'failed' });
  check('order failed', r.status === 200 && r.body.transaction.status === 'failed', r);
  r = await get('/api/me/wallet', custCookie);
  check('cust balance back to 50000', r.body && r.body.balanceNaira === 50000, r.body && r.body.balanceNaira);
  // set vtpass api key (no pending orders now)
  r = await post('/api/admin/settings', { vtpassApiKey: 'vt-key-123' });
  check('set vtpass key', r.status === 200, r);
  // set prestit keys -> code giftcard completes
  r = await post('/api/admin/settings', { prestoApiKey: 'pk', prestoSecretKey: 'sk' });
  check('set presto keys', r.status === 200, r);
  r = await get('/api/admin/giftcards');
  check('giftcard completed', r.body.giftCards[0].status === 'completed', r.body.giftCards && r.body.giftCards[0]);
  // payout: Steam UK customer rate 1111 * 20 = 22220 -> balance 50000+22220=72220
  r = await get('/api/me/wallet', custCookie);
  check('cust balance 72220', r.body && r.body.balanceNaira === 72220, r.body && r.body.balanceNaira);
  // change product price
  r = await post('/api/admin/products', { id: 'mtn-1', priceNaira: 400 });
  check('price change ok', r.status === 200, r);
  r = await get('/api/bootstrap');
  const mt1 = r.body.products.find((p) => p.id === 'mtn-1');
  check('price updated to 400', mt1 && mt1.priceNaira === 400, mt1);
  // change spread to 6
  r = await post('/api/admin/settings', { spread: 6 });
  check('spread 6', r.status === 200 && r.body.settings.spread === 6, r);
  r = await get('/api/admin/giftcard-rates');
  check('apple usa customer rate 1081', r.body.rates['Apple / iTunes'].USA.customer === 1081, r.body.rates['Apple / iTunes'] && r.body.rates['Apple / iTunes'].USA);
  // admin log has entries
  r = await get('/api/admin/log');
  check('admin log entries', r.body.log.length >= 4, r.body.log && r.body.log.length);
  // alerts
  r = await get('/api/admin/alerts');
  check('alerts exist', r.body.alerts.length >= 1, r.body.alerts && r.body.alerts.length);

  let fail = 0;
  for (const x of results) {
    if (!x.ok) fail++;
    console.log((x.ok ? 'PASS' : 'FAIL') + ' - ' + x.name + (x.ok ? '' : ' :: ' + x.extra));
  }
  console.log(fail === 0 ? 'ALL PASS' : fail + ' FAILURES');
  process.exit(fail === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
