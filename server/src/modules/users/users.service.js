'use strict';
const User = require('./user.model');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { paginate } = require('../../shared/utils/response');

async function createUser({ name, email, passwordHash, role, phone, isSeed = false }, { session } = {}) {
  const [user] = await User.create([{ name, email, passwordHash, role, phone, isSeed }], { session });
  return user;
}

/** Includes passwordHash: only for authentication. */
function findByEmailWithPassword(email) {
  return User.findOne({ email: String(email).toLowerCase().trim() }).select('+passwordHash');
}

async function emailExists(email) {
  return Boolean(await User.exists({ email: String(email).toLowerCase().trim() }));
}

async function getById(id) {
  const user = await User.findById(id);
  if (!user) throw new ApiError(404, codes.NOT_FOUND, 'User not found');
  return user;
}

async function updateMe(userId, { name, phone }) {
  const update = {};
  if (name !== undefined) update.name = name;
  if (phone !== undefined) update.phone = phone;
  const user = await User.findByIdAndUpdate(userId, { $set: update }, { returnDocument: 'after', runValidators: true });
  if (!user) throw new ApiError(404, codes.NOT_FOUND, 'User not found');
  return user;
}

async function setAvailability(userId, isAvailable) {
  const user = await User.findOneAndUpdate(
    { _id: userId, role: 'VOLUNTEER' },
    { $set: { isAvailable } },
    { returnDocument: 'after' },
  );
  if (!user) throw new ApiError(404, codes.NOT_FOUND, 'Volunteer not found');
  return user;
}

async function listUsers({ role, page, limit }) {
  const filter = role ? { role } : {};
  const p = paginate({ page, limit });
  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    User.countDocuments(filter),
  ]);
  return { items, meta: p.meta(total) };
}

/** Used by the shelters module when a SHELTER user creates their shelter. */
async function linkShelter(userId, shelterId, { session } = {}) {
  const res = await User.updateOne(
    { _id: userId, role: 'SHELTER', shelterId: null },
    { $set: { shelterId } },
    { session },
  );
  return res.modifiedCount === 1;
}

/** Ids of all active admins (for notifications). */
async function getAdminIds() {
  const admins = await User.find({ role: 'ADMIN', isActive: true }).select('_id').lean();
  return admins.map((a) => a._id);
}

/** Active volunteers (optionally only those marked available). */
async function getVolunteerIds({ availableOnly = false } = {}) {
  const filter = { role: 'VOLUNTEER', isActive: true };
  if (availableOnly) filter.isAvailable = true;
  const rows = await User.find(filter).select('_id').lean();
  return rows.map((r) => r._id);
}

/** { volunteers, availableVolunteers } among active users. */
async function countVolunteers() {
  const [volunteers, availableVolunteers] = await Promise.all([
    User.countDocuments({ role: 'VOLUNTEER', isActive: true }),
    User.countDocuments({ role: 'VOLUNTEER', isActive: true, isAvailable: true }),
  ]);
  return { volunteers, availableVolunteers };
}

module.exports = {
  countVolunteers,
  getVolunteerIds,
  createUser,
  findByEmailWithPassword,
  emailExists,
  getById,
  updateMe,
  setAvailability,
  listUsers,
  linkShelter,
  getAdminIds,
};
