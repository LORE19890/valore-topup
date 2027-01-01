'use strict';
// VTpass API client.
// Configuration comes from the app settings (db.settings) via setSettings(),
// or from server environment variables (VTPASS_API_KEY, VTPASS_SECRET_KEY,
// VTPASS_PUBLIC_KEY, VTPASS_BASE_URL).

let config = {
  apiKey: '',
  secretKey: '',
  publicKey: '',
  baseUrl: 'https://vtpass.com/api',
  timeoutMs: 15000,
};

// Server environment variables are the first choice when present.
function envSettings() {
  return {
    vtpassApiKey: process.env.VTPASS_API_KEY || '',
    vtpassSecretKey: process.env.VTPASS_SECRET_KEY || '',
    vtpassPublicKey: process.env.VTPASS_PUBLIC_KEY || '',
    vtpassBaseUrl: process.env.VTPASS_BASE_URL || '',
  };
}

function applySettings(s) {
  if (!s) return;
  config.apiKey = String(s.vtpassApiKey || '').trim();
  config.secretKey = String(s.vtpassSecretKey || '').trim();
  config.publicKey = String(s.vtpassPublicKey || '').trim();
  if (String(s.vtpassBaseUrl || '').trim()) {
    config.baseUrl = String(s.vtpassBaseUrl).replace(/\/+$/, '');
  }
}

// Seed the client config from the environment (used before the first
// settings load, and as a fallback when the admin has not saved keys).
function initFromEnv() {
  const env = envSettings();
  if (env.vtpassApiKey) config.apiKey = env.vtpassApiKey;
  if (env.vtpassSecretKey) config.secretKey = env.vtpassSecretKey;
  if (env.vtpassPublicKey) config.publicKey = env.vtpassPublicKey;
  if (env.vtpassBaseUrl) config.baseUrl = env.vtpassBaseUrl.replace(/\/+$/, '');
}

initFromEnv();

// Set the client config from app settings (db.settings).
function setSettings(s) {
  if (!s) return;
  applySettings(s);
}

function isConfigured() {
  return Boolean(config.apiKey && config.secretKey && config.publicKey);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// Request ids must start with 12 numeric characters and use GMT+1.
function makeRequestId() {
  const d = new Date(Date.now() + 60 * 60 * 1000); // GMT+1
  const stamp = `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`;
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let suffix = '';
  for (let i = 0; i < 10; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
  return stamp + suffix;
}

async function vtpassFetch(method, urlPath, options) {
  const { body, useSecret } = options || {};
  const headers = { 'content-type': 'application/json' };
  if (useSecret) {
    headers['api-key'] = config.apiKey;
    headers['secret-key'] = config.secretKey;
  } else {
    headers['api-key'] = config.apiKey;
    headers['public-key'] = config.publicKey;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const res = await fetch(config.baseUrl + urlPath, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    if (!text) throw new Error('Empty response from VTpass');
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

// GET /api/service-variations?serviceID=...
const variationsCache = new Map();

async function getVariations(serviceID) {
  if (variationsCache.has(serviceID)) return variationsCache.get(serviceID);
  const data = await vtpassFetch('GET', `/service-variations?serviceID=${encodeURIComponent(serviceID)}`, {});
  // VTpass reports the status in `code` on most endpoints, but the
  // service-variations endpoint returns it in `response_description`.
  const code = data && (data.code || data.response_description);
  if (!data || String(code) !== '000' || !data.content || !Array.isArray(data.content.variations)) {
    throw new Error('Could not get variation codes');
  }
  variationsCache.set(serviceID, data.content.variations);
  return data.content.variations;
}

// POST /api/pay
async function pay(payload) {
  return vtpassFetch('POST', '/pay', { body: payload, useSecret: true });
}

// POST /api/requery
async function requery(body) {
  return vtpassFetch('POST', '/requery', { body, useSecret: true });
}

// POST /api/merchant-verify
async function verifyMerchant(body) {
  return vtpassFetch('POST', '/merchant-verify', { body, useSecret: true });
}

function requestIdOf(data) {
  if (!data || typeof data !== 'object') return '';
  if (data.requestId) return data.requestId;
  const tx = data.content && data.content.transactions;
  if (tx && tx.transactionId) return tx.transactionId;
  return '';
}

// Turn a pay/requery response into a simple result.
function parsePurchase(data) {
  if (!data || typeof data !== 'object') return { status: 'failed' };
  const tx = data.content && data.content.transactions ? data.content.transactions : null;
  if (data.code === '000') {
    if (tx && tx.status === 'delivered') {
      return {
        status: 'delivered',
        requestId: requestIdOf(data),
        transaction: tx,
        purchasedCode: data.purchased_code || (tx && tx.purchased_code) || '',
        token: data.token || (tx && tx.token) || '',
        units: (tx && tx.units) || '',
        productName: (tx && tx.product_name) || '',
      };
    }
    // code 000 without a delivered transaction means it is still pending.
    return { status: 'pending', requestId: requestIdOf(data) };
  }
  if (data.code === '099') {
    return { status: 'pending', requestId: requestIdOf(data) };
  }
  const errs = data.content && Array.isArray(data.content.errors) ? data.content.errors.join('; ') : '';
  const message = [data.response_description || '', errs].filter(Boolean).join(' — ');
  return { status: 'failed', code: data.code || '', message };
}

// Pick the variation whose amount is closest to targetNaira.
function pickVariation(variations, targetNaira) {
  if (!Array.isArray(variations) || !variations.length) return null;
  let best = null;
  let bestDiff = Infinity;
  for (const v of variations) {
    const amount = Number(String(v.variation_amount || '0').replace(/[^0-9.]/g, ''));
    const diff = Math.abs(amount - targetNaira);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = v;
    }
  }
  return best;
}

// Variation code field name varies by API version.
function variationCodeOf(v) {
  if (!v) return null;
  return v.variation_code || v.code || v.variationId || v.variation_id || null;
}

function clearCache() {
  variationsCache.clear();
}

module.exports = {
  envSettings,
  setSettings,
  isConfigured,
  clearCache,
  makeRequestId,
  getVariations,
  pay,
  requery,
  verifyMerchant,
  parsePurchase,
  pickVariation,
  variationCodeOf,
};
