// API client for live volunteer tracking. The server decides who may see what.
import { request, tokenStore } from './client';

const BASE = import.meta.env.VITE_API_URL || '/api';

export const trackingApi = {
  start: () => request({ method: 'POST', url: '/tracking/start', data: {} }).then((r) => r.data),
  update: (pos) => request({ method: 'POST', url: '/tracking/update', data: pos }).then((r) => r.data),
  stop: () => request({ method: 'POST', url: '/tracking/stop', data: {} }).then((r) => r.data),
  myLocation: () => request({ method: 'GET', url: '/tracking/my-location' }).then((r) => r.data),
  visible: () => request({ method: 'GET', url: '/tracking/visible' }).then((r) => r.data),
  bundle: (id) => request({ method: 'GET', url: `/tracking/bundle/${id}` }).then((r) => r.data),
  /** Used on logout: the token is passed explicitly because it is cleared right after. */
  stopWithToken: (token) => request({ method: 'POST', url: '/tracking/stop', data: {}, headers: { Authorization: `Bearer ${token}` } }),
};

const POLL_MS = 15000;

/**
 * Opens the Server-Sent Events stream with the Authorization header (fetch
 * streaming, so the token never goes into a URL). If streaming fails it falls
 * back to polling GET /tracking/visible every 15 s and keeps retrying the stream.
 * onSnapshot({ views, serverTime }), onMode('connecting' | 'live' | 'polling' | 'error').
 * Returns a function that closes everything.
 */
export function openTrackingStream({ onSnapshot, onMode }) {
  let closed = false;
  let ctrl = null;
  let pollTimer = null;
  let retryTimer = null;
  let attempt = 0;

  const poll = async () => {
    try {
      onSnapshot({ views: await trackingApi.visible(), serverTime: null });
    } catch {
      /* keep the last good snapshot; the mode already says polling */
    }
  };
  const startPolling = () => {
    if (pollTimer) return;
    poll();
    pollTimer = setInterval(poll, POLL_MS);
  };
  const stopPolling = () => {
    clearInterval(pollTimer);
    pollTimer = null;
  };

  const connect = async () => {
    if (closed) return;
    ctrl = new AbortController();
    try {
      const res = await fetch(`${BASE}/tracking/stream`, {
        headers: { Authorization: `Bearer ${tokenStore.get()}`, Accept: 'text/event-stream' },
        signal: ctrl.signal,
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        onMode('error');
        return;
      }
      if (!res.ok || !res.body) throw new Error(`stream HTTP ${res.status}`);
      attempt = 0;
      stopPolling();
      onMode('live');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) !== -1) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const event = /^event: (.*)$/m.exec(block)?.[1];
          const data = /^data: (.*)$/m.exec(block)?.[1];
          if (event === 'snapshot' && data) onSnapshot(JSON.parse(data));
        }
      }
    } catch (err) {
      if (closed || err.name === 'AbortError') return;
    }
    if (closed) return;
    onMode('polling');
    startPolling();
    attempt += 1;
    retryTimer = setTimeout(connect, Math.min(30000, 2000 * 2 ** attempt));
  };

  onMode('connecting');
  connect();
  return () => {
    closed = true;
    ctrl?.abort();
    stopPolling();
    clearTimeout(retryTimer);
  };
}
