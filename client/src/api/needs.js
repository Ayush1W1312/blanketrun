// API client for the needs module (owner: M1).
import { request } from './client';

export const needsApi = {
  create: (body) => request({ method: 'POST', url: '/needs', data: body }).then((r) => r.data),
  update: (id, body) => request({ method: 'PATCH', url: `/needs/${id}`, data: body }).then((r) => r.data),
  list: (params) => request({ method: 'GET', url: '/needs', params }),
  parse: (text) => request({ method: 'POST', url: '/needs/parse', data: { text } }).then((r) => r.data),
};
