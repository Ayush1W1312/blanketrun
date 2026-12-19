// Live public impact from /api/public/impact (aggregates only). Hidden on error: never fake numbers.
import { useEffect, useState } from 'react';
import { analyticsApi } from '../api/analytics';

const ITEMS = [
  { key: 'itemsDistributed', label: 'warm items delivered' },
  { key: 'deliveriesConfirmed', label: 'deliveries confirmed by shelters' },
  { key: 'sheltersServed', label: 'shelters served' },
  { key: 'donors', label: 'donors' },
];

export function useImpact() {
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    let live = true;
    analyticsApi
      .publicImpact()
      .then((data) => live && setState({ data, error: null }))
      .catch((error) => live && setState({ data: null, error }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

export default function ImpactNumbers({ impact, dark = false }) {
  if (!impact) return null;
  return (
    <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
      {ITEMS.map((i) => (
        <div key={i.key}>
          <dt className={dark ? 'text-sm text-ice-200' : 'text-sm text-slate-500'}>{i.label}</dt>
          <dd className={dark ? 'mt-1 text-4xl font-bold tabular-nums text-white' : 'mt-1 text-4xl font-bold tabular-nums text-navy-900'}>
            {impact[i.key].toLocaleString()}
          </dd>
        </div>
      ))}
    </dl>
  );
}
