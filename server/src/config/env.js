'use strict';
// Loads and validates environment variables. The app refuses to start if
// required secrets are missing or too weak.
require('dotenv').config({ quiet: true });
const { z } = require('zod');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  CLIENT_URL: z.string().min(1).default('http://localhost:5173'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('1d'),
  QR_SECRET: z.string().min(32, 'QR_SECRET must be at least 32 characters'),
  QR_TOKEN_TTL_HOURS: z.coerce.number().positive().default(24),
  DELIVERY_OTP_TTL_MINUTES: z.coerce.number().int().positive().default(120),
  WEATHER_MODE: z.enum(['live', 'off']).default('live'),
  // IANA time zone used to group analytics by day.
  // A shared location older than this is shown as "last seen", never as live.
  TRACKING_STALE_SECONDS: z.coerce.number().int().min(20).max(3600).default(90),
  // How often the API checks direct-offer collection windows (0 = never; tests call the sweep directly).
  OFFER_SWEEP_SECONDS: z.coerce.number().int().min(0).max(86400).default(300),
  // true: donors only see and offer to NGOs an admin verified. false (default for now):
  // every NGO that registered is listed, unverified ones clearly marked; admin-declined NGOs stay hidden.
  NGO_VERIFICATION_REQUIRED: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  ANALYTICS_TZ: z.string().min(1).default('Asia/Kolkata'),
  SEED_DEFAULT_PASSWORD: z.string().optional(),
  COLLECTION_CENTRE_NAME: z.string().default('BlanketRun Collection Centre'),
  COLLECTION_CENTRE_LAT: z.coerce.number().min(-90).max(90).default(28.6139),
  COLLECTION_CENTRE_LNG: z.coerce.number().min(-180).max(180).default(77.209),
  // Email (SendGrid). Optional: without a key, emails are not sent and the UI says so.
  SENDGRID_API_KEY: z.string().trim().optional().transform((v) => v || undefined),
  EMAIL_FROM: z.union([z.literal(''), z.string().trim().email('EMAIL_FROM must be an email (a verified SendGrid sender)')]).optional().transform((v) => v || undefined),
  EMAIL_FROM_NAME: z.string().trim().min(1).default('BlanketRun'),
  // Development/testing only: send every email to this inbox instead (seed accounts have fake addresses). Ignored in production.
  // Folder of default thank-you photos (used when the NGO adds none). Default: <repo>/images.
  DEFAULT_PHOTOS_DIR: z.string().trim().optional().transform((v) => v || undefined),
  EMAIL_TEST_RECIPIENT: z.union([z.literal(''), z.string().trim().email('EMAIL_TEST_RECIPIENT must be an email')]).optional().transform((v) => v || undefined),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  // eslint-disable-next-line no-console
  console.error(`Invalid environment configuration:\n${lines.join('\n')}\nSee server/.env.example`);
  process.exit(1);
}

if (parsed.data.JWT_SECRET === parsed.data.QR_SECRET) {
  // eslint-disable-next-line no-console
  console.error('JWT_SECRET and QR_SECRET must be different values.');
  process.exit(1);
}

module.exports = Object.freeze(parsed.data);
