// API client for the donations module (owner: M1).
import { request } from './client';

export const donationsApi = {
  create: (body) => request({ method: 'POST', url: '/donations', data: body }).then((r) => r.data),
  list: (params) => request({ method: 'GET', url: '/donations', params }),
  timeline: (id) => request({ method: 'GET', url: `/donations/${id}/timeline` }).then((r) => r.data),
  verify: (id, body) => request({ method: 'POST', url: `/donations/${id}/verify`, data: body }).then((r) => r.data),
  reject: (id, reason) => request({ method: 'POST', url: `/donations/${id}/reject`, data: { reason } }).then((r) => r.data),
};
