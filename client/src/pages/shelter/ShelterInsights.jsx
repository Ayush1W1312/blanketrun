// Shelter/NGO: numbers about direct donations, built from real records only.
import { Link } from 'react-router-dom';
import { BarChart3, CheckCircle2, Clock, Inbox, Package, Star } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import TrendChart from '../../components/charts/TrendChart';
import { DataTable } from '../../components/charts/ChartCard';
import Stars from '../../components/offers/Stars';
import { Button, Card, EmptyState, PageSpinner, StatCard } from '../../components/ui';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, OFFER_STATUS_LABEL } from '../../lib/constants';
import useMyShelter from './useMyShelter';

export function InsightsView({ data }) {
  const o = data.offers;
  const statuses = Object.entries(o.byStatus).filter(([, n]) => n > 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Offers received" value={o.total} icon={Inbox} hint={`${o.awaitingDecision} waiting for you`} />
        <StatCard label="Acceptance rate" value={o.acceptanceRate == null ? null : `${o.acceptanceRate}%`} icon={CheckCircle2} tone="green" hint="Accepted out of accepted + declined" />
        <StatCard label="Median time to accept" value={o.medianHoursToAccept == null ? null : `${o.medianHoursToAccept} h`} icon={Clock} tone="ice" />
        <StatCard label="Items received" value={data.items.received} icon={Package} tone="ember" hint={data.items.receivedRate == null ? 'No completed donations yet' : `${data.items.receivedRate}% of what completed offers promised`} />
      </div>
      <TrendChart rows={data.daily} title="Items received from direct donations, last 30 days" subtitle="Quantities you confirmed each day" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="By item" subtitle="Completed direct donations">
          {data.byCategory.length ? (
            <DataTable rowKey="category" rows={data.byCategory} columns={[
              { key: 'category', header: 'Item', render: (r) => CATEGORY_LABEL[r.category] },
              { key: 'offers', header: 'Donations', numeric: true },
              { key: 'offered', header: 'Promised', numeric: true },
              { key: 'received', header: 'Received', numeric: true },
            ]} />
          ) : <p className="text-sm text-slate-500">No completed donations yet.</p>}
        </Card>
        <Card title="Offers by status">
          {statuses.length ? (
            <DataTable rowKey="status" rows={statuses.map(([status, n]) => ({ status, n }))} columns={[
              { key: 'status', header: 'Status', render: (r) => OFFER_STATUS_LABEL[r.status] },
              { key: 'n', header: 'Offers', numeric: true },
            ]} />
          ) : <p className="text-sm text-slate-500">No offers yet.</p>}
        </Card>
        <Card title="Trust">
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between"><dt className="inline-flex items-center gap-1 text-slate-500"><Star className="h-4 w-4" aria-hidden />Donor rating</dt><dd><Stars value={data.rating.average} count={data.rating.count} /></dd></div>
            <div className="flex items-center justify-between"><dt className="text-slate-500">Open problem reports</dt><dd className="font-semibold text-navy-900">{data.disputes.open} <span className="font-normal text-slate-500">of {data.disputes.total}</span></dd></div>
            <div>
              <dt className="text-slate-500">Distributions you reported <span className="rounded-full bg-amber-50 px-1.5 text-[11px] text-amber-800">NGO-reported</span></dt>
              <dd className="mt-1 text-xs text-slate-700">{data.distributions.byCategory.length ? data.distributions.byCategory.map((d) => `${d.quantity} ${CATEGORY_LABEL[d.category].toLowerCase()}`).join(', ') : 'None yet'}</dd>
            </div>
          </dl>
        </Card>
      </div>
      <p className="text-xs text-slate-500">Days are counted in {data.timezone}. Every number comes from offers, reviews, reports and distributions saved on BlanketRun.</p>
    </div>
  );
}

export default function ShelterInsights() {
  const { data: shelter, loading: sl } = useMyShelter();
  const { data, error, loading, reload } = useAsync(() => (shelter ? offersApi.insights() : Promise.resolve(null)), [shelter?._id]);
  if ((sl && shelter === undefined) || (loading && !data)) return <PageSpinner label="Loading insights" />;
  if (!shelter) return <Card><EmptyState icon={BarChart3} title="Set up your shelter first" action={<Link to="/shelter/profile"><Button>Set up shelter</Button></Link>} /></Card>;
  return (
    <div className="space-y-6">
      <PageHeader title="Insights" subtitle="How direct donations to your organisation are going." />
      {error ? <Card><ErrorState error={error} onRetry={reload} /></Card> : data && <InsightsView data={data} />}
    </div>
  );
}
