'use strict';
// 6-digit hand-over code for a direct offer. Derived with HMAC from the offer id
// and the time it was issued, so nothing guessable is stored; re-issuing changes it.
const crypto = require('crypto');
const env = require('../../config/env');

const hmac = (s) => crypto.createHmac('sha256', env.QR_SECRET).update(s).digest('hex');

function deriveCode(offerId, issuedAt) {
  const n = parseInt(hmac(`offer-handover:${offerId}:${new Date(issuedAt).getTime()}`).slice(0, 12), 16) % 1000000;
  return String(n).padStart(6, '0');
}

function codeMatches(offerId, issuedAt, code) {
  if (!issuedAt || !/^\d{6}$/.test(String(code))) return false;
  const a = Buffer.from(deriveCode(offerId, issuedAt));
  const b = Buffer.from(String(code));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Public certificate number: unguessable, short enough to type. */
const newCertificateNo = () => `BR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

module.exports = { deriveCode, codeMatches, newCertificateNo };
