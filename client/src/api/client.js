import axios from 'axios';

export const TOKEN_KEY = 'blanketrun.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const api = axios.create({
  // Default '/api' goes through the Vite proxy in dev. Set VITE_API_URL for deployments.
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Error thrown by every API helper: { status, code, message, details }. */
export class ApiRequestError extends Error {
  constructor({ status, code, message, details }) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let onUnauthorized = null;
/** AuthContext registers a callback so an expired session logs the user out. */
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status ?? 0;
    const body = err.response?.data;
    const apiErr = body?.error;
    if (status === 401 && onUnauthorized && ['TOKEN_EXPIRED', 'TOKEN_INVALID'].includes(apiErr?.code)) {
      onUnauthorized();
    }
    return Promise.reject(
      new ApiRequestError({
        status,
        code: apiErr?.code || (status === 0 ? 'NETWORK_ERROR' : 'UNKNOWN_ERROR'),
        message: apiErr?.message || (status === 0 ? 'Cannot reach the server. Is the API running?' : 'Something went wrong'),
        details: apiErr?.details,
      }),
    );
  },
);

/** Unwraps { success, data, meta } into { data, meta }. */
export async function request(config) {
  const res = await api.request(config);
  return { data: res.data.data, meta: res.data.meta };
}
