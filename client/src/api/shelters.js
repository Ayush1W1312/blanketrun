// API client for the shelters module (owner: M1).
import { api, request } from './client';

export const sheltersApi = {
  create: (body) => request({ method: 'POST', url: '/shelters', data: body }).then((r) => r.data),
  list: (params) => request({ method: 'GET', url: '/shelters', params }),
  get: (id) => request({ method: 'GET', url: `/shelters/${id}` }).then((r) => r.data),
  update: (id, body) => request({ method: 'PATCH', url: `/shelters/${id}`, data: body }).then((r) => r.data),
  verify: (id) => request({ method: 'POST', url: `/shelters/${id}/verify` }).then((r) => r.data),
  distributions: (id, params) => request({ method: 'GET', url: `/shelters/${id}/distributions`, params }),
  addDistribution: (id, body) => request({ method: 'POST', url: `/shelters/${id}/distributions`, data: body }).then((r) => r.data),
  documents: (id) => request({ method: 'GET', url: `/shelters/${id}/documents` }).then((r) => r.data),
  uploadDocument: (id, body) => request({ method: 'POST', url: `/shelters/${id}/documents`, data: body, timeout: 60000 }).then((r) => r.data),
  documentFile: (id, docId) => api.get(`/shelters/${id}/documents/${docId}`, { responseType: 'blob' }).then((r) => r.data),
  deleteDocument: (id, docId) => request({ method: 'DELETE', url: `/shelters/${id}/documents/${docId}` }).then((r) => r.data),
  reviewDocument: (id, docId, status, note) => request({ method: 'POST', url: `/shelters/${id}/documents/${docId}/review`, data: note ? { status, note } : { status } }).then((r) => r.data),
  reject: (id, reason) => request({ method: 'POST', url: `/shelters/${id}/reject`, data: { reason } }).then((r) => r.data),
};
