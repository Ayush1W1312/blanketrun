// Local dev MongoDB replica set (no Docker needed). Data persists in ./.mongo-data
const path = require('path');
const fs = require('fs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
(async () => {
  const dbPath = path.join(__dirname, '.mongo-data');
  fs.mkdirSync(dbPath, { recursive: true });
  const rs = await MongoMemoryReplSet.create({
    replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: 27017, dbPath, ip: '127.0.0.1' }],
  });
  console.log('MongoDB replica set ready:', rs.getUri());
  const stop = async () => { await rs.stop({ doCleanup: false }); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
})().catch((e) => { console.error(e); process.exit(1); });
