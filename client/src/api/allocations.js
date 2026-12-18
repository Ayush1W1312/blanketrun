// API client for the allocation module (owner: M3).
import { request } from './client';

export const allocationsApi = {
  priority: (category) => request({ method: 'GET', url: '/allocations/priority', params: { category } }).then((r) => r.data),
  generate: (category) => request({ method: 'POST', url: '/allocations/generate', data: { category } }).then((r) => r.data),
  list: (params) => request({ method: 'GET', url: '/allocations', params }),
  get: (id) => request({ method: 'GET', url: `/allocations/${id}` }).then((r) => r.data),
  updateLines: (id, lines) => request({ method: 'PATCH', url: `/allocations/${id}/lines`, data: { lines } }).then((r) => r.data),
  approve: (id) => request({ method: 'POST', url: `/allocations/${id}/approve` }).then((r) => r.data),
  discard: (id) => request({ method: 'POST', url: `/allocations/${id}/discard` }).then((r) => r.data),
};
