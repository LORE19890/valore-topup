'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  NETWORKS, DATA_PLANS, AIRTIME_AMOUNTS, DISCOS, ELECTRICITY_AMOUNTS,
  CABLE_PACKAGES, GIFT_BRANDS, GIFT_COUNTRIES, GIFT_CODE_RULES, GIFT_RATES_RAW, customerRate,
} = require('./data');
const {
  hashSecret, verifySecret, normalizePhone, isNigerianPhone, isEmail,
  randomDigits, randomHex, makeRef,
} = require('./util');
const store = require('./store');
const { createSession, destroyOwnerSessions, UPLOAD_DIR } = store;
const vtpass = require('./vtpass');
const { AIRTIME_SERVICE, DATA_SERVICE, DISCO_SERVICE, CABLE_SERVICE, CABLE_VARIATION } = require('./vtpassmap');
const notify = require('./notify');

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_MS = 15 * 60 * 1000;
const ADMIN_MAX_WRONG = 2;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const PURCHASE_TYPES = ['data', 'airtime', 'electricity', 'cable'];
const PAYMENT_METHODS = ['Paystack', 'Flutterwave', 'Monnify'];
const CABLE_PROVIDERS = ['DSTV', 'GOtv', 'Startimes'];
const BIG_WITHDRAWAL_NGN = 50000;

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function fail(res, status, error, extra) {
  return send(res, status, { error, ...(extra || {}) });
}

function nairaFmt(n) {
  return '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');
}

function maskSecret(v) {
  const s = String(v || '');
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return '••••' + s.slice(-4);
}

function isMaskedValue(v) {
  const s = String(v == null ? '' : v).trim();
  return !s || /^•+/.test(s);
}

function sessionCookie(token, secure) {
  const base = `valore_sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 3600}`;
  return secure ? `${base}; Secure` : base;
}

function clearCookie(secure) {
  return `valore_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}

function publicCustomer(c) {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    balanceNaira: c.balanceNaira,
    status: c.status,
    hasPin: !!c.pin,
    createdAt: c.createdAt,
  };
}

function publicFunding(f) {
  return {
    id: f.id,
    ref: f.ref,
    amountNaira: f.amountNaira,
    method: f.method,
    status: f.status,
    createdAt: f.createdAt,
    creditedAt: f.creditedAt || null,
    providerRef: f.providerRef || null,
  };
}

function publicWithdrawal(w) {
  return {
    id: w.id,
    amountNaira: w.amountNaira,
    status: w.status,
    createdAt: w.createdAt,
    paidAt: w.paidAt || null,
  };
}

function publicGiftCard(g) {
  return {
    id: g.id,
    kind: g.kind,
    brand: g.brand,
    country: g.country,
    faceValue: g.faceValue,
    quantity: g.quantity,
    status: g.status,
    payoutNaira: g.payoutNaira,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
    completedAt: g.completedAt || null,
  };
}

function ownerGiftCard(db, g) {
  const c = db.customers.find((x) => x.id === g.customerId) || null;
  const out = { ...g, customer: c ? publicCustomer(c) : null, photoUrl: g.fileName ? `/api/admin/uploads/${g.fileName}` : null };
  delete out.cardCodeNormalized;
  delete out.fileName;
  return out;
}

function cleanDeviceId(value) {
  const s = String(value == null ? '' : value).trim();
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : '';
}

function getAuth(ctx) {
  const { db, cookies } = ctx;
  const token = cookies.valore_sid;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  if (!Object.prototype.hasOwnProperty.call(db.sessions, token)) return null;
  const s = db.sessions[token];
  if (!s) return null;
  if (s.expiresAt < Date.now()) {
    delete db.sessions[token];
    return null;
  }
  if (s.role === 'owner') {
    if (!db.owner) return null;
    return { role: 'owner', owner: db.owner, token };
  }
  const c = db.customers.find((x) => x.id === s.userId);
  if (!c) return null;
  return { role: 'customer', customer: c, token };
}

function meView(auth) {
  if (!auth) return { role: null };
  if (auth.role === 'owner') {
    return { role: 'owner', owner: { name: auth.owner.name, email: auth.owner.email } };
  }
  return { role: 'customer', account: publicCustomer(auth.customer) };
}

function addTx(db, data) {
  const now = Date.now();
  const tx = { id: db.nextIds.transaction++, createdAt: now, updatedAt: now, status: 'pending', refunded: false, ...data };
  if (!tx.details || typeof tx.details !== 'object') tx.details = {};
  db.transactions.push(tx);
  return tx;
}

function logAction(db, action, detail, actor) {
  db.adminLog.push({ id: db.nextIds.adminlog++, at: Date.now(), actor: actor || 'Sonitex', action, detail: detail || '' });
}

function addAlert(db, kind, message) {
  db.alerts.push({ id: db.nextIds.alert++, at: Date.now(), kind, message });
}

function minutesLeft(until) {
  return Math.max(1, Math.ceil((until - Date.now()) / 60000));
}

function notEnough(c, costNaira) {
  return `Not enough wallet balance. You have ${nairaFmt(c.balanceNaira)} but this costs ${nairaFmt(costNaira)}. Add money in the Wallet tab first.`;
}

function lagosDayKey(ts) {
  return new Date(Number(ts) + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* configuration, keys and pricing                                     */
/* ------------------------------------------------------------------ */

function envVtpass() {
  return {
    vtpassApiKey: String(process.env.VTPASS_API_KEY || '').trim(),
    vtpassSecretKey: String(process.env.VTPASS_SECRET_KEY || '').trim(),
    vtpassPublicKey: String(process.env.VTPASS_PUBLIC_KEY || '').trim(),
    vtpassBaseUrl: String(process.env.VTPASS_BASE_URL || '').trim(),
  };
}

function effectiveVtpass(db) {
  const env = envVtpass();
  const s = (db && db.settings) || {};
  return {
    vtpassApiKey: env.vtpassApiKey || String(s.vtpassApiKey || '').trim(),
    vtpassSecretKey: env.vtpassSecretKey || String(s.vtpassSecretKey || '').trim(),
    vtpassPublicKey: env.vtpassPublicKey || String(s.vtpassPublicKey || '').trim(),
    vtpassBaseUrl: env.vtpassBaseUrl || String(s.vtpassBaseUrl || '').trim() || 'https://vtpass.com/api',
  };
}

function vtpassReady(db) {
  const s = effectiveVtpass(db);
  return !!(s.vtpassApiKey && s.vtpassSecretKey && s.vtpassPublicKey);
}

function prestmitReady(db) {
  const s = (db && db.settings) || {};
  return !!(String(s.prestoApiKey || '').trim() && String(s.prestoSecretKey || '').trim());
}

function syncVtpass(db) {
  // Never copy environment keys into db.settings — they stay server-side only.
  vtpass.setSettings(effectiveVtpass(db));
}

function paymentProviders() {
  return {
    Paystack: !!String(process.env.PAYSTACK_SECRET_KEY || '').trim(),
    Flutterwave: !!String(process.env.FLUTTERWAVE_WEBHOOK_HASH || '').trim(),
    Monnify: !!String(process.env.MONNIFY_SECRET_KEY || '').trim(),
  };
}

function publicSettings(db) {
  const s = db.settings || {};
  return {
    supportEmail: s.supportEmail || 'valoretopup@gmail.com',
    supportPhone: s.supportPhone || '',
    services: {
      vtpass: vtpassReady(db),
      prestmit: prestmitReady(db),
      payments: paymentProviders(),
      email: notify.emailServiceReady(),
      sms: notify.smsServiceReady(),
    },
  };
}

function adminSettingsView(db) {
  const s = db.settings || {};
  const env = envVtpass();
  const vtApi = env.vtpassApiKey || String(s.vtpassApiKey || '');
  const vtSecret = env.vtpassSecretKey || String(s.vtpassSecretKey || '');
  const vtPublic = env.vtpassPublicKey || String(s.vtpassPublicKey || '');
  return {
    spread: getSpread(db),
    supportEmail: s.supportEmail || 'valoretopup@gmail.com',
    supportPhone: s.supportPhone || '',
    vtpassApiKey: maskSecret(vtApi),
    vtpassSecretKey: maskSecret(vtSecret),
    vtpassPublicKey: maskSecret(vtPublic),
    vtpassBaseUrl: effectiveVtpass(db).vtpassBaseUrl,
    vtpassFromEnv: !!(env.vtpassApiKey || env.vtpassSecretKey || env.vtpassPublicKey),
    vtpassConfigured: vtpassReady(db),
    vtpassSavedInDb: !!(String(s.vtpassApiKey || '').trim() || String(s.vtpassSecretKey || '').trim() || String(s.vtpassPublicKey || '').trim()),
    prestoApiKey: maskSecret(s.prestoApiKey),
    prestoSecretKey: maskSecret(s.prestoSecretKey),
    prestmitConfigured: prestmitReady(db),
    prestmitSavedInDb: !!(String(s.prestoApiKey || '').trim() || String(s.prestoSecretKey || '').trim()),
    paymentProviders: paymentProviders(),
    emailConfigured: notify.emailServiceReady(),
    smsConfigured: notify.smsServiceReady(),
  };
}

function getSpread(db) {
  const n = Number(db && db.settings ? db.settings.spread : 5);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 5;
}

function priceOverrides(db) {
  const p = db && db.settings && db.settings.priceOverrides;
  return p && typeof p === 'object' ? p : {};
}

function effectivePrice(db, id, basePrice) {
  const v = Number(priceOverrides(db)[id]);
  return Number.isInteger(v) && v > 0 ? v : basePrice;
}

function dataPlansView(db) {
  return DATA_PLANS.map((p) => ({
    ...p,
    priceNaira: effectivePrice(db, p.id, p.basePriceNaira),
  }));
}

function cablePackagesView(db) {
  return CABLE_PACKAGES.map((p) => ({
    ...p,
    priceNaira: effectivePrice(db, p.id, p.basePriceNaira),
  }));
}

function buildProducts(db, forAdmin) {
  const list = [];
  for (const p of dataPlansView(db)) {
    list.push({
      id: p.id, kind: 'data', label: `${p.network} ${p.size} (30 days)`,
      priceNaira: p.priceNaira, ...(forAdmin ? { basePriceNaira: p.basePriceNaira, isOverride: p.priceNaira !== p.basePriceNaira } : {}),
    });
  }
  for (const a of AIRTIME_AMOUNTS) {
    const price = effectivePrice(db, `airtime-${a}`, a);
    list.push({
      id: `airtime-${a}`, kind: 'airtime', label: `Airtime ₦${a.toLocaleString('en-NG')}`, faceValueNaira: a,
      priceNaira: price, ...(forAdmin ? { basePriceNaira: a, isOverride: price !== a } : {}),
    });
  }
  for (const a of ELECTRICITY_AMOUNTS) {
    const price = effectivePrice(db, `elec-${a}`, a);
    list.push({
      id: `elec-${a}`, kind: 'electricity', label: `Electricity token ₦${a.toLocaleString('en-NG')}`, faceValueNaira: a,
      priceNaira: price, ...(forAdmin ? { basePriceNaira: a, isOverride: price !== a } : {}),
    });
  }
  for (const p of cablePackagesView(db)) {
    list.push({
      id: p.id, kind: 'cable', label: `${p.provider} ${p.name} (1 month)`,
      priceNaira: p.priceNaira, ...(forAdmin ? { basePriceNaira: p.basePriceNaira, isOverride: p.priceNaira !== p.basePriceNaira } : {}),
    });
  }
  return list;
}

function findProduct(db, id) {
  return buildProducts(db).find((x) => x.id === id) || null;
}

/* ------------------------------------------------------------------ */
/* gift cards                                                          */
/* ------------------------------------------------------------------ */

function getGiftRate(db, brand, country) {
  const rates = (db.settings && db.settings.giftRates) || GIFT_RATES_RAW;
  let v = rates[brand] && rates[brand][country];
  if (v === undefined || v === null) v = (GIFT_RATES_RAW[brand] && GIFT_RATES_RAW[brand][country]) || null;
  if (Array.isArray(v)) v = v[0];
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function giftRatesView(db) {
  const spread = getSpread(db);
  const out = {};
  for (const brand of GIFT_BRANDS) {
    out[brand] = {};
    for (const country of GIFT_COUNTRIES) {
      const prestmit = getGiftRate(db, brand, country);
      if (prestmit == null) { out[brand][country] = { prestmit: null, customer: null }; continue; }
      out[brand][country] = { prestmit, customer: customerRate(prestmit, spread) };
    }
  }
  return out;
}

// What visitors and customers may see: only their payout rate per $1.
// The Prestmit rate and the owner's spread stay private on the server/admin.
function publicGiftRates(db) {
  const spread = getSpread(db);
  const out = {};
  for (const brand of GIFT_BRANDS) {
    out[brand] = {};
    for (const country of GIFT_COUNTRIES) {
      const prestmit = getGiftRate(db, brand, country);
      out[brand][country] = prestmit == null ? null : customerRate(prestmit, spread);
    }
  }
  return out;
}

function confirmGiftCard(db, trade) {
  if (!trade || trade.status !== 'pending') return false;
  trade.status = 'completed';
  trade.completedAt = Date.now();
  trade.updatedAt = trade.completedAt;
  if (!trade.payoutCredited) {
    const c = db.customers.find((x) => x.id === trade.customerId);
    if (c) {
      c.balanceNaira += trade.payoutNaira;
      trade.payoutCredited = true;
      addTx(db, {
        customerId: c.id, type: 'giftcard', status: 'completed', direction: 'credit',
        amountNaira: trade.payoutNaira,
        description: `Gift card sale #${trade.id}: ${trade.brand} ${trade.country} $${trade.faceValue} ×${trade.quantity}`,
        details: { giftCardId: trade.id, brand: trade.brand, country: trade.country, faceValue: trade.faceValue, quantity: trade.quantity },
      });
      addAlert(db, 'balance', `Gift card payout of ${nairaFmt(trade.payoutNaira)} credited to ${c.name}.`);
    }
  }
  return true;
}

function rejectGiftCard(db, trade) {
  if (!trade || trade.status !== 'pending') return false;
  trade.status = 'rejected';
  trade.rejectedAt = Date.now();
  trade.updatedAt = trade.rejectedAt;
  return true;
}

/* ------------------------------------------------------------------ */
/* OTP challenges (hashed)                                             */
/* ------------------------------------------------------------------ */

function deleteChallenge(db, ch) {
  if (ch && ch.id && db.otpChallenges[ch.id]) delete db.otpChallenges[ch.id];
}

function createOtpChallenge(db, fields, code) {
  for (const [key, ch] of Object.entries(db.otpChallenges || {})) {
    if (!ch || ch.expiresAt <= Date.now()) delete db.otpChallenges[key];
  }
  const id = `otp-${Date.now()}-${randomHex(4)}`;
  db.otpChallenges[id] = {
    id,
    ...fields,
    codeHash: hashSecret(code),
    attempts: 0,
    createdAt: Date.now(),
    expiresAt: Date.now() + OTP_TTL_MS,
  };
  return db.otpChallenges[id];
}

function checkOtp(db, ch, code) {
  if (!ch) return { ok: false, missing: true, remaining: 0 };
  if (ch.expiresAt <= Date.now()) {
    deleteChallenge(db, ch);
    return { ok: false, expired: true, remaining: 0 };
  }
  const clean = String(code == null ? '' : code).trim();
  if (!/^\d{6}$/.test(clean)) return { ok: false, badFormat: true, remaining: Math.max(0, OTP_MAX_ATTEMPTS - (ch.attempts || 0)) };
  if (!verifySecret(clean, ch.codeHash)) {
    ch.attempts = (ch.attempts || 0) + 1;
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - ch.attempts);
    if (remaining === 0) deleteChallenge(db, ch);
    return { ok: false, wrong: true, remaining, locked: remaining === 0 };
  }
  return { ok: true, remaining: 0 };
}

function otpErrorMessage(result) {
  if (result.expired) return 'That code has expired. Request a new code and try again.';
  if (result.badFormat) return 'Enter the 6-digit verification code.';
  if (result.locked) return 'Too many wrong codes. Wait for the pause to end, then log in again.';
  if (result.wrong) return `The code is incorrect. ${result.remaining} attempt(s) left.`;
  if (result.missing) return 'No verification code is pending.';
  return 'The code is incorrect.';
}

function clearChallenges(db, predicate) {
  for (const [key, ch] of Object.entries(db.otpChallenges || {})) {
    if (!ch || !predicate || predicate(ch)) delete db.otpChallenges[key];
  }
}

/* ------------------------------------------------------------------ */
/* transaction PIN (required for purchases of ₦10,000 and above)       */
/* ------------------------------------------------------------------ */

function checkPin(c, pin) {
  if (!c.pin) return { status: 400, error: 'Set your 4-digit transaction PIN in the Wallet before buying ₦10,000 or more.' };
  if (c.pinLockedUntil && c.pinLockedUntil > Date.now()) {
    return { status: 429, error: `Too many wrong PIN attempts. Try again in ${minutesLeft(c.pinLockedUntil)} minute(s).` };
  }
  const p = String(pin == null ? '' : pin).trim();
  if (!/^\d{4}$/.test(p)) return { status: 400, error: 'Enter your 4-digit transaction PIN to continue.' };
  if (!verifySecret(p, c.pin)) {
    c.pinFailed = (c.pinFailed || 0) + 1;
    if (c.pinFailed >= PIN_MAX_ATTEMPTS) {
      c.pinLockedUntil = Date.now() + PIN_LOCK_MS;
      c.pinFailed = 0;
      return { status: 429, error: 'Too many wrong PIN attempts. Purchases are locked for 15 minutes. Contact customer support if you forgot your PIN.' };
    }
    return { status: 400, error: `Incorrect transaction PIN. ${PIN_MAX_ATTEMPTS - c.pinFailed} attempt(s) left.` };
  }
  c.pinFailed = 0;
  return null;
}

function requirePinForPurchase(c, totalNaira, b) {
  if (totalNaira < 10000) return null;
  return checkPin(c, b ? b.pin : undefined);
}

/* ------------------------------------------------------------------ */
/* payment provider confirmations (webhooks)                           */
/* ------------------------------------------------------------------ */

function safeEqualStr(a, b) {
  const ba = Buffer.from(String(a == null ? '' : a));
  const bb = Buffer.from(String(b == null ? '' : b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function hmacHex(secret, raw, algo) {
  return crypto.createHmac(algo || 'sha512', String(secret)).update(String(raw)).digest('hex');
}

function findFundingByRef(db, ref) {
  const target = String(ref == null ? '' : ref).trim().toUpperCase();
  if (!target) return null;
  return db.funding.find((f) => String(f.ref || '').toUpperCase() === target) || null;
}

function confirmFunding(db, f, provider, info) {
  if (!f) return { ok: false, code: 'missing' };
  if (f.status === 'confirmed') return { ok: true, alreadyProcessed: true, funding: f };
  if (f.status !== 'pending') return { ok: false, code: 'not_pending' };
  const c = db.customers.find((x) => x.id === f.customerId);
  if (!c) {
    f.status = 'failed';
    f.failedReason = 'Customer account not found.';
    f.updatedAt = Date.now();
    return { ok: false, code: 'no_customer' };
  }
  const now = Date.now();
  f.status = 'confirmed';
  f.confirmedAt = now;
  f.creditedAt = now;
  f.updatedAt = now;
  f.provider = provider;
  f.providerRef = info && info.ref ? String(info.ref) : '';
  f.providerAmount = info && info.amount != null ? Number(info.amount) : f.amountNaira;
  c.balanceNaira += f.amountNaira;
  addTx(db, {
    customerId: c.id, type: 'funding', status: 'completed', direction: 'credit',
    amountNaira: f.amountNaira,
    description: `Wallet funding ${f.ref} confirmed by ${provider}`,
    details: { reference: f.ref, method: f.method, provider, providerRef: f.providerRef },
  });
  addAlert(db, 'balance', `Wallet funding of ${nairaFmt(f.amountNaira)} credited to ${c.name} — confirmed by ${provider}.`);
  return { ok: true, alreadyProcessed: false, funding: f };
}

async function handleWebhook(ctx, providerRaw) {
  const { db, body, req, res, rawBody } = ctx;
  const provider = String(providerRaw || '').toLowerCase();
  const raw = typeof rawBody === 'string' ? rawBody : JSON.stringify(body || {});
  const headers = req.headers || {};
  const payload = body && typeof body === 'object' ? body : {};

  if (provider === 'paystack') {
    const secret = String(process.env.PAYSTACK_SECRET_KEY || '').trim();
    if (!secret) return fail(res, 503, 'Paystack is not connected yet.');
    const expected = hmacHex(secret, raw, 'sha512');
    if (!safeEqualStr(expected, headers['x-paystack-signature'])) return fail(res, 401, 'Invalid Paystack signature.');
    if (payload.event !== 'charge.success') return send(res, 200, { ok: true, ignored: true });
    const data = payload.data || {};
    const f = findFundingByRef(db, data.reference);
    if (!f) return fail(res, 404, 'Unknown funding reference.');
    if (String(data.currency || 'NGN').toUpperCase() !== 'NGN') return fail(res, 400, 'Unexpected currency.');
    if (!(Number(data.amount) >= f.amountNaira * 100)) return fail(res, 400, 'Payment amount is less than the funding request.');
    const out = confirmFunding(db, f, 'Paystack', { ref: data.id || data.reference, amount: Number(data.amount) / 100 });
    if (!out.ok) return fail(res, out.code === 'not_pending' ? 409 : 404, 'This funding request cannot be confirmed.');
    store.save(db);
    return send(res, 200, { ok: true, alreadyProcessed: !!out.alreadyProcessed, funding: publicFunding(f) });
  }

  if (provider === 'flutterwave') {
    const hash = String(process.env.FLUTTERWAVE_WEBHOOK_HASH || '').trim();
    if (!hash) return fail(res, 503, 'Flutterwave is not connected yet.');
    if (!safeEqualStr(hash, headers['verif-hash'])) return fail(res, 401, 'Invalid Flutterwave signature.');
    const data = payload.data || payload;
    if (String(data.status || '') !== 'successful') return send(res, 200, { ok: true, ignored: true });
    const f = findFundingByRef(db, data.tx_ref || data.txRef || data.reference);
    if (!f) return fail(res, 404, 'Unknown funding reference.');
    if (String(data.currency || 'NGN').toUpperCase() !== 'NGN') return fail(res, 400, 'Unexpected currency.');
    if (!(Number(data.amount) >= f.amountNaira)) return fail(res, 400, 'Payment amount is less than the funding request.');
    const out = confirmFunding(db, f, 'Flutterwave', { ref: data.id || data.tx_ref || data.reference, amount: Number(data.amount) });
    if (!out.ok) return fail(res, out.code === 'not_pending' ? 409 : 404, 'This funding request cannot be confirmed.');
    store.save(db);
    return send(res, 200, { ok: true, alreadyProcessed: !!out.alreadyProcessed, funding: publicFunding(f) });
  }

  if (provider === 'monnify') {
    const secret = String(process.env.MONNIFY_SECRET_KEY || '').trim();
    if (!secret) return fail(res, 503, 'Monnify is not connected yet.');
    const expected = hmacHex(secret, raw, 'sha512');
    if (!safeEqualStr(expected, headers['monnify-signature'])) return fail(res, 401, 'Invalid Monnify signature.');
    if (payload.eventType !== 'SUCCESSFUL_TRANSACTION') return send(res, 200, { ok: true, ignored: true });
    const ev = payload.eventData || {};
    if (ev.paymentStatus && String(ev.paymentStatus).toUpperCase() !== 'PAID') return send(res, 200, { ok: true, ignored: true });
    const f = findFundingByRef(db, ev.paymentReference || ev.transactionReference || ev.reference);
    if (!f) return fail(res, 404, 'Unknown funding reference.');
    const amount = Number(ev.amountPaid != null ? ev.amountPaid : ev.amount);
    if (String(ev.currency || 'NGN').toUpperCase() !== 'NGN') return fail(res, 400, 'Unexpected currency.');
    if (!(amount >= f.amountNaira)) return fail(res, 400, 'Payment amount is less than the funding request.');
    const out = confirmFunding(db, f, 'Monnify', { ref: ev.transactionReference || ev.paymentReference, amount });
    if (!out.ok) return fail(res, out.code === 'not_pending' ? 409 : 404, 'This funding request cannot be confirmed.');
    store.save(db);
    return send(res, 200, { ok: true, alreadyProcessed: !!out.alreadyProcessed, funding: publicFunding(f) });
  }

  return fail(res, 404, 'Unknown payment provider.');
}

/* ------------------------------------------------------------------ */
/* VTpass order submission and refunds                                 */
/* ------------------------------------------------------------------ */

function findCustomerById(db, id) {
  return db.customers.find((x) => x.id === id) || null;
}

async function buildDataPayload(ctx, tx) {
  const d = tx.details || {};
  const plan = DATA_PLANS.find((x) => x && x.id === d.planId);
  const serviceID = d.network ? (DATA_SERVICE[d.network] || null) : null;
  if (!plan || !serviceID) return null;
  let variations;
  try {
    variations = await vtpass.getVariations(serviceID);
  } catch (err) {
    console.error('VTpass variation lookup failed for ' + serviceID + ':', err && err.message);
    return null;
  }
  // The VTpass bundle is always matched to the plan's original value, even
  // when the owner has changed the customer price in admin.
  const v = vtpass.pickVariation(variations, plan.basePriceNaira);
  if (!v) return null;
  return {
    request_id: vtpass.makeRequestId(),
    serviceID: serviceID,
    billersCode: d.phone,
    variation_code: vtpass.variationCodeOf(v),
    amount: plan.basePriceNaira,
    phone: d.phone,
  };
}

function buildAirtimePayload(ctx, tx) {
  const d = tx.details || {};
  const serviceID = d.network ? (AIRTIME_SERVICE[d.network] || null) : null;
  if (!serviceID) return null;
  return {
    request_id: vtpass.makeRequestId(),
    serviceID: serviceID,
    amount: d.amountNaira, // face value delivered, not the owner's custom price
    phone: d.phone,
  };
}

function buildElectricityPayload(ctx, tx) {
  const d = tx.details || {};
  const serviceID = d.disco ? (DISCO_SERVICE[d.disco] || null) : null;
  if (!serviceID) return null;
  let phone = d.phone || '';
  if (!phone) {
    const c = findCustomerById(ctx.db, tx.customerId);
    phone = c ? c.phone : '';
  }
  return {
    request_id: vtpass.makeRequestId(),
    serviceID: serviceID,
    billersCode: d.meterNumber,
    variation_code: 'prepaid',
    amount: d.amountNaira, // face value token amount
    phone: phone,
  };
}

function buildCablePayload(ctx, tx) {
  const d = tx.details || {};
  const provider = d.provider;
  const serviceID = provider ? (CABLE_SERVICE[provider] || null) : null;
  if (!serviceID) return null;
  const variation = d.packageId ? (CABLE_VARIATION[d.packageId] || null) : null;
  if (!variation) return null; // e.g. GOtv Smallie has no VTpass variation; owner handles it
  const pkg = CABLE_PACKAGES.find((x) => x.id === d.packageId);
  let phone = d.phone || '';
  if (!phone) {
    const c = findCustomerById(ctx.db, tx.customerId);
    phone = c ? c.phone : '';
  }
  const payload = {
    request_id: vtpass.makeRequestId(),
    serviceID: serviceID,
    billersCode: d.smartcardNumber,
    variation_code: variation,
    amount: pkg ? pkg.basePriceNaira : (d.basePriceNaira || tx.amountNaira || 0),
    phone: phone,
  };
  if (provider === 'DSTV' || provider === 'GOtv') {
    payload.subscription_type = 'change';
    payload.quantity = 1;
  }
  return payload;
}

function refundFailedPurchase(ctx, tx) {
  const db = ctx.db;
  const c = findCustomerById(db, tx.customerId);
  if (!c) return;
  c.balanceNaira += tx.amountNaira;
  addTx(db, {
    customerId: c.id, type: 'refund', status: 'completed', direction: 'credit',
    amountNaira: tx.amountNaira,
    description: `Refund for failed order #${tx.id}`,
    details: { orderId: tx.id },
  });
  addAlert(db, 'balance', `Order #${tx.id} failed — ${nairaFmt(tx.amountNaira)} refunded to ${c.name}.`);
}

// Mark a pending purchase failed and refund it exactly once.
function failPurchase(ctx, tx) {
  if (!tx || tx.status !== 'pending') return false;
  tx.status = 'failed';
  tx.updatedAt = Date.now();
  tx.failedAt = tx.updatedAt;
  if (!tx.refunded) {
    tx.refunded = true;
    tx.refundedAt = tx.updatedAt;
    refundFailedPurchase(ctx, tx);
  }
  return true;
}

// Apply a VTpass pay/requery result to the order transaction.
function applyVtpassResult(ctx, tx, payload, parsed) {
  if (!tx || tx.status !== 'pending') return;
  tx.updatedAt = Date.now();
  const sentRequestId = (payload && payload.request_id) || '';
  const vtInfo = {
    requestId: sentRequestId || parsed.requestId || '',
    transactionId: parsed.requestId || '',
    serviceId: (payload && payload.serviceID) || '',
    variationCode: (payload && payload.variation_code) || null,
  };
  if (!tx.details || typeof tx.details !== 'object') tx.details = {};

  if (parsed.status === 'delivered') {
    tx.status = 'delivered';
    tx.deliveredAt = tx.updatedAt;
    tx.details.vtpass = vtInfo;
    if (parsed.productName) tx.details.vtpass.productName = parsed.productName;
    if (parsed.purchasedCode) tx.details.vtpass.purchasedCode = parsed.purchasedCode;
    if (parsed.token) tx.details.vtpass.token = parsed.token;
    if (tx.type === 'electricity') {
      tx.token = parsed.token || parsed.purchasedCode || '';
    }
  } else if (parsed.status === 'pending') {
    tx.status = 'pending';
    tx.details.vtpass = vtInfo;
  } else {
    tx.details.vtpass = {
      ...vtInfo,
      failedCode: parsed.code || '',
      message: parsed.message || '',
    };
    failPurchase(ctx, tx);
  }
}

// Send one order to VTpass. buildPayload(ctx, tx) returns the pay payload
// (async for data, which needs the variation list first).
async function submitVtpassOrder(ctx, tx, buildPayload) {
  if (!vtpassReady(ctx.db)) return 'not_configured';
  let payload = null;
  try {
    payload = await buildPayload(ctx, tx);
  } catch (err) {
    console.error('VTpass order setup failed:', err && err.message);
    return 'setup_failed';
  }
  if (!payload) return 'manual'; // no matching VTpass variation: leave it pending for the owner
  try {
    const res = await vtpass.pay(payload);
    const parsed = vtpass.parsePurchase(res);
    applyVtpassResult(ctx, tx, payload, parsed);
    return 'sent';
  } catch (err) {
    console.error('VTpass pay failed:', err && (err.message || err));
    // Keep the order pending and remember our request id so the owner can
    // requery it later.
    if (tx && tx.status === 'pending') {
      if (!tx.details) tx.details = {};
      tx.details.vtpass = {
        requestId: payload.request_id,
        serviceId: payload.serviceID,
        variationCode: payload.variation_code || null,
      };
    }
    return 'send_error';
  }
}

function purchaseMessage(label, tx, mode) {
  if (tx.status === 'delivered') return `${label} order delivered through VTpass.`;
  if (tx.status === 'failed') return `${label} order failed at VTpass — the money was refunded to your wallet.`;
  if (mode === 'not_configured') return `${label} order recorded as pending — it will be completed once VTpass is connected.`;
  if (mode === 'sent') return `${label} order is pending — VTpass will confirm it shortly.`;
  if (mode === 'send_error') return `${label} order is pending — VTpass has not confirmed yet; support will check it.`;
  return `${label} order recorded as pending — it will be completed manually by support.`;
}

/* ------------------------------------------------------------------ */
/* main handler                                                        */
/* ------------------------------------------------------------------ */

async function handleApi(ctx) {
  const { req, res, method, path: p, body, db, save, secure } = ctx;
  syncVtpass(db);
  const auth = getAuth(ctx);
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};

  /* ---------------------------- bootstrap --------------------------- */
  if (method === 'GET' && p === '/api/bootstrap') {
    return send(res, 200, {
      ok: true,
      products: buildProducts(db),
      dataPlans: dataPlansView(db),
      airtimeAmounts: AIRTIME_AMOUNTS,
      discos: DISCOS,
      electricityAmounts: ELECTRICITY_AMOUNTS,
      cablePackages: cablePackagesView(db),
      giftBrands: GIFT_BRANDS,
      giftCountries: GIFT_COUNTRIES,
      giftRates: publicGiftRates(db),
      giftCodeRules: GIFT_CODE_RULES,
      settings: publicSettings(db),
      adminConfigured: !!db.owner,
      me: meView(auth),
    });
  }

  /* ---------------------------- payment provider webhooks ---------- */
  let m = p.match(/^\/api\/(?:payments\/webhook|webhooks)\/([a-zA-Z]+)$/);
  if (m && method === 'POST') {
    return handleWebhook(ctx, m[1]);
  }

  // Old public confirmation route: permanently refuse. Only a signed payment
  // provider webhook can credit a wallet.
  if (/^\/api\/funding\/\d+\/(confirm|reject)$/.test(p)) {
    return fail(res, 403, 'Wallet funding is credited only when the payment provider confirms it. Manual confirmation is not allowed.');
  }

  /* ---------------------------- admin auth ------------------------- */
  if (method === 'POST' && p === '/api/admin/setup') {
    if (db.owner) return fail(res, 409, 'An owner account already exists. Log in instead.');
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!isEmail(email)) return fail(res, 400, 'Enter a valid admin email address.');
    if (password.length < 8) return fail(res, 400, 'Use an admin password of at least 8 characters.');
    db.owner = {
      name: 'Sonitex',
      email,
      password: hashSecret(password),
      failedLogins: 0,
      lockedUntil: 0,
      createdAt: Date.now(),
    };
    const token = createSession(db, 'owner', email);
    logAction(db, 'admin.setup', `Admin email ${email} set; admin password created.`);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 201, { ok: true, message: 'Admin setup complete.', me: meView({ role: 'owner', owner: db.owner }) });
  }

  if (method === 'POST' && p === '/api/admin/login') {
    if (!db.owner) return fail(res, 409, 'No admin email is set yet. Complete the one-time setup first.');
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (email !== db.owner.email) return fail(res, 401, 'That is not the admin email.');
    if (!password) return fail(res, 400, 'Enter the admin password.');

    const now = Date.now();
    // A pause blocks even the correct password until the emailed code is
    // entered (or the pause window ends).
    if (db.owner.lockedUntil && db.owner.lockedUntil > now) {
      return fail(res, 429, 'Admin login is paused. Enter the verification code sent to the admin email.', {
        needsOtp: true,
        retryAt: db.owner.lockedUntil,
        emailSent: notify.emailServiceReady(),
      });
    }
    if (db.owner.lockedUntil && db.owner.lockedUntil <= now) {
      db.owner.lockedUntil = 0;
      db.owner.failedLogins = 0;
      clearChallenges(db, (ch) => ch.purpose === 'admin-otp');
    }

    if (!verifySecret(password, db.owner.password)) {
      db.owner.failedLogins = (db.owner.failedLogins || 0) + 1;
      if (db.owner.failedLogins >= ADMIN_MAX_WRONG) {
        const code = randomDigits(6);
        clearChallenges(db, (ch) => ch.purpose === 'admin-otp');
        createOtpChallenge(db, { purpose: 'admin-otp', email: db.owner.email }, code);
        db.owner.lockedUntil = now + LOCK_MS;
        let emailSent = false;
        try {
          emailSent = await notify.sendEmail(
            db.owner.email,
            'Your Valore Top Up admin verification code',
            `Your Valore Top Up admin verification code is ${code}. It expires in 10 minutes. If you did not try to log in, change your admin password after the pause ends.`
          );
        } catch (err) {
          console.error('Admin verification email failed:', err && err.message);
        }
        if (!emailSent) console.error('[admin] Verification code email was NOT sent — connect an email service (RESEND_API_KEY). The pause will lift after 15 minutes.');
        addAlert(db, 'failed-login', `Admin log in paused after ${ADMIN_MAX_WRONG} wrong passwords. ${emailSent ? 'A verification code was emailed to the admin email.' : 'Email delivery is not connected yet, so no verification code email was sent.'}`);
        logAction(db, 'admin.login.pause', `Too many wrong admin passwords; log in paused for 15 minutes. ${emailSent ? 'A verification code was emailed to the admin email.' : 'Email delivery is not connected, so no code email was sent.'}`);
        save(db);
        return fail(res, 429, emailSent
          ? 'Too many wrong admin passwords. Admin login is paused. A verification code was sent to the admin email.'
          : 'Too many wrong admin passwords. Admin login is paused for 15 minutes. Email delivery is not connected yet, so no verification code could be sent.', {
          needsOtp: true,
          retryAt: db.owner.lockedUntil,
          emailSent,
        });
      }
      save(db);
      const left = ADMIN_MAX_WRONG - db.owner.failedLogins;
      return fail(res, 401, `Incorrect admin password. ${left} attempt(s) left before a verification code is required.`);
    }

    db.owner.failedLogins = 0;
    db.owner.lockedUntil = 0;
    clearChallenges(db, (ch) => ch.purpose === 'admin-otp');
    const token = createSession(db, 'owner', db.owner.email);
    logAction(db, 'admin.login', 'Owner logged in with email and password.');
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Welcome, owner.', me: meView({ role: 'owner', owner: db.owner }) });
  }

  if (method === 'POST' && p === '/api/admin/login/verify') {
    if (!db.owner) return fail(res, 409, 'No admin email is set yet. Complete the one-time setup first.');
    if (!db.owner.lockedUntil || db.owner.lockedUntil <= Date.now()) {
      return fail(res, 400, 'The admin log in pause has ended. Log in with your email and password.');
    }
    const list = Object.values(db.otpChallenges || {})
      .filter((x) => x.purpose === 'admin-otp' && x.expiresAt > Date.now())
      .sort((x, y) => y.createdAt - x.createdAt);
    const ch = list[0] || null;
    const result = checkOtp(db, ch, b.code);
    if (!result.ok) {
      save(db);
      return fail(res, 400, otpErrorMessage(result));
    }
    deleteChallenge(db, ch);
    clearChallenges(db, (x) => x.purpose === 'admin-otp');
    db.owner.failedLogins = 0;
    db.owner.lockedUntil = 0;
    const token = createSession(db, 'owner', db.owner.email);
    logAction(db, 'admin.login.verify', 'Owner entered the emailed verification code and logged in.');
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Admin verified.', me: meView({ role: 'owner', owner: db.owner }) });
  }

  if (method === 'POST' && p === '/api/logout') {
    if (auth) {
      delete db.sessions[auth.token];
      if (auth.role === 'owner') logAction(db, 'admin.logout', 'Owner logged out.');
    }
    save(db);
    res.setHeader('set-cookie', clearCookie(secure));
    return send(res, 200, { ok: true });
  }

  /* ---------------------------- customer auth ------------------- */
  if (method === 'POST' && p === '/api/register') {
    const name = String(b.name || '').trim().replace(/\s+/g, ' ');
    const phone = normalizePhone(b.phone);
    const password = String(b.password || '');
    const pin = String(b.pin || '').replace(/\s+/g, '');
    if (name.length < 2 || name.length > 80) return fail(res, 400, 'Enter your full name (2 to 80 characters).');
    if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
    if (password.length < 6) return fail(res, 400, 'Use a password of at least 6 characters.');
    if (!/^\d{4}$/.test(pin)) return fail(res, 400, 'Your transaction PIN must be exactly 4 digits.');
    if (db.customers.some((x) => x.phone === phone)) return fail(res, 409, 'An account with this phone number already exists. Log in instead.');
    const c = {
      id: db.nextIds.customer++,
      name, phone,
      password: hashSecret(password),
      pin: hashSecret(pin),
      pinFailed: 0, pinLockedUntil: 0, failedLogins: 0, lockedUntil: 0,
      devices: {},
      balanceNaira: 0,
      status: 'active',
      createdAt: Date.now(),
    };
    const deviceId = cleanDeviceId(b.deviceId);
    if (deviceId) c.devices[deviceId] = true;
    db.customers.push(c);
    const token = createSession(db, 'customer', c.id);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 201, { ok: true, message: `Welcome to Valore Top Up, ${c.name.split(' ')[0]}!`, me: meView({ role: 'customer', customer: c }) });
  }

  if (method === 'POST' && p === '/api/login') {
    const phone = normalizePhone(b.phone);
    if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
    const password = String(b.password || '');
    if (!password) return fail(res, 400, 'Enter your password.');
    const c = db.customers.find((x) => x.phone === phone);
    if (!c) return fail(res, 401, 'No account was found with this phone number. Sign up first.');
    const now = Date.now();
    if (c.lockedUntil && c.lockedUntil > now) {
      return fail(res, 429, `Too many wrong password attempts. Try again in ${minutesLeft(c.lockedUntil)} minute(s).`);
    }
    if (c.lockedUntil && c.lockedUntil <= now) {
      c.lockedUntil = 0;
      c.failedLogins = 0;
    }
    if (!verifySecret(password, c.password)) {
      c.failedLogins = (c.failedLogins || 0) + 1;
      if (c.failedLogins === 3) addAlert(db, 'failed-login', `Customer ${c.phone} has 3 failed log in attempts.`);
      if (c.failedLogins >= MAX_LOGIN_ATTEMPTS) {
        c.lockedUntil = now + LOCK_MS;
        c.failedLogins = 0;
        addAlert(db, 'failed-login', `Customer ${c.phone} was locked for 15 minutes after repeated failed log ins.`);
        save(db);
        return fail(res, 429, 'Too many wrong password attempts. This account is locked for 15 minutes.');
      }
      save(db);
      const left = MAX_LOGIN_ATTEMPTS - c.failedLogins;
      return fail(res, 401, `That password does not match this phone number. ${left} attempt(s) left before a 15-minute lock.`);
    }
    c.failedLogins = 0;
    c.lockedUntil = 0;
    const deviceId = cleanDeviceId(b.deviceId);
    if (!deviceId || !Object.prototype.hasOwnProperty.call(c.devices, deviceId) || !c.devices[deviceId]) {
      // New device: an OTP code step appears before entry.
      const code = randomDigits(6);
      clearChallenges(db, (ch) => ch.purpose === 'login' && ch.phone === phone);
      createOtpChallenge(db, { purpose: 'login', phone, deviceId: deviceId || null }, code);
      save(db);
      let smsSent = false;
      try {
        smsSent = await notify.sendSms(phone, `Valore Top Up: your verification code is ${code}. It expires in 10 minutes.`);
      } catch (err) {
        console.error('Login OTP SMS failed:', err && err.message);
      }
      const response = {
        ok: false, needsOtp: true, phone, smsSent,
        message: smsSent
          ? 'This is a new device. Enter the 6-digit code sent to your phone.'
          : 'This is a new device. Enter the 6-digit verification code.',
      };
      // SMS delivery is not connected yet. Until it is, the code is returned so
      // the customer can finish the new-device step (never done for admin codes).
      if (!smsSent) response.otp = code;
      return send(res, 200, response);
    }
    const token = createSession(db, 'customer', c.id);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Welcome back!', me: meView({ role: 'customer', customer: c }) });
  }

  if (method === 'POST' && p === '/api/login/verify') {
    const phone = normalizePhone(b.phone);
    if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
    const list = Object.values(db.otpChallenges || {})
      .filter((x) => x.phone === phone && x.purpose === 'login' && x.expiresAt > Date.now())
      .sort((x, y) => y.createdAt - x.createdAt);
    const ch = list[0] || null;
    const result = checkOtp(db, ch, b.code);
    if (!result.ok) {
      save(db);
      return fail(res, result.locked ? 429 : 400, otpErrorMessage(result));
    }
    deleteChallenge(db, ch);
    const c = db.customers.find((x) => x.phone === phone);
    if (!c) return fail(res, 400, 'No account was found with this phone number.');
    const verifiedDevice = cleanDeviceId(ch.deviceId);
    if (verifiedDevice) c.devices[verifiedDevice] = true;
    const token = createSession(db, 'customer', c.id);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Logged in.', me: meView({ role: 'customer', customer: c }) });
  }

  /* ---------------------------- customer routes ----------------- */
  const customerRoutes = p.startsWith('/api/me') || p.startsWith('/api/purchase') || p === '/api/giftcards' || p === '/api/funding' || p === '/api/withdrawals';
  if (customerRoutes) {
    if (!auth || auth.role !== 'customer') {
      let msg = 'Sign up to continue.';
      if (p.startsWith('/api/purchase') || p === '/api/funding') msg = 'Sign up to pay.';
      else if (p === '/api/giftcards') msg = 'Sign up to sell your card.';
      else msg = 'Sign up to see your buys…';
      return fail(res, 401, msg);
    }
    const c = auth.customer;
    if (c.status === 'suspended') return fail(res, 403, 'This account has been suspended. Please contact customer support.');
    if (c.status !== 'active') return fail(res, 403, 'Your account is waiting for the owner’s approval.');

    if (method === 'GET' && p === '/api/me/overview') {
      const transactions = db.transactions.filter((t) => t.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt);
      const giftCards = db.giftCards.filter((g) => g.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(publicGiftCard);
      return send(res, 200, { transactions, giftCards, account: publicCustomer(c) });
    }

    if (method === 'GET' && p === '/api/me/wallet') {
      const transactions = db.transactions.filter((t) => t.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt);
      const giftCards = db.giftCards.filter((g) => g.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(publicGiftCard);
      return send(res, 200, {
        balanceNaira: c.balanceNaira,
        transactions,
        giftCards,
        funding: db.funding.filter((f) => f.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(publicFunding),
        withdrawals: db.withdrawals.filter((w) => w.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(publicWithdrawal),
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/me/pin') {
      const currentPin = String(b.currentPin || '').trim();
      const newPin = String(b.newPin || '').trim();
      const confirmPin = String(b.confirmPin || '').trim();
      if (c.pin) {
        const err = checkPin(c, currentPin);
        if (err) { save(db); return fail(res, err.status, err.error); }
      }
      if (!/^\d{4}$/.test(newPin)) return fail(res, 400, 'Your transaction PIN must be exactly 4 digits.');
      if (newPin !== confirmPin) return fail(res, 400, 'The two PINs do not match.');
      c.pin = hashSecret(newPin);
      c.pinFailed = 0;
      c.pinLockedUntil = 0;
      save(db);
      return send(res, 200, { ok: true, message: 'Transaction PIN saved.', account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/funding') {
      const amountNaira = Number(b.amountNaira);
      const methodName = String(b.method || '');
      if (!Number.isInteger(amountNaira) || amountNaira < 50 || amountNaira > 1000000) {
        return fail(res, 400, 'Enter a whole amount of at least ₦50 and at most ₦1,000,000.');
      }
      if (!PAYMENT_METHODS.includes(methodName)) return fail(res, 400, `Choose a payment provider (${PAYMENT_METHODS.join(', ')}).`);
      if (!paymentProviders()[methodName]) {
        return fail(res, 503, `${methodName} is not connected yet. Wallet funding will be enabled once the payment provider is connected.`);
      }
      const fr = {
        id: db.nextIds.funding++,
        ref: makeRef('VAL'),
        customerId: c.id,
        amountNaira, method: methodName, status: 'pending',
        createdAt: Date.now(),
      };
      db.funding.push(fr);
      save(db);
      return send(res, 201, {
        ok: true,
        message: `Payment request ${fr.ref} created for ${methodName}. Your wallet is credited only after ${methodName} confirms the payment.`,
        funding: publicFunding(fr),
      });
    }

    if (method === 'POST' && p === '/api/purchase/data') {
      const network = String(b.network || '');
      const planId = String(b.planId || '');
      if (!NETWORKS.includes(network)) return fail(res, 400, 'Choose a network (MTN, Glo, Airtel or 9mobile).');
      const plan = dataPlansView(db).find((x) => x.id === planId);
      if (!plan || plan.network !== network) return fail(res, 400, 'Choose a data plan for the selected network.');
      const phone = normalizePhone(b.phone);
      if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
      const totalNaira = plan.priceNaira;
      const pinErr = requirePinForPurchase(c, totalNaira, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < totalNaira) return fail(res, 400, notEnough(c, totalNaira));
      c.balanceNaira -= totalNaira;
      const tx = addTx(db, {
        customerId: c.id, type: 'data', status: 'pending',
        direction: 'debit', amountNaira: totalNaira,
        description: `${plan.network} ${plan.size} data (30 days) — ${phone}`,
        details: { network: plan.network, planId: plan.id, size: plan.size, phone, basePriceNaira: plan.basePriceNaira },
      });
      save(db);
      const mode = await submitVtpassOrder(ctx, tx, buildDataPayload);
      save(db);
      return send(res, 201, {
        ok: true,
        message: purchaseMessage('Data', tx, mode),
        transaction: tx,
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/purchase/airtime') {
      const network = String(b.network || '');
      if (!NETWORKS.includes(network)) return fail(res, 400, 'Choose a network (MTN, Glo, Airtel or 9mobile).');
      const faceValue = Number(b.amountNaira);
      if (!Number.isInteger(faceValue) || !AIRTIME_AMOUNTS.includes(faceValue)) {
        return fail(res, 400, `Airtime amounts are ${AIRTIME_AMOUNTS.map((x) => '₦' + x).join(' · ')} — choose one of the preset amounts.`);
      }
      const phone = normalizePhone(b.phone);
      if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
      const price = effectivePrice(db, `airtime-${faceValue}`, faceValue);
      const pinErr = requirePinForPurchase(c, price, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < price) return fail(res, 400, notEnough(c, price));
      c.balanceNaira -= price;
      const tx = addTx(db, {
        customerId: c.id, type: 'airtime', status: 'pending',
        direction: 'debit', amountNaira: price,
        description: `${network} airtime ₦${faceValue.toLocaleString('en-NG')} — ${phone}`,
        details: { network, amountNaira: faceValue, faceValue, priceNaira: price, phone },
      });
      save(db);
      const mode = await submitVtpassOrder(ctx, tx, buildAirtimePayload);
      save(db);
      return send(res, 201, {
        ok: true,
        message: purchaseMessage('Airtime', tx, mode),
        transaction: tx,
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/purchase/electricity') {
      const disco = String(b.disco || '');
      if (!DISCOS.includes(disco)) return fail(res, 400, 'Choose your electricity company.');
      const faceValue = Number(b.amountNaira);
      if (!Number.isInteger(faceValue) || !ELECTRICITY_AMOUNTS.includes(faceValue)) {
        return fail(res, 400, 'Electricity token amounts are ₦1,000 · ₦2,000 · ₦5,000 · ₦10,000.');
      }
      const meterNumber = String(b.meterNumber || '').replace(/\D/g, '');
      if (!/^\d{6,15}$/.test(meterNumber)) return fail(res, 400, 'Enter a valid meter number (6 to 15 digits).');
      const price = effectivePrice(db, `elec-${faceValue}`, faceValue);
      const pinErr = requirePinForPurchase(c, price, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < price) return fail(res, 400, notEnough(c, price));
      c.balanceNaira -= price;
      const tx = addTx(db, {
        customerId: c.id, type: 'electricity', status: 'pending',
        direction: 'debit', amountNaira: price,
        description: `${disco} ${nairaFmt(faceValue)} token — meter ${meterNumber}`,
        details: { disco, amountNaira: faceValue, faceValue, priceNaira: price, meterNumber },
      });
      save(db);
      const mode = await submitVtpassOrder(ctx, tx, buildElectricityPayload);
      save(db);
      return send(res, 201, {
        ok: true,
        message: purchaseMessage('Electricity', tx, mode),
        transaction: tx,
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/purchase/cable') {
      const provider = String(b.provider || '');
      if (!CABLE_PROVIDERS.includes(provider)) return fail(res, 400, 'Choose a cable provider (DSTV, GOtv or Startimes).');
      const pkg = cablePackagesView(db).find((x) => x.id === String(b.packageId || ''));
      if (!pkg || pkg.provider !== provider) return fail(res, 400, 'Choose a package for the selected provider.');
      const smartcardNumber = String(b.smartcardNumber || '').replace(/\D/g, '');
      if (!/^\d{6,15}$/.test(smartcardNumber)) return fail(res, 400, 'Enter a valid smartcard / IUC number (6 to 15 digits).');
      const totalNaira = pkg.priceNaira;
      const pinErr = requirePinForPurchase(c, totalNaira, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < totalNaira) return fail(res, 400, notEnough(c, totalNaira));
      c.balanceNaira -= totalNaira;
      const tx = addTx(db, {
        customerId: c.id, type: 'cable', status: 'pending',
        direction: 'debit', amountNaira: totalNaira,
        description: `${provider} ${pkg.name} (1 month) — ${smartcardNumber}`,
        details: { provider, packageId: pkg.id, packageName: pkg.name, smartcardNumber, basePriceNaira: pkg.basePriceNaira },
      });
      save(db);
      const mode = await submitVtpassOrder(ctx, tx, buildCablePayload);
      save(db);
      return send(res, 201, {
        ok: true,
        message: purchaseMessage('Cable TV', tx, mode),
        transaction: tx,
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/giftcards') {
      const brand = String(b.brand || '').trim();
      if (!GIFT_BRANDS.includes(brand)) return fail(res, 400, `Choose a gift card brand from the list (${GIFT_BRANDS.join(', ')}).`);
      const country = String(b.country || '').trim();
      if (!GIFT_COUNTRIES.includes(country)) return fail(res, 400, 'Choose the card’s country.');
      const faceValue = Number(b.faceValue);
      if (!Number.isInteger(faceValue) || faceValue < 1 || faceValue > 500) {
        return fail(res, 400, 'Enter the card amount in dollars (a whole number from 1 to 500).');
      }
      const quantity = b.quantity == null || b.quantity === '' ? 1 : Number(b.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        return fail(res, 400, 'Quantity must be a whole number from 1 to 100.');
      }
      const spread = getSpread(db);
      const prestmitRate = getGiftRate(db, brand, country);
      if (prestmitRate == null) return fail(res, 400, 'This brand and country combination is not available.');
      const rateNaira = customerRate(prestmitRate, spread);
      const payoutNaira = rateNaira * faceValue * quantity;
      const commissionNaira = (prestmitRate - rateNaira) * faceValue * quantity;

      const cardCode = String(b.cardCode || '').trim().replace(/\s+/g, '').toUpperCase();
      const image = typeof b.image === 'string' && b.image ? b.image : '';
      if (!cardCode && !image) return fail(res, 400, 'Enter the card code or upload a photo of the card.');

      let fileName = null;
      if (cardCode) {
        const rules = GIFT_CODE_RULES[brand];
        if (cardCode.length !== rules.len) return fail(res, 400, `The card code for ${brand} must be ${rules.len} characters.`);
        if (rules.prefix && !cardCode.startsWith(rules.prefix)) return fail(res, 400, `${brand} card codes must start with “${rules.prefix}”.`);
        const duplicate = db.giftCards.some((g) => {
          const existing = String(g.cardCodeNormalized || g.cardCode || '').trim().replace(/\s+/g, '').toUpperCase();
          return existing && existing === cardCode;
        });
        if (duplicate) return fail(res, 409, 'This card code has already been sold.');
      } else {
        const m2 = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(image);
        if (!m2) return fail(res, 400, 'The photo must be a PNG, JPEG or WebP image.');
        const buf = Buffer.from(m2[2].replace(/\s/g, ''), 'base64');
        if (!buf.length) return fail(res, 400, 'The card photo is empty.');
        if (buf.length > 1.5 * 1024 * 1024) return fail(res, 400, 'The card photo is too large. Use an image under 1.5 MB.');
        const mime = m2[1] === 'jpeg' ? 'image/jpeg' : `image/${m2[1]}`;
        const looksRight =
          (mime === 'image/png' && buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) ||
          (mime === 'image/jpeg' && buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
          (mime === 'image/webp' && buf.length > 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP');
        if (!looksRight) return fail(res, 400, 'That file does not look like a valid card photo.');
        fileName = `gc-${Date.now()}-${randomHex(4)}.${m2[1] === 'jpeg' ? 'jpg' : m2[1]}`;
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(path.join(UPLOAD_DIR, fileName), buf);
      }

      const trade = {
        id: db.nextIds.giftcard++,
        kind: cardCode ? 'code' : 'photo',
        brand, country,
        faceValue, quantity,
        cardCode: cardCode || undefined,
        cardCodeNormalized: cardCode || undefined,
        fileName: fileName || undefined,
        customerId: c.id,
        status: 'pending',
        payoutNaira,
        commissionNaira,
        prestmitRate,
        customerRateNaira: rateNaira,
        payoutCredited: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      db.giftCards.push(trade);
      let message;
      if (trade.kind === 'code') {
        // Never auto-credit without a real, confirmed Prestmit trade. Code
        // sales wait for the owner until the Prestmit connection is switched on.
        message = prestmitReady(db)
          ? 'Gift card code submitted. It stays pending until the Prestmit trade is confirmed.'
          : 'Gift card code submitted. It stays pending for the owner to check because Prestmit is not connected yet.';
      } else {
        message = 'Photo sale submitted — waiting for the owner to confirm or reject it.';
      }
      save(db);
      return send(res, 201, {
        ok: true,
        message,
        trade: publicGiftCard(trade),
      });
    }

    if (method === 'POST' && p === '/api/withdrawals') {
      const amountNaira = Number(b.amountNaira);
      if (!Number.isInteger(amountNaira) || amountNaira < 1) return fail(res, 400, 'Enter a whole amount above 0.');
      if (amountNaira > c.balanceNaira) return fail(res, 400, notEnough(c, amountNaira));
      c.balanceNaira -= amountNaira;
      const w = { id: db.nextIds.withdrawal++, customerId: c.id, amountNaira, status: 'pending', createdAt: Date.now() };
      db.withdrawals.push(w);
      if (amountNaira >= BIG_WITHDRAWAL_NGN) {
        addAlert(db, 'withdrawal', `Big withdrawal of ${nairaFmt(amountNaira)} requested by ${c.name} (${c.phone}).`);
      }
      save(db);
      return send(res, 201, {
        ok: true,
        message: 'Withdrawal request submitted. The owner will mark it as paid.',
        withdrawal: publicWithdrawal(w),
        account: publicCustomer(c),
      });
    }

    return fail(res, 404, 'Not found.');
  }

  /* ---------------------------- admin routes ------------------- */
  const adminRoutes = p.startsWith('/api/admin');
  if (adminRoutes) {
    if (!auth || auth.role !== 'owner') return fail(res, 403, 'Admin access only. Log in with the owner account to use the console.');

    if (method === 'GET' && p === '/api/admin/overview') {
      const now = Date.now();
      const today = lagosDayKey(now);
      const completed = db.giftCards.filter((g) => g.status === 'completed');
      const totalCommissionNaira = completed.reduce((s, g) => s + (g.commissionNaira || 0), 0);
      const todayCommissionNaira = completed
        .filter((g) => lagosDayKey(g.completedAt || g.updatedAt || g.createdAt) === today)
        .reduce((s, g) => s + (g.commissionNaira || 0), 0);
      const byDay = {};
      for (const g of completed) {
        const key = lagosDayKey(g.completedAt || g.updatedAt || g.createdAt);
        if (!byDay[key]) byDay[key] = { day: key, commissionNaira: 0, trades: 0 };
        byDay[key].commissionNaira += g.commissionNaira || 0;
        byDay[key].trades += 1;
      }
      const commissionByDay = Object.values(byDay).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 14);
      const stats = {
        customers: db.customers.length,
        totalBalanceNaira: db.customers.reduce((s, c) => s + (c.balanceNaira || 0), 0),
        pendingOrders: db.transactions.filter((t) => PURCHASE_TYPES.includes(t.type) && t.status === 'pending').length,
        pendingGiftCards: db.giftCards.filter((g) => g.status === 'pending').length,
        pendingPhotoGiftCards: db.giftCards.filter((g) => g.status === 'pending' && g.kind === 'photo').length,
        pendingCodeGiftCards: db.giftCards.filter((g) => g.status === 'pending' && g.kind === 'code').length,
        pendingWithdrawals: db.withdrawals.filter((w) => w.status === 'pending').length,
        pendingFundings: db.funding.filter((f) => f.status === 'pending').length,
        completedGiftCards: completed.length,
        totalCommissionNaira,
        todayCommissionNaira,
        commissionByDay,
        vtpassConfigured: vtpassReady(db),
        prestmitConfigured: prestmitReady(db),
      };
      return send(res, 200, { stats });
    }

    if (method === 'GET' && p === '/api/admin/settings') {
      return send(res, 200, { settings: adminSettingsView(db) });
    }

    if (method === 'POST' && p === '/api/admin/settings') {
      const s = db.settings;
      const changes = [];
      const next = {};

      if (b.spread !== undefined) {
        const v = Number(b.spread);
        if (!Number.isInteger(v) || v < 0 || v > 100) return fail(res, 400, 'Spread must be a whole number from 0% to 100%.');
        if (v !== getSpread(db)) changes.push('spread');
        next.spread = v;
      }
      if (b.supportEmail !== undefined) {
        const v = String(b.supportEmail || '').trim();
        if (!isEmail(v)) return fail(res, 400, 'Enter a valid support email address.');
        if (v !== s.supportEmail) changes.push('support email');
        next.supportEmail = v;
      }
      if (b.supportPhone !== undefined) {
        let v = String(b.supportPhone || '').trim();
        if (v) {
          let digits = v.replace(/\D/g, '');
          if (digits.length === 11 && digits.startsWith('0')) digits = '234' + digits.slice(1);
          else if (digits.length === 10 && /^[789]/.test(digits)) digits = '234' + digits;
          if (!/^234[789][01]\d{8}$/.test(digits)) {
            return fail(res, 400, 'Enter a valid Nigerian WhatsApp number (for example +234 801 234 5678), or leave it blank.');
          }
          if (digits !== (s.supportPhone || '')) changes.push('WhatsApp number');
          next.supportPhone = digits;
        } else {
          if (s.supportPhone) changes.push('WhatsApp number');
          next.supportPhone = '';
        }
      }
      if (b.vtpassBaseUrl !== undefined) {
        const raw = String(b.vtpassBaseUrl || '').trim();
        let v = '';
        try {
          const u = new URL(raw);
          if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('bad protocol');
          v = raw.replace(/\/+$/, '');
        } catch {
          return fail(res, 400, 'Enter a valid VTpass base URL (http or https).');
        }
        if (v !== s.vtpassBaseUrl) changes.push('VTpass base URL');
        next.vtpassBaseUrl = v;
      }

      const vtpassKeys = ['vtpassApiKey', 'vtpassSecretKey', 'vtpassPublicKey'];
      const vtpassTouched = vtpassKeys.some((k) => b[k] !== undefined && !isMaskedValue(b[k])) || b.clearVtpassKeys === true;
      for (const k of vtpassKeys) {
        if (b[k] !== undefined && !isMaskedValue(b[k])) next[k] = String(b[k]).trim();
      }
      if (b.clearVtpassKeys === true) for (const k of vtpassKeys) next[k] = '';

      const prestoKeys = ['prestoApiKey', 'prestoSecretKey'];
      const prestoTouched = prestoKeys.some((k) => b[k] !== undefined && !isMaskedValue(b[k])) || b.clearPrestoKeys === true;
      for (const k of prestoKeys) {
        if (b[k] !== undefined && !isMaskedValue(b[k])) next[k] = String(b[k]).trim();
      }
      if (b.clearPrestoKeys === true) for (const k of prestoKeys) next[k] = '';

      if (vtpassTouched) changes.push('VTpass keys');
      if (prestoTouched) changes.push('Prestmit keys');
      Object.assign(s, next);
      if (vtpassTouched || b.vtpassBaseUrl !== undefined) {
        vtpass.clearCache();
        syncVtpass(db);
      }
      logAction(db, 'settings.updated', changes.length ? `Admin settings saved: ${changes.join(', ')}.` : 'Admin settings saved (no changes).');
      save(db);
      return send(res, 200, { ok: true, message: changes.length ? 'Settings saved.' : 'No changes to save.', changed: changes, settings: adminSettingsView(db) });
    }

    if (method === 'GET' && p === '/api/admin/giftcard-rates') {
      return send(res, 200, { rates: giftRatesView(db), spread: getSpread(db) });
    }

    if (method === 'POST' && p === '/api/admin/giftcard-rates') {
      const brand = String(b.brand || '').trim();
      const country = String(b.country || '').trim();
      const prestmit = Number(b.prestitRate);
      if (!GIFT_BRANDS.includes(brand)) return fail(res, 400, 'Choose a gift card brand.');
      if (!GIFT_COUNTRIES.includes(country)) return fail(res, 400, 'Choose the card’s country.');
      if (!Number.isInteger(prestmit) || prestmit < 1 || prestmit > 1000000) {
        return fail(res, 400, 'The Prestmit rate must be a whole number above 0.');
      }
      if (!db.settings.giftRates[brand]) db.settings.giftRates[brand] = {};
      db.settings.giftRates[brand][country] = prestmit;
      logAction(db, 'giftcard.rate', `${brand} ${country} Prestmit rate set to ${prestmit} per $1.`);
      save(db);
      return send(res, 200, { ok: true, message: 'Rate updated.', rates: giftRatesView(db), spread: getSpread(db) });
    }

    if (method === 'GET' && p === '/api/admin/products') {
      return send(res, 200, { products: buildProducts(db, true) });
    }

    if (method === 'POST' && p === '/api/admin/products') {
      const id = String(b.id || '');
      const priceNaira = Number(b.priceNaira);
      const prod = findProduct(db, id);
      if (!prod) return fail(res, 404, 'Product not found.');
      if (!Number.isInteger(priceNaira) || priceNaira < 1 || priceNaira > 10000000) {
        return fail(res, 400, 'Enter a whole price above 0.');
      }
      const base = prod.kind === 'data'
        ? DATA_PLANS.find((x) => x.id === id).basePriceNaira
        : prod.kind === 'cable'
          ? CABLE_PACKAGES.find((x) => x.id === id).basePriceNaira
          : prod.faceValueNaira;
      if (!db.settings.priceOverrides || typeof db.settings.priceOverrides !== 'object') db.settings.priceOverrides = {};
      if (priceNaira === base) delete db.settings.priceOverrides[id];
      else db.settings.priceOverrides[id] = priceNaira;
      logAction(db, 'product.price', `${prod.label} price set to ${nairaFmt(priceNaira)} (default ${nairaFmt(base)}).`);
      save(db);
      return send(res, 200, {
        ok: true,
        message: priceNaira === base ? 'Price reset to the default.' : 'Product price updated.',
        products: buildProducts(db, true),
      });
    }

    if (method === 'GET' && p === '/api/admin/giftcards') {
      const list = db.giftCards.slice().sort((x, y) => y.createdAt - x.createdAt).map((g) => ownerGiftCard(db, g));
      return send(res, 200, { giftCards: list });
    }

    m = p.match(/^\/api\/admin\/giftcards\/(\d+)\/decision$/);
    if (m && method === 'POST') {
      const trade = db.giftCards.find((x) => x.id === Number(m[1]));
      if (!trade) return fail(res, 404, 'Gift card trade not found.');
      if (trade.status !== 'pending') return fail(res, 409, 'This gift card trade is already decided.');
      const decision = String(b.decision || '');
      if (decision === 'confirm') confirmGiftCard(db, trade);
      else if (decision === 'reject') rejectGiftCard(db, trade);
      else return fail(res, 400, 'Decision must be confirm or reject.');
      logAction(db, 'giftcard.decision', `Gift card trade #${trade.id} (${trade.kind}, ${trade.brand} ${trade.country}, $${trade.faceValue} ×${trade.quantity}) ${decision === 'confirm' ? 'confirmed' : 'rejected'}.`);
      save(db);
      return send(res, 200, { ok: true, message: decision === 'confirm' ? 'Gift card trade confirmed and payout credited once.' : 'Gift card trade rejected.', trade: ownerGiftCard(db, trade) });
    }

    if (method === 'GET' && p === '/api/admin/withdrawals') {
      const list = db.withdrawals.slice().sort((x, y) => y.createdAt - x.createdAt).map((w) => {
        const c = db.customers.find((x) => x.id === w.customerId);
        return { ...publicWithdrawal(w), customerId: w.customerId, customer: c ? publicCustomer(c) : null };
      });
      return send(res, 200, { withdrawals: list });
    }

    m = p.match(/^\/api\/admin\/withdrawals\/(\d+)\/decision$/);
    if (m && method === 'POST') {
      const w = db.withdrawals.find((x) => x.id === Number(m[1]));
      if (!w) return fail(res, 404, 'Withdrawal not found.');
      if (w.status !== 'pending') return fail(res, 409, 'This withdrawal has already been decided.');
      const decision = String(b.decision || '');
      if (decision === 'paid') {
        w.status = 'paid';
        w.paidAt = Date.now();
        w.updatedAt = w.paidAt;
      } else if (decision === 'rejected') {
        w.status = 'rejected';
        w.rejectedAt = Date.now();
        w.updatedAt = w.rejectedAt;
        const c = db.customers.find((x) => x.id === w.customerId);
        if (c) {
          c.balanceNaira += w.amountNaira;
          addTx(db, {
            customerId: c.id, type: 'refund', status: 'completed', direction: 'credit',
            amountNaira: w.amountNaira,
            description: `Withdrawal #${w.id} rejected — refunded`,
            details: { withdrawal: w.id },
          });
          addAlert(db, 'balance', `Withdrawal of ${nairaFmt(w.amountNaira)} was rejected and refunded to ${c.name}.`);
        }
      } else {
        return fail(res, 400, 'Decision must be paid or rejected.');
      }
      logAction(db, 'withdrawal.decision', `Withdrawal #${w.id} (${nairaFmt(w.amountNaira)}) marked ${decision}.`);
      save(db);
      return send(res, 200, {
        ok: true,
        message: decision === 'paid' ? 'Withdrawal marked as paid.' : 'Withdrawal rejected and the customer was refunded.',
        withdrawal: { ...publicWithdrawal(w), customerId: w.customerId },
      });
    }

    if (method === 'GET' && p === '/api/admin/funding') {
      const list = db.funding.slice().sort((x, y) => y.createdAt - x.createdAt).map((f) => {
        const c = db.customers.find((x) => x.id === f.customerId);
        return { ...publicFunding(f), customerId: f.customerId, customer: c ? publicCustomer(c) : null };
      });
      return send(res, 200, { funding: list });
    }

    if (method === 'GET' && p === '/api/admin/transactions') {
      const list = db.transactions.slice().sort((x, y) => y.createdAt - x.createdAt).map((t) => {
        const c = db.customers.find((x) => x.id === t.customerId);
        return { ...t, customer: c ? publicCustomer(c) : null };
      });
      return send(res, 200, { transactions: list });
    }

    m = p.match(/^\/api\/admin\/transactions\/(\d+)\/requery$/);
    if (m && method === 'POST') {
      const tx = db.transactions.find((x) => x.id === Number(m[1]));
      if (!tx) return fail(res, 404, 'Transaction not found.');
      if (!PURCHASE_TYPES.includes(tx.type)) return fail(res, 400, 'Only top-up orders can be requeried.');
      if (tx.status !== 'pending') return fail(res, 409, `Only pending orders can be requeried (current status: ${tx.status}).`);
      const v = (tx.details && tx.details.vtpass) || null;
      const reqId = v && (v.requestId || v.transactionId);
      if (!reqId) return fail(res, 400, 'This order has no VTpass request id.');
      if (!vtpassReady(db)) return fail(res, 400, 'VTpass keys are not set yet.');
      try {
        const rq = await vtpass.requery({ request_id: reqId });
        const parsed = vtpass.parsePurchase(rq);
        applyVtpassResult(ctx, tx, { request_id: reqId, serviceID: v.serviceId || '', variation_code: v.variationCode || null }, parsed);
      } catch (err) {
        console.error('VTpass requery failed:', err && (err.message || err));
        return fail(res, 502, 'Could not reach VTpass to requery this order.');
      }
      logAction(db, 'order.requery', `Order #${tx.id} requeried at VTpass; status is now ${tx.status}.`);
      save(db);
      return send(res, 200, { ok: true, message: `VTpass requery complete — order is ${tx.status}.`, transaction: tx });
    }

    m = p.match(/^\/api\/admin\/transactions\/(\d+)\/decision$/);
    if (m && method === 'POST') {
      const tx = db.transactions.find((x) => x.id === Number(m[1]));
      if (!tx) return fail(res, 404, 'Transaction not found.');
      if (tx.status !== 'pending') return fail(res, 409, `This transaction is already finalised (${tx.status}).`);
      if (!PURCHASE_TYPES.includes(tx.type)) return fail(res, 400, 'Only top-up orders can be decided.');
      const next = String(b.status || '');
      if (next === 'delivered') {
        tx.status = 'delivered';
        tx.updatedAt = Date.now();
        tx.deliveredAt = tx.updatedAt;
      } else if (next === 'failed') {
        failPurchase(ctx, tx);
      } else {
        return fail(res, 400, 'A purchase can only be marked delivered or failed.');
      }
      logAction(db, 'order.decision', `Order #${tx.id} manually marked ${next} by the owner.`);
      save(db);
      return send(res, 200, { ok: true, message: `Order #${tx.id} marked ${next}.`, transaction: tx });
    }

    if (method === 'GET' && p === '/api/admin/customers') {
      const list = db.customers.slice().sort((x, y) => y.createdAt - x.createdAt).map((c) => ({
        ...publicCustomer(c),
        ordersCount: db.transactions.filter((t) => t.customerId === c.id && PURCHASE_TYPES.includes(t.type)).length,
      }));
      return send(res, 200, { customers: list });
    }

    if (method === 'GET' && p === '/api/admin/log') {
      return send(res, 200, { log: db.adminLog.slice(-300).reverse() });
    }

    if (method === 'GET' && p === '/api/admin/alerts') {
      return send(res, 200, { alerts: db.alerts.slice(-200).reverse() });
    }

    if (method === 'POST' && p === '/api/admin/password') {
      const current = String(b.currentPassword || '');
      const next = String(b.newPassword || '');
      if (!verifySecret(current, db.owner.password)) return fail(res, 401, 'Your current admin password is not correct.');
      if (next.length < 8) return fail(res, 400, 'Use a new admin password of at least 8 characters.');
      if (next === current) return fail(res, 400, 'Choose a new password that is different from the current one.');
      db.owner.password = hashSecret(next);
      destroyOwnerSessions(db, auth.token);
      logAction(db, 'admin.password', 'Admin password changed; other admin sessions were logged out.');
      save(db);
      return send(res, 200, { ok: true, message: 'Admin password updated. Other devices were logged out of admin.' });
    }

    m = p.match(/^\/api\/admin\/uploads\/([a-zA-Z0-9._-]+)$/);
    if (m && method === 'GET') {
      const name = m[1];
      if (!/^gc-[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(name)) return fail(res, 404, 'File not found.');
      const file = path.join(UPLOAD_DIR, name);
      if (!fs.existsSync(file)) return fail(res, 404, 'File not found.');
      const type = name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      const data = fs.readFileSync(file);
      res.writeHead(200, { 'content-type': type, 'cache-control': 'private, no-store', 'content-length': data.length });
      return res.end(data);
    }

    return fail(res, 404, 'Not found.');
  }

  return fail(res, 404, 'Not found.');
}

module.exports = { handleApi };
