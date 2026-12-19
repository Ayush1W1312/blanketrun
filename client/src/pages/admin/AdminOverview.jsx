// Owner: M2. Every number comes from /api/analytics (computed at request time).
import { Link } from 'react-router-dom';
import { AlertCircle, Boxes, ClipboardList, HeartHandshake, Home, PackageCheck, RefreshCw, Truck, Users } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { Button, Card, PageSpinner, StatCard } from '../../components/ui';
import StockChart from '../../components/charts/StockChart';
import TrendChart from '../../components/charts/TrendChart';
import DemandChart from '../../components/charts/DemandChart';
import { analyticsApi } from '../../api/analytics';
import useAsync from '../../lib/useAsync';
import { fmtDateTime } from '../../lib/constants';

async function loadAll() {
  const [overview, stock, demand, trend] = await Promise.all([
    analyticsApi.overview(),
    analyticsApi.categoryStock(),
    analyticsApi.shelterDemand(),
    analyticsApi.distributionTrend(30),
  ]);
  return { overview, stock, demand, trend };
}

function ToDo({ to, count, text }) {
  if (!count) return null;
  return (
    <Link to={to} className="flex items-center gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 hover:bg-amber-100">
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden /> {text(count)}
    </Link>
  );
}

export default function AdminOverview() {
  const { data, error, loading, reload } = useAsync(loadAll, []);

  if (loading && !data) return <PageSpinner label="Loading overview" />;
  if (error) return <Card><ErrorState error={error} onRetry={reload} /></Card>;

  const { overview: o, stock, demand, trend } = data;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        subtitle={`Live from the database · updated ${fmtDateTime(o.generatedAt)}`}
        action={<Button variant="outline" icon={RefreshCw} onClick={reload} loading={loading}>Refresh</Button>}
      />

      <div className="grid gap-3 md:grid-cols-2">
        <ToDo to="/admin/donations" count={o.donations.PENDING} text={(n) => `${plural(n, 'donation', 'donations')} waiting to be verified`} />
        <ToDo to="/admin/shelters" count={o.shelters.pending} text={(n) => `${plural(n, 'shelter', 'shelters')} waiting for verification`} />
        <ToDo to="/admin/bundles" count={o.bundles.RESERVED} text={(n) => `${plural(n, 'bundle', 'bundles')} still need a volunteer`} />
        <ToDo to="/admin/allocation" count={o.stock.available > 0 && o.needs.unitsOutstanding > 0 ? 1 : 0} text={() => `${o.stock.available} units in stock and ${o.needs.unitsOutstanding} still needed: run an allocation`} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Items delivered" value={o.delivered.items} hint={`${plural(o.delivered.deliveries, 'delivery', 'deliveries')} to ${plural(o.delivered.shelters, 'shelter', 'shelters')}`} icon={PackageCheck} tone="green" />
        <StatCard label="In stock" value={o.stock.available} hint={`${o.stock.reserved} reserved for bundles`} icon={Boxes} />
        <StatCard label="Still needed" value={o.needs.unitsOutstanding} hint={`${plural(o.needs.active, 'open need', 'open needs')} at ${plural(o.needs.sheltersWithNeeds, 'shelter', 'shelters')}`} icon={ClipboardList} tone="ember" />
        <StatCard label="On the way" value={o.bundles.onTheWay} hint={`bundles · ${o.bundles.PICKED_UP} picked up`} icon={Truck} tone="ice" />
        <StatCard label="Donors" value={o.donors} hint={`${o.donations.VERIFIED} verified donations`} icon={HeartHandshake} />
        <StatCard label="Verified shelters" value={o.shelters.verified} hint={`${o.shelters.pending} pending`} icon={Home} />
        <StatCard label="Volunteers available" value={o.volunteers.availableVolunteers} hint={`of ${o.volunteers.volunteers} volunteers`} icon={Users} />
        <StatCard label="Donations to verify" value={o.donations.PENDING} hint={`${o.donations.REJECTED} rejected so far`} icon={AlertCircle} />
      </div>

      <TrendChart rows={trend} />
      <div className="grid gap-6 xl:grid-cols-2">
        <StockChart rows={stock} />
        <DemandChart rows={demand} />
      </div>
    </div>
  );
}
