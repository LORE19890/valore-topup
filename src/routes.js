'use strict';
const fs = require('fs');
const path = require('path');
const {
  NETWORKS, DATA_PLANS, AIRTIME_AMOUNTS, DISCOS, ELECTRICITY_AMOUNTS,
  CABLE_PACKAGES, GIFT_BRANDS, GIFT_COUNTRIES, GIFT_CODE_RULES, GIFT_RATES_RAW, customerRate,
} = require('./data');
const {
  hashSecret, verifySecret, normalizePhone, isNigerianPhone, isEmail,
  randomDigits, randomHex, makeRef,
} = require('./util');
const { createSession, destroyCustomerSessions, UPLOAD_DIR } = require('./store');
const vtpass = require('./vtpass');
const { AIRTIME_SERVICE, DATA_SERVICE, DISCO_SERVICE, CABLE_SERVICE, CABLE_VARIATION } = require('./vtpassmap');

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_MS = 15 * 60 * 1000;
const ADMIN_MAX_WRONG = 2;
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

function fail(res, status, error) {
  return send(res, status, { error });
}

function nairaFmt(n) {
  return '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');
}

function maskKey(v) {
  return v ? '••••' : '';
}

function publicSettings(s) {
  return {
    spread: Number(s.spread || 5),
    supportEmail: s.supportEmail || '',
    supportPhone: s.supportPhone || '',
    vtpassApiKey: maskKey(s.vtpassApiKey),
    vtpassSecretKey: maskKey(s.vtpassSecretKey),
    vtpassPublicKey: maskKey(s.vtpassPublicKey),
    vtpassBaseUrl: s.vtpassBaseUrl || 'https://vtpass.com/api',
    prestoApiKey: maskKey(s.prestoApiKey),
    prestoSecretKey: maskKey(s.prestoSecretKey),
  };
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
  return { id: f.id, ref: f.ref, amountNaira: f.amountNaira, method: f.method, status: f.status, createdAt: f.createdAt };
}

function publicWithdrawal(w) {
  return { id: w.id, customerId: w.customerId, amountNaira: w.amountNaira, status: w.status, createdAt: w.createdAt };
}

function viewTx(tx) {
  return tx;
}

function viewGiftCard(g, isOwner) {
  const out = { ...g };
  if (!isOwner && out.cardCode) out.cardCode = '••••';
  return out;
}

function sessionCookie(token, secure) {
  const base = `valore_sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 3600}`;
  return secure ? `${base}; Secure` : base;
}

function clearCookie() {
  return 'valore_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';
}

function getAuth(ctx) {
  const { db, cookies } = ctx;
  const token = cookies.valore_sid;
  if (!token) return null;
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
  db.transactions.push(tx);
  return tx;
}

function logAction(db, actor, action, detail) {
  db.adminLog.push({ id: db.nextIds.adminlog++, at: Date.now(), actor: actor || 'owner', action, detail: detail || '' });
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

function vtpassReady(db) {
  const s = (db && db.settings) || {};
  return !!(String(s.vtpassApiKey || '').trim() && String(s.vtpassSecretKey || '').trim() && String(s.vtpassPublicKey || '').trim());
}

function prestotReady(db) {
  const s = db.settings || {};
  return !!(String(s.prestoApiKey || '').trim() && String(s.prestoSecretKey || '').trim());
}

function getGiftRate(db, brand, country) {
  const rates = (db.settings && db.settings.giftRates) || GIFT_RATES_RAW;
  let v = rates[brand] && rates[brand][country];
  if (v === undefined || v === null) v = (GIFT_RATES_RAW[brand] && GIFT_RATES_RAW[brand][country]) || null;
  if (Array.isArray(v)) return v[0];
  return v;
}

function giftRatesView(db) {
  const spread = Number((db.settings && db.settings.spread) || 5);
  const out = {};
  for (const brand of GIFT_BRANDS) {
    out[brand] = {};
    for (const country of GIFT_COUNTRIES) {
      const prestit = getGiftRate(db, brand, country);
      if (prestit == null) { out[brand][country] = { prestit: null, customer: null }; continue; }
      out[brand][country] = { prestit, customer: Math.floor((prestit * (100 - spread)) / 100) };
    }
  }
  return out;
}

/* transaction PIN check (4-digit PIN, required for purchases of ₦10,000 and above) */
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
      return { status: 429, error: 'Too many wrong PIN attempts. Purchases are locked for 15 minutes. Ask the shop owner to reset your PIN if you forgot it.' };
    }
    return { status: 400, error: `Incorrect transaction PIN. ${PIN_MAX_ATTEMPTS - c.pinFailed} attempt(s) left.` };
  }
  c.pinFailed = 0;
  return null;
}

function pinIsWeak(p) {
  if (!/^\d{4}$/.test(p)) return true;
  if (/^(\d)\1{3}$/.test(p)) return true;
  return /^0123$/.test(p) || /^1234$/.test(p) || /^9876$/.test(p) || /^0000$/.test(p) || /^1111$/.test(p) || /^9999$/.test(p);
}

function requirePinForPurchase(c, totalNaira, b) {
  if (totalNaira < 10000) return null;
  return checkPin(c, b ? b.pin : undefined);
}

/* gift card trade completion / rejection */
function completeGiftCard(db, trade) {
  if (!trade || trade.status !== 'pending') return;
  trade.status = 'completed';
  trade.updatedAt = Date.now();
  const c = db.customers.find((x) => x.id === trade.customerId);
  if (c && !trade.payoutCredited) {
    c.balanceNaira += trade.payoutNaira;
    trade.payoutCredited = true;
    addTx(db, {
      customerId: c.id, type: 'giftcard', status: 'completed', direction: 'credit',
      amountNaira: trade.payoutNaira,
      description: `${trade.brand} ${trade.country} ${trade.faceValue} card ×${trade.quantity} (gift card sale)`,
      details: { brand: trade.brand, country: trade.country, faceValue: trade.faceValue, quantity: trade.quantity },
    });
    addAlert(db, 'balance', `Gift card payout of ${nairaFmt(trade.payoutNaira)} credited to ${c.name}.`);
  }
}

function rejectGiftCard(db, trade) {
  if (!trade || trade.status !== 'pending') return;
  trade.status = 'failed';
  trade.updatedAt = Date.now();
}

function autoDeliverPending(db) {
  if (vtpassReady(db)) {
    for (const t of db.transactions) {
      if (PURCHASE_TYPES.includes(t.type) && t.status === 'pending' && !(t.details && t.details.vtpass && t.details.vtpass.requestId)) {
        t.status = 'delivered';
        t.updatedAt = Date.now();
      }
    }
  }
  if (prestotReady(db)) {
    for (const g of db.giftCards) {
      if (g.kind === 'code' && g.status === 'pending') completeGiftCard(db, g);
    }
  }
}

/* ------------------------------------------------------------------ */
/* VTpass order submission                                             */
/* ------------------------------------------------------------------ */

function findCustomerById(db, id) {
  return db.customers.find((x) => x.id === id) || null;
}

// Build the VTpass pay payload for a data order. Data needs a variation
// code, so the variation list is fetched first and the variation whose
// amount is closest to the plan price is picked.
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
  const v = vtpass.pickVariation(variations, plan.priceNaira);
  if (!v) return null;
  return {
    request_id: vtpass.makeRequestId(),
    serviceID: serviceID,
    billersCode: d.phone,
    variation_code: vtpass.variationCodeOf(v),
    amount: plan.priceNaira,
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
    amount: d.amountNaira,
    phone: d.phone,
  };
}

async function buildElectricityPayload(ctx, tx) {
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
    amount: d.amountNaira,
    phone: phone,
  };
}

function buildCablePayload(ctx, tx) {
  const d = tx.details || {};
  const provider = d.provider;
  const serviceID = provider ? (CABLE_SERVICE[provider] || null) : null;
  if (!serviceID) return null;
  const variation = d.packageId ? (CABLE_VARIATION[d.packageId] || null) : null;
  if (!variation) return null; // e.g. GOtv Smallie has no VTpass variation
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
    amount: tx.amountNaira || 0,
    phone: phone,
  };
  if (provider === 'DSTV' || provider === 'GOtv') {
    payload.subscription_type = 'change';
    payload.quantity = 1;
  }
  return payload;
}

// Send one order to VTpass. buildPayload(ctx, tx) returns the pay payload
// (async for data, which needs the variation list first).
async function submitVtpassOrder(ctx, tx, buildPayload) {
  let payload = null;
  try {
    payload = await buildPayload(ctx, tx);
  } catch (err) {
    console.error('VTpass order setup failed:', err && err.message);
    return;
  }
  if (!payload) return; // manual order: leave it pending for the owner
  try {
    const res = await vtpass.pay(payload);
    const parsed = vtpass.parsePurchase(res);
    applyVtpassResult(ctx, tx, payload, parsed);
  } catch (err) {
    console.error('VTpass pay failed:', err && (err.message || err));
    // Keep the order pending and remember the request id so the owner
    // can requery later.
    if (tx && tx.status === 'pending' && payload && payload.request_id) {
      if (!tx.details) tx.details = {};
      tx.details.vtpass = {
        requestId: payload.request_id,
        serviceId: payload.serviceID,
        variationCode: payload.variation_code || null,
      };
    }
  }
}

// Apply a VTpass pay/requery result to the order transaction.
function applyVtpassResult(ctx, tx, payload, parsed) {
  if (!tx || tx.status !== 'pending') return;
  tx.updatedAt = Date.now();
  if (parsed.status === 'delivered') {
    tx.status = 'delivered';
    if (!tx.details) tx.details = {};
    tx.details.vtpass = {
      requestId: parsed.requestId || (payload && payload.request_id) || '',
      serviceId: (payload && payload.serviceID) || '',
      variationCode: (payload && payload.variation_code) || null,
    };
    if (parsed.productName) tx.details.vtpass.productName = parsed.productName;
    if (parsed.purchasedCode) tx.details.vtpass.purchasedCode = parsed.purchasedCode;
    if (parsed.token) tx.details.vtpass.token = parsed.token;
    if (tx.type === 'electricity') {
      tx.token = parsed.token || parsed.purchasedCode || '';
    }
  } else if (parsed.status === 'pending') {
    tx.status = 'pending';
    if (!tx.details) tx.details = {};
    tx.details.vtpass = {
      requestId: parsed.requestId || (payload && payload.request_id) || '',
      serviceId: (payload && payload.serviceID) || '',
      variationCode: (payload && payload.variation_code) || null,
    };
  } else {
    // VTpass reported a hard failure: refund the customer.
    tx.status = 'failed';
    tx.refunded = true;
    tx.updatedAt = Date.now();
    if (!tx.details) tx.details = {};
    tx.details.vtpass = {
      requestId: parsed.requestId || (payload && payload.request_id) || '',
      serviceId: (payload && payload.serviceID) || '',
      variationCode: (payload && payload.variation_code) || null,
      failedCode: parsed.code || '',
      message: parsed.message || '',
    };
    refundFailedPurchase(ctx, tx);
  }
}

// Refund a failed purchase order (money goes back to the customer wallet).
function refundFailedPurchase(ctx, tx) {
  const db = ctx.db;
  const c = findCustomerById(db, tx.customerId);
  if (c) {
    c.balanceNaira += tx.amountNaira;
    addTx(db, {
      customerId: c.id, type: 'refund', status: 'completed', direction: 'credit',
      amountNaira: tx.amountNaira,
      description: `Refund for failed order #${tx.id}`,
      details: { orderId: tx.id },
    });
    addAlert(db, 'balance', `Order #${tx.id} failed at VTpass — ${nairaFmt(tx.amountNaira)} refunded to ${c.name}.`);
  }
}

/* product index for admin price editing */
function buildProducts() {
  const list = [];
  for (const p of DATA_PLANS) list.push({ id: p.id, kind: 'data', label: `${p.network} ${p.size} (30 days)`, priceNaira: p.priceNaira });
  for (const a of AIRTIME_AMOUNTS) list.push({ id: `airtime-${a}`, kind: 'airtime', label: `Airtime ₦${a}`, priceNaira: a });
  for (const a of ELECTRICITY_AMOUNTS) list.push({ id: `elec-${a}`, kind: 'electricity', label: `Electricity token ₦${a}`, priceNaira: a });
  for (const p of CABLE_PACKAGES) list.push({ id: p.id, kind: 'cable', label: `${p.provider} ${p.name} (1 month)`, priceNaira: p.priceNaira });
  return list;
}

function findProductById(id) {
  return buildProducts().find((x) => x.id === id) || null;
}

/* ------------------------------------------------------------------ */
/* main handler                                                        */
/* ------------------------------------------------------------------ */

async function handleApi(ctx) {
  const { req, res, method, path: p, body, db, save, secure } = ctx;
  // Keep the VTpass client config in sync with db settings, and fall back
  // to server environment variables (VTPASS_API_KEY etc.) when set.
  const s0 = (db && db.settings) || {};
  for (const [k, v] of Object.entries(vtpass.envSettings())) {
    if (v) s0[k] = v;
  }
  vtpass.setSettings(s0);
  const auth = getAuth(ctx);
  const b = body && typeof body === 'object' ? body : {};

  /* ---------------------------- bootstrap --------------------------- */
  if (method === 'GET' && p === '/api/bootstrap') {
    return send(res, 200, {
      ok: true,
      products: buildProducts(),
      dataPlans: DATA_PLANS,
      airtimeAmounts: AIRTIME_AMOUNTS,
      discos: DISCOS,
      electricityAmounts: ELECTRICITY_AMOUNTS,
      cablePackages: CABLE_PACKAGES,
      giftBrands: GIFT_BRANDS,
      giftCountries: GIFT_COUNTRIES,
      giftRates: giftRatesView(db),
      settings: publicSettings(db.settings),
      me: meView(auth),
    });
  }

  /* ---------------------------- admin auth ------------------------- */
  if (method === 'POST' && p === '/api/admin/setup') {
    if (db.owner) return fail(res, 409, 'An owner account already exists. Sign in instead.');
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!isEmail(email)) return fail(res, 400, 'Enter a valid admin email address.');
    if (password.length < 8) return fail(res, 400, 'Use an admin password of at least 8 characters.');
    db.owner = { name: 'Sonitex', email, password: hashSecret(password), failedLogins: 0, lockedUntil: 0, createdAt: Date.now() };
    const token = createSession(db, 'owner', email);
    logAction(db, 'owner', 'admin.setup', `Admin email ${email} set; admin password created.`);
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
    if (!verifySecret(password, db.owner.password)) {
      db.owner.failedLogins = (db.owner.failedLogins || 0) + 1;
      if (db.owner.failedLogins >= ADMIN_MAX_WRONG) {
        // Pause the login: a verification code is sent to the admin email.
        const code = randomDigits(6);
        db.otpChallenges[`admin-otp-${Date.now()}-${randomHex(4)}`] = {
          id: `admin-otp-${Date.now()}-${randomHex(4)}`,
          purpose: 'admin-otp', code, expiresAt: Date.now() + 10 * 60 * 1000,
        };
        db.owner.lockedUntil = Date.now() + LOCK_MS;
        logAction(db, 'owner', 'admin.login.pause', 'Too many wrong admin passwords; a verification code was sent to the admin email.');
        save(db);
        return fail(res, 429, 'Too many wrong admin passwords. A verification code was sent to your email.');
      }
      save(db);
      const left = ADMIN_MAX_WRONG - db.owner.failedLogins;
      return fail(res, 401, `Incorrect admin password. ${left} attempt(s) left before a verification code is required.`);
    }
    db.owner.failedLogins = 0;
    db.owner.lockedUntil = 0;
    const token = createSession(db, 'owner', db.owner.email);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Welcome, owner.', me: meView({ role: 'owner', owner: db.owner }) });
  }

  if (method === 'POST' && p === '/api/admin/login/verify') {
    const code = String(b.code || '').trim();
    const list = Object.values(db.otpChallenges || {}).filter((x) => x.purpose === 'admin-otp' && x.expiresAt > Date.now());
    if (!list.length) return fail(res, 400, 'No verification code is pending.');
    const ch = list[list.length - 1];
    if (ch.code !== code) return fail(res, 400, 'The code is incorrect.');
    for (const k of Object.keys(db.otpChallenges)) if (db.otpChallenges[k] === ch) delete db.otpChallenges[k];
    const token = createSession(db, 'owner', db.owner.email);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Admin verified.', me: meView({ role: 'owner', owner: db.owner }) });
  }

  if (method === 'POST' && p === '/api/logout') {
    if (auth) delete db.sessions[auth.token];
    save(db);
    res.setHeader('set-cookie', clearCookie());
    return send(res, 200, { ok: true });
  }

  /* ---------------------------- customer auth ------------------- */
  if (method === 'POST' && p === '/api/register') {
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const phone = normalizePhone(b.phone);
    const password = String(b.password || '');
    const pin = String(b.pin || '').trim();
    if (name.length < 2 || name.length > 80) return fail(res, 400, 'Enter your full name (2 to 80 characters).');
    if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
    if (password.length < 6) return fail(res, 400, 'Use a password of at least 6 characters.');
    if (!/^\d{4}$/.test(pin)) return fail(res, 400, 'Your transaction PIN must be exactly 4 digits.');
    if (db.owner && db.owner.email === email) return fail(res, 409, 'This email belongs to the shop owner.');
    if (db.customers.some((x) => x.phone === phone)) return fail(res, 409, 'An account with this phone number already exists. Sign up with a different phone number.');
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
    db.customers.push(c);
    const deviceId = String(b.deviceId || '');
    if (deviceId) c.devices[deviceId] = true;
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
    if (c.lockedUntil && c.lockedUntil > Date.now()) {
      return fail(res, 429, `Too many wrong password attempts. Try again in ${minutesLeft(c.lockedUntil)} minute(s).`);
    }
    if (!verifySecret(password, c.password)) {
      c.failedLogins = (c.failedLogins || 0) + 1;
      if (c.failedLogins >= MAX_LOGIN_ATTEMPTS) {
        c.lockedUntil = Date.now() + LOCK_MS;
        c.failedLogins = 0;
        save(db);
        return fail(res, 429, 'Too many wrong password attempts. This account is locked for 15 minutes.');
      }
      if (c.failedLogins >= 3) addAlert(db, 'failed-login', `Customer ${c.phone} has ${c.failedLogins} failed sign-in attempts.`);
      save(db);
      const left = MAX_LOGIN_ATTEMPTS - c.failedLogins;
      return fail(res, 401, `That password does not match this phone number. ${left} attempt(s) left before a 15-minute lock.`);
    }
    c.failedLogins = 0;
    c.lockedUntil = 0;
    const deviceId = String(b.deviceId || '');
    if (!deviceId || !c.devices[deviceId]) {
      // New device: an OTP code step appears before entry.
      const code = randomDigits(6);
      db.otpChallenges[`otp-${Date.now()}-${randomHex(4)}`] = {
        id: `otp-${Date.now()}-${randomHex(4)}`,
        phone, deviceId: deviceId || null, code, expiresAt: Date.now() + 10 * 60 * 1000,
        purpose: 'login',
      };
      save(db);
      return send(res, 200, {
        ok: false, needsOtp: true, phone,
        message: 'This is a new device. Enter the code sent to your phone/email.',
        otp: code,
      });
    }
    const token = createSession(db, 'customer', c.id);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Welcome back!', me: meView({ role: 'customer', customer: c }) });
  }

  if (method === 'POST' && p === '/api/login/verify') {
    const phone = normalizePhone(b.phone);
    const code = String(b.code || '').trim();
    const list = Object.values(db.otpChallenges || {}).filter((x) => x.phone === phone && x.expiresAt > Date.now() && x.purpose === 'login');
    if (!list.length) return fail(res, 400, 'No login code is pending for this phone number.');
    const ch = list[list.length - 1];
    if (ch.code !== code) return fail(res, 400, 'The code is incorrect.');
    for (const k of Object.keys(db.otpChallenges)) if (db.otpChallenges[k] === ch) delete db.otpChallenges[k];
    const c = db.customers.find((x) => x.phone === phone);
    if (c && ch.deviceId) c.devices[ch.deviceId] = true;
    if (!c) return fail(res, 400, 'No account was found with this phone number.');
    const token = createSession(db, 'customer', c.id);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, message: 'Logged in.', me: meView({ role: 'customer', customer: c }) });
  }

  /* ---------------------------- provider confirm endpoints ----- */
  let m = p.match(/^\/api\/funding\/(\d+)\/(confirm|reject)$/);
  if (m && (method === 'POST' || method === 'GET')) {
    const f = db.funding.find((x) => x.id === Number(m[1]));
    if (!f) return fail(res, 404, 'Funding request not found.');
    const methodName = String(b.method || (ctx.query && ctx.query.get('method')) || '');
    if (methodName !== f.method) return fail(res, 400, 'Wrong payment method.');
    if (f.status !== 'pending') return fail(res, 409, 'This funding request has already been decided.');
    if (method === 'POST' && m[2] === 'reject') {
      f.status = 'rejected';
      save(db);
      return send(res, 200, { ok: true, funding: publicFunding(f) });
    }
    f.status = 'confirmed';
    const c = db.customers.find((x) => x.id === f.customerId);
    if (c) {
      c.balanceNaira += f.amountNaira;
      addTx(db, {
        customerId: c.id, type: 'funding', status: 'completed', direction: 'credit',
        amountNaira: f.amountNaira,
        description: `Wallet funding ${f.ref} confirmed`,
        details: { reference: f.ref, method: f.method },
      });
      addAlert(db, 'balance', `Wallet funding of ${nairaFmt(f.amountNaira)} credited to ${c.name}.`);
    }
    save(db);
    return send(res, 200, { ok: true, message: 'Payment confirmed by the provider — wallet credited.', funding: publicFunding(f) });
  }

  /* ---------------------------- customer routes ----------------- */
  const customerRoutes = p.startsWith('/api/me') || p.startsWith('/api/purchase') || p === '/api/giftcards' || p === '/api/funding' || p === '/api/withdrawals';
  if (customerRoutes) {
    if (!auth || auth.role !== 'customer') {
      let msg = 'Please sign in to continue.';
      if (p.startsWith('/api/purchase') || p === '/api/funding') msg = 'Sign up to pay.';
      else if (p === '/api/giftcards') msg = 'Sign up to sell your card.';
      else msg = 'Sign up to see your buys…';
      return fail(res, 401, msg);
    }
    const c = auth.customer;
    if (c.status === 'suspended') return fail(res, 403, 'This account has been suspended. Please contact customer support.');
    if (c.status !== 'active') return fail(res, 403, 'Your account is waiting for the owner’s approval.');

    if (method === 'GET' && p === '/api/me/overview') {
      const transactions = db.transactions.filter((t) => t.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(viewTx);
      const giftCards = db.giftCards.filter((g) => g.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map((g) => viewGiftCard(g, false));
      return send(res, 200, { transactions, giftCards, account: publicCustomer(c) });
    }

    if (method === 'GET' && p === '/api/me/wallet') {
      const transactions = db.transactions.filter((t) => t.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(viewTx);
      const giftCards = db.giftCards.filter((g) => g.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map((g) => viewGiftCard(g, false));
      return send(res, 200, {
        balanceNaira: c.balanceNaira,
        transactions,
        giftCards,
        funding: db.funding.filter((f) => f.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(publicFunding),
        withdrawals: db.withdrawals.filter((w) => w.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map(publicWithdrawal),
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
      if (pinIsWeak(newPin)) return fail(res, 400, 'Choose a less obvious PIN — avoid 1234, 0000 and repeated digits.');
      c.pin = hashSecret(newPin);
      c.pinFailed = 0;
      c.pinLockedUntil = 0;
      save(db);
      return send(res, 200, { ok: true, message: 'Transaction PIN saved.', account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/funding') {
      const amountNaira = Number(b.amountNaira);
      const methodName = String(b.method || '');
      if (!Number.isInteger(amountNaira) || amountNaira < 50 || amountNaira > 1000000) return fail(res, 400, 'Enter a whole amount of at least ₦50 and at most ₦1,000,000.');
      if (!PAYMENT_METHODS.includes(methodName)) return fail(res, 400, `Choose a payment provider (${PAYMENT_METHODS.join(', ')}).`);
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
        message: `Funding request sent to ${methodName}. Your wallet is credited when the provider confirms the payment.`,
        funding: publicFunding(fr),
      });
    }

    if (method === 'POST' && p === '/api/purchase/data') {
      const network = String(b.network || '');
      const planId = String(b.planId || '');
      if (!NETWORKS.includes(network)) return fail(res, 400, 'Choose a network (MTN, Glo, Airtel or 9mobile).');
      const plan = DATA_PLANS.find((x) => x.id === planId);
      if (!plan || plan.network !== network) return fail(res, 400, 'Choose a data plan for the selected network.');
      const phone = normalizePhone(b.phone);
      if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
      const totalNaira = plan.priceNaira;
      const pinErr = requirePinForPurchase(c, totalNaira, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < totalNaira) return fail(res, 400, notEnough(c, totalNaira));
      c.balanceNaira -= totalNaira;
      const now = Date.now();
      const tx = addTx(db, {
        customerId: c.id, type: 'data', status: 'pending',
        direction: 'debit', amountNaira: totalNaira,
        description: `${plan.network} ${plan.size} data (30 days) — ${phone}`,
        details: { network: plan.network, planId: plan.id, size: plan.size, phone },
        createdAt: now, updatedAt: now,
      });
      save(db);
      if (vtpassReady(db)) {
        await submitVtpassOrder(ctx, tx, (ctx, tx) => buildDataPayload(ctx, tx));
        save(db);
      }
      let message;
      if (tx.status === 'delivered') message = 'Data order delivered through VTpass.';
      else if (tx.status === 'failed') message = 'Data order failed at VTpass — the money was refunded.';
      else message = vtpassReady(db) ? 'Data order recorded as pending — VTpass will confirm or fail it.' : 'Data order recorded as pending — it will deliver once VTpass is connected.';
      return send(res, 201, {
        ok: true,
        message,
        transaction: viewTx(tx),
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/purchase/airtime') {
      const network = String(b.network || '');
      if (!NETWORKS.includes(network)) return fail(res, 400, 'Choose a network (MTN, Glo, Airtel or 9mobile).');
      const amountNaira = Number(b.amountNaira);
      if (!Number.isInteger(amountNaira) || !AIRTIME_AMOUNTS.includes(amountNaira)) {
        return fail(res, 400, `Airtime amounts are ${AIRTIME_AMOUNTS.map((x) => '₦' + x).join(' · ')} — choose one of the preset amounts.`);
      }
      const phone = normalizePhone(b.phone);
      if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number.');
      const pinErr = requirePinForPurchase(c, amountNaira, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < amountNaira) return fail(res, 400, notEnough(c, amountNaira));
      c.balanceNaira -= amountNaira;
      const now = Date.now();
      const tx = addTx(db, {
        customerId: c.id, type: 'airtime', status: 'pending',
        direction: 'debit', amountNaira,
        description: `${network} airtime ₦${amountNaira} — ${phone}`,
        details: { network, amountNaira, phone },
        createdAt: now, updatedAt: now,
      });
      save(db);
      if (vtpassReady(db)) {
        await submitVtpassOrder(ctx, tx, (ctx, tx) => buildAirtimePayload(ctx, tx));
        save(db);
      }
      let message;
      if (tx.status === 'delivered') message = 'Airtime order delivered through VTpass.';
      else if (tx.status === 'failed') message = 'Airtime order failed at VTpass — the money was refunded.';
      else message = vtpassReady(db) ? 'Airtime order recorded as pending — VTpass will confirm or fail it.' : 'Airtime order recorded as pending — it will deliver once VTpass is connected.';
      return send(res, 201, {
        ok: true,
        message,
        transaction: viewTx(tx),
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/purchase/electricity') {
      const disco = String(b.disco || '');
      if (!DISCOS.includes(disco)) return fail(res, 400, 'Choose your electricity company.');
      const amountNaira = Number(b.amountNaira);
      if (!Number.isInteger(amountNaira) || !ELECTRICITY_AMOUNTS.includes(amountNaira)) {
        return fail(res, 400, 'Electricity token amounts are ₦1,000 · ₦2,000 · ₦5,000 · ₦10,000.');
      }
      const meterNumber = String(b.meterNumber || '').replace(/\D/g, '');
      if (!/^\d{6,15}$/.test(meterNumber)) return fail(res, 400, 'Enter a valid meter number (6 to 15 digits).');
      const pinErr = requirePinForPurchase(c, amountNaira, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < amountNaira) return fail(res, 400, notEnough(c, amountNaira));
      c.balanceNaira -= amountNaira;
      const now = Date.now();
      const tx = addTx(db, {
        customerId: c.id, type: 'electricity', status: 'pending',
        direction: 'debit', amountNaira,
        description: `${disco} ${nairaFmt(amountNaira)} token — meter ${meterNumber}`,
        details: { disco, amountNaira, meterNumber },
        createdAt: now, updatedAt: now,
      });
      save(db);
      if (vtpassReady(db)) {
        await submitVtpassOrder(ctx, tx, (ctx, tx) => buildElectricityPayload(ctx, tx));
        save(db);
      }
      let message;
      if (tx.status === 'delivered') message = 'Electricity order delivered through VTpass.';
      else if (tx.status === 'failed') message = 'Electricity order failed at VTpass — the money was refunded.';
      else message = vtpassReady(db) ? 'Electricity order recorded as pending — VTpass will confirm or fail it.' : 'Electricity order recorded as pending — it will deliver once VTpass is connected.';
      return send(res, 201, {
        ok: true,
        message,
        transaction: viewTx(tx),
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/purchase/cable') {
      const provider = String(b.provider || '');
      if (!CABLE_PROVIDERS.includes(provider)) return fail(res, 400, 'Choose a cable provider (DSTV, GOtv or Startimes).');
      const pkg = CABLE_PACKAGES.find((x) => x.id === String(b.packageId || ''));
      if (!pkg || pkg.provider !== provider) return fail(res, 400, 'Choose a package for the selected provider.');
      const smartcardNumber = String(b.smartcardNumber || '').replace(/\D/g, '');
      if (!/^\d{6,15}$/.test(smartcardNumber)) return fail(res, 400, 'Enter a valid smartcard / IUC number (6 to 15 digits).');
      const totalNaira = pkg.priceNaira;
      const pinErr = requirePinForPurchase(c, totalNaira, b);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      if (c.balanceNaira < totalNaira) return fail(res, 400, notEnough(c, totalNaira));
      c.balanceNaira -= totalNaira;
      const now = Date.now();
      const tx = addTx(db, {
        customerId: c.id, type: 'cable', status: 'pending',
        direction: 'debit', amountNaira: totalNaira,
        description: `${provider} ${pkg.name} (${pkg.period}) — ${smartcardNumber}`,
        details: { provider, packageId: pkg.id, packageName: pkg.name, smartcardNumber },
        createdAt: now, updatedAt: now,
      });
      save(db);
      if (vtpassReady(db)) {
        await submitVtpassOrder(ctx, tx, (ctx, tx) => buildCablePayload(ctx, tx));
        save(db);
      }
      let message;
      if (tx.status === 'delivered') message = 'Cable order delivered through VTpass.';
      else if (tx.status === 'failed') message = 'Cable order failed at VTpass — the money was refunded.';
      else message = vtpassReady(db) ? 'Cable order recorded as pending — VTpass will confirm or fail it.' : 'Cable order recorded as pending — it will deliver once VTpass is connected.';
      return send(res, 201, {
        ok: true,
        message,
        transaction: viewTx(tx),
        account: publicCustomer(c),
      });
    }

    if (method === 'POST' && p === '/api/giftcards') {
      let brand = String(b.brand || '').trim();
      if (!GIFT_BRANDS.includes(brand)) return fail(res, 400, `Choose a gift card brand from the list (${GIFT_BRANDS.join(', ')}).`);
      const country = String(b.country || '').trim();
      if (!GIFT_COUNTRIES.includes(country)) return fail(res, 400, 'Choose the card’s country.');
      const faceValue = Number(b.faceValue);
      if (!Number.isInteger(faceValue) || faceValue < 1 || faceValue > 500) return fail(res, 400, 'Enter the card amount (a whole number from 1 to 500).');
      const quantity = b.quantity == null || b.quantity === '' ? 1 : Number(b.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) return fail(res, 400, 'Quantity must be a whole number from 1 to 100.');
      const spread = Number((db.settings && db.settings.spread) || 5);
      const prestit = getGiftRate(db, brand, country);
      if (prestit == null) return fail(res, 400, 'Unknown brand/country combination.');
      const customerRateNaira = Math.floor((prestit * (100 - spread)) / 100);
      const payoutNaira = customerRateNaira * faceValue * quantity;
      const commissionNaira = (prestit - customerRateNaira) * faceValue * quantity;

      let cardCode = String(b.cardCode || '').trim();
      let image = typeof b.image === 'string' && b.image ? b.image : '';
      let fileName = null;
      if (!cardCode && !image) return fail(res, 400, 'Enter the card code or upload a photo of the card.');
      if (cardCode) {
        const rules = GIFT_CODE_RULES[brand];
        if (cardCode.length !== rules.len) return fail(res, 400, `The card code for ${brand} must be ${rules.len} characters.`);
        if (rules.prefix && !cardCode.startsWith(rules.prefix)) return fail(res, 400, `${brand} card codes must start with “${rules.prefix}”.`);
        if (db.giftCards.some((g) => g.cardCode === cardCode)) return fail(res, 409, 'This card code has already been sold.');
      } else {
        const m2 = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(image);
        if (!m2) return fail(res, 400, 'The photo must be a PNG, JPEG or WebP image.');
        const buf = Buffer.from(m2[2].replace(/\s/g, ''), 'base64');
        if (buf.length > 1.5 * 1024 * 1024) return fail(res, 400, 'The card photo is too large. Use an image under 1.5 MB.');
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
        fileName: fileName || undefined,
        customerId: c.id,
        status: 'pending',
        payoutNaira,
        commissionNaira,
        payoutCredited: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      db.giftCards.push(trade);
      let message;
      if (trade.kind === 'code') {
        if (prestotReady(db)) {
          completeGiftCard(db, trade);
          message = `Gift card sale confirmed through Prestmit — you will receive ${nairaFmt(payoutNaira)}.`;
        } else {
          message = 'Gift card sale recorded — waiting for Prestmit keys to deliver it.';
        }
      } else {
        message = 'Photo sale submitted — waiting for the owner to confirm or reject it.';
      }
      save(db);
      return send(res, 201, {
        ok: true,
        message,
        trade: viewGiftCard(trade, false),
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
        addAlert(db, 'withdrawal', `Big withdrawal of ${nairaFmt(amountNaira)} requested by ${c.name}.`);
      }
      save(db);
      return send(res, 201, { ok: true, message: 'Withdrawal request submitted. The owner will mark it as paid.', withdrawal: publicWithdrawal(w) });
    }

    return fail(res, 404, 'Not found.');
  }

  /* ---------------------------- admin routes ------------------- */
  const adminRoutes = p.startsWith('/api/admin');
  if (adminRoutes) {
    if (!auth || auth.role !== 'owner') return fail(res, 403, 'Admin access only. Sign in with the owner account to use the console.');

    if (method === 'GET' && p === '/api/admin/overview') {
      const now = Date.now();
      const stats = {
        customers: db.customers.length,
        totalBalanceNaira: db.customers.reduce((s, c) => s + (c.balanceNaira || 0), 0),
        pendingOrders: db.transactions.filter((t) => PURCHASE_TYPES.includes(t.type) && t.status === 'pending').length,
        pendingGiftCards: db.giftCards.filter((g) => g.status === 'pending').length,
        pendingWithdrawals: db.withdrawals.filter((w) => w.status === 'pending').length,
        pendingFundings: db.funding.filter((f) => f.status === 'pending').length,
        totalCommissionNaira: db.giftCards.reduce((s, g) => s + (g.commissionNaira || 0), 0),
        todayCommissionNaira: db.giftCards.filter((g) => g.createdAt > now - 24 * 60 * 60 * 1000).reduce((s, g) => s + (g.commissionNaira || 0), 0),
      };
      return send(res, 200, { stats });
    }

    if (method === 'GET' && p === '/api/admin/settings') {
      return send(res, 200, { settings: publicSettings(db.settings) });
    }

    if (method === 'POST' && p === '/api/admin/settings') {
      const s = db.settings;
      if (b.spread !== undefined) {
        const v = Number(b.spread);
        if (!Number.isInteger(v) || v < 0 || v > 50) return fail(res, 400, 'Spread must be a whole number from 0% to 50%.');
        s.spread = v;
      }
      if (b.vtpassApiKey !== undefined) s.vtpassApiKey = String(b.vtpassApiKey || '').trim();
      if (b.vtpassSecretKey !== undefined) s.vtpassSecretKey = String(b.vtpassSecretKey || '').trim();
      if (b.vtpassPublicKey !== undefined) s.vtpassPublicKey = String(b.vtpassPublicKey || '').trim();
      if (b.vtpassBaseUrl !== undefined) {
        const v = String(b.vtpassBaseUrl || '').trim();
        if (!v) return fail(res, 400, 'VTpass base URL cannot be empty.');
        s.vtpassBaseUrl = v.replace(/\/+$/, '');
      }
      if (b.prestoApiKey !== undefined) s.prestoApiKey = String(b.prestoApiKey || '').trim();
      if (b.prestoSecretKey !== undefined) s.prestoSecretKey = String(b.prestoSecretKey || '').trim();
      if (b.supportEmail !== undefined) {
        const v = String(b.supportEmail || '').trim();
        if (!isEmail(v)) return fail(res, 400, 'Enter a valid support email address.');
        s.supportEmail = v;
      }
      if (b.supportPhone !== undefined) s.supportPhone = String(b.supportPhone || '').trim();
      autoDeliverPending(db);
      logAction(db, 'owner', 'settings.updated', 'Admin settings saved.');
      save(db);
      return send(res, 200, { ok: true, message: 'Settings saved.', settings: publicSettings(db.settings) });
    }

    if (method === 'GET' && p === '/api/admin/giftcard-rates') {
      return send(res, 200, { rates: giftRatesView(db) });
    }

    if (method === 'POST' && p === '/api/admin/giftcard-rates') {
      const brand = String(b.brand || '').trim();
      const country = String(b.country || '').trim();
      const prestit = Number(b.prestitRate);
      if (!GIFT_BRANDS.includes(brand)) return fail(res, 400, 'Choose a gift card brand.');
      if (!GIFT_COUNTRIES.includes(country)) return fail(res, 400, 'Choose the card’s country.');
      if (!Number.isInteger(prestit) || prestit < 1) return fail(res, 400, 'The Prestmit rate must be a whole number above 0.');
      if (!db.settings.giftRates[brand]) db.settings.giftRates[brand] = {};
      db.settings.giftRates[brand][country] = prestit;
      logAction(db, 'owner', 'giftcard.rate', `${brand} ${country} Prestmit rate set to ${prestit} per $1.`);
      save(db);
      return send(res, 200, { ok: true, rates: giftRatesView(db) });
    }

    if (method === 'GET' && p === '/api/admin/products') {
      return send(res, 200, { products: buildProducts() });
    }

    if (method === 'POST' && p === '/api/admin/products') {
      const id = String(b.id || '');
      const priceNaira = Number(b.priceNaira);
      const prod = findProductById(id);
      if (!prod) return fail(res, 404, 'Product not found.');
      if (!Number.isInteger(priceNaira) || priceNaira < 1) return fail(res, 400, 'Enter a whole price above 0.');
      if (prod.kind === 'data') {
        const plan = DATA_PLANS.find((x) => x.id === id);
        if (plan) plan.priceNaira = priceNaira;
      } else if (prod.kind === 'airtime') {
        const n = Number(id.replace('airtime-', ''));
        if (AIRTIME_AMOUNTS.includes(n)) { /* airtime is a preset; price change not allowed */ return fail(res, 400, 'Airtime amounts are fixed presets.'); }
      } else if (prod.kind === 'electricity') {
        const n = Number(id.replace('elec-', ''));
        if (ELECTRICITY_AMOUNTS.includes(n)) return fail(res, 400, 'Electricity token amounts are fixed presets.');
      } else if (prod.kind === 'cable') {
        const pkg = CABLE_PACKAGES.find((x) => x.id === id);
        if (pkg) pkg.priceNaira = priceNaira;
      }
      logAction(db, 'owner', 'product.price', `${id} price set to ${priceNaira}.`);
      save(db);
      return send(res, 200, { ok: true, products: buildProducts() });
    }

    if (method === 'GET' && p === '/api/admin/giftcards') {
      const list = db.giftCards.slice().sort((x, y) => y.createdAt - x.createdAt).map((g) => ({
        ...viewGiftCard(g, true),
        customer: db.customers.find((c) => c.id === g.customerId) ? publicCustomer(db.customers.find((c) => c.id === g.customerId)) : null,
      }));
      return send(res, 200, { giftCards: list });
    }

    m = p.match(/^\/api\/admin\/giftcards\/(\d+)\/decision$/);
    if (m && method === 'POST') {
      const trade = db.giftCards.find((x) => x.id === Number(m[1]));
      if (!trade) return fail(res, 404, 'Gift card trade not found.');
      if (trade.status !== 'pending') return fail(res, 409, 'This gift card trade is already decided.');
      const decision = String(b.decision || '');
      if (decision === 'confirm') completeGiftCard(db, trade);
      else if (decision === 'reject') rejectGiftCard(db, trade);
      else return fail(res, 400, 'Decision must be confirm or reject.');
      logAction(db, 'owner', 'giftcard.decision', `Gift card trade #${trade.id} ${decision}.`);
      save(db);
      return send(res, 200, { ok: true, trade: viewGiftCard(trade, true) });
    }

    if (method === 'GET' && p === '/api/admin/withdrawals') {
      const list = db.withdrawals.slice().sort((x, y) => y.createdAt - x.createdAt).map((w) => ({
        ...publicWithdrawal(w),
        customer: db.customers.find((c) => c.id === w.customerId) ? publicCustomer(db.customers.find((c) => c.id === w.customerId)) : null,
      }));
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
      } else if (decision === 'rejected') {
        w.status = 'rejected';
        const c = db.customers.find((x) => x.id === w.customerId);
        if (c) {
          c.balanceNaira += w.amountNaira;
          addTx(db, {
            customerId: c.id, type: 'refund', status: 'completed', direction: 'credit',
            amountNaira: w.amountNaira,
            description: `Withdrawal ${w.id} rejected — refunded`,
            details: { withdrawal: w.id },
          });
          addAlert(db, 'balance', `Withdrawal of ${nairaFmt(w.amountNaira)} refunded to ${c.name}.`);
        }
      } else {
        return fail(res, 400, 'Decision must be paid or rejected.');
      }
      logAction(db, 'owner', 'withdrawal.decision', `Withdrawal #${w.id} ${decision}.`);
      save(db);
      return send(res, 200, { ok: true, withdrawal: publicWithdrawal(w) });
    }

    if (method === 'GET' && p === '/api/admin/funding') {
      const list = db.funding.slice().sort((x, y) => y.createdAt - x.createdAt).map((f) => ({
        ...publicFunding(f),
        customer: db.customers.find((c) => c.id === f.customerId) ? publicCustomer(db.customers.find((c) => c.id === f.customerId)) : null,
      }));
      return send(res, 200, { funding: list });
    }

    if (method === 'GET' && p === '/api/admin/transactions') {
      const list = db.transactions.slice().sort((x, y) => y.createdAt - x.createdAt).map((t) => ({
        ...viewTx(t),
        customer: db.customers.find((c) => c.id === t.customerId) ? publicCustomer(db.customers.find((c) => c.id === t.customerId)) : null,
      }));
      return send(res, 200, { transactions: list });
    }

    m = p.match(/^\/api\/admin\/transactions\/(\d+)\/requery$/);
    if (m && method === 'POST') {
      const tx = db.transactions.find((x) => x.id === Number(m[1]));
      if (!tx) return fail(res, 404, 'Transaction not found.');
      if (!PURCHASE_TYPES.includes(tx.type)) return fail(res, 400, 'Only top-up orders can be requeued.');
      if (tx.status !== 'pending') return fail(res, 409, `Only pending orders can be requeued (current status: ${tx.status}).`);
      const v = tx.details && tx.details.vtpass;
      if (!v || !v.requestId) return fail(res, 400, 'This order has no VTpass request id.');
      try {
        const rq = await vtpass.requery({ request_id: v.requestId });
        const parsed = vtpass.parsePurchase(rq);
        if (parsed.status === 'delivered') {
          tx.status = 'delivered';
          tx.updatedAt = Date.now();
          if (!tx.details) tx.details = {};
          tx.details.vtpass = {
            requestId: parsed.requestId || v.requestId,
            serviceId: v.serviceId || '',
            variationCode: v.variationCode || null,
          };
          if (parsed.productName) tx.details.vtpass.productName = parsed.productName;
          if (parsed.purchasedCode) tx.details.vtpass.purchasedCode = parsed.purchasedCode;
          if (parsed.token) {
            tx.details.vtpass.token = parsed.token;
            if (tx.type === 'electricity') tx.token = parsed.token;
          }
        } else if (parsed.status === 'failed') {
          tx.status = 'failed';
          tx.refunded = true;
          tx.updatedAt = Date.now();
          refundFailedPurchase(ctx, tx);
        }
        // pending stays pending
      } catch (err) {
        return fail(res, 500, 'Could not reach VTpass to requery this order.');
      }
      logAction(db, 'owner', 'order.requery', `Order #${tx.id} requeued at VTpass.`);
      save(db);
      return send(res, 200, { ok: true, transaction: viewTx(tx) });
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
      } else if (next === 'failed') {
        tx.status = 'failed';
        tx.updatedAt = Date.now();
        if (!tx.refunded) {
          tx.refunded = true;
          const c = db.customers.find((x) => x.id === tx.customerId);
          if (c) {
            c.balanceNaira += tx.amountNaira;
            addTx(db, {
              customerId: c.id, type: 'refund', status: 'completed', direction: 'credit',
              amountNaira: tx.amountNaira,
              description: `Refund for failed order #${tx.id}`,
              details: { orderId: tx.id },
            });
            addAlert(db, 'balance', `Order #${tx.id} failed — ${nairaFmt(tx.amountNaira)} refunded to ${c.name}.`);
          }
        }
      } else {
        return fail(res, 400, 'A purchase can only be marked delivered or failed.');
      }
      logAction(db, 'owner', 'order.decision', `Order #${tx.id} marked ${next}.`);
      save(db);
      return send(res, 200, { ok: true, transaction: viewTx(tx) });
    }

    if (method === 'GET' && p === '/api/admin/log') {
      return send(res, 200, { log: db.adminLog.slice(-200).reverse() });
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
      logAction(db, 'owner', 'admin.password', 'Admin password changed.');
      save(db);
      return send(res, 200, { ok: true, message: 'Admin password updated.' });
    }

    m = p.match(/^\/api\/admin\/uploads\/([a-zA-Z0-9._-]+)$/);
    if (method === 'GET' && m) {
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
