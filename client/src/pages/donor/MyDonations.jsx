// Owner: M2.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, HeartHandshake } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { Badge, Button, Card, EmptyState, Table } from '../../components/ui';
import { donationsApi } from '../../api/donations';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, fmtDate, itemsSummary, sumItems } from '../../lib/constants';
import Pager from '../../components/Pager';

export default function MyDonations() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(() => donationsApi.list({ page, limit: 20 }), [page]);
  const done = useAsync(() => offersApi.list({ status: 'COMPLETED', limit: 50 }), []);
  const doneColumns = [
    { key: 'completedAt', header: 'Completed', render: (o) => fmtDate(o.completedAt) },
    { key: 'ngo', header: 'Verified NGO', render: (o) => <span className="whitespace-normal">{o.shelterId?.name}{o.isSeed && <Badge tone="neutral" className="ml-2">Sample</Badge>}</span> },
    { key: 'items', header: 'Received', render: (o) => `${o.receivedQty} of ${o.quantity} ${CATEGORY_LABEL[o.category].toLowerCase()}` },
    { key: 'cert', header: '', render: (o) => (o.certificateNo ? <Link to={`/donor/certificates?no=${o.certificateNo}`} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"><Award className="h-4 w-4" aria-hidden />View certificate</Link> : null) },
  ];

  const columns = [
    { key: 'createdAt', header: 'Submitted', render: (d) => fmtDate(d.createdAt) },
    { key: 'items', header: 'Offered', render: (d) => <span className="whitespace-normal">{itemsSummary(d.items)}</span> },
    { key: 'accepted', header: 'Accepted', render: (d) => (d.status === 'VERIFIED' ? sumItems(d.acceptedItems) : '-') },
    { key: 'status', header: 'Status', render: (d) => <Badge status={d.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Past donations" subtitle="Donations verified NGOs confirmed receiving, with your certificates." action={<Link to="/donor/ngos"><Button icon={HeartHandshake}>Donate to an NGO</Button></Link>} />
      <Card title="Completed donations to NGOs" bodyClassName="p-0">
        {done.error ? <ErrorState error={done.error} onRetry={done.reload} /> : (
          <Table columns={doneColumns} rows={done.data?.data || []} loading={done.loading} empty={<EmptyState icon={Award} title="No completed donations yet" message="When an NGO confirms what it received from you, it appears here with a certificate." />} />
        )}
      </Card>
      <Card title="Earlier donations (before direct NGO giving)" bodyClassName="p-0">
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : (
          <>
            <Table columns={columns} rows={data?.data || []} loading={loading} onRowClick={(d) => navigate(`/donor/donations/${d._id}`)} empty={<EmptyState icon={HeartHandshake} title="No donations yet" />} />
            <Pager meta={data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
