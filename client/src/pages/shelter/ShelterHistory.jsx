// Owner: M4. Deliveries this shelter received (confirmed with its code) and cancelled bundles.
import { useState } from 'react';
import { History } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { shortName } from '../../components/BundleCard';
import { Badge, Card, EmptyState, Table } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, fmtDateTime } from '../../lib/constants';

export default function ShelterHistory() {
  const [page, setPage] = useState(1);
  const hist = useAsync(() => bundlesApi.list({ status: 'CONFIRMED,CANCELLED', page, limit: 15 }), [page]);
  const cols = [
    { key: 'code', header: 'Bundle', render: (b) => <span className="font-mono font-semibold">{b.code}</span> },
    { key: 'item', header: 'Items', render: (b) => `${b.quantity} ${CATEGORY_LABEL[b.category].toLowerCase()}` },
    { key: 'status', header: 'Status', render: (b) => <Badge status={b.status}>{b.status}</Badge> },
    { key: 'volunteer', header: 'Volunteer', render: (b) => shortName(b.volunteerId?.name) || '-' },
    { key: 'when', header: 'When', render: (b) => fmtDateTime(b.confirmedAt || b.updatedAt) },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title="Delivery history" subtitle="Every bundle confirmed with your code." />
      <Card bodyClassName="p-0">
        {hist.error ? (
          <ErrorState error={hist.error} onRetry={hist.reload} />
        ) : (
          <>
            <Table columns={cols} rows={hist.data?.data || []} loading={hist.loading} empty={<EmptyState icon={History} title="No deliveries yet" />} />
            <Pager meta={hist.data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
