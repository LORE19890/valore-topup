'use strict';
const BASE = 'http://127.0.0.1:3000';
let jar = '';
const results = [];
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra: extra === undefined ? '' : JSON.stringify(extra) });
}
async function call(method, path, body, withAuth) {
  const headers = { 'content-type': 'application/json' };
  if (jar) headers.cookie = 'valore_sid=' + jar;
  if (withAuth) { /* cookie already set */ }
  const r = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const sc = r.headers.get('set-cookie');
  if (sc && /valore_sid=([^;]+)/.exec(sc)) jar = RegExp.$1;
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch (e) { /* text */ }
  return { status: r.status, body: j, text: t };
}
const post = (path, body) => call('POST', path, body);
const get = (path) => call('GET', path);

(async () => {
  // 1. bootstrap
  let r = await get('/api/bootstrap');
  check('bootstrap 200', r.status === 200, r);
  check('bootstrap has products', r.body && Array.isArray(r.body.products) && r.body.products.length > 0, r.body && r.body.products && r.body.products.length);
  check('bootstrap gift brands', r.body && r.body.giftBrands.join() === 'Apple / iTunes,Steam,Razer Gold,Amazon,Google Play', r.body && r.body.giftBrands);
  check('bootstrap apple usa customer rate 1092', r.body && r.body.giftRates['Apple / iTunes']['USA'].customer === 1092, r.body && r.body.giftRates['Apple / iTunes'] && r.body.giftRates['Apple / iTunes'].USA);
  check('bootstrap spread 5', r.body && r.body.settings.spread === 5, r.body && r.body.settings);

  // 2. register
  r = await post('/api/register', { name: 'Test User', phone: '08031234567', password: 'secret1', pin: '5678', deviceId: 'devA' });
  check('register ok', r.status === 201 && r.body.ok, r);
  check('register me role customer', r.body && r.body.me && r.body.me.role === 'customer', r.body && r.body.me);

  // 3. login without device id -> OTP
  r = await post('/api/login', { phone: '08031234567', password: 'secret1' });
  check('login new device needsOtp', r.status === 200 && r.body.needsOtp === true, r);
  check('login otp shown', typeof r.body.otp === 'string' && r.body.otp.length === 6, r.body && r.body.otp);

  // verify login
  r = await post('/api/login/verify', { phone: '08031234567', code: r.body.otp });
  check('login verify ok', r.status === 200 && r.body.ok, r);

  // 4. wallet empty
  r = await get('/api/me/wallet');
  check('wallet 0', r.status === 200 && r.body.balanceNaira === 0, r.body);

  // 5. funding + provider confirm
  r = await post('/api/funding', { amountNaira: 50000, method: 'Paystack' });
  check('funding created', r.status === 201 && r.body.ok, r);
  const fid = r.body.funding && r.body.funding.id;
  r = await post('/api/funding/' + fid + '/confirm', { method: 'Paystack' });
  check('funding confirmed', r.status === 200 && r.body.ok, r);
  r = await get('/api/me/wallet');
  check('wallet 50000', r.body && r.body.balanceNaira === 50000, r.body);

  // double confirm should fail
  r = await post('/api/funding/' + fid + '/confirm', { method: 'Paystack' });
  check('double confirm rejected', r.status === 409, r);

  // 6. purchase data below 10000 (no pin needed)
  r = await post('/api/purchase/data', { network: 'MTN', planId: 'mtn-1', phone: '08031234567' });
  check('data purchase ok', r.status === 201 && r.body.ok, r);
  check('data pending', r.body && r.body.transaction && r.body.transaction.status === 'pending', r.body && r.body.transaction);

  // purchase >= 10000 without pin -> error
  r = await post('/api/purchase/data', { network: 'MTN', planId: 'mtn-8', phone: '08031234567' });
  check('pin required for 10000', r.status === 400 && /transaction PIN/.test(r.body.error), r.body);

  // with pin
  r = await post('/api/purchase/data', { network: 'MTN', planId: 'mtn-8', phone: '08031234567', pin: '5678' });
  check('data purchase with pin ok', r.status === 201 && r.body.ok, r);

  // 7. gift card code sale (no presto keys -> pending)
  const code = 'X' + 'A'.repeat(15);
  r = await post('/api/giftcards', { brand: 'Apple / iTunes', country: 'USA', faceValue: 50, quantity: 1, cardCode: code });
  check('giftcard sale ok', r.status === 201 && r.body.ok, r);
  check('giftcard pending (no prestmit keys)', r.body && r.body.trade && r.body.trade.status === 'pending', r.body && r.body.trade);
  check('giftcard payout 50*1092', r.body && r.body.trade && r.body.trade.payoutNaira === 54600, r.body && r.body.trade && r.body.trade.payoutNaira);
  check('giftcard commission 50*(1150-1092)', r.body && r.body.trade && r.body.trade.commissionNaira === 2900, r.body && r.body.trade && r.body.trade.commissionNaira);
  // duplicate
  r = await post('/api/giftcards', { brand: 'Apple / iTunes', country: 'USA', faceValue: 50, quantity: 1, cardCode: code });
  check('duplicate code rejected', r.status === 409, r.body);
  // bad code length
  r = await post('/api/giftcards', { brand: 'Steam', country: 'UK', faceValue: 10, quantity: 1, cardCode: 'SHORT' });
  check('bad code length rejected', r.status === 400, r.body);

  // 8. withdrawal
  r = await post('/api/withdrawals', { amountNaira: 1000 });
  check('withdrawal ok', r.status === 201 && r.body.ok, r);

  // admin setup
  r = await post('/api/admin/setup', { email: 'owner@valore.topup', password: 'adminpass1' });
  check('admin setup ok', r.status === 201 && r.body.ok, r);
  // admin login
  r = await post('/api/admin/login', { email: 'owner@valore.topup', password: 'adminpass1' });
  check('admin login ok', r.status === 200 && r.body.ok, r);
  // admin wrong email
  r = await post('/api/admin/login', { email: 'nobody@valore.topup', password: 'x' });
  check('admin wrong email message', r.status === 401 && r.body.error === 'That is not the admin email.', r.body);

  // admin endpoints
  r = await get('/api/admin/giftcards');
  check('admin sees giftcards', r.status === 200 && r.body.giftCards.length === 1, r.body);
  r = await get('/api/admin/withdrawals');
  check('admin sees withdrawals', r.status === 200 && r.body.withdrawals.length === 1, r.body);
  r = await get('/api/admin/funding');
  check('admin sees funding', r.status === 200 && r.body.funding.length === 1, r.body);
  r = await get('/api/admin/log');
  check('admin log has entries', r.status === 200 && r.body.log.length >= 1, r.body);
  r = await get('/api/admin/alerts');
  check('alerts exist', r.status === 200 && r.body.alerts.length >= 1, r.body);

  // admin password change
  r = await post('/api/admin/password', { currentPassword: 'adminpass1', newPassword: 'newadminpass1' });
  check('admin password change', r.status === 200 && r.body.ok, r);

  // 10. admin: wrong password twice -> pause; read code from db
  r = await post('/api/admin/login', { email: 'owner@valore.topup', password: 'wrong1' });
  check('admin wrong pw 1', r.status === 401, r.body);
  r = await post('/api/admin/login', { email: 'owner@valore.topup', password: 'wrong2' });
  check('admin wrong pw 2 -> pause', r.status === 429, r.body);
  // read db for code
  const fs = require('fs');
  const db = JSON.parse(fs.readFileSync('valore/data/db.json', 'utf8'));
  const ch = Object.values(db.otpChallenges).find((x) => x.purpose === 'admin-otp');
  check('admin otp challenge stored', !!ch, Object.keys(db.otpChallenges));
  r = await post('/api/admin/login/verify', { code: ch ? ch.code : '000000' });
  check('admin verify code ok', r.status === 200 && r.body.ok, r);

  // print results
  let fail = 0;
  for (const x of results) {
    if (!x.ok) fail++;
    console.log((x.ok ? 'PASS' : 'FAIL') + ' - ' + x.name + (x.ok ? '' : ' :: ' + x.extra));
  }
  console.log(fail === 0 ? 'ALL PASS' : fail + ' FAILURES');
  process.exit(fail === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
