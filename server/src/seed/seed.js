'use strict';
/*
 * SEED DATA (sample data for demos, not real people or shelters).
 * Re-runnable: drops the database and recreates everything.
 * Every seeded record has isSeed: true and seed emails end in @seed.blanketrun.
 *
 * Seeds users, shelters (worked example A/B/C + 1 unverified), inventory rows,
 * then parts in seed/parts/*.js:
 *   supply.js (M1): 100 verified blankets + jackets/caps, 1 pending donation, needs
 *   history.js: 9 completed deliveries over the last 30 days (trend + impact)
 *   giveloop.js: 3 verified Dehradun NGOs and donor 1's direct offers in every state
 *                (certificates, live hand-over code, pending, 3 failed pickups)
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');

// Registers every model.
require('../app');
const { hashPassword } = require('../modules/auth');
const { CATEGORIES } = require('../shared/utils/constants');
const seedSupply = require('./parts/supply');
const seedHistory = require('./parts/history');
const seedGiveLoop = require('./parts/giveloop');

const DAY = 24 * 60 * 60 * 1000;

// Worked example from docs/allocation.md. Coordinates are in New Delhi.
const SHELTERS = [
  { key: 'A', name: '[Seed] Shelter A - Kashmere Gate Night Shelter', address: 'Kashmere Gate, Delhi', lng: 77.2303, lat: 28.6675, peopleServed: 100, daysSince: 10, urgency: 'HIGH', verified: true },
  { key: 'B', name: '[Seed] Shelter B - Sarai Kale Khan Shelter', address: 'Sarai Kale Khan, Delhi', lng: 77.2580, lat: 28.5890, peopleServed: 150, daysSince: 3, urgency: 'MEDIUM', verified: true },
  { key: 'C', name: '[Seed] Shelter C - Yamuna Pushta Shelter', address: 'Yamuna Pushta, Delhi', lng: 77.2480, lat: 28.6520, peopleServed: 80, daysSince: null, urgency: 'CRITICAL', verified: true },
  { key: 'D', name: '[Seed] Shelter D - Rohini Community Shelter (unverified)', address: 'Rohini Sector 3, Delhi', lng: 77.1025, lat: 28.7041, peopleServed: 60, daysSince: null, urgency: 'MEDIUM', verified: false },
];

/**
 * The password for every seeded account: SEED_DEFAULT_PASSWORD from server/.env.
 * Outside production only, a missing value falls back to a random one-off password that is
 * printed once (never a fixed, guessable default). Production always requires the variable.
 */
function resolveSeedPassword() {
  const configured = env.SEED_DEFAULT_PASSWORD;
  if (configured && configured.length >= 8) return { password: configured, generated: false };
  if (env.NODE_ENV === 'production') {
    throw new Error('Set SEED_DEFAULT_PASSWORD (at least 8 characters) in server/.env before seeding.');
  }
  if (configured) throw new Error('SEED_DEFAULT_PASSWORD must be at least 8 characters.');
  return { password: `Seed-${crypto.randomBytes(6).toString('base64url')}`, generated: true };
}

/** Drops the connected database and seeds it. Returns the seeded accounts. Used by main() and by tests. */
async function seedDatabase() {
  const seedPassword = resolveSeedPassword();

  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  const User = mongoose.model('User');
  const Shelter = mongoose.model('Shelter');
  const Inventory = mongoose.model('Inventory');

  const passwordHash = await hashPassword(seedPassword.password);
  const mk = (name, email, role, extra = {}) => ({ name, email, role, passwordHash, isSeed: true, ...extra });

  const admin = await User.create(mk('[Seed] Admin', 'admin@seed.blanketrun', 'ADMIN'));
  const donors = await User.create([
    mk('[Seed] Ayush Gusain', 'donor1@seed.blanketrun', 'DONOR'), // sample reference donor (certificates, failed pickup demo)
    mk('[Seed] Donor Meera', 'donor2@seed.blanketrun', 'DONOR'),
    mk('[Seed] Donor Kabir', 'donor3@seed.blanketrun', 'DONOR'),
  ]);
  const volunteers = await User.create([
    mk('[Seed] Volunteer Riya', 'volunteer1@seed.blanketrun', 'VOLUNTEER', { isAvailable: true }),
    mk('[Seed] Volunteer Arjun', 'volunteer2@seed.blanketrun', 'VOLUNTEER', { isAvailable: true }),
    mk('[Seed] Volunteer Sana', 'volunteer3@seed.blanketrun', 'VOLUNTEER', { isAvailable: false }),
    mk('[Seed] Volunteer Dev', 'volunteer4@seed.blanketrun', 'VOLUNTEER', { isAvailable: true }),
  ]);

  const shelters = [];
  for (const s of SHELTERS) {
    const user = await User.create(mk(`[Seed] Shelter ${s.key} Manager`, `shelter${s.key.toLowerCase()}@seed.blanketrun`, 'SHELTER'));
    const shelter = await Shelter.create({
      name: s.name,
      adminUserId: user._id,
      address: s.address,
      location: { type: 'Point', coordinates: [s.lng, s.lat] },
      peopleServed: s.peopleServed,
      urgency: s.urgency,
      lastDeliveryAt: s.daysSince === null ? null : new Date(Date.now() - s.daysSince * DAY),
      verified: s.verified,
      verifiedBy: s.verified ? admin._id : null,
      verifiedAt: s.verified ? new Date() : null,
      verificationScope: s.verified ? 'A BlanketRun admin reviewed the registration details and the representative. This is not an audit of every distribution.' : null,
      city: 'Delhi',
      description: `[Seed] Sample night shelter in ${s.address.split(',')[0]} serving about ${s.peopleServed} people each winter night.`,
      organization: { registrationNumber: `SEED-REG-${s.key}`, organizationType: 'SHELTER_HOME', representativeName: `[Seed] Shelter ${s.key} Manager` },
      isSeed: true,
    });
    user.shelterId = shelter._id;
    await user.save();
    shelters.push({ key: s.key, shelter, user });
  }

  await Inventory.create(CATEGORIES.map((category) => ({ category })));
  await seedSupply({ admin, donors, shelters });
  await seedHistory({ admin, donors, volunteers, shelters });
  const ngos = await seedGiveLoop({ admin, donors, volunteers, mk });

  return { admin, donors, volunteers, shelters, ngos, seedPassword };
}

async function main() {
  await connectDB(env.MONGO_URI);
  const { admin, donors, volunteers, shelters, ngos, seedPassword } = await seedDatabase();
  /* eslint-disable no-console */
  console.log('\nSeed complete (SAMPLE DATA). Re-running wipes and recreates everything (idempotent).');
  if (seedPassword.generated) {
    console.log(`SEED_DEFAULT_PASSWORD is not set, so this run generated a one-off password: ${seedPassword.password}`);
    console.log('Add SEED_DEFAULT_PASSWORD=<your choice> to server/.env to keep one stable password across re-seeds.');
  } else {
    console.log('All accounts use SEED_DEFAULT_PASSWORD from server/.env.');
  }
  console.table([
    { role: 'ADMIN', email: admin.email },
    ...donors.map((u, i) => ({ role: 'DONOR', email: u.email, note: i === 0 ? 'Ayush Gusain: certificates, OTP, failed-pickup demo' : '' })),
    ...volunteers.map((u) => ({ role: 'VOLUNTEER', email: u.email, note: u.isAvailable ? 'available' : 'unavailable' })),
    ...shelters.map(({ key, user, shelter }) => ({ role: 'SHELTER', email: user.email, note: `Shelter ${key}${shelter.verified ? '' : ' (unverified)'}` })),
    ...ngos.map(({ user, shelter }) => ({ role: 'SHELTER', email: user.email, note: shelter.name.replace('[Seed] ', '') })),
  ]);
  /* eslint-enable no-console */
}

module.exports = { seedDatabase };

if (require.main === module) {
  main()
    .then(() => disconnectDB())
    .catch(async (err) => {
      // eslint-disable-next-line no-console
      console.error('Seed failed:', err.message);
      await disconnectDB().catch(() => {});
      process.exit(1);
    });
}
