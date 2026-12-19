// Owner: M4. Shelters on a map (OpenStreetMap tiles, free): colour = most urgent active need,
// size = items still needed, with bundles on the way. All numbers come from the API.
import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { shortName } from '../../components/BundleCard';
import { Badge, Button, Card, PageSpinner } from '../../components/ui';
import { sheltersApi } from '../../api/shelters';
import { needsApi } from '../../api/needs';
import { bundlesApi } from '../../api/bundles';
import useAsync from '../../lib/useAsync';
import LiveTrackingPanel from '../../components/tracking/LiveTrackingPanel';
import { CATEGORY_LABEL, DEFAULT_MAP_CENTER, fmtDate } from '../../lib/constants';

const URGENCY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
const COLOR = { CRITICAL: '#dc2626', HIGH: '#f59e0b', MEDIUM: '#3f97cf', LOW: '#64748b', NONE: '#10b981', UNVERIFIED: '#94a3b8' };
const LEGEND = [
  ['CRITICAL', 'Critical need'],
  ['HIGH', 'High need'],
  ['MEDIUM', 'Medium need'],
  ['LOW', 'Low need'],
  ['NONE', 'No open need'],
  ['UNVERIFIED', 'Not verified yet'],
];

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
    else if (points.length === 1) map.setView(points[0], 13);
  }, [points, map]);
  return null;
}

async function loadAll() {
  const [shelters, needs, bundles] = await Promise.all([
    sheltersApi.list({ limit: 100 }),
    needsApi.list({ status: 'ACTIVE', limit: 100 }),
    bundlesApi.list({ status: 'RESERVED,ASSIGNED,PICKED_UP', limit: 100 }),
  ]);
  return { shelters: shelters.data, needs: needs.data, bundles: bundles.data };
}

export default function MapPage() {
  const data = useAsync(loadAll, []);

  const rows = useMemo(() => {
    if (!data.data) return [];
    const { shelters, needs, bundles } = data.data;
    return shelters
      .filter((s) => s.location?.coordinates?.length === 2)
      .map((s) => {
        const sid = String(s._id);
        const myNeeds = needs.filter((n) => String(n.shelterId?._id || n.shelterId) === sid);
        const myBundles = bundles.filter((b) => String(b.shelterId?._id || b.shelterId) === sid);
        const unmet = myNeeds.reduce((sum, n) => sum + Math.max(0, n.quantityNeeded - n.fulfilledQty), 0);
        const onTheWay = myBundles.reduce((sum, b) => sum + b.quantity, 0);
        const top = myNeeds.reduce((best, n) => (URGENCY_RANK[n.urgency] > URGENCY_RANK[best] ? n.urgency : best), 'LOW');
        const level = !s.verified ? 'UNVERIFIED' : myNeeds.length ? top : 'NONE';
        return { s, myNeeds, myBundles, unmet, onTheWay, level, pos: [s.location.coordinates[1], s.location.coordinates[0]] };
      })
      .sort((a, b) => URGENCY_RANK[b.level] - URGENCY_RANK[a.level] || b.unmet - a.unmet);
  }, [data.data]);
  const points = useMemo(() => rows.map((r) => r.pos), [rows]);

  if (data.loading && !data.data) return <PageSpinner label="Loading map" />;
  if (data.error) return <Card><ErrorState error={data.error} onRetry={data.reload} /></Card>;

  return (
    <div className="space-y-6">
      <PageHeader title="Map" subtitle="Where the need is, and what is already on the way." action={<Button variant="outline" onClick={data.reload}>Refresh</Button>} />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_320px]">
        <Card bodyClassName="p-0 overflow-hidden rounded-xl">
          <MapContainer center={[DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng]} zoom={11} style={{ height: 560, width: '100%' }} scrollWheelZoom>
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <FitBounds points={points} />
            {rows.map((r) => (
              <CircleMarker
                key={r.s._id}
                center={r.pos}
                radius={Math.min(26, 8 + Math.sqrt(r.unmet) * 1.6)}
                pathOptions={{ color: COLOR[r.level], fillColor: COLOR[r.level], fillOpacity: 0.55, weight: 2, dashArray: r.level === 'UNVERIFIED' ? '4 4' : undefined }}
              >
                <Popup>
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold">{shortName(r.s.name)}</p>
                    <p className="text-xs text-slate-500">{r.s.address}</p>
                    <p className="text-xs">
                      {r.s.peopleServed} people · last delivery {r.s.lastDeliveryAt ? fmtDate(r.s.lastDeliveryAt) : 'never'}
                    </p>
                    {r.myNeeds.map((n) => (
                      <p key={n._id} className="text-xs">
                        Needs {Math.max(0, n.quantityNeeded - n.fulfilledQty)} {CATEGORY_LABEL[n.category].toLowerCase()} ({n.urgency.toLowerCase()})
                      </p>
                    ))}
                    {r.onTheWay > 0 && <p className="text-xs text-emerald-700">{r.onTheWay} items on the way in {r.myBundles.length} bundle(s)</p>}
                    {!r.s.verified && <p className="text-xs text-amber-700">Not verified: excluded from allocation</p>}
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </Card>
        <div className="space-y-4">
          <Card title="Legend">
            <ul className="space-y-1.5 text-sm">
              {LEGEND.map(([k, label]) => (
                <li key={k} className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ background: COLOR[k] }} aria-hidden /> {label}
                </li>
              ))}
              <li className="pt-1 text-xs text-slate-500">Bigger circle = more items still needed (before what is on the way).</li>
            </ul>
          </Card>
          <Card title="Shelters" subtitle={`${rows.length} on the map`} bodyClassName="p-0">
            <ul className="max-h-[400px] divide-y divide-slate-100 overflow-y-auto">
              {rows.map((r) => (
                <li key={r.s._id} className="flex items-center justify-between gap-2 px-5 py-3 text-sm">
                  <span>
                    <span className="block font-medium text-navy-900">{shortName(r.s.name)}</span>
                    <span className="text-xs text-slate-500">
                      {r.unmet} still needed{r.onTheWay ? ` · ${r.onTheWay} on the way` : ''}
                    </span>
                  </span>
                  {r.level === 'UNVERIFIED' ? <Badge tone="neutral">Unverified</Badge> : r.level === 'NONE' ? <Badge tone="success">Covered</Badge> : <Badge status={r.level}>{r.level}</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <LiveTrackingPanel
        role="ADMIN"
        title="Live volunteers"
        subtitle="Every bundle in transit, with the volunteer's shared location."
        emptyTitle="No bundle in transit"
        emptyMessage="Claimed and picked-up bundles appear here with their volunteer's location."
      />
    </div>
  );
}
