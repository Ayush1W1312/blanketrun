'use strict';
const os = require('os');
const mongoose = require('mongoose');

mongoose.set('strictQuery', true);

// The MongoDB driver loads 'os' via dynamic import(), which fails inside Jest's
// sandbox and silently produces an empty handshake. Passing it explicitly is
// equivalent in production and makes tests reliable.
const CONNECT_OPTIONS = { runtimeAdapters: { os } };

async function connectDB(uri) {
  await mongoose.connect(uri, CONNECT_OPTIONS);
  // Build indexes declared in the schemas (unique, 2dsphere, compound).
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB, CONNECT_OPTIONS };
