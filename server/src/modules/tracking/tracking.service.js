'use strict';
/**
 * Live volunteer location, shared explicitly by the volunteer while they carry
 * a bundle (ASSIGNED or PICKED_UP) or do an NGO pickup they accepted (direct offer,
 * COLLECTOR_ASSIGNED or COLLECTED: the offer's donor and NGO follow it). Rows are keyed
 * by `bundleId`, which holds the offer id for NGO pickups. Who may see what is decided here, on the
 * server, from current bundle state:
 *   VOLUNTEER: own bundles only (pickup point, shelter, own position)
 *   SHELTER:   bundles coming to their shelter
 *   DONOR:     bundles that contain items attributed to their donations
 *   ADMIN:     every bundle in transit
 * A location is shown only while the bundle is in transit AND still held by the
 * volunteer who shared it, so unassign/confirm/cancel end visibility at once.
 */
const env = require('../../config/env');
const bundles = require('../bundles');
const donations = require('../donations');
const offers = require('../offers');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const Tracking = require('./tracking.model');

const SHARING = Object.freeze({ LIVE: 'LIVE', STALE: 'STALE', WAITING: 'WAITING', OFF: 'OFF' });

let notifier = () => {};
/** The stream hub registers here so updates reach open map connections. */
function setNotifier(fn) {
  notifier = typeof fn === 'function' ? fn : () => {};
}
const notify = (ids) => {
  if (ids.length) notifier([...new Set(ids.map(String))]);
};

const idOf = (v) => (v && v._id ? String(v._id) : v ? String(v) : null);
const latLng = (point) => (point?.coordinates?.length === 2 ? { lat: point.coordinates[1], lng: point.coordinates[0] } : null);
const pickupPoint = () => ({ name: env.COLLECTION_CENTRE_NAME, location: { lat: env.COLLECTION_CENTRE_LAT, lng: env.COLLECTION_CENTRE_LNG } });

/** Great-circle distance in km (straight line, not a road distance). */
function distanceKm(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 100) / 100;
}

function sharingState(doc, now) {
  if (!doc || !doc.sharingEnabled) return SHARING.OFF;
  if (!doc.lastUpdatedAt || doc.latitude == null) return SHARING.WAITING;
  return now - new Date(doc.lastUpdatedAt) <= env.TRACKING_STALE_SECONDS * 1000 ? SHARING.LIVE : SHARING.STALE;
}

function toView(bundle, doc, role, now) {
  const state = sharingState(doc, now);
  const hasFix = state === SHARING.LIVE || state === SHARING.STALE;
  const position = hasFix ? { lat: doc.latitude, lng: doc.longitude, accuracy: doc.accuracy } : null;
  const shelter = bundle.shelterId || {};
  const shelterLoc = latLng(shelter.location);
  // NGO pickups start at the donor's (exact point only when that viewer may see it).
  const pickup = bundle.kind === 'OFFER' ? bundle.pickup : pickupPoint();
  const fullName = bundle.volunteerId?.name || 'Volunteer';
  // Keep the "[Seed] " label on sample accounts, then the first word of the real name.
  const firstName = () => {
    const [, label = '', rest = fullName] = /^(\[Seed\]\s*)?(.*)$/.exec(fullName);
    return `${label}${rest.split(/\s+/)[0]}`;
  };
  return {
    bundleId: String(bundle._id),
    kind: bundle.kind || 'BUNDLE',
    code: bundle.code,
    category: bundle.category,
    quantity: bundle.quantity,
    status: bundle.status,
    pickup,
    shelter: { id: idOf(shelter), name: shelter.name, ...(role === 'DONOR' ? {} : { address: shelter.address }), location: shelterLoc },
    volunteer: {
      // Donors only get a first name; nobody here gets phone or email.
      name: role === 'DONOR' ? firstName() : fullName,
      sharing: state,
      location: position,
      lastUpdatedAt: doc?.lastUpdatedAt && hasFix ? doc.lastUpdatedAt : null,
    },
    distanceKm: position
      ? {
          toShelter: distanceKm(position, shelterLoc),
          toPickup: bundle.status === 'ASSIGNED' ? distanceKm(position, pickup.location) : null,
        }
      : null,
    staleAfterSeconds: env.TRACKING_STALE_SECONDS,
  };
}

async function bundlesVisibleTo(user) {
  switch (user.role) {
    case 'VOLUNTEER':
      return bundles.listActiveDeliveries({ volunteerId: user.id });
    case 'SHELTER':
      return user.shelterId ? bundles.listActiveDeliveries({ shelterId: user.shelterId }) : [];
    case 'DONOR':
      return bundles.listActiveDeliveries({ donationIds: (await donations.listIdsByDonor(user.id)).map(String) });
    case 'ADMIN':
      return bundles.listActiveDeliveries({ all: true });
    default:
      return [];
  }
}

function pickupsVisibleTo(user) {
  const role = user.role;
  switch (role) {
    case 'VOLUNTEER':
      return offers.listActivePickups({ volunteerId: user.id, role });
    case 'SHELTER':
      return user.shelterId ? offers.listActivePickups({ shelterId: user.shelterId, role }) : [];
    case 'DONOR':
      return offers.listActivePickups({ donorId: user.id, role });
    case 'ADMIN':
      return offers.listActivePickups({ all: true, role });
    default:
      return [];
  }
}

/** Collection-centre bundles and accepted NGO pickups this user may follow. */
async function deliveriesVisibleTo(user) {
  const [b, o] = await Promise.all([bundlesVisibleTo(user), pickupsVisibleTo(user)]);
  return [...b, ...o];
}

/** Everything the volunteer is carrying right now (both kinds). */
const activeFor = (volunteerId) => deliveriesVisibleTo({ role: 'VOLUNTEER', id: volunteerId });

/** Every in-transit bundle this user may follow, with the carrier's location state. */
async function viewsFor(user, now = new Date()) {
  const list = await deliveriesVisibleTo(user);
  if (!list.length) return [];
  const docs = await Tracking.find({ bundleId: { $in: list.map((b) => b._id) } }).lean();
  // Key on bundle AND volunteer: a row left by a volunteer who was unassigned never shows.
  const byKey = new Map(docs.map((d) => [`${d.bundleId}:${d.volunteerId}`, d]));
  return list.map((b) => toView(b, byKey.get(`${b._id}:${idOf(b.volunteerId)}`), user.role, now));
}

async function viewForBundle(user, bundleId) {
  const view = (await viewsFor(user)).find((v) => v.bundleId === String(bundleId));
  // 404 rather than 403 so the existence of other bundles is not revealed.
  if (!view) throw new ApiError(404, codes.NOT_FOUND, 'No live delivery you can follow for this bundle');
  return view;
}

/** Makes rows match the volunteer's current bundles; returns ids whose rows were removed. */
async function syncRows(volunteerId, active, set) {
  const activeIds = active.map((b) => b._id);
  const gone = await Tracking.find({ volunteerId, bundleId: { $nin: activeIds } }).distinct('bundleId');
  if (gone.length) await Tracking.deleteMany({ volunteerId, bundleId: { $in: gone } });
  if (active.length) {
    await Tracking.bulkWrite(
      active.map((b) => ({
        updateOne: { filter: { volunteerId, bundleId: b._id }, update: { $set: set }, upsert: true },
      })),
    );
  }
  return gone.map(String);
}

async function myLocation(user, now = new Date()) {
  const [active, docs] = await Promise.all([activeFor(user.id), Tracking.find({ volunteerId: user.id }).lean()]);
  const latest = docs.filter((d) => d.lastUpdatedAt).sort((a, b) => b.lastUpdatedAt - a.lastUpdatedAt)[0] || docs[0];
  const state = sharingState(latest, now);
  return {
    sharing: docs.some((d) => d.sharingEnabled),
    state,
    location: latest && latest.latitude != null ? { lat: latest.latitude, lng: latest.longitude, accuracy: latest.accuracy } : null,
    lastUpdatedAt: latest?.lastUpdatedAt || null,
    activeDeliveries: active.length,
    staleAfterSeconds: env.TRACKING_STALE_SECONDS,
  };
}

async function start(user) {
  const active = await activeFor(user.id);
  if (!active.length) throw new ApiError(409, codes.NO_ACTIVE_DELIVERY, 'You have no delivery in progress. Claim a task, or accept an NGO pickup, first.');
  const gone = await syncRows(user.id, active, { sharingEnabled: true });
  notify([...active.map((b) => b._id), ...gone]);
  return myLocation(user);
}

async function update(user, { lat, lng, accuracy }) {
  const active = await activeFor(user.id);
  if (!active.length) {
    // Nothing left to deliver: sharing ends by itself.
    const ids = await Tracking.find({ volunteerId: user.id }).distinct('bundleId');
    await Tracking.deleteMany({ volunteerId: user.id });
    notify(ids);
    return { sharing: false, reason: codes.NO_ACTIVE_DELIVERY, activeDeliveries: 0 };
  }
  const sharing = await Tracking.exists({ volunteerId: user.id, sharingEnabled: true });
  if (!sharing) throw new ApiError(409, codes.SHARING_NOT_STARTED, 'Location sharing is off. Start sharing first.');
  const now = new Date();
  const gone = await syncRows(user.id, active, {
    sharingEnabled: true,
    location: { type: 'Point', coordinates: [lng, lat] },
    latitude: lat,
    longitude: lng,
    accuracy: accuracy ?? null,
    lastUpdatedAt: now,
  });
  notify([...active.map((b) => b._id), ...gone]);
  return { sharing: true, activeDeliveries: active.length, lastUpdatedAt: now };
}

async function stop(user) {
  const ids = await Tracking.find({ volunteerId: user.id }).distinct('bundleId');
  await Tracking.updateMany(
    { volunteerId: user.id },
    { $set: { sharingEnabled: false, latitude: null, longitude: null, accuracy: null, lastUpdatedAt: null }, $unset: { location: 1 } },
  );
  notify(ids);
  return myLocation(user);
}

/** Delivery finished or cancelled: forget the location for that bundle. */
async function endForBundle(bundleId) {
  await Tracking.deleteMany({ bundleId });
}

module.exports = { SHARING, setNotifier, viewsFor, viewForBundle, myLocation, start, update, stop, endForBundle, distanceKm, sharingState };
