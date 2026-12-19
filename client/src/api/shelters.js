// API client for the shelters module (owner: M1).
import { request } from './client';

export const sheltersApi = {
  create: (body) => request({ method: 'POST', url: '/shelters', data: body }).then((r) => r.data),
  list: (params) => request({ method: 'GET', url: '/shelters', params }),
  get: (id) => request({ method: 'GET', url: `/shelters/${id}` }).then((r) => r.data),
  update: (id, body) => request({ method: 'PATCH', url: `/shelters/${id}`, data: body }).then((r) => r.data),
  verify: (id) => request({ method: 'POST', url: `/shelters/${id}/verify` }).then((r) => r.data),
  reject: (id, reason) => request({ method: 'POST', url: `/shelters/${id}/reject`, data: { reason } }).then((r) => r.data),
};
