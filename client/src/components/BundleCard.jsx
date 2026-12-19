// Shared bundle summary used by volunteer, shelter and admin pages (owner: M4).
import { MapPin, Package, Phone, User } from 'lucide-react';
import { Badge } from './ui';
import { CATEGORY_LABEL, fmtDateTime } from '../lib/constants';

export const BUNDLE_STATUS_TEXT = {
  RESERVED: 'Reserved, waiting for a volunteer',
  ASSIGNED: 'Volunteer assigned, not picked up yet',
  PICKED_UP: 'On the way',
  CONFIRMED: 'Delivered and confirmed',
  CANCELLED: 'Cancelled',
};

export const shortName = (name = '') => name.replace(/^\[Seed\]\s*/, '');

/** OpenStreetMap link (free, no key) to the shelter. */
export function mapLink(location) {
  const [lng, lat] = location?.coordinates || [];
  if (lat === undefined) return null;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
}

export default function BundleCard({ bundle, showVolunteer = false, children }) {
  const shelter = bundle.shelterId || {};
  const volunteer = bundle.volunteerId;
  const link = mapLink(shelter.location);
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm font-semibold text-navy-900">{bundle.code}</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-semibold text-navy-900">
            <Package className="h-5 w-5 text-ember-500" aria-hidden />
            {bundle.quantity} {CATEGORY_LABEL[bundle.category].toLowerCase()}
          </p>
        </div>
        <div className="text-right">
          <Badge status={bundle.status}>{bundle.status.replace('_', ' ')}</Badge>
          <p className="mt-1 text-xs text-slate-500">{BUNDLE_STATUS_TEXT[bundle.status]}</p>
        </div>
      </div>
      <div className="mt-4 space-y-1.5 text-sm text-slate-600">
        {shelter.name && (
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <span>
              <span className="font-medium text-navy-900">{shortName(shelter.name)}</span>
              {shelter.address && <span> · {shelter.address}</span>}
              {link && (
                <a href={link} target="_blank" rel="noreferrer" className="ml-2 text-ember-700 hover:underline">
                  Map
                </a>
              )}
            </span>
          </p>
        )}
        {showVolunteer && volunteer && (
          <p className="flex items-center gap-2">
            <User className="h-4 w-4 text-slate-400" aria-hidden /> {shortName(volunteer.name)}
            {volunteer.phone && (
              <a href={`tel:${volunteer.phone}`} className="inline-flex items-center gap-1 text-ember-700 hover:underline">
                <Phone className="h-3.5 w-3.5" aria-hidden /> {volunteer.phone}
              </a>
            )}
          </p>
        )}
        {bundle.confirmedAt && <p className="text-xs text-slate-500">Delivered {fmtDateTime(bundle.confirmedAt)}</p>}
        {!bundle.confirmedAt && bundle.pickedUpAt && <p className="text-xs text-slate-500">Picked up {fmtDateTime(bundle.pickedUpAt)}</p>}
      </div>
      {children && <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">{children}</div>}
    </article>
  );
}
