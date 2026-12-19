import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_MAP_CENTER } from '../lib/constants';

function ClickHandler({ onChange }) {
  useMapEvents({
    click(e) {
      onChange({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) });
    },
  });
  return null;
}

function Recenter({ value }) {
  const map = useMap();
  useEffect(() => {
    if (value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 13));
  }, [value, map]);
  return null;
}

/** Click the map to drop a pin. value: { lat, lng } | null */
export default function LocationPicker({ value, onChange, height = 280, emptyHint = 'Click the map to place your shelter' }) {
  const center = value || DEFAULT_MAP_CENTER;

  const useMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) =>
      onChange({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) }),
    );
  };

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-slate-300" style={{ height }}>
        <MapContainer center={[center.lat, center.lng]} zoom={value ? 13 : 11} style={{ height: '100%', width: '100%' }}>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <ClickHandler onChange={onChange} />
          <Recenter value={value} />
          {value && <CircleMarker center={[value.lat, value.lng]} radius={10} pathOptions={{ color: '#d9731a', fillColor: '#f28c28', fillOpacity: 0.9, weight: 3 }} />}
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>{value ? `Pin: ${value.lat}, ${value.lng}` : emptyHint}</span>
        <button type="button" onClick={useMyLocation} className="font-medium text-ember-600 hover:text-ember-700">Use my current location</button>
      </div>
    </div>
  );
}
