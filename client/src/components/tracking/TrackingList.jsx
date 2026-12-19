// One row per bundle being followed: what it is, where it goes, and the honest
// state of the volunteer's location (live / last seen / waiting / unavailable).
import { MapPin, Navigation, Package } from 'lucide-react';
import { Badge } from '../ui';
import { BUNDLE_STATUS_TEXT, shortName } from '../BundleCard';
import { CATEGORY_LABEL } from '../../lib/constants';
import { ago, effectiveSharing } from '../../lib/useTracking';

export function SharingBadge({ state, at, now, clockOffset }) {
  if (state === 'LIVE')
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
        LIVE
      </span>
    );
  if (state === 'STALE') return <Badge tone="warning">Last seen {ago(at, now, clockOffset)}, not live</Badge>;
  if (state === 'WAITING') return <Badge tone="info">Sharing on, waiting for GPS</Badge>;
  return <Badge tone="neutral">Location unavailable</Badge>;
}

const directions = (from, to) => (from && to ? `https://www.openstreetmap.org/directions?from=${from.lat},${from.lng}&to=${to.lat},${to.lng}` : null);

export default function TrackingList({ views, now, clockOffset = 0, role, self = null }) {
  return (
    <ul className="divide-y divide-slate-100">
      {views.map((v) => {
        const state = self ? 'SELF' : effectiveSharing(v, now, clockOffset);
        const target = v.status === 'ASSIGNED' ? v.pickup.location : v.shelter.location;
        const route = role === 'VOLUNTEER' ? directions(self || v.volunteer.location, target) : null;
        return (
          <li key={v.bundleId} className="space-y-1.5 px-5 py-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold text-navy-900">
                <Package className="h-4 w-4 text-slate-400" aria-hidden />
                {v.code} · {v.quantity} {CATEGORY_LABEL[v.category].toLowerCase()}
              </span>
              <Badge status={v.status}>{BUNDLE_STATUS_TEXT[v.status]}</Badge>
            </div>
            <p className="flex items-center gap-1.5 text-slate-600">
              <MapPin className="h-4 w-4 text-slate-400" aria-hidden />
              {v.status === 'ASSIGNED' ? `Collect at ${v.pickup.name}, then ` : ''}to {shortName(v.shelter.name)}
            </p>
            {role !== 'VOLUNTEER' && (
              <div className="flex flex-wrap items-center gap-2 text-slate-600">
                <span>Carried by <span className="font-medium text-navy-900">{shortName(v.volunteer.name)}</span></span>
                <SharingBadge state={state} at={v.volunteer.lastUpdatedAt} now={now} clockOffset={clockOffset} />
                {state === 'LIVE' && <span className="text-xs text-slate-500">updated {ago(v.volunteer.lastUpdatedAt, now, clockOffset)}</span>}
              </div>
            )}
            {role !== 'VOLUNTEER' && (state === 'OFF' || state === 'WAITING') && (
              <p className="text-xs text-slate-500">Volunteer location sharing is currently unavailable. The delivery still continues as normal.</p>
            )}
            {v.distanceKm?.toShelter != null && state !== 'OFF' && (
              <p className="text-xs text-slate-500">
                About {v.distanceKm.toShelter} km from the shelter{v.distanceKm.toPickup != null ? ` · ${v.distanceKm.toPickup} km from pickup` : ''} (straight line{state === 'STALE' ? ', from the last known position' : ''})
              </p>
            )}
            {route && (
              <a href={route} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-ember-600 hover:text-ember-700">
                <Navigation className="h-3.5 w-3.5" aria-hidden /> Road directions to {v.status === 'ASSIGNED' ? 'pickup' : 'shelter'} (OpenStreetMap)
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
