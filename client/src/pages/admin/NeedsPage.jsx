// Owner: M1. All shelter needs.
import { useState } from 'react';
import { ClipboardList, MessageSquareText } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { Badge, Card, EmptyState, Select, Table } from '../../components/ui';
import { needsApi } from '../../api/needs';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, CATEGORY_OPTIONS, fmtDateTime } from '../../lib/constants';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active (open + partial)' },
  { value: 'FULFILLED', label: 'Fulfilled' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function NeedsPage() {
  const [filter, setFilter] = useState({ status: 'ACTIVE', category: '' });
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(
    () => needsApi.list({ page, limit: 20, ...(filter.status ? { status: filter.status } : {}), ...(filter.category ? { category: filter.category } : {}) }),
    [page, filter.status, filter.category],
  );

  const columns = [
    { key: 'shelter', header: 'Shelter', render: (n) => <span><span className="font-medium text-navy-900">{n.shelterId?.name}</span>{!n.shelterId?.verified && <Badge tone="warning" className="ml-2">Unverified</Badge>}</span> },
    { key: 'category', header: 'Item', render: (n) => CATEGORY_LABEL[n.category] },
    { key: 'qty', header: 'Needed', render: (n) => n.quantityNeeded },
    { key: 'got', header: 'Received', render: (n) => n.fulfilledQty },
    { key: 'open', header: 'Still needed', render: (n) => <span className="font-semibold">{Math.max(0, n.quantityNeeded - n.fulfilledQty)}</span> },
    { key: 'urgency', header: 'Urgency', render: (n) => <Badge status={n.urgency} /> },
    { key: 'status', header: 'Status', render: (n) => <Badge status={n.status} /> },
    { key: 'src', header: 'Source', render: (n) => (n.source === 'MESSAGE' ? <span title={n.rawMessage} className="inline-flex items-center gap-1 text-xs text-slate-500"><MessageSquareText className="h-3.5 w-3.5" />“{(n.rawMessage || '').slice(0, 28)}{(n.rawMessage || '').length > 28 ? '…' : ''}”</span> : <span className="text-xs text-slate-500">form</span>) },
    { key: 'updated', header: 'Updated', render: (n) => fmtDateTime(n.updatedAt) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Needs" subtitle="Live requirements posted by shelters. Unverified shelters are not allocated to." />
      <Card
        bodyClassName="p-0"
        action={
          <div className="flex gap-2">
            <div className="w-48"><Select aria-label="Status" options={STATUS_OPTIONS} placeholder="All statuses" value={filter.status} onChange={(e) => { setFilter((f) => ({ ...f, status: e.target.value })); setPage(1); }} /></div>
            <div className="w-36"><Select aria-label="Item" options={CATEGORY_OPTIONS} placeholder="All items" value={filter.category} onChange={(e) => { setFilter((f) => ({ ...f, category: e.target.value })); setPage(1); }} /></div>
          </div>
        }
        title="Shelter needs"
      >
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <>
            <Table columns={columns} rows={data?.data || []} loading={loading} empty={<EmptyState icon={ClipboardList} title="No needs match" />} />
            <Pager meta={data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
