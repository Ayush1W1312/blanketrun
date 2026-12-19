// Volunteer location sharing. One store for the whole app so sharing keeps
// running while the volunteer moves between pages. Nothing is sent until the
// volunteer presses Start; Stop (or no delivery left) ends it immediately.
import { useSyncExternalStore } from 'react';
import { trackingApi } from '../api/tracking';

const SEND_EVERY_MS = 10000; // at most one update per 10 s while moving
const RESEND_MS = 30000; // keep "live" while standing still

const supported = typeof navigator !== 'undefined' && 'geolocation' in navigator;
let state = {
  supported,
  permission: supported ? 'unknown' : 'unsupported', // unknown | prompt | granted | denied | unsupported
  sharing: false, // this device is watching and sending
  serverSharing: false, // server still has sharing on (e.g. after a page reload)
  starting: false,
  lastFix: null, // { lat, lng, accuracy } from this device
  lastSentAt: null,
  activeDeliveries: null,
  gpsProblem: null,
  netProblem: null,
  error: null,
  notice: null,
};
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

let watchId = null;
let resendTimer = null;
let lastSentMs = 0;
let latestFix = null;
let inflight = false;

if (supported && navigator.permissions?.query) {
  navigator.permissions
    .query({ name: 'geolocation' })
    .then((p) => {
      set({ permission: p.state });
      p.onchange = () => set({ permission: p.state });
    })
    .catch(() => {});
}

function stopWatching() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  clearInterval(resendTimer);
  resendTimer = null;
  latestFix = null;
  set({ sharing: false, gpsProblem: null, netProblem: null });
}

async function send(fix) {
  if (inflight) return;
  inflight = true;
  lastSentMs = Date.now();
  try {
    const r = await trackingApi.update(fix);
    if (!r.sharing) {
      stopWatching();
      set({ serverSharing: false, activeDeliveries: 0, notice: 'No delivery in progress, so location sharing stopped automatically.' });
    } else {
      set({ lastSentAt: r.lastUpdatedAt, activeDeliveries: r.activeDeliveries, netProblem: null });
    }
  } catch (err) {
    if (err.code === 'SHARING_NOT_STARTED' || err.status === 401) {
      stopWatching();
      set({ serverSharing: false, notice: 'Location sharing was turned off. Start again to share.' });
    } else {
      set({ netProblem: err.status === 0 ? 'No connection. Your location will be sent when you are back online.' : err.message });
    }
  } finally {
    inflight = false;
  }
}

function onFix(pos) {
  latestFix = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) };
  set({ permission: 'granted', lastFix: latestFix, gpsProblem: null });
  if (Date.now() - lastSentMs >= SEND_EVERY_MS) send(latestFix);
}

function onGeoError(err) {
  if (err.code === 1) {
    set({ permission: 'denied', error: 'Location permission is blocked for this site. Allow it in your browser settings to share your position. Deliveries still work without it.' });
    stop();
  } else if (err.code === 2) {
    set({ gpsProblem: 'Your position is unavailable right now (weak GPS signal). Still trying.' });
  } else {
    set({ gpsProblem: 'Getting your position is taking long. Still trying.' });
  }
}

export async function refresh() {
  try {
    const me = await trackingApi.myLocation();
    set({ serverSharing: me.sharing, activeDeliveries: me.activeDeliveries, lastSentAt: me.lastUpdatedAt });
  } catch {
    /* the panel shows its own errors */
  }
}

export async function start() {
  if (!supported) {
    set({ error: 'This browser cannot share location.' });
    return;
  }
  set({ starting: true, error: null, notice: null });
  try {
    await trackingApi.start();
  } catch (err) {
    set({ starting: false, error: err.message });
    return;
  }
  lastSentMs = 0;
  watchId = navigator.geolocation.watchPosition(onFix, onGeoError, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  resendTimer = setInterval(() => latestFix && send(latestFix), RESEND_MS);
  set({ sharing: true, serverSharing: true, starting: false });
}

export async function stop() {
  stopWatching();
  try {
    await trackingApi.stop();
    set({ serverSharing: false, lastSentAt: null });
  } catch (err) {
    set({ error: err.message });
  }
}

/** Called when the volunteer's live feed shows no delivery in transit. */
export function stopIfIdle() {
  if (state.sharing || state.serverSharing) {
    stopWatching();
    trackingApi.stop().catch(() => {});
    set({ serverSharing: false, activeDeliveries: 0, notice: 'No delivery in progress, so location sharing stopped automatically.' });
  }
}

/** Logout: stop the GPS watch and tell the server, so nobody sees a frozen "live" position. */
export function stopForLogout(token) {
  if (!state.sharing && !state.serverSharing) return;
  stopWatching();
  set({ serverSharing: false, lastSentAt: null, lastFix: null, notice: null, error: null });
  if (token) trackingApi.stopWithToken(token).catch(() => {});
}

export function dismissNotice() {
  set({ notice: null, error: null });
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useLocationSharing() {
  return useSyncExternalStore(subscribe, () => state);
}
