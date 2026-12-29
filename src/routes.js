'use strict';
const fs = require('fs');
const path = require('path');
const {
  NETWORKS, NETWORK_LIMITS, AIRTIME_PRESETS, ELECTRICITY_AMOUNTS, DISCO_CODES,
  STATES, LGAS, STATE_DISCO, DISCO_AREA_NOTES, CATALOG, GIFT_COUNTRIES, CURRENCIES, DEFAULT_SETTINGS,
} = require('./data');
const {
  hashSecret, verifySecret, normalizePhone, isNigerianPhone, isEmail, fmtKobo,
  randomDigits, randomHex, makeRef, maskTail,
} = require('./util');
const { createSession, destroyCustomerSessions, UPLOAD_DIR } = require('./store');

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const PIN_MAX_ATTEMPTS = 5;
const PURCHASE_TYPES = ['airtime', 'data', 'electricity', 'cable'];

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function fail(res, status, error) {
  return send(res, status, { error });
}

function nairaLabel(n) {
  return '₦' + Number(n).toLocaleString('en-NG');
}

function publicSettings(s) {
  return {
    bankName: s.bankName,
    accountName: s.accountName,
    accountNumber: s.accountNumber,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone || '',
    electricityFeePercent: s.electricityFeePercent,
    announcement: s.announcement || '',
  };
}

function publicCustomer(c) {
  return {
    id: c.id,
    customerNumber: c.customerNumber,
    name: c.name,
    email: c.email,
    phone: c.phone,
    state: c.state,
    lga: c.lga,
    balanceKobo: c.balanceKobo,
    status: c.status,
    hasPin: !!c.pin,
    createdAt: c.createdAt,
  };
}

function viewTx(tx, isOwner) {
  const details = { ...(tx.details || {}) };
  if (tx.type === 'giftcard') {
    if (details.cardCode) details.cardCode = isOwner ? details.cardCode : maskTail(details.cardCode, 4);
    if (details.fileName) {
      if (isOwner) details.photoUrl = `/api/admin/uploads/${details.fileName}`;
      delete details.fileName;
    }
    if (!isOwner) delete details.photoUrl;
  }
  return { ...tx, details };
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
    return { role: 'owner', owner: { name: auth.owner.name, email: auth.owner.email, phone: auth.owner.phone } };
  }
  return { role: 'customer', account: publicCustomer(auth.customer) };
}

function addTx(db, data) {
  const now = Date.now();
  const tx = { id: db.nextIds.transaction++, createdAt: now, updatedAt: now, status: 'pending', refunded: false, ...data };
  db.transactions.push(tx);
  return tx;
}

function notEnough(c, costKobo) {
  return `Not enough wallet balance. You have ${fmtKobo(c.balanceKobo)} but this costs ${fmtKobo(costKobo)}. Add money in the Wallet tab first.`;
}

function minutesLeft(until) {
  return Math.max(1, Math.ceil((until - Date.now()) / 60000));
}

/** Returns null when OK, or {status, error} when the PIN is wrong / locked. Mutates counters. */
function checkPin(c, pin) {
  if (!c.pin) return null;
  if (c.pinLockedUntil && c.pinLockedUntil > Date.now()) {
    return { status: 429, error: `Too many wrong PIN attempts. Try again in ${minutesLeft(c.pinLockedUntil)} minute(s), or ask the shop owner to reset your PIN.` };
  }
  const p = String(pin == null ? '' : pin).trim();
  if (!/^\d{4}$/.test(p)) return { status: 400, error: 'Enter your 4-digit transaction PIN to continue.' };
  if (!verifySecret(p, c.pin)) {
    c.pinFailed = (c.pinFailed || 0) + 1;
    if (c.pinFailed >= PIN_MAX_ATTEMPTS) {
      c.pinLockedUntil = Date.now() + LOCK_MS;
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
  const asc = '01234567890';
  const desc = '09876543210';
  return asc.includes(p) || desc.includes(p);
}

/* ------------------------------------------------------------------ */
/* main handler                                                        */
/* ------------------------------------------------------------------ */

async function handleApi(ctx) {
  const { req, res, method, path: p, body, db, save, secure } = ctx;
  const auth = getAuth(ctx);
  const b = body && typeof body === 'object' ? body : {};

  /* ---------------------------- bootstrap --------------------------- */
  if (method === 'GET' && p === '/api/bootstrap') {
    return send(res, 200, {
      catalog: CATALOG,
      areas: { states: STATES, lgasByState: LGAS },
      stateDisco: STATE_DISCO,
      discoAreaNotes: DISCO_AREA_NOTES,
      discoCodes: DISCO_CODES,
      giftCountries: GIFT_COUNTRIES,
      currencies: CURRENCIES,
      networkLimits: NETWORK_LIMITS,
      airtimePresets: AIRTIME_PRESETS,
      electricityAmounts: ELECTRICITY_AMOUNTS,
      settings: publicSettings(db.settings),
      hasOwner: !!db.owner,
      me: meView(auth),
    });
  }

  /* ----------------------------- auth ------------------------------- */
  if (method === 'POST' && p === '/api/register') {
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const phone = normalizePhone(b.phone);
    const state = String(b.state || '');
    const lga = String(b.lga || '');
    const password = String(b.password || '');
    if (name.length < 2 || name.length > 80) return fail(res, 400, 'Enter your full name (2 to 80 characters).');
    if (!isEmail(email)) return fail(res, 400, 'Enter a valid email address.');
    if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.');
    if (!STATES.includes(state)) return fail(res, 400, 'Choose your state.');
    if (!(LGAS[state] || []).includes(lga)) return fail(res, 400, 'Choose your local government area.');
    if (password.length < 6) return fail(res, 400, 'Use a password of at least 6 characters.');
    if (db.owner && db.owner.email.toLowerCase() === email) return fail(res, 409, 'This email belongs to the shop owner. Use a different email to register as a customer.');
    if (db.customers.some((c) => c.email === email)) return fail(res, 409, 'An account with this email already exists. Log in instead, or use “Forgot password?” if you lost it.');
    if (db.customers.some((c) => c.phone === phone)) return fail(res, 409, 'An account with this phone number already exists. Log in instead, or use “Forgot password?” if you lost it.');
    const active = b.confirmAge === true;
    const now = Date.now();
    const c = {
      id: db.nextIds.customer++,
      customerNumber: db.nextCustomerNumber++,
      name, email, phone, state, lga,
      password: hashSecret(password),
      status: active ? 'active' : 'pending',
      balanceKobo: 0,
      pin: null,
      pinFailed: 0,
      pinLockedUntil: 0,
      failedLogins: 0,
      lockedUntil: 0,
      createdAt: now,
    };
    db.customers.push(c);
    if (!active) {
      save(db);
      return send(res, 201, { ok: true, message: 'Registration saved, but the 18-or-older confirmation was not given, so your account is waiting for the owner’s approval. The shop will not open for this email until it is approved.' });
    }
    const token = createSession(db, 'customer', c.id);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 201, { ok: true, message: `Welcome to Valore, ${c.name.split(' ')[0]}! Your account is ready — Customer No. ${c.customerNumber}.`, me: meView(getAuth({ ...ctx, cookies: { valore_sid: token } })) });
  }

  if (method === 'POST' && p === '/api/login') {
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!email) return fail(res, 400, 'Enter your email address.');
    if (!password) return fail(res, 400, 'Enter your password.');
    const c = db.customers.find((x) => x.email === email);
    if (!c) return fail(res, 401, 'No customer account was found with this email address. Check the email or sign up for free.');
    if (c.lockedUntil && c.lockedUntil > Date.now()) {
      return fail(res, 429, `Too many wrong password attempts. Try again in ${minutesLeft(c.lockedUntil)} minute(s), or use “Forgot password?” to reset it and unlock the account.`);
    }
    if (!verifySecret(password, c.password)) {
      c.failedLogins = (c.failedLogins || 0) + 1;
      if (c.failedLogins >= MAX_LOGIN_ATTEMPTS) {
        c.lockedUntil = Date.now() + LOCK_MS;
        c.failedLogins = 0;
        save(db);
        return fail(res, 429, 'Too many wrong password attempts. This account is locked for 15 minutes. Use “Forgot password?” to unlock it with your registered phone number.');
      }
      save(db);
      const left = MAX_LOGIN_ATTEMPTS - c.failedLogins;
      return fail(res, 401, `That password does not match this email. You have ${left} attempt${left === 1 ? '' : 's'} left before a 15-minute lock — or reset it with “Forgot password?”.`);
    }
    if (c.status === 'suspended') return fail(res, 403, 'This account has been suspended. Please contact customer support.');
    if (c.status !== 'active') return fail(res, 403, 'Your account is waiting for the owner’s approval. Message support if it takes long.');
    c.failedLogins = 0;
    c.lockedUntil = 0;
    const token = createSession(db, 'customer', c.id);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, me: meView({ role: 'customer', customer: c }) });
  }

  if (method === 'POST' && p === '/api/admin/login') {
    if (!db.owner) return fail(res, 409, 'No owner account exists yet. Complete the first-time setup first.');
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    const o = db.owner;
    if (!email) return fail(res, 400, 'Enter the owner email address.');
    if (!password) return fail(res, 400, 'Enter the admin password.');
    if (o.lockedUntil && o.lockedUntil > Date.now()) {
      return fail(res, 429, `Too many wrong admin attempts. Try again in ${minutesLeft(o.lockedUntil)} minute(s).`);
    }
    if (email !== o.email.toLowerCase() || !verifySecret(password, o.password)) {
      o.failedLogins = (o.failedLogins || 0) + 1;
      if (o.failedLogins >= MAX_LOGIN_ATTEMPTS) {
        o.lockedUntil = Date.now() + LOCK_MS;
        o.failedLogins = 0;
        save(db);
        return fail(res, 429, 'Too many wrong admin attempts. Admin sign-in is locked for 15 minutes.');
      }
      save(db);
      const left = MAX_LOGIN_ATTEMPTS - o.failedLogins;
      return fail(res, 401, `This is not the owner account. Check the email and password (${left} attempt${left === 1 ? '' : 's'} left).`);
    }
    o.failedLogins = 0;
    o.lockedUntil = 0;
    const token = createSession(db, 'owner', o.email);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 200, { ok: true, me: meView({ role: 'owner', owner: o }) });
  }

  if (method === 'POST' && p === '/api/admin/setup') {
    if (db.owner) return fail(res, 409, 'An owner account already exists. Sign in instead.');
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const phone = normalizePhone(b.phone);
    const password = String(b.password || '');
    if (name.length < 2 || name.length > 80) return fail(res, 400, 'Enter the owner’s full name.');
    if (!isEmail(email)) return fail(res, 400, 'Enter a valid email address.');
    if (db.customers.some((c) => c.email === email)) return fail(res, 409, 'A customer already uses this email. Use a different email for the owner.');
    if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number for the owner, e.g. 0803 123 4567.');
    if (password.length < 8) return fail(res, 400, 'Use an admin password of at least 8 characters.');
    db.owner = {
      name, email, phone,
      password: hashSecret(password),
      failedLogins: 0,
      lockedUntil: 0,
      createdAt: Date.now(),
    };
    const token = createSession(db, 'owner', email);
    save(db);
    res.setHeader('set-cookie', sessionCookie(token, secure));
    return send(res, 201, { ok: true, message: 'Owner account created. Welcome to your shop console.', me: meView({ role: 'owner', owner: db.owner }) });
  }

  if (method === 'POST' && p === '/api/logout') {
    if (auth) delete db.sessions[auth.token];
    save(db);
    res.setHeader('set-cookie', clearCookie());
    return send(res, 200, { ok: true });
  }

  if (method === 'POST' && p === '/api/reset-password') {
    const email = String(b.email || '').trim().toLowerCase();
    const phone = normalizePhone(b.phone);
    const newPassword = String(b.newPassword || '');
    if (!email) return fail(res, 400, 'Enter the email address you registered with.');
    if (!phone) return fail(res, 400, 'Enter the phone number you registered with.');
    if (newPassword.length < 6) return fail(res, 400, 'Use a new password of at least 6 characters.');
    const c = db.customers.find((x) => x.email === email);
    if (!c || c.phone !== phone) return fail(res, 400, 'We could not find an account with that email and phone number. Check both and try again.');
    c.password = hashSecret(newPassword);
    c.failedLogins = 0;
    c.lockedUntil = 0;
    destroyCustomerSessions(db, c.id);
    save(db);
    return send(res, 200, { ok: true, message: 'Your password has been reset. Sign in with your new password.' });
  }

  /* ================================================================== */
  /* CUSTOMER ROUTES                                                    */
  /* ================================================================== */

  const customerRoutes = p.startsWith('/api/me') || p.startsWith('/api/purchase') || p === '/api/giftcards' || p === '/api/funding';
  const adminRoutes = p.startsWith('/api/admin');

  if (customerRoutes) {
    if (!auth || auth.role !== 'customer') return fail(res, 401, 'Please sign in to continue.');
    const c = auth.customer;
    if (c.status === 'suspended') return fail(res, 403, 'This account has been suspended. Please contact customer support.');
    if (c.status !== 'active') return fail(res, 403, 'Your account is waiting for the owner’s approval.');

    if (method === 'GET' && p === '/api/me/overview') {
      const transactions = db.transactions.filter((t) => t.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt).map((t) => viewTx(t, false));
      const funding = db.funding.filter((f) => f.customerId === c.id).sort((x, y) => y.createdAt - x.createdAt);
      return send(res, 200, { transactions, funding, account: publicCustomer(c) });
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
      return send(res, 200, { ok: true, message: 'Transaction PIN saved. You will enter it when buying anything from your wallet.', account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/me/promo') {
      const code = String(b.code || '').trim().toUpperCase();
      if (!code) return fail(res, 400, 'Enter a promo code first.');
      const promo = db.promos.find((x) => x.code === code);
      if (!promo) return fail(res, 400, 'This promo code is not valid. Check the spelling and try again.');
      if (!promo.active) return fail(res, 400, 'This promo code is no longer active.');
      if (promo.expiresAt && promo.expiresAt < Date.now()) return fail(res, 400, 'This promo code has expired.');
      if (promo.usedCount >= promo.maxUses) return fail(res, 400, 'This promo code has reached its usage limit.');
      const already = db.transactions.some((t) => t.customerId === c.id && t.type === 'promo' && t.details && t.details.code === promo.code);
      if (already) return fail(res, 400, 'You have already used this promo code.');
      c.balanceKobo += promo.amountKobo;
      promo.usedCount += 1;
      addTx(db, {
        customerId: c.id, type: 'promo', status: 'completed', direction: 'credit', amountKobo: promo.amountKobo,
        description: `Promo code ${promo.code}`, details: { code: promo.code },
      });
      save(db);
      return send(res, 200, { ok: true, message: `Promo code applied — ${fmtKobo(promo.amountKobo)} added to your wallet.`, account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/funding') {
      const amountNaira = Number(b.amountNaira);
      const methodName = String(b.method || 'Bank transfer');
      if (!Number.isFinite(amountNaira) || !Number.isInteger(amountNaira) || amountNaira < 100) return fail(res, 400, 'Minimum add is ₦100 — enter a whole amount of ₦100 or more.');
      if (amountNaira > 1000000) return fail(res, 400, 'The most you can add in one transfer is ₦1,000,000. Split larger amounts into more than one transfer.');
      if (methodName !== 'Bank transfer') {
        return fail(res, 400, `${methodName} payments are not connected yet. Please use Bank transfer — your wallet is credited as soon as the owner confirms your transfer.`);
      }
      const fr = {
        id: db.nextIds.funding++,
        ref: makeRef('VAL'),
        customerId: c.id,
        amountKobo: amountNaira * 100,
        method: 'Bank transfer',
        status: 'pending',
        createdAt: Date.now(),
        decidedAt: null,
      };
      db.funding.push(fr);
      save(db);
      return send(res, 201, {
        ok: true,
        message: `Bank transfer requested. Transfer ${fmtKobo(fr.amountKobo)} to the account below using reference ${fr.ref}. Your wallet is credited as soon as the owner confirms it.`,
        funding: fr,
        settings: publicSettings(db.settings),
      });
    }

    if (method === 'POST' && p === '/api/purchase/airtime') {
      const network = String(b.network || '');
      const phone = normalizePhone(b.phone);
      const amountNaira = Number(b.amountNaira);
      const limits = NETWORK_LIMITS[network];
      if (!NETWORKS.includes(network) || !limits) return fail(res, 400, 'Choose a network (MTN, Glo, Airtel or 9mobile).');
      if (!/^\d+$/.test(String(b.amountNaira)) || !Number.isFinite(amountNaira)) return fail(res, 400, 'Enter a whole naira amount for airtime.');
      if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.');
      if (amountNaira < limits.min) return fail(res, 400, `${network} airtime runs from ${nairaLabel(limits.min)} to ${nairaLabel(limits.max)} at once — enter an amount in that range.`);
      if (amountNaira > limits.max) return fail(res, 400, `The most you can buy on ${network} at once is ${nairaLabel(limits.max)}. You can buy again to add more.`);
      const amountKobo = amountNaira * 100;
      if (c.balanceKobo < amountKobo) return fail(res, 400, notEnough(c, amountKobo));
      const pinErr = checkPin(c, b.pin);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      c.balanceKobo -= amountKobo;
      const tx = addTx(db, {
        customerId: c.id, type: 'airtime', direction: 'debit', amountKobo, status: 'pending',
        description: `${network} ${nairaLabel(amountNaira)} airtime — ${phone}`,
        details: { network, phone, amountNaira },
      });
      save(db);
      return send(res, 201, { ok: true, message: `Airtime order recorded: ${nairaLabel(amountNaira)} ${network} for ${phone} — pending delivery.`, transaction: viewTx(tx, false), account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/purchase/data') {
      const network = String(b.network || '');
      const phone = normalizePhone(b.phone);
      const plan = CATALOG.plans.find((x) => x.id === String(b.planId || ''));
      if (!NETWORKS.includes(network)) return fail(res, 400, 'Choose a network (MTN, Glo, Airtel or 9mobile).');
      if (!plan || plan.network !== network) return fail(res, 400, 'Choose a data plan for the selected network.');
      if (!isNigerianPhone(phone)) return fail(res, 400, 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.');
      const amountKobo = plan.priceNaira * 100;
      if (c.balanceKobo < amountKobo) return fail(res, 400, notEnough(c, amountKobo));
      const pinErr = checkPin(c, b.pin);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      c.balanceKobo -= amountKobo;
      const tx = addTx(db, {
        customerId: c.id, type: 'data', direction: 'debit', amountKobo, status: 'pending',
        description: `${network} ${plan.size} data (${plan.validity}) — ${phone}`,
        details: { network, phone, planId: plan.id, size: plan.size, validity: plan.validity },
      });
      save(db);
      return send(res, 201, { ok: true, message: `Data order recorded: ${network} ${plan.size} for ${phone} — pending delivery.`, transaction: viewTx(tx, false), account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/purchase/electricity') {
      const disco = String(b.disco || '');
      const meterNumber = String(b.meterNumber || '').replace(/\D/g, '');
      const amountNaira = Number(b.amountNaira);
      const state = STATES.includes(String(b.state || '')) ? String(b.state) : '';
      if (!CATALOG.discos.includes(disco)) return fail(res, 400, 'Choose your electricity company.');
      if (!/^\d{10,15}$/.test(meterNumber)) return fail(res, 400, 'Enter a valid meter number (10 to 15 digits).');
      if (!/^\d+$/.test(String(b.amountNaira)) || !Number.isFinite(amountNaira)) return fail(res, 400, 'Enter a whole naira amount for the token.');
      if (amountNaira < 500) return fail(res, 400, 'Electricity tokens start from ₦500.');
      if (amountNaira > 200000) return fail(res, 400, 'The most you can buy for electricity at once is ₦200,000.');
      const valueKobo = amountNaira * 100;
      const feeKobo = Math.round(valueKobo * Number(db.settings.electricityFeePercent) / 100);
      const totalKobo = valueKobo + feeKobo;
      if (c.balanceKobo < totalKobo) return fail(res, 400, notEnough(c, totalKobo));
      const pinErr = checkPin(c, b.pin);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      c.balanceKobo -= totalKobo;
      const tx = addTx(db, {
        customerId: c.id, type: 'electricity', direction: 'debit', amountKobo: totalKobo, status: 'pending',
        description: `${disco} ${nairaLabel(amountNaira)} token — meter ${meterNumber}`,
        details: { disco, ...(state ? { state } : {}), meterNumber, valueKobo, feeKobo },
      });
      save(db);
      return send(res, 201, { ok: true, message: `Electricity order recorded: ${nairaLabel(amountNaira)} token for meter ${meterNumber} — pending delivery. Total paid: ${fmtKobo(totalKobo)} (includes ${fmtKobo(feeKobo)} fee).`, transaction: viewTx(tx, false), account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/purchase/cable') {
      const provider = String(b.provider || '');
      const smartcardNumber = String(b.smartcardNumber || '').replace(/\D/g, '');
      const pkg = CATALOG.cablePackages.find((x) => x.id === String(b.packageId || ''));
      if (!CATALOG.cableProviders.includes(provider)) return fail(res, 400, 'Choose a cable provider (DSTV, GOtv or Startimes).');
      if (!pkg || pkg.provider !== provider) return fail(res, 400, 'Choose a package for the selected provider.');
      if (!/^\d{8,15}$/.test(smartcardNumber)) return fail(res, 400, 'Enter a valid smartcard / IUC number (8 to 15 digits).');
      const amountKobo = pkg.priceNaira * 100;
      if (c.balanceKobo < amountKobo) return fail(res, 400, notEnough(c, amountKobo));
      const pinErr = checkPin(c, b.pin);
      if (pinErr) { save(db); return fail(res, pinErr.status, pinErr.error); }
      c.balanceKobo -= amountKobo;
      const tx = addTx(db, {
        customerId: c.id, type: 'cable', direction: 'debit', amountKobo, status: 'pending',
        description: `${provider} ${pkg.name} (${pkg.period}) — ${smartcardNumber}`,
        details: { provider, smartcardNumber, packageId: pkg.id, packageName: pkg.name, period: pkg.period },
      });
      save(db);
      return send(res, 201, { ok: true, message: `Cable order recorded: ${provider} ${pkg.name} for ${smartcardNumber} — pending delivery.`, transaction: viewTx(tx, false), account: publicCustomer(c) });
    }

    if (method === 'POST' && p === '/api/giftcards') {
      let brand = String(b.brand || '');
      const customBrand = String(b.customBrand || '').trim();
      const region = String(b.region || '');
      const customRegion = String(b.customRegion || '').trim();
      let currency = String(b.currency || '');
      const customCurrency = String(b.customCurrency || '').trim();
      const faceValue = Number(b.faceValue);
      const rateNaira = Number(b.rateNaira);
      const quantity = b.quantity == null || b.quantity === '' ? 1 : Number(b.quantity);
      const format = String(b.format || 'E-code');
      const cardCode = String(b.cardCode || '').trim();
      const image = typeof b.image === 'string' && b.image ? b.image : '';

      if (!CATALOG.giftCardBrands.includes(brand)) return fail(res, 400, 'Choose the gift card brand.');
      if (brand === 'Other') { if (customBrand.length < 2 || customBrand.length > 40) return fail(res, 400, 'Type in the gift card brand.'); brand = customBrand; }
      if (!Object.prototype.hasOwnProperty.call(GIFT_COUNTRIES, region) && region !== 'Other') return fail(res, 400, 'Choose the card’s country.');
      if (region === 'Other' && (customRegion.length < 2 || customRegion.length > 40)) return fail(res, 400, 'Type in the gift card’s country.');
      if (region !== 'Other') currency = GIFT_COUNTRIES[region];
      if (!CURRENCIES.includes(currency) && !(currency === 'Other' && customCurrency)) {
        if (currency === 'Other') return fail(res, 400, 'Type in the gift card’s currency.');
        return fail(res, 400, 'Choose the card’s currency.');
      }
      if (currency === 'Other') currency = customCurrency.trim().toUpperCase().slice(0, 8);
      if (!Number.isFinite(faceValue) || faceValue <= 0 || faceValue > 100000) return fail(res, 400, 'Enter the card’s face value (a number above 0).');
      if (!Number.isFinite(rateNaira) || rateNaira <= 0 || rateNaira > 1000000) return fail(res, 400, 'Enter the agreed rate (₦ per unit) as a number above 0.');
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) return fail(res, 400, 'Quantity must be a whole number from 1 to 100.');
      if (!['E-code', 'Physical card'].includes(format)) return fail(res, 400, 'Choose the card format: E-code or Physical card.');
      if (!cardCode && !image) return fail(res, 400, 'Enter the card code or upload a photo of the card.');
      if (cardCode.length > 200) return fail(res, 400, 'The card code is too long (200 characters max).');

      let fileName = null;
      if (image) {
        const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(image);
        if (!m) return fail(res, 400, 'The photo must be a PNG, JPEG or WebP image.');
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > 1.5 * 1024 * 1024) return fail(res, 400, 'The card photo is too large. Use an image under 1.5 MB.');
        fileName = `gc-${Date.now()}-${randomHex(4)}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(path.join(UPLOAD_DIR, fileName), buf);
      }
      const payoutKobo = Math.round(faceValue * rateNaira * quantity * 100);
      const tx = addTx(db, {
        customerId: c.id, type: 'giftcard', direction: 'credit', amountKobo: payoutKobo, status: 'pending',
        description: `${brand} ${currency} ${faceValue} gift card ×${quantity} (${format})`,
        details: {
          brand, region: region === 'Other' ? customRegion : region, currency, faceValue, rateNaira,
          quantity, format, cardCode, fileName: fileName || undefined,
        },
      });
      save(db);
      return send(res, 201, {
        ok: true,
        message: `Gift card sale recorded — pending check. The ${fmtKobo(payoutKobo)} payout lands in your wallet once the card is checked and marked paid.`,
        transaction: viewTx(tx, false),
      });
    }

    if (method === 'GET' && p === '/api/me/messages') {
      const messages = db.messages.filter((m) => m.customerId === c.id).sort((x, y) => x.createdAt - y.createdAt);
      return send(res, 200, { messages });
    }

    if (method === 'POST' && p === '/api/me/messages') {
      const text = String(b.body || '').trim();
      if (!text) return fail(res, 400, 'Write a message first.');
      if (text.length > 2000) return fail(res, 400, 'Messages are limited to 2000 characters.');
      const msg = { id: db.nextIds.message++, customerId: c.id, sender: 'customer', body: text, createdAt: Date.now(), readByOwner: false };
      db.messages.push(msg);
      save(db);
      return send(res, 201, { ok: true, message: 'Message sent to the shop.', msg });
    }

    return fail(res, 404, 'Not found.');
  }

  /* ================================================================== */
  /* OWNER (ADMIN) ROUTES                                               */
  /* ================================================================== */

  if (adminRoutes) {
    if (!auth || auth.role !== 'owner') return fail(res, 403, 'Admin access only. Sign in with the owner account to use the console.');

    if (method === 'GET' && p === '/api/admin/overview') {
      const now = Date.now();
      const txs = db.transactions;
      const stats = {
        customers: db.customers.length,
        activeCustomers: db.customers.filter((c) => c.status === 'active').length,
        pendingCustomers: db.customers.filter((c) => c.status === 'pending').length,
        walletFloatKobo: db.customers.reduce((s, c) => s + c.balanceKobo, 0),
        pendingFunding: db.funding.filter((f) => f.status === 'pending').length,
        pendingOrders: txs.filter((t) => PURCHASE_TYPES.includes(t.type) && t.status === 'pending').length,
        pendingGift: txs.filter((t) => t.type === 'giftcard' && t.status === 'pending').length,
        unreadMessages: db.messages.filter((m) => m.sender === 'customer' && !m.readByOwner).length,
        totalFundedKobo: txs.filter((t) => t.type === 'funding').reduce((s, t) => s + t.amountKobo, 0),
        salesVolumeKobo: txs.filter((t) => PURCHASE_TYPES.includes(t.type) && t.status !== 'failed').reduce((s, t) => s + t.amountKobo, 0),
        feesEarnedKobo: txs.filter((t) => t.type === 'electricity' && t.status !== 'failed').reduce((s, t) => s + ((t.details && t.details.feeKobo) || 0), 0),
        giftPaidKobo: txs.filter((t) => t.type === 'giftcard' && t.status === 'completed').reduce((s, t) => s + t.amountKobo, 0),
        promosActive: db.promos.filter((x) => x.active && (!x.expiresAt || x.expiresAt > now)).length,
      };
      const byId = new Map(db.customers.map((c) => [c.id, c]));
      const recent = [...txs].sort((x, y) => y.createdAt - x.createdAt).slice(0, 8).map((t) => {
        const cu = byId.get(t.customerId);
        return { ...viewTx(t, true), customer: cu ? { id: cu.id, name: cu.name, email: cu.email, customerNumber: cu.customerNumber } : null };
      });
      return send(res, 200, { stats, recent, settings: publicSettings(db.settings) });
    }

    if (method === 'GET' && p === '/api/admin/customers') {
      const list = [...db.customers].sort((x, y) => y.createdAt - x.createdAt).map((c) => ({
        ...publicCustomer(c),
        locked: !!(c.lockedUntil && c.lockedUntil > Date.now()),
        pinLocked: !!(c.pinLockedUntil && c.pinLockedUntil > Date.now()),
      }));
      return send(res, 200, { customers: list });
    }

    let m = p.match(/^\/api\/admin\/customers\/(\d+)\/action$/);
    if (method === 'POST' && m) {
      const c = db.customers.find((x) => x.id === Number(m[1]));
      if (!c) return fail(res, 404, 'Customer not found.');
      const action = String(b.action || '');
      if (action === 'suspend') { c.status = 'suspended'; }
      else if (action === 'activate') { c.status = 'active'; c.failedLogins = 0; c.lockedUntil = 0; }
      else if (action === 'unlock') { c.failedLogins = 0; c.lockedUntil = 0; }
      else if (action === 'reset-pin') { c.pin = null; c.pinFailed = 0; c.pinLockedUntil = 0; }
      else if (action === 'credit' || action === 'debit') {
        const amount = Number(b.amountNaira);
        if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0 || amount > 5000000) return fail(res, 400, 'Enter a whole naira amount above 0.');
        const note = String(b.note || '').trim().slice(0, 120);
        const kobo = amount * 100;
        if (action === 'debit' && c.balanceKobo < kobo) return fail(res, 400, `This customer only has ${fmtKobo(c.balanceKobo)} in their wallet.`);
        c.balanceKobo += action === 'credit' ? kobo : -kobo;
        addTx(db, {
          customerId: c.id, type: 'adjustment', status: 'completed', direction: action === 'credit' ? 'credit' : 'debit', amountKobo: kobo,
          description: `Wallet ${action === 'credit' ? 'credit' : 'debit'} by the shop${note ? ' — ' + note : ''}`,
          details: { note },
        });
      } else {
        return fail(res, 400, 'Unknown customer action.');
      }
      save(db);
      return send(res, 200, { ok: true, customer: publicCustomer(c) });
    }

    if (method === 'GET' && p === '/api/admin/funding') {
      const byId = new Map(db.customers.map((c) => [c.id, c]));
      const list = [...db.funding].sort((x, y) => y.createdAt - x.createdAt).map((f) => {
        const c = byId.get(f.customerId);
        return { ...f, customer: c ? { id: c.id, name: c.name, email: c.email, customerNumber: c.customerNumber } : null };
      });
      return send(res, 200, { funding: list });
    }

    m = p.match(/^\/api\/admin\/funding\/(\d+)\/decision$/);
    if (method === 'POST' && m) {
      const f = db.funding.find((x) => x.id === Number(m[1]));
      if (!f) return fail(res, 404, 'Transfer request not found.');
      if (f.status !== 'pending') return fail(res, 409, 'This transfer request has already been decided.');
      const decision = String(b.decision || '');
      if (!['approve', 'reject'].includes(decision)) return fail(res, 400, 'Decision must be approve or reject.');
      const c = db.customers.find((x) => x.id === f.customerId);
      if (!c) return fail(res, 404, 'The customer for this request no longer exists.');
      f.decidedAt = Date.now();
      if (decision === 'approve') {
        f.status = 'approved';
        c.balanceKobo += f.amountKobo;
        addTx(db, {
          customerId: c.id, type: 'funding', status: 'completed', direction: 'credit', amountKobo: f.amountKobo,
          description: `Bank transfer ${f.ref} confirmed`, details: { reference: f.ref, method: f.method },
        });
      } else {
        f.status = 'rejected';
      }
      save(db);
      return send(res, 200, { ok: true, message: decision === 'approve' ? `Approved — ${fmtKobo(f.amountKobo)} added to ${c.name}'s wallet.` : 'Transfer request rejected.', funding: f });
    }

    if (method === 'GET' && p === '/api/admin/transactions') {
      const byId = new Map(db.customers.map((c) => [c.id, c]));
      const list = [...db.transactions].sort((x, y) => y.createdAt - x.createdAt).map((t) => {
        const cu = byId.get(t.customerId);
        return { ...viewTx(t, true), customer: cu ? { id: cu.id, name: cu.name, email: cu.email, phone: cu.phone, customerNumber: cu.customerNumber } : null };
      });
      return send(res, 200, { transactions: list });
    }

    m = p.match(/^\/api\/admin\/transactions\/(\d+)\/status$/);
    if (method === 'POST' && m) {
      const tx = db.transactions.find((x) => x.id === Number(m[1]));
      if (!tx) return fail(res, 404, 'Transaction not found.');
      if (tx.status !== 'pending') return fail(res, 409, `This transaction is already finalised (${tx.status}).`);
      const next = String(b.status || '');
      const c = db.customers.find((x) => x.id === tx.customerId);
      if (!c) return fail(res, 404, 'The customer for this transaction no longer exists.');
      if (PURCHASE_TYPES.includes(tx.type)) {
        if (next === 'delivered') {
          if (tx.type === 'electricity') {
            let token = String(b.token || '').replace(/\D/g, '');
            if (!token) token = randomDigits(20);
            if (token.length < 8 || token.length > 25) return fail(res, 400, 'A meter token should be 8 to 25 digits. Leave it empty to auto-generate one.');
            tx.token = token;
          }
          tx.status = 'delivered';
          tx.updatedAt = Date.now();
        } else if (next === 'failed') {
          tx.status = 'failed';
          tx.updatedAt = Date.now();
          if (!tx.refunded) { c.balanceKobo += tx.amountKobo; tx.refunded = true; }
        } else {
          return fail(res, 400, 'A purchase can only be marked delivered or failed.');
        }
      } else if (tx.type === 'giftcard') {
        if (next === 'completed') {
          tx.status = 'completed';
          tx.updatedAt = Date.now();
          c.balanceKobo += tx.amountKobo;
        } else if (next === 'failed') {
          tx.status = 'failed';
          tx.updatedAt = Date.now();
        } else {
          return fail(res, 400, 'A gift card sale can only be marked paid (completed) or rejected (failed).');
        }
      } else {
        return fail(res, 400, 'This transaction type cannot be updated.');
      }
      save(db);
      return send(res, 200, { ok: true, transaction: viewTx(tx, true), customer: publicCustomer(c) });
    }

    if (method === 'GET' && p === '/api/admin/messages') {
      const byCustomer = new Map();
      for (const msg of db.messages) {
        if (!byCustomer.has(msg.customerId)) byCustomer.set(msg.customerId, []);
        byCustomer.get(msg.customerId).push(msg);
      }
      const threads = [];
      for (const [customerId, msgs] of byCustomer.entries()) {
        const c = db.customers.find((x) => x.id === customerId);
        if (!c) continue;
        const sorted = [...msgs].sort((x, y) => x.createdAt - y.createdAt);
        threads.push({
          customer: publicCustomer(c),
          messages: sorted,
          unread: sorted.filter((x) => x.sender === 'customer' && !x.readByOwner).length,
          lastAt: sorted[sorted.length - 1].createdAt,
        });
      }
      threads.sort((x, y) => y.lastAt - x.lastAt);
      return send(res, 200, { threads });
    }

    m = p.match(/^\/api\/admin\/messages\/(\d+)\/reply$/);
    if (method === 'POST' && m) {
      const c = db.customers.find((x) => x.id === Number(m[1]));
      if (!c) return fail(res, 404, 'Customer not found.');
      if (!db.messages.some((x) => x.customerId === c.id)) return fail(res, 404, 'This customer has not started a conversation yet.');
      const text = String(b.body || '').trim();
      if (!text) return fail(res, 400, 'Write a reply first.');
      if (text.length > 2000) return fail(res, 400, 'Replies are limited to 2000 characters.');
      const msg = { id: db.nextIds.message++, customerId: c.id, sender: 'owner', body: text, createdAt: Date.now(), readByOwner: true };
      db.messages.push(msg);
      for (const x of db.messages) if (x.customerId === c.id && x.sender === 'customer') x.readByOwner = true;
      save(db);
      return send(res, 201, { ok: true, msg });
    }

    m = p.match(/^\/api\/admin\/messages\/(\d+)\/read$/);
    if (method === 'POST' && m) {
      const cid = Number(m[1]);
      for (const x of db.messages) if (x.customerId === cid && x.sender === 'customer' && !x.readByOwner) x.readByOwner = true;
      save(db);
      return send(res, 200, { ok: true });
    }

    if (method === 'GET' && p === '/api/admin/promos') {
      const promos = [...db.promos].sort((x, y) => y.createdAt - x.createdAt).map((pr) => ({
        ...pr,
        redemptions: db.transactions.filter((t) => t.type === 'promo' && t.details && t.details.code === pr.code).length,
      }));
      return send(res, 200, { promos });
    }

    if (method === 'POST' && p === '/api/admin/promos') {
      const code = String(b.code || '').trim().toUpperCase();
      const amountNaira = Number(b.amountNaira);
      const maxUses = b.maxUses == null || b.maxUses === '' ? 50 : Number(b.maxUses);
      const expiresAt = b.expiresAt ? Number(b.expiresAt) : null;
      if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return fail(res, 400, 'Promo code must be 3 to 20 characters: letters and numbers only (e.g. WELCOME10).');
      if (db.promos.some((x) => x.code === code)) return fail(res, 409, 'A promo code with this name already exists.');
      if (!Number.isInteger(amountNaira) || amountNaira < 50 || amountNaira > 50000) return fail(res, 400, 'Bonus amount must be a whole naira value from ₦50 to ₦50,000.');
      if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000) return fail(res, 400, 'Usage limit must be a whole number from 1 to 10,000.');
      if (expiresAt !== null && (!Number.isFinite(expiresAt) || expiresAt < Date.now())) return fail(res, 400, 'The expiry date must be in the future.');
      const promo = { id: db.nextIds.promo++, code, amountKobo: amountNaira * 100, maxUses, usedCount: 0, active: true, expiresAt, createdAt: Date.now() };
      db.promos.push(promo);
      save(db);
      return send(res, 201, { ok: true, promo, message: `Promo code ${code} created (${fmtKobo(promo.amountKobo)} bonus).` });
    }

    m = p.match(/^\/api\/admin\/promos\/(\d+)\/action$/);
    if (method === 'POST' && m) {
      const idx = db.promos.findIndex((x) => x.id === Number(m[1]));
      if (idx === -1) return fail(res, 404, 'Promo code not found.');
      const action = String(b.action || '');
      if (action === 'toggle') { db.promos[idx].active = !db.promos[idx].active; }
      else if (action === 'delete') { db.promos.splice(idx, 1); }
      else return fail(res, 400, 'Unknown promo action.');
      save(db);
      return send(res, 200, { ok: true });
    }

    if (method === 'GET' && p === '/api/admin/settings') {
      return send(res, 200, { settings: publicSettings(db.settings) });
    }

    if (method === 'POST' && p === '/api/admin/settings') {
      const s = db.settings;
      if (b.bankName !== undefined) {
        const v = String(b.bankName).trim();
        if (v.length < 2 || v.length > 60) return fail(res, 400, 'Enter the bank name (2 to 60 characters).');
        s.bankName = v;
      }
      if (b.accountName !== undefined) {
        const v = String(b.accountName).trim();
        if (v.length < 2 || v.length > 80) return fail(res, 400, 'Enter the account name (2 to 80 characters).');
        s.accountName = v;
      }
      if (b.accountNumber !== undefined) {
        const v = String(b.accountNumber).replace(/\s/g, '');
        if (!/^\d{10}$/.test(v)) return fail(res, 400, 'The account number must be exactly 10 digits.');
        s.accountNumber = v;
      }
      if (b.supportEmail !== undefined) {
        const v = String(b.supportEmail).trim();
        if (!isEmail(v)) return fail(res, 400, 'Enter a valid support email address.');
        s.supportEmail = v;
      }
      if (b.supportPhone !== undefined) {
        const v = String(b.supportPhone).trim();
        if (v && (v.length < 7 || v.length > 30)) return fail(res, 400, 'Support phone should be 7 to 30 characters, or empty.');
        s.supportPhone = v;
      }
      if (b.electricityFeePercent !== undefined) {
        const v = Number(b.electricityFeePercent);
        if (!Number.isFinite(v) || v < 0 || v > 20) return fail(res, 400, 'Electricity fee must be between 0% and 20%.');
        s.electricityFeePercent = Math.round(v * 100) / 100;
      }
      if (b.announcement !== undefined) {
        const v = String(b.announcement).trim();
        if (v.length > 240) return fail(res, 400, 'The announcement is limited to 240 characters.');
        s.announcement = v;
      }
      save(db);
      return send(res, 200, { ok: true, message: 'Settings saved.', settings: publicSettings(db.settings) });
    }

    if (method === 'POST' && p === '/api/admin/password') {
      const current = String(b.currentPassword || '');
      const next = String(b.newPassword || '');
      const o = db.owner;
      if (!verifySecret(current, o.password)) return fail(res, 401, 'Your current password is not correct.');
      if (next.length < 8) return fail(res, 400, 'Use a new admin password of at least 8 characters.');
      if (next === current) return fail(res, 400, 'Choose a new password that is different from the current one.');
      o.password = hashSecret(next);
      for (const [token, sess] of Object.entries(db.sessions)) {
        if (sess.role === 'owner' && token !== auth.token) delete db.sessions[token];
      }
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
