'use strict';
// In-memory MongoDB *replica set* so transactions work exactly like production.
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { CONNECT_OPTIONS } = require('../../src/config/db');

let replSet;

async function startDB() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replSet.getUri(), CONNECT_OPTIONS);
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

/** Wipes all data but keeps collections and indexes (ledger is append-only, so no deleteMany). */
async function clearDB() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

async function stopDB() {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
}

module.exports = { startDB, clearDB, stopDB };
