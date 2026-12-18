// Owner: M2. Phase 2 shows submission and verification; Phase 4 adds the
// bundle steps (reserved -> picked up -> delivery confirmed by shelter).
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { Badge, Card, PageSpinner, Timeline } from '../../components/ui';
import { donationsApi } from '../../api/donations';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, fmtDateTime } from '../../lib/constants';

const UPCOMING = [
  { key: 'u-reserved', title: 'Reserved for a shelter', description: 'The allocation engine assigns your items to the shelters with the greatest need.' },
  { key: 'u-picked', title: 'Picked up by a volunteer', description: 'Verified by scanning a signed QR code.' },
  { key: 'u-confirmed', title: 'Delivery confirmed by the shelter', description: 'The shelter confirms arrival with a one-time code.' },
];

export default function DonationTimeline() {
  const { id } = useParams();
  const { data, error, loading, reload } = useAsync(() => donationsApi.timeline(id), [id]);

  if (loading && !data) return <PageSpinner label="Loading timeline" />;
  if (error) return <Card><ErrorState error={error} onRetry={reload} /></Card>;

  const { donation, entries, distribution } = data;
  const rejected = donation.status === 'REJECTED';
  const items = [
    ...entries.map((e, i) => ({
      key: `e-${i}`,
      title: e.title,
      description: e.type === 'REJECTED' ? `Reason: ${e.note}` : e.note,
      at: e.at,
      state: 'done',
    })),
    ...distribution.map((d, i) => ({ key: `d-${i}`, title: d.title, description: d.description, at: d.at, state: 'done' })),
  ];
  if (!rejected) {
    const remaining = donation.status === 'PENDING'
      ? [{ key: 'u-verify', title: 'Verification at collection centre', description: 'An admin checks the items and accepts what can be distributed.' }, ...UPCOMING]
      : UPCOMING.slice(distribution.length ? UPCOMING.length : 0);
    remaining.forEach((u, i) => items.push({ ...u, state: i === 0 ? 'current' : 'upcoming' }));
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Link to="/donor/donations" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> My donations
      </Link>
      <PageHeader title="Where your donation is" subtitle={`Submitted ${fmtDateTime(donation.createdAt)}`} action={<Badge status={donation.status} />} />
      <div className="grid gap-6 md:grid-cols-[1fr_260px]">
        <Card title="Journey"><Timeline items={items} /></Card>
        <Card title="Items">
          <ul className="space-y-3 text-sm">
            {donation.items.map((it, i) => {
              const acc = donation.acceptedItems?.find((a) => a.category === it.category);
              return (
                <li key={i} className="flex items-start justify-between gap-2">
                  <span className="text-slate-700">{CATEGORY_LABEL[it.category]} <span className="text-xs text-slate-400">({it.condition.toLowerCase()})</span></span>
                  <span className="text-right font-medium text-navy-900">
                    {it.quantity}
                    {donation.status === 'VERIFIED' && <span className="block text-xs font-normal text-emerald-600">{acc ? acc.quantity : 0} accepted</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
