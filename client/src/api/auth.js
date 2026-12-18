// API client for the auth module (owner: M1).
import { request } from './client';

export const authApi = {
  register: (body) => request({ method: 'POST', url: '/auth/register', data: body }).then((r) => r.data),
  login: (body) => request({ method: 'POST', url: '/auth/login', data: body }).then((r) => r.data),
  me: () => request({ method: 'GET', url: '/auth/me' }).then((r) => r.data),
};
