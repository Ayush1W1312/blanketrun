'use strict';
/**
 * 3-day minimum temperature per shelter from Open-Meteo (free, no API key),
 * cached for 1 hour per rounded lat/lng. Weather never blocks allocation:
 * on any failure the boost is 0 and the run records source "unavailable".
 */
const env = require('../../config/env');
const WeatherCache = require('./weatherCache.model');

const CACHE_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 5000;

const keyFor = (lat, lng) => `${lat.toFixed(2)},${lng.toFixed(2)}`;

async function fetchMinTemp(lat, lng, fetchImpl) {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&daily=temperature_2m_min&forecast_days=3&timezone=auto`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const body = await res.json();
  const temps = (body?.daily?.temperature_2m_min || []).filter((t) => typeof t === 'number');
  if (!temps.length) throw new Error('Open-Meteo returned no temperatures');
  return Math.min(...temps);
}

/**
 * points: [{ id, lat, lng }]
 * => { source: 'open-meteo' | 'off' | 'unavailable', minTemps: { [id]: number|null } }
 */
async function getMinTemps(points, { mode = env.WEATHER_MODE, fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  const minTemps = Object.fromEntries(points.map((p) => [p.id, null]));
  if (mode === 'off' || !points.length) return { source: 'off', minTemps };

  const keys = [...new Set(points.map((p) => keyFor(p.lat, p.lng)))];
  const cached = await WeatherCache.find({ key: { $in: keys }, fetchedAt: { $gte: new Date(now - CACHE_MS) } }).lean();
  const byKey = new Map(cached.map((c) => [c.key, c.minTemp3d]));

  let failures = 0;
  await Promise.all(
    keys
      .filter((k) => !byKey.has(k))
      .map(async (k) => {
        const [lat, lng] = k.split(',').map(Number);
        try {
          const t = await fetchMinTemp(lat, lng, fetchImpl);
          byKey.set(k, t);
          await WeatherCache.updateOne({ key: k }, { $set: { minTemp3d: t, fetchedAt: new Date(now) } }, { upsert: true });
        } catch (err) {
          failures += 1;
          // eslint-disable-next-line no-console
          if (env.NODE_ENV !== 'test') console.warn(`[weather] ${k}: ${err.message}`);
        }
      }),
  );

  for (const p of points) {
    const t = byKey.get(keyFor(p.lat, p.lng));
    minTemps[p.id] = t === undefined ? null : t;
  }
  // Partial failures still count as live data; those shelters simply get no boost (minTemp null).
  const anyKnown = Object.values(minTemps).some((t) => t !== null);
  return { source: anyKnown ? 'open-meteo' : 'unavailable', minTemps, failures };
}

module.exports = { getMinTemps, keyFor };
