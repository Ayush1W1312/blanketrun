'use strict';
/**
 * After the NGO confirms receipt (COMPLETED), it marks the items as handed out to people
 * ("distributed"), optionally with a photo. The donor then gets a thank-you email from
 * BlanketRun with that photo inline, or with the default BlanketRun image when the NGO
 * added none (the email says so honestly). The email result is stored on the offer, so
 * the NGO sees whether it really went out and can retry.
 */
const fs = require('fs');
const path = require('path');
const Offer = require('./offer.model');
const OfferPhoto = require('./offerPhoto.model');
const users = require('../users');
const shelters = require('../shelters');
const notifications = require('../notifications');
const env = require('../../config/env');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const eventBus = require('../../shared/events/eventBus');
const base = require('./offers.service');

const { EVENTS } = eventBus;
const { loadFor, ownShelterId, decodePhotos } = base.internals;
const LABEL = { BLANKET: 'blankets', JACKET: 'jackets', SWEATER: 'sweaters', CAP_GLOVES: 'caps & gloves' };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
// Default photos when the NGO adds none: one is picked at random from the repo's images/
// folder (DEFAULT_PHOTOS_DIR overrides it). Drop more JPEG/PNG/WebP files there to add choices.
const PHOTOS_DIR = env.DEFAULT_PHOTOS_DIR ? path.resolve(env.DEFAULT_PHOTOS_DIR) : path.resolve(__dirname, '../../../../images');
// Last resort if that folder is missing or empty: BlanketRun's built-in picture.
const FALLBACK_PHOTO = path.join(__dirname, 'assets', 'default-distribution.png');

function defaultPhotoNames() {
  try {
    return fs.readdirSync(PHOTOS_DIR).filter((f) => MIME[path.extname(f).toLowerCase()]).sort();
  } catch {
    return [];
  }
}

/** A random default photo's file name, or null when the folder has none. */
function pickDefaultPhoto() {
  const names = defaultPhotoNames();
  return names.length ? names[Math.floor(Math.random() * names.length)] : null;
}

function readDefaultPhoto(name) {
  // basename only: a stored name can never point outside the folder.
  const file = name ? path.join(PHOTOS_DIR, path.basename(name)) : null;
  if (file && MIME[path.extname(file).toLowerCase()]) {
    try {
      return { mime: MIME[path.extname(file).toLowerCase()], data: fs.readFileSync(file) };
    } catch {
      /* removed since: use the fallback */
    }
  }
  return { mime: 'image/png', data: fs.readFileSync(FALLBACK_PHOTO) };
}

const escape = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// The donor's full name as registered (without the sample-data label).
const donorDisplayName = (name = '') => name.replace(/^\[Seed\]\s*/, '').trim() || 'friend';

async function ownOffer(id, user) {
  const offer = await Offer.findOne({ _id: id, shelterId: ownShelterId(user) }).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  return offer;
}

async function photoOf(offer) {
  if (offer.distribution?.photoId) {
    const p = await OfferPhoto.findById(offer.distribution.photoId).select('+data mime').lean();
    if (p) return { mime: p.mime, data: p.data.buffer ? Buffer.from(p.data.buffer) : p.data, custom: true };
  }
  return { ...readDefaultPhoto(offer.distribution?.defaultPhoto), custom: false };
}

/** The thank-you email: subject, plain text and HTML with the photo inline (cid:distribution). */
function thankYouEmail({ donorName, shelterName, quantity, category, note, custom }) {
  const name = donorDisplayName(donorName);
  const items = `${quantity} ${LABEL[category] || 'items'}`;
  const caption = custom ? `Photo shared by ${shelterName} when the ${LABEL[category] || 'items'} were handed out.` : `${shelterName} did not add a photo of this handover, so this is a sample picture from a winter distribution.`;
  const subject = `Thank you for your donation, ${name}! Your ${items} reached people in need`;
  // Only a real handover photo shows people; the default picture does not.
  const heartfelt = `Your donation is never wasted. Every item you give reaches someone who needs it, and your gift has gone to ${custom ? 'people just like the ones in this photo' : 'people who needed warmth the most this winter'}. Thank you for keeping someone warm tonight.`;
  const text = [
    `Thank you for your donation, ${name}!`,
    '',
    `${shelterName} has handed out the ${items} you gave to people who needed warmth this winter.`,
    note ? `\nA note from ${shelterName}: "${note}"\n` : '',
    'A heartfelt message from BlanketRun:',
    heartfelt,
    '',
    caption,
    '',
    'With gratitude,',
    'Team BlanketRun',
  ].filter((l) => l !== '').join('\n');
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#0b1f3a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0b1f3a;padding:22px 28px;color:#fdba74;font-weight:700;letter-spacing:4px;font-size:14px">BLANKETRUN</td></tr>
<tr><td style="padding:28px 28px 8px"><h1 style="margin:0 0 10px;font-size:26px;color:#0b1f3a">Thank you for your donation, ${escape(name)}!</h1>
<p style="margin:0;font-size:16px;line-height:1.5;color:#334155">${escape(shelterName)} has handed out the <strong>${escape(items)}</strong> you gave to people who needed warmth this winter.</p></td></tr>
<tr><td style="padding:16px 28px 4px"><img src="cid:distribution" alt="${escape(caption)}" width="544" style="display:block;width:100%;max-width:544px;border-radius:10px"></td></tr>
<tr><td style="padding:0 28px 8px;font-size:12px;color:#64748b">${escape(caption)}</td></tr>
${note ? `<tr><td style="padding:8px 28px"><p style="margin:0;padding:12px 14px;background:#f8fafc;border-left:4px solid #94a3b8;font-size:14px;color:#334155"><strong>A note from ${escape(shelterName)}:</strong> “${escape(note)}”</p></td></tr>` : ''}
<tr><td style="padding:12px 28px"><div style="background:#fff7ed;border-radius:10px;padding:18px 20px">
<p style="margin:0 0 6px;font-weight:700;color:#c2410c">A heartfelt message from BlanketRun</p>
<p style="margin:0;font-size:15px;line-height:1.55;color:#7c2d12">${escape(heartfelt)}</p></div></td></tr>
<tr><td style="padding:20px 28px 28px;font-size:14px;color:#334155">With gratitude,<br><strong>Team BlanketRun</strong></td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

/** Sends (or re-sends) the thank-you email and stores what happened. */
async function sendThanks(offerId) {
  const offer = await Offer.findById(offerId).lean();
  const [donor, shelter, photo] = await Promise.all([
    users.getUserById(offer.donorId).catch(() => null),
    shelters.getShelterById(offer.shelterId).catch(() => null),
    photoOf(offer),
  ]);
  const mail = thankYouEmail({
    donorName: donor?.name || '',
    shelterName: shelter?.name?.replace(/^\[Seed\]\s*/, '') || 'The NGO',
    quantity: offer.receivedQty,
    category: offer.category,
    note: offer.distribution.note,
    custom: photo.custom,
  });
  const result = donor?.email
    ? await notifications.sendEmail({
        to: donor.email,
        ...mail,
        attachments: [{ filename: `blanketrun-distribution.${EXT[photo.mime] || 'png'}`, type: photo.mime, content: photo.data, contentId: 'distribution' }],
      })
    : { status: 'FAILED', error: 'The donor has no email address' };
  await Offer.updateOne(
    { _id: offerId },
    {
      $set: { 'distribution.email.status': result.status, 'distribution.email.at': new Date(), 'distribution.email.error': result.error || null },
      $inc: { 'distribution.email.attempts': 1 },
    },
  );
  return result;
}

/** NGO: the received items were handed out. Photo optional; `distributed: true` is the check mark. */
async function distribute(id, { photo, note }, user, now = new Date()) {
  const offer = await ownOffer(id, user);
  if (offer.status !== 'COMPLETED') throw new ApiError(409, codes.INVALID_OFFER_STATE, 'Confirm receipt first; then you can mark the items as distributed');
  if (!offer.receivedQty) throw new ApiError(409, codes.INVALID_OFFER_STATE, 'No items were received for this offer, so there is nothing to distribute');
  if (offer.distribution) throw new ApiError(409, codes.ALREADY_PROCESSED, 'Already marked as distributed');

  let saved = null;
  if (photo) {
    const [p] = decodePhotos([photo]);
    saved = await OfferPhoto.create({ ...p, offerId: offer._id });
  }
  const res = await Offer.findOneAndUpdate(
    { _id: offer._id, status: 'COMPLETED', distribution: { $exists: false } },
    {
      $set: { distribution: { at: now, by: user.id, note: note || undefined, photoId: saved ? saved._id : null, defaultPhoto: saved ? undefined : pickDefaultPhoto() || undefined, email: { attempts: 0 } } },
      $push: { statusHistory: { status: 'COMPLETED', by: user.id, role: 'SHELTER', note: `Handed out to people${saved ? ' (photo added)' : ''}; thank-you email to the donor` } },
    },
    { returnDocument: 'after' },
  );
  if (!res) {
    if (saved) await OfferPhoto.deleteOne({ _id: saved._id });
    throw new ApiError(409, codes.ALREADY_PROCESSED, 'Already marked as distributed');
  }
  const shelter = await shelters.getShelterById(offer.shelterId).catch(() => null);
  eventBus.emit(EVENTS.OFFER_DISTRIBUTED, { offerId: String(offer._id), donorId: String(offer.donorId), shelterName: shelter?.name || 'The NGO', category: offer.category, quantity: offer.receivedQty });
  await sendThanks(offer._id);
  return base.getById(id, user);
}

/** NGO: try the email again (after a failure, or once email has been configured). */
async function resendThanks(id, user) {
  const offer = await ownOffer(id, user);
  if (!offer.distribution) throw new ApiError(409, codes.INVALID_OFFER_STATE, 'Mark the items as distributed first');
  if (offer.distribution.email?.status === 'SENT') throw new ApiError(409, codes.ALREADY_PROCESSED, 'The thank-you email was already sent');
  await sendThanks(offer._id);
  return base.getById(id, user);
}

/** Donor, NGO or admin: the distribution photo (or the default image). Not for collectors. */
async function distributionPhoto(id, user) {
  const { offer, viewer } = await loadFor(id, user);
  if (viewer === 'VOLUNTEER' || !offer.distribution) throw new ApiError(404, codes.NOT_FOUND, 'Photo not found');
  const p = await photoOf(offer);
  return { mime: p.mime, data: p.data };
}

module.exports = { distribute, resendThanks, distributionPhoto, thankYouEmail };
