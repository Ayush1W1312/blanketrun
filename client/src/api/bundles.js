// API client for the bundles module (owner: M4).
import { request } from './client';

const post = (url, data) => request({ method: 'POST', url, data }).then((r) => r.data);

export const bundlesApi = {
  /** params: { status: 'ASSIGNED,PICKED_UP', open, category, page, limit } -> { data, meta } */
  list: (params) => request({ method: 'GET', url: '/bundles', params }),
  get: (id) => request({ method: 'GET', url: `/bundles/${id}` }).then((r) => r.data),
  claim: (id) => post(`/bundles/${id}/claim`),
  assign: (id, volunteerId) => post(`/bundles/${id}/assign`, { volunteerId }),
  unassign: (id) => post(`/bundles/${id}/unassign`),
  cancel: (id, reason) => post(`/bundles/${id}/cancel`, { reason }),
  qr: (id) => request({ method: 'GET', url: `/bundles/${id}/qr` }).then((r) => r.data),
  verifyPickup: (qrPayload) => post('/bundles/verify-pickup', { qrPayload }),
  deliveryOtp: (id) => request({ method: 'GET', url: `/bundles/${id}/delivery-otp` }).then((r) => r.data),
  confirmDelivery: (id, otp) => post(`/bundles/${id}/confirm-delivery`, { otp }),
};
