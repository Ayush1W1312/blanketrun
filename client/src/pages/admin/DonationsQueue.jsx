// Owner: M1. Verify (full or partial) or reject donations.
import { useState } from 'react';
import { CheckCircle2, HeartHandshake, XCircle } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { Badge, Button, Card, EmptyState, Input, Modal, Table, cn, useToast } from '../../components/ui';
import { donationsApi } from '../../api/donations';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, fmtDateTime, itemsSummary } from '../../lib/constants';

const TABS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: '', label: 'All' },
];

function offeredTotals(items) {
  const t = {};
  for (const i of items) t[i.category] = (t[i.category] || 0) + i.quantity;
  return t;
}

function VerifyModal({ donation, onClose, onDone }) {
  const toast = useToast();
  const offered = offeredTotals(donation.items);
  const [qty, setQty] = useState(() => Object.fromEntries(Object.entries(offered).map(([c, q]) => [c, String(q)])));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const acceptedItems = Object.keys(offered).map((category) => ({ category, quantity: Number(qty[category]) }));
    const bad = acceptedItems.find((a) => !Number.isInteger(a.quantity) || a.quantity < 0 || a.quantity > offered[a.category]);
    if (bad) return toast.error(`${CATEGORY_LABEL[bad.category]}: accept between 0 and ${offered[bad.category]}`);
    if (!acceptedItems.some((a) => a.quantity > 0)) return toast.error('Accept at least one item, or reject the donation');
    setSaving(true);
    try {
      await donationsApi.verify(donation._id, { acceptedItems, ...(note.trim() ? { note: note.trim() } : {}) });
      toast.success('Donation verified. Inventory updated.');
      onDone();
    } catch (err) {
      toast.error(err);
      if (err.status === 409) onDone();
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <Modal open onClose={onClose} title="Verify donation" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={CheckCircle2} onClick={submit} loading={saving}>Verify & add to inventory</Button></>}>
      <p className="mb-4 text-sm text-slate-600">From <strong>{donation.donorId?.name}</strong>. Accept fewer than offered if some items are not usable.</p>
      <div className="space-y-3">
        {Object.entries(offered).map(([c, q]) => (
          <div key={c} className="grid grid-cols-[1fr_120px] items-end gap-3">
            <div className="pb-2 text-sm"><span className="font-medium text-navy-900">{CATEGORY_LABEL[c]}</span><span className="block text-xs text-slate-500">{q} offered</span></div>
            <Input aria-label={`${CATEGORY_LABEL[c]} accepted`} type="number" min={0} max={q} value={qty[c]} onChange={(e) => setQty((s) => ({ ...s, [c]: e.target.value }))} />
          </div>
        ))}
        <Input label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 5 blankets torn" />
      </div>
    </Modal>
  );
}

function RejectModal({ donation, onClose, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (reason.trim().length < 3) return toast.error('Give a short reason');
    setSaving(true);
    try {
      await donationsApi.reject(donation._id, reason.trim());
      toast.success('Donation rejected');
      onDone();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
    return undefined;
  };
  return (
    <Modal open onClose={onClose} title="Reject donation" size="sm" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" icon={XCircle} onClick={submit} loading={saving}>Reject</Button></>}>
      <Input label="Reason (shown to the donor)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Items were wet and mouldy" required />
    </Modal>
  );
}

export default function DonationsQueue() {
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState(null); // { type, donation }
  const { data, error, loading, reload } = useAsync(() => donationsApi.list({ page, limit: 20, ...(status ? { status } : {}) }), [status, page]);

  const columns = [
    { key: 'createdAt', header: 'Submitted', render: (d) => fmtDateTime(d.createdAt) },
    { key: 'donor', header: 'Donor', render: (d) => <span><span className="font-medium text-navy-900">{d.donorId?.name}</span><span className="block text-xs text-slate-500">{d.donorId?.email}</span></span> },
    { key: 'items', header: 'Offered', render: (d) => <span className="whitespace-normal">{itemsSummary(d.items)}</span> },
    { key: 'accepted', header: 'Accepted', render: (d) => (d.status === 'VERIFIED' ? <span className="whitespace-normal">{itemsSummary(d.acceptedItems)}</span> : d.status === 'REJECTED' ? <span className="whitespace-normal text-xs text-slate-500">{d.rejectionReason}</span> : '-') },
    { key: 'status', header: 'Status', render: (d) => <Badge status={d.status} /> },
    {
      key: 'actions',
      header: '',
      render: (d) =>
        d.status === 'PENDING' ? (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setAction({ type: 'verify', donation: d })}>Verify</Button>
            <Button size="sm" variant="outline" onClick={() => setAction({ type: 'reject', donation: d })}>Reject</Button>
          </div>
        ) : null,
    },
  ];

  const done = () => {
    setAction(null);
    reload();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Donations" subtitle="Check items at the collection centre. Verified quantities go straight into inventory with an audit entry." />
      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            aria-selected={status === t.value}
            onClick={() => { setStatus(t.value); setPage(1); }}
            className={cn('rounded-full px-4 py-1.5 text-sm font-medium', status === t.value ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
          >
            {t.label}
          </button>
        ))}
      </div>
      <Card bodyClassName="p-0">
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <>
            <Table columns={columns} rows={data?.data || []} loading={loading} empty={<EmptyState icon={HeartHandshake} title={status === 'PENDING' ? 'Nothing waiting for verification' : 'No donations'} />} />
            <Pager meta={data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
      {action?.type === 'verify' && <VerifyModal donation={action.donation} onClose={() => setAction(null)} onDone={done} />}
      {action?.type === 'reject' && <RejectModal donation={action.donation} onClose={() => setAction(null)} onDone={done} />}
    </div>
  );
}
