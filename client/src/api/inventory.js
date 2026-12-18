// API client for the inventory module (owner: M1).
import { request } from './client';

export const inventoryApi = {
  list: () => request({ method: 'GET', url: '/inventory' }).then((r) => r.data),
  ledger: (params) => request({ method: 'GET', url: '/inventory/ledger', params }),
  adjust: (body) => request({ method: 'POST', url: '/inventory/adjust', data: body }).then((r) => r.data),
};
