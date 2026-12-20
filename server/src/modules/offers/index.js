'use strict';
// Public interface of the offers module: direct donations from a donor to one
// shelter/NGO requirement (the GiveLoop flow), plus donor-side NGO discovery.
require('./offer.model');
require('./offerPhoto.model');
require('./offerMessage.model');
const { router, discoverRouter, certificateRouter } = require('./offers.routes');
const { sweep } = require('./fulfilment.service');
const { listActivePickups } = require('./offers.service');

module.exports = {
  router,
  discoverRouter,
  certificateRouter,
  /** (now?) => { actionRequired, expired }: collection-window check, run on a timer by server.js */
  sweepOfferWindows: sweep,
  /** ({ volunteerId | shelterId | donorId | all, role }): accepted NGO pickups in progress, for live tracking */
  listActivePickups,
};
