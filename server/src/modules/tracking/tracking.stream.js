'use strict';
/**
 * Server-Sent Events hub (in-process, single Express app). Each open connection
 * belongs to one authenticated user; every message is a full snapshot computed
 * with that user's permissions, so nothing is ever broadcast to the wrong person.
 * Snapshots are sent on connect, when a followed bundle's location changes, when
 * bundles change state, and every 20 s (so LIVE turns into "last seen" on time and
 * revoked access disappears even without an event).
 */
const service = require('./tracking.service');

const HEARTBEAT_MS = 20 * 1000;
const conns = new Set();
let timer = null;

function write(conn, event, data) {
  if (!conn.closed) conn.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function push(conn) {
  if (conn.closed) return;
  if (conn.busy) {
    conn.again = true;
    return;
  }
  conn.busy = true;
  try {
    const views = await service.viewsFor(conn.user);
    conn.bundleIds = new Set(views.map((v) => v.bundleId));
    write(conn, 'snapshot', { views, serverTime: new Date() });
  } catch (err) {
    write(conn, 'problem', { message: 'Could not load live tracking right now' });
  } finally {
    conn.busy = false;
    if (conn.again) {
      conn.again = false;
      push(conn);
    }
  }
}

function notify(bundleIds) {
  for (const conn of conns) {
    if (conn.user.role === 'ADMIN' || bundleIds.some((id) => conn.bundleIds.has(id))) push(conn);
  }
}

function refreshAll() {
  conns.forEach(push);
}

function ensureTimer() {
  if (timer) return;
  timer = setInterval(refreshAll, HEARTBEAT_MS);
  timer.unref?.();
}

function open(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 5000\n\n');
  const conn = { user: req.user, res, bundleIds: new Set(), busy: false, again: false, closed: false };
  conns.add(conn);
  ensureTimer();
  push(conn);
  req.on('close', () => {
    conn.closed = true;
    conns.delete(conn);
    if (!conns.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  });
}

service.setNotifier(notify);

module.exports = { open, notify, refreshAll, connectionCount: () => conns.size };
