// API client for the users module (owner: M1).
import { request } from './client';

export const usersApi = {
  updateMe: (body) => request({ method: 'PATCH', url: '/users/me', data: body }).then((r) => r.data),
  setAvailability: (isAvailable) =>
    request({ method: 'PATCH', url: '/users/me/availability', data: { isAvailable } }).then((r) => r.data),
  list: (params) => request({ method: 'GET', url: '/users', params }),
};
