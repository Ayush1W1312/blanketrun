// Donor: find NGOs/shelters near you and see which requirements are open for direct offers.
// Location comes from the browser (works on localhost and HTTPS) or, as a fallback, from a
// city / area / PIN search and a pin you can drag or drop on the map. Map: Leaflet + OpenStreetMap
// tiles; place search: OpenStreetMap Nominatim. Both free, no API key.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { Building2, Crosshair, MapPin, MapPinned, Search, ShieldCheck } from 'lucide-react';
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { Badge, Button, Card, EmptyState, Input, Select, Spinner, cn } from '../../components/ui';
import { discoverApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import Stars from '../../components/offers/Stars';
import { AVAILABILITY_LABEL, CATEGORY_LABEL, CATEGORY_OPTIONS, CONDITION_OPTIONS, DEFAULT_MAP_CENTER } from '../../lib/constants';

const ORIGIN_KEY = 'blanketrun.donorOrigin';
// Quick picks; the donor can also type any distance from 1 to 500 km.
const QUICK_RADII = [5, 10, 25, 50];
const MIN_KM = 1;
const MAX_KM = 500;
const radiusProblem = (text) => {
  if (String(text).trim() === '') return 'Enter a distance in km';
  const n = Number(text);
  if (!Number.isFinite(n)) return 'Enter a number';
  if (n < MIN_KM) return `At least ${MIN_KM} km`;
  if (n > MAX_KM) return `At most ${MAX_KM} km`;
  return null;
};
// Draggable "you" pin. A div icon avoids Leaflet's default image paths, which bundlers break.
const PIN_ICON = L.divIcon({
  className: '',
  html: '<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;background:#0284c7;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 22],
});
const round = (n) => Number(n.toFixed(5));

async function geocode(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Place search is unavailable right now. Drop a pin on the map instead.');
  const rows = await res.json();
  return rows.map((r) => ({ label: r.display_name, lat: round(Number(r.lat)), lng: round(Number(r.lon)) }));
}

function FitBounds({ points, origin }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 13);
    else map.fitBounds(points, { padding: [30, 30], maxZoom: 14 });
    // Only refit when the result set or the origin changes.
  }, [map, key, origin?.lat, origin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function DropPin({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) }) });
  return null;
}

function NgoCard({ ngo, origin, filtered, rank }) {
  const q = origin ? `?lat=${origin.lat}&lng=${origin.lng}` : '';
  const open = ngo.requirements.filter((r) => r.openForOffers);
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">{rank}</span>
          <div>
            <Link to={`/donor/ngos/${ngo.id}${q}`} className="font-semibold text-navy-900 hover:underline">{ngo.name}</Link>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              {ngo.city || ngo.address}
              {ngo.distanceKm != null && <span> · {ngo.distanceKm} km away (straight line)</span>}
            </p>
            {ngo.rating?.count > 0 && <div className="mt-1"><Stars value={ngo.rating.average} count={ngo.rating.count} size="h-3.5 w-3.5" /></div>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ngo.verified ? <Badge tone="success"><ShieldCheck className="mr-1 h-3 w-3" aria-hidden />Verified</Badge> : <Badge tone="neutral">Not verified yet</Badge>}
          <Badge status={ngo.donationAvailability}>{AVAILABILITY_LABEL[ngo.donationAvailability]}</Badge>
        </div>
      </div>
      {ngo.availabilityNote && ngo.donationAvailability !== 'ACCEPTING' && <p className="mt-2 text-xs text-amber-700">{ngo.availabilityNote}</p>}
      {open.length ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {open.map((r) => (
            <li key={r.id} className="rounded-lg bg-ice-50 px-2.5 py-1 text-xs text-navy-800">
              {CATEGORY_LABEL[r.category]}: <strong>{r.remaining}</strong> {r.unit} still needed
              {['HIGH', 'CRITICAL'].includes(r.urgency) && <span className="ml-1 font-semibold text-ember-700">{r.urgency.toLowerCase()}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-slate-500">No requirements open for direct offers right now.</p>
      )}
      <div className="mt-3 flex items-center justify-between">
        {filtered && ngo.matchingRequirements > 0 ? <span className="text-xs font-medium text-emerald-700">Needs what you are giving</span> : <span />}
        <Link to={`/donor/ngos/${ngo.id}${q}`}><Button size="sm" variant="outline">View NGO</Button></Link>
      </div>
    </li>
  );
}

export default function FindNgos() {
  const [origin, setOrigin] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(ORIGIN_KEY)) || null; } catch { return null; }
  });
  const [mode, setMode] = useState(origin ? 'near' : 'city');
  const [radiusKm, setRadiusKm] = useState('10'); // last valid distance in use (km, as text)
  const [radiusText, setRadiusText] = useState('10'); // what the donor is typing
  const [anyDistance, setAnyDistance] = useState(false);
  const radiusError = anyDistance ? null : radiusProblem(radiusText);
  // Apply a typed distance shortly after the donor stops typing (not on every key).
  useEffect(() => {
    if (radiusProblem(radiusText)) return undefined;
    const t = setTimeout(() => setRadiusKm(String(Number(radiusText))), 400);
    return () => clearTimeout(t);
  }, [radiusText]);
  const pickRadius = (v) => {
    if (v === 'all') {
      setAnyDistance(true);
      return;
    }
    setAnyDistance(false);
    setRadiusText(String(v));
    setRadiusKm(String(v));
  };
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState('');
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState(null);
  const [searching, setSearching] = useState(false);
  const markerRef = useRef(null);

  const cities = useAsync(() => discoverApi.cities(), []);

  const setPoint = (o) => {
    const point = { lat: o.lat, lng: o.lng, source: o.source || 'pin', label: o.label || null };
    sessionStorage.setItem(ORIGIN_KEY, JSON.stringify(point));
    setOrigin(point);
    setMode('near');
  };

  const params = useMemo(() => {
    const p = {};
    if (mode === 'near' && origin) {
      Object.assign(p, { lat: origin.lat, lng: origin.lng });
      if (!anyDistance) p.radiusKm = radiusKm;
    }
    if (mode === 'city' && city) p.city = city;
    if (category) p.category = category;
    if (condition) p.condition = condition;
    return p;
  }, [mode, origin, radiusKm, anyDistance, city, category, condition]);

  const ready = (mode === 'near' && origin) || mode === 'city';
  const { data, error, loading, reload } = useAsync(() => (ready ? discoverApi.ngos(params) : Promise.resolve(null)), [JSON.stringify(params), ready]);

  const locate = () => {
    if (!navigator.geolocation) {
      setLocError('This browser cannot share location. Search for your area or PIN, or drop a pin on the map.');
      return;
    }
    if (!window.isSecureContext) {
      setLocError('Live location needs HTTPS or localhost. Search for your area or PIN, or drop a pin on the map.');
      return;
    }
    setLocating(true);
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setPoint({ lat: round(pos.coords.latitude), lng: round(pos.coords.longitude), source: 'gps' });
      },
      (err) => {
        setLocating(false);
        setLocError(err.code === 1
          ? 'Location permission was denied. Search for your city, area or PIN below, or click the map to drop a pin.'
          : 'Could not get your location. Search for your city, area or PIN below, or click the map to drop a pin.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 120000 },
    );
  };

  const search = async (e) => {
    e.preventDefault();
    if (query.trim().length < 3) return;
    setSearching(true);
    setLocError('');
    try {
      const found = await geocode(query.trim());
      setPlaces(found);
      if (found.length === 1) { setPoint({ ...found[0], source: 'search' }); setPlaces(null); }
      if (!found.length) setLocError('No place found. Try a city name, locality or 6-digit PIN, or drop a pin on the map.');
    } catch (err) {
      setLocError(err.message);
    } finally {
      setSearching(false);
    }
  };

  const items = useMemo(() => data?.data || [], [data]);
  const points = useMemo(() => {
    const pts = items.map((n) => [n.location.lat, n.location.lng]);
    if (mode === 'near' && origin) pts.push([origin.lat, origin.lng]);
    return pts;
  }, [items, mode, origin]);
  const center = origin || DEFAULT_MAP_CENTER;
  const originText = origin && (origin.source === 'gps' ? 'your live location' : origin.label ? origin.label.split(',').slice(0, 2).join(',') : 'your pin');

  return (
    <div className="space-y-6">
      <PageHeader title="Find NGOs near you" subtitle="Give directly to a verified NGO against what it actually needs. NGOs that need your item rank first, then the nearest." />

      <Card>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Search by">
            {[{ v: 'near', l: 'Near a location' }, { v: 'city', l: 'By city' }].map((t) => (
              <button key={t.v} type="button" role="tab" aria-selected={mode === t.v} onClick={() => setMode(t.v)} className={cn('rounded-full px-4 py-1.5 text-sm font-medium', mode === t.v ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>
                {t.l}
              </button>
            ))}
          </div>

          {mode === 'near' && (
            <div className="grid gap-3 lg:grid-cols-[auto_1fr]">
              <Button icon={Crosshair} onClick={locate} loading={locating} variant={origin?.source === 'gps' ? 'outline' : 'primary'}>
                {origin?.source === 'gps' ? 'Update my live location' : 'Use my live location'}
              </Button>
              <form onSubmit={search} className="flex items-end gap-2">
                <div className="flex-1"><Input label="Or search a city, area or PIN code" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. Dehradun, Rajpur Road or 248001" /></div>
                <Button type="submit" variant="outline" icon={Search} loading={searching} disabled={query.trim().length < 3}>Search</Button>
              </form>
            </div>
          )}
          {places?.length > 1 && (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
              {places.map((p) => (
                <li key={`${p.lat},${p.lng}`}><button type="button" className="w-full px-3 py-2 text-left hover:bg-slate-50" onClick={() => { setPoint({ ...p, source: 'search' }); setPlaces(null); }}>{p.label}</button></li>
              ))}
            </ul>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {mode === 'near' ? (
              <div className="space-y-1.5">
                <Input
                  label="Distance (km)"
                  type="number"
                  inputMode="decimal"
                  min={MIN_KM}
                  max={MAX_KM}
                  step="any"
                  value={anyDistance ? '' : radiusText}
                  placeholder={anyDistance ? 'Any distance' : 'e.g. 15'}
                  onChange={(e) => { setRadiusText(e.target.value); setAnyDistance(false); }}
                  error={origin ? radiusError : null}
                  hint={`Type any distance, ${MIN_KM}–${MAX_KM} km`}
                  disabled={!origin}
                />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick distances">
                  {QUICK_RADII.map((r) => (
                    <button key={r} type="button" disabled={!origin} onClick={() => pickRadius(r)} className={cn('rounded-full px-2.5 py-0.5 text-xs', !anyDistance && radiusKm === String(r) ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200', !origin && 'opacity-50')}>{r} km</button>
                  ))}
                  <button type="button" disabled={!origin} onClick={() => pickRadius('all')} className={cn('rounded-full px-2.5 py-0.5 text-xs', anyDistance ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200', !origin && 'opacity-50')}>Any distance</button>
                </div>
              </div>
            ) : (
              <Select label="City" placeholder="All cities" options={(cities.data || []).map((c) => ({ value: c, label: c }))} value={city} onChange={(e) => setCity(e.target.value)} />
            )}
            <Select label="What are you giving?" placeholder="Any item" options={CATEGORY_OPTIONS} value={category} onChange={(e) => setCategory(e.target.value)} />
            <Select label="Condition" placeholder="Any condition" options={CONDITION_OPTIONS} value={condition} onChange={(e) => setCondition(e.target.value)} />
          </div>
          {locError && <p className="text-sm text-amber-700" role="alert">{locError}</p>}
          {mode === 'near' && origin && (
            <p className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
              <MapPinned className="h-3.5 w-3.5" aria-hidden />Searching from <strong className="font-medium text-slate-700">{originText}</strong>. Drag the blue pin or click the map to move it. Your location is only used for this search and never saved to your account.
            </p>
          )}
        </div>
      </Card>

      {error ? (
        <Card><ErrorState error={error} onRetry={reload} /></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_440px]">
          <div className="space-y-3">
            {!ready ? (
              <Card><EmptyState icon={Crosshair} title="Where should we search from?" message="Use your live location, search a city / area / PIN, or click the map to drop a pin." /></Card>
            ) : (
              <>
                <p className="flex items-center gap-2 text-sm text-slate-600">
                  {loading ? <Spinner /> : <Search className="h-4 w-4" aria-hidden />}
                  {loading ? 'Searching…' : `${items.length} NGO${items.length === 1 ? '' : 's'} found`}
                  {!loading && data?.meta?.outsideScope > 0 && mode === 'near' && !anyDistance && <span className="text-slate-400">({data.meta.outsideScope} more beyond {radiusKm} km)</span>}
                </p>
                {!loading && items.length === 0 ? (
                  <Card><EmptyState icon={Building2} title="No NGOs here yet" message={mode === 'near' ? 'Try a larger distance, “All”, or search by city.' : 'Try another city.'} /></Card>
                ) : (
                  <ul className="space-y-3">{items.map((n, i) => <NgoCard key={n.id} rank={i + 1} ngo={n} origin={mode === 'near' ? origin : null} filtered={Boolean(category || condition)} />)}</ul>
                )}
              </>
            )}
          </div>
          <div className="space-y-2 lg:sticky lg:top-4 lg:self-start">
            <div className="h-80 overflow-hidden rounded-xl ring-1 ring-slate-200 lg:h-[540px]">
              <MapContainer center={[center.lat, center.lng]} zoom={11} className="h-full w-full">
                <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <FitBounds points={points} origin={origin} />
                <DropPin onPick={(p) => setPoint({ ...p, source: 'pin' })} />
                {mode === 'near' && origin && (
                  <>
                    {!anyDistance && <Circle center={[origin.lat, origin.lng]} radius={Number(radiusKm) * 1000} pathOptions={{ color: '#0284c7', weight: 1, fillOpacity: 0.05 }} />}
                    <Marker
                      position={[origin.lat, origin.lng]}
                      icon={PIN_ICON}
                      draggable
                      ref={markerRef}
                      eventHandlers={{ dragend: () => { const ll = markerRef.current?.getLatLng(); if (ll) setPoint({ lat: round(ll.lat), lng: round(ll.lng), source: 'pin' }); } }}
                    >
                      <Popup>{origin.source === 'gps' ? 'You (live location)' : 'Your pin. Drag to adjust.'}</Popup>
                    </Marker>
                  </>
                )}
                {items.map((n, i) => (
                  <CircleMarker key={n.id} center={[n.location.lat, n.location.lng]} radius={9} pathOptions={{ color: '#fff', weight: 2, fillColor: n.donationAvailability === 'ACCEPTING' ? '#f97316' : '#94a3b8', fillOpacity: 1 }}>
                    <Popup>
                      <strong>#{i + 1} {n.name}</strong>
                      <br />
                      {n.openRequirements} open requirement{n.openRequirements === 1 ? '' : 's'}
                      {n.distanceKm != null && <><br />{n.distanceKm} km away</>}
                      <br />
                      <Link to={`/donor/ngos/${n.id}${origin && mode === 'near' ? `?lat=${origin.lat}&lng=${origin.lng}` : ''}`}>View NGO</Link>
                    </Popup>
                  </CircleMarker>
                ))}
              </MapContainer>
            </div>
            <p className="text-xs text-slate-500">Click anywhere on the map to search from there. Place search by OpenStreetMap Nominatim.</p>
          </div>
        </div>
      )}
    </div>
  );
}
