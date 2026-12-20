'use strict';
// Test-only configuration, set before any app module loads.
// MONGO_URI is a placeholder: tests/helpers/db.js connects to an in-memory replica set.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://placeholder-set-by-tests';
process.env.JWT_SECRET = 'test-jwt-secret-0123456789abcdefghijklmnop';
process.env.QR_SECRET = 'test-qr-secret-0123456789abcdefghijklmnopq';
process.env.WEATHER_MODE = 'off';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.SEED_DEFAULT_PASSWORD = 'Seed-test-password-123';
// Most suites check the strict rule; offers-open.test.js overrides this to 'false' (the current default).
process.env.NGO_VERIFICATION_REQUIRED = 'true';
// Never send real email from tests, even if server/.env has a SendGrid key (dotenv does not
// override variables that are already set). offers-distribution-email.test.js mocks fetch instead.
process.env.SENDGRID_API_KEY = '';
process.env.EMAIL_FROM = '';
process.env.EMAIL_TEST_RECIPIENT = '';
// Default thank-you photos: a folder that does not exist, so the built-in fallback is used.
// offers-distribution-email.test.js points it at its own folder.
process.env.DEFAULT_PHOTOS_DIR = require('path').join(__dirname, 'no-such-photos-dir');
