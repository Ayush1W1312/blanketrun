// API client for direct offers and NGO discovery (GiveLoop flow).
import { api, request } from './client';

export const offersApi = {
  create: (body) => request({ method: 'POST', url: '/offers', data: body }).then((r) => r.data),
  list: (params) => request({ method: 'GET', url: '/offers', params }),
  get: (id) => request({ method: 'GET', url: `/offers/${id}` }).then((r) => r.data),
  accept: (id, note) => request({ method: 'POST', url: `/offers/${id}/accept`, data: note ? { note } : {} }).then((r) => r.data),
  reject: (id, reason) => request({ method: 'POST', url: `/offers/${id}/reject`, data: { reason } }).then((r) => r.data),
  cancel: (id, reason) => request({ method: 'POST', url: `/offers/${id}/cancel`, data: { reason } }).then((r) => r.data),
  /** Photo bytes with the auth header (never a token in the URL). Returns a Blob. */
  photo: (id, photoId) => api.get(`/offers/${id}/photos/${photoId}`, { responseType: 'blob' }).then((r) => r.data),
};

export const discoverApi = {
  cities: () => request({ method: 'GET', url: '/discover/cities' }).then((r) => r.data),
  ngos: (params) => request({ method: 'GET', url: '/discover/ngos', params }),
  ngo: (id, origin) => request({ method: 'GET', url: `/discover/ngos/${id}`, params: origin || undefined }).then((r) => r.data),
};
