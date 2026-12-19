'use strict';
// Express app without listen(): imported by server.js and by tests.
// Route mounting is fixed here for all modules; owners change only their module folder.
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const env = require('./config/env');
const { apiLimiter } = require('./shared/middleware/rateLimit');
const { errorHandler, notFound } = require('./shared/middleware/errorHandler');
const mongoose = require('mongoose');
const { ok } = require('./shared/utils/response');

const authModule = require('./modules/auth');
const usersModule = require('./modules/users');
const sheltersModule = require('./modules/shelters');
const donationsModule = require('./modules/donations');
const inventoryModule = require('./modules/inventory');
const needsModule = require('./modules/needs');
const allocationModule = require('./modules/allocation');
const bundlesModule = require('./modules/bundles');
const notificationsModule = require('./modules/notifications');
const analyticsModule = require('./modules/analytics');
const trackingModule = require('./modules/tracking');
const offersModule = require('./modules/offers');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_URL.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
// Offers carry up to 3 resized photos and NGO documents up to 2 MB; every other route keeps the 100 kB limit.
app.use('/api/offers', express.json({ limit: '3mb' }));
app.use(/^\/api\/shelters\/[0-9a-fA-F]{24}\/documents$/, express.json({ limit: '3mb' }));
app.use(express.json({ limit: '100kb' }));
if (env.NODE_ENV !== 'test') app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Liveness + database readiness. 503 while MongoDB is not connected, so orchestrators and smoke checks see it.
const DB_STATE = ['disconnected', 'connected', 'connecting', 'disconnecting'];
const health = (req, res) => {
  const db = DB_STATE[mongoose.connection.readyState] || 'unknown';
  const up = db === 'connected';
  ok(res, { status: up ? 'ok' : 'degraded', db, uptimeSeconds: Math.round(process.uptime()), time: new Date().toISOString() }, undefined, up ? 200 : 503);
};
app.get('/api/health', health);
app.get('/health', health);

app.use('/api', apiLimiter);
app.use('/api/auth', authModule.router);
app.use('/api/users', usersModule.router);
app.use('/api/shelters', sheltersModule.router);
app.use('/api/donations', donationsModule.router);
app.use('/api/inventory', inventoryModule.router);
app.use('/api/needs', needsModule.router);
app.use('/api/allocations', allocationModule.router);
app.use('/api/bundles', bundlesModule.router);
app.use('/api/notifications', notificationsModule.router);
app.use('/api/analytics', analyticsModule.router);
app.use('/api/public/certificates', offersModule.certificateRouter);
app.use('/api/public', analyticsModule.publicRouter);
app.use('/api/tracking', trackingModule.router);
app.use('/api/offers', offersModule.router);
app.use('/api/discover', offersModule.discoverRouter);

allocationModule.registerSubscribers();
notificationsModule.registerSubscribers();
trackingModule.registerSubscribers();

app.use(notFound);
app.use(errorHandler);

module.exports = app;
