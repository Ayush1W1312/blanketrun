// Hooks for live tracking: the feed of bundles this user may follow, and a clock.
import { useEffect, useRef, useState } from 'react';
import { openTrackingStream } from '../api/tracking';

/** Ticks every `ms` so "x seconds ago" labels and live/stale badges stay correct. */
export function useNow(ms = 5000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/**
 * { views, mode, loaded, clockOffset }. clockOffset = server time - local time,
 * so staleness is judged on the server's clock, not a wrong phone clock.
 */
export function useTrackingFeed(enabled = true) {
  const [state, setState] = useState({ views: [], mode: 'connecting', loaded: false, clockOffset: 0 });
  const offset = useRef(0);
  useEffect(() => {
    if (!enabled) return undefined;
    return openTrackingStream({
      onSnapshot: ({ views, serverTime }) => {
        if (serverTime) offset.current = new Date(serverTime).getTime() - Date.now();
        setState((s) => ({ ...s, views, loaded: true, clockOffset: offset.current }));
      },
      onMode: (mode) => setState((s) => ({ ...s, mode })),
    });
  }, [enabled]);
  return state;
}

/** LIVE only while the last update is younger than the server's stale limit. */
export function effectiveSharing(view, now, clockOffset = 0) {
  const v = view.volunteer;
  if (v.sharing !== 'LIVE') return v.sharing;
  const age = now + clockOffset - new Date(v.lastUpdatedAt).getTime();
  return age > view.staleAfterSeconds * 1000 ? 'STALE' : 'LIVE';
}

export function ago(date, now, clockOffset = 0) {
  if (!date) return null;
  const s = Math.max(0, Math.round((now + clockOffset - new Date(date).getTime()) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}
