'use strict';
// Public interface of the users module (owner: M1).
const router = require('./users.routes');
const service = require('./users.service');

module.exports = {
  router,
  createUser: service.createUser,
  findByEmailWithPassword: service.findByEmailWithPassword,
  emailExists: service.emailExists,
  getUserById: service.getById,
  linkShelter: service.linkShelter,
  getAdminIds: service.getAdminIds,
  /** ({ availableOnly }?) => active volunteer ids */
  getVolunteerIds: service.getVolunteerIds,
  /** () => { volunteers, availableVolunteers } */
  countVolunteers: service.countVolunteers,
};
