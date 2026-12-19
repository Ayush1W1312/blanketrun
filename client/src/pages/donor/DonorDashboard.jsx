// Owner: M2. Donor home for the direct Donor -> verified NGO flow: every number comes from the
// donor's own offers (GET /api/offers). Demo records come from the seed (marked "Sample"),
// never from hardcoded UI data.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, HandHeart, KeyRound, Search, Truck } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { Badge, Button, Card, EmptyState, StatCard, Table } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, OFFER_OPEN_STATUS, fmtDate, needsUrgentDecision, offerStatusLabel } from '../../lib/constants';
import EscalationModal, { UrgentBanner } from '../../components/offers/EscalationModal';
import LiveTrackingPanel from '../../components/tracking/LiveTrackingPanel';

export default function DonorDashboard() {
  const { user } = useAuth();
  const [deciding, setDeciding] = useState(null);
  // The 100 most recent offers are plenty for a personal dashboard.
  const { data, error, loading, reload } = useAsync(() => offersApi.list({ limit: 100 }), []);
  const rows = data?.data || [];
  const total = data?.meta?.total ?? 0;
  const active = rows.filter((o) => OFFER_OPEN_STATUS.includes(o.status)).length;
  const completed = rows.filter((o) => o.status === 'COMPLETED');
  const received = completed.reduce((s, o) => s + (o.receivedQty || 0), 0);
  const certificates = completed.filter((o) => o.certificateNo).length;
  const urgent = rows.filter(needsUrgentDecision);
  const codes = rows.filter((o) => o.handoverCode);
  const hasSample = rows.some((o) => o.isSeed);

  const columns = [
    { key: 'createdAt', header: 'Sent', render: (o) => fmtDate(o.createdAt) },
    { key: 'ngo', header: 'NGO', render: (o) => <span className="whitespace-normal">{o.shelterId?.name || 'NGO'}</span> },
    { key: 'items', header: 'Items', render: (o) => `${o.receivedQty ?? o.quantity} ${CATEGORY_LABEL[o.category]?.toLowerCase() || o.category}` },
    { key: 'status', header: 'Status', render: (o) => <Badge status={o.status}>{offerStatusLabel(o)}</Badge> },
    {
      key: 'go',
      header: '',
      render: (o) =>
        o.certificateNo ? (
          <Link to={`/donor/certificates?no=${o.certificateNo}`} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"><Award className="h-4 w-4" aria-hidden />View certificate</Link>
        ) : needsUrgentDecision(o) ? (
          <button type="button" onClick={() => setDeciding(o)} className="text-sm font-semibold text-red-700 hover:text-red-800">Decide now</button>
        ) : (
          <Link to="/donor/offers" className="text-sm font-medium text-ember-600 hover:text-ember-700">Open</Link>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user.name.replace(/^\[Seed\]\s*/, '')}`}
        subtitle="Offer items straight to a verified NGO that needs them. Pickups are verified with your one-time code."
        action={<Link to="/donor/ngos"><Button icon={Search}>Donate now</Button></Link>}
      />

      {urgent.map((o) => <UrgentBanner key={o._id} offer={o} onDecide={setDeciding} />)}

      {codes.map((o) => (
        <div key={o._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <div className="flex items-center gap-3">
            <KeyRound className="h-5 w-5 text-emerald-700" aria-hidden />
            <p className="text-sm text-emerald-900">
              {o.collector?.name || 'A collector'} is coming for your {CATEGORY_LABEL[o.category]?.toLowerCase()} ({o.shelterId?.name}). Tell them this code only when you hand the items over.
            </p>
          </div>
          <p className="font-mono text-2xl font-bold tracking-[0.3em] text-emerald-900" aria-label={`Hand-over code ${o.handoverCode.split('').join(' ')}`}>{o.handoverCode}</p>
        </div>
      ))}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Offers sent" value={total} icon={HandHeart} loading={loading} to="/donor/offers" />
        <StatCard label="In progress" value={active} icon={Truck} tone="ember" loading={loading} hint="Waiting for the NGO, pickup or confirmation" />
        <StatCard label="Items received by NGOs" value={received} icon={CheckCircle2} tone="green" loading={loading} hint="Quantities the NGOs confirmed" />
        <StatCard label="Certificates" value={certificates} icon={Award} tone="ice" loading={loading} to="/donor/certificates" />
      </div>
      {hasSample && (
        <p className="text-xs text-slate-500">Rows marked “Sample” are demo records created by the seed script (Dehradun NGOs). Your own offers appear alongside them.</p>
      )}

      <Card title="Recent offers" bodyClassName="p-0" action={<Link to="/donor/offers" className="text-sm font-medium text-ember-600">View all</Link>}>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : (
          <Table
            columns={columns}
            rows={rows.slice(0, 6)}
            loading={loading}
            empty={<EmptyState icon={HandHeart} title="No offers yet" message="Find a verified NGO near you and offer what it actually needs." action={<Link to="/donor/ngos"><Button size="sm">Find NGOs</Button></Link>} />}
          />
        )}
      </Card>
      <LiveTrackingPanel
        role="DONOR"
        title="Deliveries on the way"
        subtitle="Items from an earlier donation that a volunteer is carrying to a shelter right now."
        emptyTitle="Nothing on the road right now"
        emptyMessage="When a volunteer is carrying items you donated, you can follow them here live."
      />
      {deciding && <EscalationModal offer={deciding} onClose={() => setDeciding(null)} onDone={reload} />}
    </div>
  );
}
