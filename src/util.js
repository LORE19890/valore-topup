'use strict';
const crypto = require('crypto');

function hashSecret(secret) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(secret), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifySecret(secret, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hashHex] = stored.split(':');
  try {
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(String(secret), salt, 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function normalizePhone(p) {
  let d = String(p == null ? '' : p).replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('234')) d = '0' + d.slice(3);
  if (d.length === 14 && d.startsWith('0234')) d = '0' + d.slice(4);
  return d;
}

function isNigerianPhone(p) {
  return /^0[789][01]\d{8}$/.test(normalizePhone(p));
}

function isEmail(s) {
  return typeof s === 'string' && s.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
}

function randomDigits(len) {
  let out = '';
  for (let i = 0; i < len; i++) out += crypto.randomInt(0, 10).toString();
  return out;
}

function randomHex(bytes = 4) {
  return crypto.randomBytes(bytes).toString('hex');
}

function makeRef(prefix) {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function maskTail(value, keep = 4) {
  const s = String(value || '');
  if (!s) return '';
  if (s.length <= keep) return s;
  return '•'.repeat(Math.min(8, s.length - keep)) + s.slice(-keep);
}

function genOtp(len = 6) {
  return randomDigits(len);
}

function isValidOtp(s) {
  return typeof s === 'string' && /^\d{6}$/.test(s);
}

module.exports = {
  hashSecret, verifySecret, normalizePhone, isNigerianPhone, isEmail,
  randomDigits, randomHex, makeRef, maskTail, genOtp, isValidOtp,
};
