// Owner: M1. Review and verify shelters.
import { useState } from 'react';
import { Building2, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { Badge, Button, Card, EmptyState, Table, cn, useToast } from '../../components/ui';
import { sheltersApi } from '../../api/shelters';
import useAsync from '../../lib/useAsync';
import { fmtDate } from '../../lib/constants';

const TABS = [
  { value: '', label: 'All' },
  { value: 'false', label: 'Awaiting verification' },
  { value: 'true', label: 'Verified' },
];

export default function SheltersPage() {
  const toast = useToast();
  const [verified, setVerified] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(null);
  const { data, error, loading, reload } = useAsync(() => sheltersApi.list({ page, limit: 20, ...(verified ? { verified } : {}) }), [verified, page]);

  const verify = async (s) => {
    setBusy(s._id);
    try {
      await sheltersApi.verify(s._id);
      toast.success(`${s.name} verified`);
      reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const columns = [
    { key: 'name', header: 'Shelter', render: (s) => <span><span className="font-medium text-navy-900">{s.name}</span><span className="block whitespace-normal text-xs text-slate-500">{s.address}</span></span> },
    { key: 'manager', header: 'Manager', render: (s) => <span className="text-sm">{s.adminUserId?.name}<span className="block text-xs text-slate-500">{s.adminUserId?.phone || s.adminUserId?.email}</span></span> },
    { key: 'people', header: 'People', render: (s) => s.peopleServed },
    { key: 'urgency', header: 'Urgency', render: (s) => <Badge status={s.urgency} /> },
    { key: 'last', header: 'Last delivery', render: (s) => (s.lastDeliveryAt ? fmtDate(s.lastDeliveryAt) : 'Never') },
    { key: 'verified', header: 'Status', render: (s) => (s.verified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>) },
    { key: 'actions', header: '', render: (s) => (!s.verified ? <Button size="sm" icon={ShieldCheck} loading={busy === s._id} onClick={() => verify(s)}>Verify</Button> : null) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Shelters" subtitle="Only verified shelters are included in allocation." />
      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t.label} type="button" role="tab" aria-selected={verified === t.value} onClick={() => { setVerified(t.value); setPage(1); }} className={cn('rounded-full px-4 py-1.5 text-sm font-medium', verified === t.value ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>
            {t.label}
          </button>
        ))}
      </div>
      <Card bodyClassName="p-0">
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <>
            <Table columns={columns} rows={data?.data || []} loading={loading} empty={<EmptyState icon={Building2} title="No shelters" />} />
            <Pager meta={data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
