// Map for live deliveries (OpenStreetMap tiles, free). Every marker comes from
// the tracking API; lines are straight connections, not road routes.
import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { shortName } from '../BundleCard';
import { CATEGORY_LABEL, DEFAULT_MAP_CENTER } from '../../lib/constants';
import { ago, effectiveSharing } from '../../lib/useTracking';

const pin = (cls, label, title) =>
  L.divIcon({
    className: '',
    html: `<div title="${title}" class="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-md ${cls}">${label}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });

export const ICONS = {
  pickup: L.divIcon({
    className: '',
    html: '<div title="Pickup: collection centre" class="flex h-8 w-8 items-center justify-center rounded-md border-2 border-white bg-navy-900 text-xs font-bold text-white shadow-md">P</div>',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  }),
  shelter: pin('bg-ember-500', 'S', 'Shelter'),
  live: L.divIcon({
    className: '',
    html: '<div title="Volunteer, live" class="relative h-8 w-8"><span class="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-60"></span><span class="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-xs font-bold text-white shadow-md">V</span></div>',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  }),
  stale: pin('bg-slate-400', 'V', 'Volunteer, last known position'),
  self: L.divIcon({
    className: '',
    html: '<div title="You" class="relative h-8 w-8"><span class="absolute inset-0 animate-ping rounded-full bg-sky-400 opacity-60"></span><span class="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-sky-600 text-[10px] font-bold text-white shadow-md">You</span></div>',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  }),
};

const asPos = (p) => (p ? [p.lat, p.lng] : null);

function FitOnChange({ points, fitKey }) {
  const map = useMap();
  const last = useRef(null);
  useEffect(() => {
    // Refit only when the set of deliveries changes, not on every position update.
    if (last.current === fitKey || !points.length) return;
    last.current = fitKey;
    if (points.length === 1) map.setView(points[0], 14);
    else map.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
  }, [fitKey, points, map]);
  return null;
}

/**
 * views: from GET /tracking/visible. self: this device's own fix (volunteer view),
 * drawn as "You" instead of the server copy of the same position.
 */
export default function LiveTrackingMap({ views, now, clockOffset = 0, self = null, height = 380 }) {
  const layers = useMemo(() => {
    const pickups = new Map();
    const shelters = new Map();
    const volunteers = new Map();
    const lines = [];
    for (const v of views) {
      const pickup = asPos(v.pickup.location);
      const shelter = asPos(v.shelter.location);
      if (pickup) pickups.set(pickup.join(','), { pos: pickup, name: v.pickup.name, codes: [...(pickups.get(pickup.join(','))?.codes || []), v.code] });
      if (shelter) {
        const key = v.shelter.id || shelter.join(',');
        const prev = shelters.get(key);
        shelters.set(key, { pos: shelter, name: v.shelter.name, address: v.shelter.address, items: [...(prev?.items || []), `${v.quantity} ${CATEGORY_LABEL[v.category].toLowerCase()} (${v.code})`] });
      }
      const state = effectiveSharing(v, now, clockOffset);
      const own = self ? asPos(self) : null;
      const vol = own || (state === 'LIVE' || state === 'STALE' ? asPos(v.volunteer.location) : null);
      if (vol && !own) {
        const key = `${v.volunteer.name}:${vol.join(',')}`;
        volunteers.set(key, { pos: vol, state, name: v.volunteer.name, at: v.volunteer.lastUpdatedAt, accuracy: v.volunteer.location?.accuracy, codes: [...(volunteers.get(key)?.codes || []), v.code] });
      }
      // ASSIGNED: volunteer -> pickup -> shelter. PICKED_UP: volunteer -> shelter.
      const path = [vol, v.status === 'ASSIGNED' ? pickup : null, shelter].filter(Boolean);
      if (path.length > 1) lines.push({ key: v.bundleId, path, live: Boolean(vol) && (own || state === 'LIVE') });
    }
    return { pickups: [...pickups.values()], shelters: [...shelters.values()], volunteers: [...volunteers.values()], lines };
  }, [views, now, clockOffset, self]);

  const points = useMemo(
    () => [...layers.pickups, ...layers.shelters, ...layers.volunteers].map((m) => m.pos).concat(self ? [asPos(self)] : []),
    [layers, self],
  );
  const fitKey = views.map((v) => v.bundleId).sort().join('|') + (self ? ':self' : '');

  return (
    <div className="relative">
      <MapContainer center={[DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng]} zoom={11} style={{ height, width: '100%' }} scrollWheelZoom={false}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitOnChange points={points} fitKey={fitKey} />
        {layers.lines.map((l) => (
          <Polyline key={l.key} positions={l.path} pathOptions={{ color: l.live ? '#0f766e' : '#475569', weight: 3, opacity: 0.85, dashArray: '6 8' }} />
        ))}
        {layers.pickups.map((p) => (
          <Marker key={p.pos.join(',')} position={p.pos} icon={ICONS.pickup}>
            <Popup>
              <p className="text-sm font-semibold">Pickup: {p.name}</p>
              <p className="text-xs text-slate-500">Bundles {p.codes.join(', ')} are collected here.</p>
            </Popup>
          </Marker>
        ))}
        {layers.shelters.map((s) => (
          <Marker key={s.pos.join(',') + s.name} position={s.pos} icon={ICONS.shelter}>
            <Popup>
              <p className="text-sm font-semibold">{shortName(s.name)}</p>
              {s.address && <p className="text-xs text-slate-500">{s.address}</p>}
              <p className="text-xs">Delivering: {s.items.join(', ')}</p>
            </Popup>
          </Marker>
        ))}
        {layers.volunteers.map((v) => (
          <Marker key={v.name + v.pos.join(',')} position={v.pos} icon={v.state === 'LIVE' ? ICONS.live : ICONS.stale} zIndexOffset={500}>
            <Popup>
              <p className="text-sm font-semibold">{shortName(v.name)}</p>
              <p className="text-xs">{v.state === 'LIVE' ? 'Live' : 'Last known position, not live'} · updated {ago(v.at, now, clockOffset)}</p>
              <p className="text-xs text-slate-500">Carrying {v.codes.join(', ')}</p>
            </Popup>
          </Marker>
        ))}
        {layers.volunteers
          .filter((v) => v.state === 'LIVE' && v.accuracy && v.accuracy < 1000)
          .map((v) => (
            <Circle key={`acc-${v.name}`} center={v.pos} radius={v.accuracy} pathOptions={{ color: '#059669', weight: 1, fillOpacity: 0.08 }} />
          ))}
        {self && (
          <>
            <Marker position={asPos(self)} icon={ICONS.self} zIndexOffset={600}>
              <Popup><p className="text-sm font-semibold">You are here</p></Popup>
            </Marker>
            {self.accuracy < 1000 && <Circle center={asPos(self)} radius={self.accuracy} pathOptions={{ color: '#0284c7', weight: 1, fillOpacity: 0.08 }} />}
          </>
        )}
      </MapContainer>
      <p className="absolute bottom-1 left-1 z-[1000] rounded bg-white/90 px-2 py-0.5 text-[11px] text-slate-600 shadow-sm">Dashed lines are straight connections, not road routes.</p>
    </div>
  );
}

export function MapLegend({ showSelf = false }) {
  const item = (cls, label, text) => (
    <li className="flex items-center gap-1.5">
      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white ${cls}`} aria-hidden>{label}</span>
      {text}
    </li>
  );
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      <li className="flex items-center gap-1.5"><span className="flex h-5 w-5 items-center justify-center rounded bg-navy-900 text-[10px] font-bold text-white" aria-hidden>P</span>Pickup (collection centre)</li>
      {item('bg-ember-500', 'S', 'Shelter')}
      {showSelf && item('bg-sky-600', '•', 'You')}
      {item('bg-emerald-600', 'V', 'Volunteer, live')}
      {item('bg-slate-400', 'V', 'Last known position')}
    </ul>
  );
}
