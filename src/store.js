'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DEFAULT_SETTINGS, defaultGiftRates, GIFT_BRANDS, GIFT_COUNTRIES } = require('./data');

const ROOT = path.join(__dirname, '..');
// DATA_DIR lets a hosting disk (Railway volume, Render disk, etc.) hold the
// database and uploaded card photos outside the app folder.
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// One shared in-memory database per server process. Requests that wait on
// VTpass or a payment provider must not overwrite each other's changes.
let state = null;

function defaultDb() {
  return {
    version: 3,
    owner: null,
    customers: [],
    nextIds: { customer: 1, transaction: 1, funding: 1, withdrawal: 1, giftcard: 1, adminlog: 1, alert: 1 },
    sessions: {},
    transactions: [],
    funding: [],
    withdrawals: [],
    giftCards: [],
    adminLog: [],
    alerts: [],
    otpChallenges: {},
    settings: {
      ...DEFAULT_SETTINGS,
      giftRates: defaultGiftRates(),
      priceOverrides: {},
    },
  };
}

// Convert older saved shapes into the current ones without losing data.
function migrate(db) {
  const base = defaultDb();
  if (!db || typeof db !== 'object') db = {};
  for (const key of Object.keys(base)) {
    if (db[key] === undefined || db[key] === null) db[key] = base[key];
  }
  db.version = 3;
  db.nextIds = { ...base.nextIds, ...(db.nextIds || {}) };
  db.sessions = db.sessions && typeof db.sessions === 'object' ? db.sessions : {};
  db.settings = { ...base.settings, ...(db.settings || {}) };
  if (!db.settings.priceOverrides || typeof db.settings.priceOverrides !== 'object' || Array.isArray(db.settings.priceOverrides)) {
    db.settings.priceOverrides = {};
  }
  if (!db.settings.giftRates || typeof db.settings.giftRates !== 'object') db.settings.giftRates = {};
  // Older versions stored [prestmitRate, customerRate] arrays. Keep only the
  // Prestmit rate; the customer rate is always computed from the spread.
  const defaults = defaultGiftRates();
  const out = {};
  for (const brand of GIFT_BRANDS) {
    out[brand] = {};
    for (const country of GIFT_COUNTRIES) {
      let v = db.settings.giftRates[brand] ? db.settings.giftRates[brand][country] : undefined;
      if (Array.isArray(v)) v = v[0];
      const n = Number(v);
      out[brand][country] = Number.isFinite(n) && n > 0 ? n : defaults[brand][country];
    }
  }
  db.settings.giftRates = out;
  if (!db.otpChallenges || typeof db.otpChallenges !== 'object') db.otpChallenges = {};
  for (const k of ['customers', 'transactions', 'funding', 'withdrawals', 'giftCards', 'adminLog', 'alerts']) {
    if (!Array.isArray(db[k])) db[k] = [];
  }
  for (const c of db.customers) {
    if (!c.devices || typeof c.devices !== 'object') c.devices = {};
    if (typeof c.balanceNaira !== 'number') c.balanceNaira = 0;
    if (typeof c.failedLogins !== 'number') c.failedLogins = 0;
    if (typeof c.lockedUntil !== 'number') c.lockedUntil = 0;
    if (typeof c.pinFailed !== 'number') c.pinFailed = 0;
    if (typeof c.pinLockedUntil !== 'number') c.pinLockedUntil = 0;
    if (!c.status) c.status = 'active';
  }
  if (db.owner) {
    if (typeof db.owner.lockedUntil !== 'number') db.owner.lockedUntil = 0;
    if (typeof db.owner.failedLogins !== 'number') db.owner.failedLogins = 0;
    db.owner.name = 'Sonitex';
  }
  return db;
}

function init() {
  if (state) return state;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  let db;
  if (fs.existsSync(DB_FILE)) {
    try {
      db = migrate(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
    } catch (err) {
      const backup = `${DB_FILE}.corrupt-${Date.now()}`;
      try { fs.copyFileSync(DB_FILE, backup); } catch (e) { /* ignore */ }
      console.error(`Could not read db.json (${err.message}). A copy was saved to ${backup}. Starting with a fresh database.`);
      db = defaultDb();
    }
  } else {
    db = defaultDb();
  }
  // Drop expired sessions and OTP challenges.
  const now = Date.now();
  for (const [token, sess] of Object.entries(db.sessions || {})) {
    if (!sess || !sess.expiresAt || sess.expiresAt < now) delete db.sessions[token];
  }
  for (const [key, ch] of Object.entries(db.otpChallenges || {})) {
    if (!ch || !ch.expiresAt || ch.expiresAt < now) delete db.otpChallenges[key];
  }
  state = db;
  try { save(state); } catch (err) { console.error('Could not save database at startup:', err.message); }
  return state;
}

function save(db) {
  const target = db || state;
  if (!target) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function createSession(db, role, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { role, userId, createdAt: Date.now(), expiresAt: Date.now() + SESSION_TTL_MS };
  return token;
}

function destroyCustomerSessions(db, customerId) {
  for (const [token, sess] of Object.entries(db.sessions)) {
    if (sess.role === 'customer' && sess.userId === customerId) delete db.sessions[token];
  }
}

function destroyOwnerSessions(db, exceptToken) {
  for (const [token, sess] of Object.entries(db.sessions)) {
    if (sess.role === 'owner' && token !== exceptToken) delete db.sessions[token];
  }
}

module.exports = { init, save, defaultDb, migrate, createSession, destroyCustomerSessions, destroyOwnerSessions, DATA_DIR, DB_FILE, UPLOAD_DIR, SESSION_TTL_MS };
