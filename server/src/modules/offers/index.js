'use strict';
// Public interface of the offers module: direct donations from a donor to one
// shelter/NGO requirement (the GiveLoop flow), plus donor-side NGO discovery.
require('./offer.model');
require('./offerPhoto.model');
const { router, discoverRouter } = require('./offers.routes');

module.exports = { router, discoverRouter };
