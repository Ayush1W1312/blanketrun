// Owner: M1. Review and verify shelters.
import { useState } from 'react';
import { BarChart3, Building2, FileText, ShieldCheck, ShieldX } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import ReasonModal from '../../components/offers/ReasonModal';
import { ShelterDocsModal, ShelterInsightsModal } from './ShelterDocsModal';
import { Badge, Button, Card, EmptyState, Table, cn, useToast } from '../../components/ui';
import { sheltersApi } from '../../api/shelters';
import useAsync from '../../lib/useAsync';
import { AVAILABILITY_LABEL, ORGANIZATION_TYPE_OPTIONS, fmtDate } from '../../lib/constants';

const ORG_TYPE = Object.fromEntries(ORGANIZATION_TYPE_OPTIONS.map((o) => [o.value, o.label]));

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
  const [rejecting, setRejecting] = useState(null);
  const [docsFor, setDocsFor] = useState(null);
  const [insightsFor, setInsightsFor] = useState(null);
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
    { key: 'name', header: 'Shelter', render: (s) => <span><span className="font-medium text-navy-900">{s.name}</span><span className="block whitespace-normal text-xs text-slate-500">{s.address}{s.city && !s.address.toLowerCase().includes(s.city.toLowerCase()) ? `, ${s.city}` : ''}</span>{s.donationAvailability && <span className="block text-xs text-slate-500">{AVAILABILITY_LABEL[s.donationAvailability]}</span>}</span> },
    {
      key: 'org',
      header: 'Organisation',
      render: (s) => {
        const o = s.organization || {};
        if (!o.registrationNumber && !o.organizationType && !o.representativeName && !o.contactEmail) return <span className="text-xs text-slate-400">Not provided</span>;
        return (
          <span className="block whitespace-normal text-xs text-slate-600">
            {o.organizationType && <span className="block font-medium text-navy-900">{ORG_TYPE[o.organizationType]}</span>}
            {o.registrationNumber && <span className="block">Reg. no. {o.registrationNumber}</span>}
            {o.representativeName && <span className="block">Rep: {o.representativeName}</span>}
            {o.contactEmail && <span className="block">{o.contactEmail}</span>}
          </span>
        );
      },
    },
    { key: 'manager', header: 'Manager', render: (s) => <span className="text-sm">{s.adminUserId?.name}<span className="block text-xs text-slate-500">{s.adminUserId?.phone || s.adminUserId?.email}</span></span> },
    { key: 'people', header: 'People', render: (s) => s.peopleServed },
    { key: 'urgency', header: 'Urgency', render: (s) => <Badge status={s.urgency} /> },
    { key: 'last', header: 'Last delivery', render: (s) => (s.lastDeliveryAt ? fmtDate(s.lastDeliveryAt) : 'Never') },
    {
      key: 'verified',
      header: 'Status',
      render: (s) =>
        s.verified ? <Badge tone="success">Verified</Badge> : s.verificationRejectedReason ? (
          <span><Badge tone="danger">Declined</Badge><span className="mt-1 block max-w-48 whitespace-normal text-xs text-slate-500">{s.verificationRejectedReason}</span></span>
        ) : <Badge tone="warning">Unverified</Badge>,
    },
    {
      key: 'actions',
      header: '',
      render: (s) => (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" icon={FileText} onClick={() => setDocsFor(s)}>Docs{s.documents?.total ? ` (${s.documents.total}${s.documents.pending ? `, ${s.documents.pending} new` : ''})` : ''}</Button>
          {s.verified && <Button size="sm" variant="ghost" icon={BarChart3} onClick={() => setInsightsFor(s)} aria-label={`Insights for ${s.name}`} />}
          {!s.verified && <Button size="sm" icon={ShieldCheck} loading={busy === s._id} onClick={() => verify(s)}>Verify</Button>}
          {(s.verified || !s.verificationRejectedReason) && <Button size="sm" variant="ghost" icon={ShieldX} onClick={() => setRejecting(s)}>{s.verified ? 'Withdraw' : 'Decline'}</Button>}
        </div>
      ),
    },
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
      {docsFor && <ShelterDocsModal shelter={docsFor} onClose={() => setDocsFor(null)} onChanged={reload} />}
      {insightsFor && <ShelterInsightsModal shelter={insightsFor} onClose={() => setInsightsFor(null)} />}
      {rejecting && (
        <ReasonModal
          title={rejecting.verified ? `Withdraw verification of ${rejecting.name}?` : `Decline ${rejecting.name}?`}
          label="Reason (the shelter will see this)"
          confirmLabel={rejecting.verified ? 'Withdraw' : 'Decline'}
          presets={['Registration number could not be confirmed', 'Representative could not be reached', 'Address does not match']}
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await sheltersApi.reject(rejecting._id, reason);
            toast.success(`${rejecting.name} ${rejecting.verified ? 'unverified' : 'declined'}`);
            reload();
          }}
        />
      )}
    </div>
  );
}
