'use strict';
const env = require('./config/env');
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { sweepOfferWindows } = require('./modules/offers');

async function start() {
  try {
    await connectDB(env.MONGO_URI);
    // eslint-disable-next-line no-console
    console.log('MongoDB connected');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Could not connect to MongoDB. Is it running as a replica set? (docker compose up -d)\n', err.message);
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`BlanketRun API listening on http://localhost:${env.PORT}`);
  });

  // Direct offers: move missed collection windows to "action required" and expire undecided ones.
  let sweepTimer = null;
  if (env.OFFER_SWEEP_SECONDS > 0) {
    const runSweep = () =>
      sweepOfferWindows().catch((err) => {
        // eslint-disable-next-line no-console
        console.error('Offer window check failed:', err.message);
      });
    runSweep();
    sweepTimer = setInterval(runSweep, env.OFFER_SWEEP_SECONDS * 1000);
    sweepTimer.unref();
  }

  const shutdown = (signal) => {
    if (sweepTimer) clearInterval(sweepTimer);
    // eslint-disable-next-line no-console
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
