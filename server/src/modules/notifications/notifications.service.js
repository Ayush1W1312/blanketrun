'use strict';
const Notification = require('./notification.model');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { paginate } = require('../../shared/utils/response');

/** Writes one notification per recipient (duplicates removed). */
async function notify(userIds, { type, title, message, link }) {
  const ids = [...new Set((userIds || []).filter(Boolean).map(String))];
  if (!ids.length) return 0;
  await Notification.insertMany(ids.map((userId) => ({ userId, type, title, message, link })));
  return ids.length;
}

async function list({ unread, page, limit }, userId) {
  const filter = { userId };
  if (unread) filter.read = false;
  const p = paginate({ page, limit });
  const [items, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(p.skip).limit(p.limit).lean(),
    Notification.countDocuments(filter),
  ]);
  return { items, meta: p.meta(total) };
}

async function unreadCount(userId) {
  return { count: await Notification.countDocuments({ userId, read: false }) };
}

async function markRead(id, userId) {
  const n = await Notification.findOneAndUpdate({ _id: id, userId }, { $set: { read: true } }, { returnDocument: 'after' }).lean();
  if (!n) throw new ApiError(404, codes.NOT_FOUND, 'Notification not found');
  return n;
}

async function markAllRead(userId) {
  const res = await Notification.updateMany({ userId, read: false }, { $set: { read: true } });
  return { updated: res.modifiedCount };
}

module.exports = { notify, list, unreadCount, markRead, markAllRead };
