'use strict';
/** { lat, lng } from a GeoJSON point ([lng, lat]), or null. */
const latLng = (point) => (point?.coordinates?.length === 2 ? { lat: point.coordinates[1], lng: point.coordinates[0] } : null);

/** Great-circle distance in km, rounded to 0.1 (straight line, not a road distance). */
function distanceKm(a, b) {
  if (!a || !b) return null;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

module.exports = { latLng, distanceKm };
