'use strict';
/**
 * Pickup QR tokens and delivery OTPs.
 *
 * QR: a JWT { bid, nonce, purpose: 'PICKUP' } signed with QR_SECRET (HS256)
 * that expires after QR_TOKEN_TTL_HOURS. The nonce is rotated at pickup, so a
 * scanned code can never be used again.
 *
 * OTP: 6 digits derived with HMAC(QR_SECRET, bundleId + expiry). Only its
 * hash is stored. Deriving it means the shelter sees the same code every time
 * it opens the page until it expires, without the code being stored anywhere.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');

const PURPOSE = 'PICKUP';

function signPickupToken(bundleId, nonce, { ttlHours = env.QR_TOKEN_TTL_HOURS } = {}) {
  const expiresIn = Math.max(1, Math.round(ttlHours * 3600));
  const token = jwt.sign({ bid: String(bundleId), nonce, purpose: PURPOSE }, env.QR_SECRET, { algorithm: 'HS256', expiresIn });
  return { token, expiresAt: new Date(Date.now() + expiresIn * 1000) };
}

/** => { bid, nonce } or throws QR_INVALID / QR_EXPIRED / QR_WRONG_PURPOSE */
function verifyPickupToken(token) {
  let payload;
  try {
    payload = jwt.verify(String(token).trim(), env.QR_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      const e = new ApiError(400, codes.QR_EXPIRED, 'This QR code has expired. Ask the admin for a new one.');
      // Signature was valid (checked before expiry), so the bundle id can be trusted for the audit log.
      e.bundleId = jwt.verify(String(token).trim(), env.QR_SECRET, { algorithms: ['HS256'], ignoreExpiration: true }).bid;
      throw e;
    }
    throw new ApiError(400, codes.QR_INVALID, 'This is not a valid BlanketRun pickup code.');
  }
  if (payload.purpose !== PURPOSE) {
    const e = new ApiError(400, codes.QR_WRONG_PURPOSE, 'This code is not a pickup code.');
    e.bundleId = payload.bid;
    throw e;
  }
  if (typeof payload.bid !== 'string' || typeof payload.nonce !== 'string') throw new ApiError(400, codes.QR_INVALID, 'This is not a valid BlanketRun pickup code.');
  return { bid: payload.bid, nonce: payload.nonce };
}

const hmac = (data) => crypto.createHmac('sha256', env.QR_SECRET).update(data).digest('hex');

function deriveOtp(bundleId, expiresAt) {
  const n = parseInt(hmac(`otp:${bundleId}:${new Date(expiresAt).getTime()}`).slice(0, 12), 16) % 1000000;
  return String(n).padStart(6, '0');
}

const hashOtp = (bundleId, otp) => hmac(`otp-hash:${bundleId}:${otp}`);

function otpMatches(bundleId, otp, storedHash) {
  if (!storedHash || !/^\d{6}$/.test(String(otp))) return false;
  const a = Buffer.from(hashOtp(bundleId, String(otp)), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** New OTP for a bundle: { otp, hash, expiresAt } */
function issueOtp(bundleId, now = Date.now()) {
  const expiresAt = new Date(now + env.DELIVERY_OTP_TTL_MINUTES * 60 * 1000);
  const otp = deriveOtp(bundleId, expiresAt);
  return { otp, hash: hashOtp(bundleId, otp), expiresAt };
}

const newNonce = () => crypto.randomBytes(16).toString('hex');

module.exports = { signPickupToken, verifyPickupToken, deriveOtp, hashOtp, otpMatches, issueOtp, newNonce, PURPOSE };
