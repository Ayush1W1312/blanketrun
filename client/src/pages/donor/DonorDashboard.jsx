// Owner: M2. Totals are computed from the donor's real donations.
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, HeartHandshake, Package } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { Badge, Button, Card, EmptyState, StatCard, Table } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { donationsApi } from '../../api/donations';
import useAsync from '../../lib/useAsync';
import { fmtDate, itemsSummary, sumItems } from '../../lib/constants';
import LiveTrackingPanel from '../../components/tracking/LiveTrackingPanel';

export default function DonorDashboard() {
  const { user } = useAuth();
  // Up to 100 most recent donations is plenty for a personal dashboard.
  const { data, error, loading, reload } = useAsync(() => donationsApi.list({ limit: 100 }), []);
  const rows = data?.data || [];
  const total = data?.meta?.total ?? 0;
  const pending = rows.filter((d) => d.status === 'PENDING').length;
  const accepted = rows.filter((d) => d.status === 'VERIFIED').reduce((s, d) => s + sumItems(d.acceptedItems), 0);

  const columns = [
    { key: 'createdAt', header: 'Date', render: (d) => fmtDate(d.createdAt) },
    { key: 'items', header: 'Items', render: (d) => <span className="whitespace-normal">{itemsSummary(d.items)}</span> },
    { key: 'status', header: 'Status', render: (d) => <Badge status={d.status} /> },
    { key: 'go', header: '', render: (d) => <Link to={`/donor/donations/${d._id}`} className="text-sm font-medium text-ember-600 hover:text-ember-700">Track</Link> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user.name.replace(/^\[Seed\]\s*/, '')}`}
        subtitle="Every blanket you give is tracked until a shelter confirms it arrived."
        action={<Link to="/donor/donate"><Button icon={HeartHandshake}>Donate now</Button></Link>}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Donations made" value={total} icon={Package} loading={loading} />
        <StatCard label="Items accepted" value={accepted} icon={CheckCircle2} tone="green" loading={loading} hint="Verified at the collection centre" />
        <StatCard label="Awaiting verification" value={pending} icon={Clock} tone="ember" loading={loading} />
      </div>
      <LiveTrackingPanel
        role="DONOR"
        title="Your donations on the way"
        subtitle="Follow the volunteer carrying your items until the shelter confirms delivery."
        emptyTitle="Nothing on the road right now"
        emptyMessage="When a volunteer is carrying a bundle that includes your items, you can follow it here live."
      />
      <Card title="Recent donations" bodyClassName="p-0" action={<Link to="/donor/donations" className="text-sm font-medium text-ember-600">View all</Link>}>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : (
          <Table
            columns={columns}
            rows={rows.slice(0, 5)}
            loading={loading}
            empty={<EmptyState icon={HeartHandshake} title="No donations yet" message="Your first donation could keep a family warm tonight." action={<Link to="/donor/donate"><Button size="sm">Make a donation</Button></Link>} />}
          />
        )}
      </Card>
    </div>
  );
}
