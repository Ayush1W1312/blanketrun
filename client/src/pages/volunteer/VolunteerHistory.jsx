// Owner: M4. Deliveries this volunteer completed (confirmed by the shelter's code).
import { useState } from 'react';
import { History } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { shortName } from '../../components/BundleCard';
import { Card, EmptyState, Table } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, fmtDateTime } from '../../lib/constants';

export default function VolunteerHistory() {
  const [page, setPage] = useState(1);
  const done = useAsync(() => bundlesApi.list({ status: 'CONFIRMED', page, limit: 15 }), [page]);
  const total = done.data?.meta?.total;
  const cols = [
    { key: 'code', header: 'Bundle', render: (b) => <span className="font-mono font-semibold">{b.code}</span> },
    { key: 'item', header: 'Items', render: (b) => `${b.quantity} ${CATEGORY_LABEL[b.category].toLowerCase()}` },
    { key: 'shelter', header: 'Shelter', render: (b) => shortName(b.shelterId?.name) },
    { key: 'confirmedAt', header: 'Delivered', render: (b) => fmtDateTime(b.confirmedAt) },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title="History" subtitle={total ? `${total} deliver${total === 1 ? 'y' : 'ies'} completed. Thank you!` : 'Deliveries you completed.'} />
      <Card bodyClassName="p-0">
        {done.error ? (
          <ErrorState error={done.error} onRetry={done.reload} />
        ) : (
          <>
            <Table columns={cols} rows={done.data?.data || []} loading={done.loading} empty={<EmptyState icon={History} title="No deliveries yet" />} />
            <Pager meta={done.data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
