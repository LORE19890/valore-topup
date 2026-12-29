'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DEFAULT_SETTINGS, GIFT_RATES_RAW } = require('./data');

const ROOT = path.join(__dirname, '..');
// DATA_DIR lets a hosting disk (Render, Railway, a mounted volume) hold the database outside the app folder.
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function defaultDb() {
  return {
    version: 2,
    owner: null,
    customers: [],
    nextCustomerNumber: 1,
    nextIds: { customer: 1, transaction: 1, funding: 1, withdrawal: 1, giftcard: 1, otp: 1, adminlog: 1, alert: 1 },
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
      spread: 5,
      giftRates: JSON.parse(JSON.stringify(GIFT_RATES_RAW)),
    },
  };
}

function init() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  let db;
  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } catch (err) {
      const backup = `${DB_FILE}.corrupt-${Date.now()}`;
      fs.copyFileSync(DB_FILE, backup);
      console.error(`Could not read data/db.json (${err.message}). A copy was saved to ${backup}. Starting with a fresh database.`);
      db = defaultDb();
    }
  } else {
    db = defaultDb();
  }
  const base = defaultDb();
  for (const key of Object.keys(base)) {
    if (db[key] === undefined) db[key] = base[key];
  }
  db.nextIds = { ...base.nextIds, ...(db.nextIds || {}) };
  db.settings = { ...base.settings, ...(db.settings || {}) };
  db.settings.giftRates = { ...base.settings.giftRates, ...((db.settings && db.settings.giftRates) || {}) };
  // Drop expired sessions.
  const now = Date.now();
  for (const [token, sess] of Object.entries(db.sessions || {})) {
    if (!sess || !sess.expiresAt || sess.expiresAt < now) delete db.sessions[token];
  }
  return db;
}

function save(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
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

module.exports = { init, save, defaultDb, createSession, destroyCustomerSessions, DATA_DIR, DB_FILE, UPLOAD_DIR, SESSION_TTL_MS };
