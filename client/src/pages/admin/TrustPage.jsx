// Admin: problem reports on direct donations (with quantity correction) and review moderation.
import { useState } from 'react';
import { EyeOff, Eye, History, Scale, ShieldAlert } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import OfferTabs from '../../components/offers/OfferTabs';
import ReasonModal from '../../components/offers/ReasonModal';
import Stars from '../../components/offers/Stars';
import OfferCard from '../../components/offers/OfferCard';
import { Badge, Button, Card, EmptyState, Input, Modal, Select, useToast } from '../../components/ui';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, DISPUTE_REASON_LABEL, OFFER_STATUS_LABEL, fmtDateTime } from '../../lib/constants';

function ResolveModal({ dispute, onClose, onDone }) {
  const toast = useToast();
  const [outcome, setOutcome] = useState('RESOLVED');
  const [note, setNote] = useState('');
  const [correct, setCorrect] = useState(false);
  const [qty, setQty] = useState(String(dispute.offer.receivedQty ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canCorrect = dispute.offer.status === 'COMPLETED' && outcome === 'RESOLVED';
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const body = { outcome, note: note.trim() };
      if (canCorrect && correct) body.correctedReceivedQty = Number(qty);
      await offersApi.resolveDispute(dispute.id, body);
      toast.success('Report closed. Both sides were notified.');
      onDone();
      onClose();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Close this report" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={submit} loading={busy} disabled={note.trim().length < 5}>Close report</Button></>}>
      <div className="space-y-3 text-sm">
        <p className="rounded-lg bg-slate-50 px-3 py-2">{dispute.description}</p>
        <Select label="Outcome" options={[{ value: 'RESOLVED', label: 'Resolved (the report was right)' }, { value: 'DISMISSED', label: 'Dismissed (no action)' }]} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
        <Input label="Decision note (both sides see this)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        {canCorrect && (
          <div className="rounded-lg border border-slate-200 p-3">
            <label className="flex items-center gap-2"><input type="checkbox" checked={correct} onChange={(e) => setCorrect(e.target.checked)} />Correct the received quantity (now {dispute.offer.receivedQty} of {dispute.offer.quantity})</label>
            {correct && <div className="mt-2 w-40"><Input label="Received quantity" type="number" min={0} max={dispute.offer.quantity} value={qty} onChange={(e) => setQty(e.target.value)} /></div>}
            <p className="mt-2 text-xs text-slate-500">The requirement, the NGO's stock and the donor's certificate follow the corrected number.</p>
          </div>
        )}
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function Disputes() {
  const [status, setStatus] = useState('OPEN');
  const [page, setPage] = useState(1);
  const [resolving, setResolving] = useState(null);
  const { data, error, loading, reload } = useAsync(() => offersApi.disputes({ page, limit: 20, ...(status ? { status } : {}) }), [status, page]);
  const items = data?.data || [];
  return (
    <div className="space-y-4">
      <OfferTabs tabs={[{ key: 'OPEN', label: 'Open' }, { key: 'RESOLVED', label: 'Resolved' }, { key: 'DISMISSED', label: 'Dismissed' }, { key: '', label: 'All' }]} value={status} onChange={(k) => { setStatus(k); setPage(1); }} />
      {error ? <Card><ErrorState error={error} onRetry={reload} /></Card> : !loading && !items.length ? <Card><EmptyState icon={ShieldAlert} title="No reports here" /></Card> : (
        <ul className="space-y-3">
          {items.map((d) => (
            <li key={d.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-navy-900">{DISPUTE_REASON_LABEL[d.reason]}</p>
                  <p className="text-xs text-slate-500">Raised by the {d.raisedByRole === 'DONOR' ? `donor (${d.donor?.name})` : `NGO (${d.shelter.name})`} · {fmtDateTime(d.createdAt)}</p>
                </div>
                <Badge status={d.status === 'OPEN' ? 'OPEN_DISPUTE' : d.status}>{d.status.toLowerCase()}</Badge>
              </div>
              <p className="mt-2 text-sm text-slate-700">{d.description}</p>
              <p className="mt-2 text-xs text-slate-600">Offer: {d.offer.quantity} {CATEGORY_LABEL[d.offer.category]?.toLowerCase()} from {d.donor?.name} to {d.shelter.name} · {OFFER_STATUS_LABEL[d.offer.status]}{d.offer.receivedQty != null ? ` · ${d.offer.receivedQty} confirmed received` : ''}</p>
              {d.resolutionNote && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700"><strong>Decision:</strong> {d.resolutionNote}{d.correction ? ` (received corrected ${d.correction.fromQty} → ${d.correction.toQty})` : ''}</p>}
              {d.status === 'OPEN' && <div className="mt-3 flex justify-end"><Button size="sm" icon={Scale} onClick={() => setResolving(d)}>Close report</Button></div>}
            </li>
          ))}
        </ul>
      )}
      <Pager meta={data?.meta} onPage={setPage} />
      {resolving && <ResolveModal dispute={resolving} onClose={() => setResolving(null)} onDone={reload} />}
    </div>
  );
}

function Reviews() {
  const toast = useToast();
  const [hidden, setHidden] = useState('');
  const [page, setPage] = useState(1);
  const [hiding, setHiding] = useState(null);
  const { data, error, loading, reload } = useAsync(() => offersApi.reviews({ page, limit: 20, ...(hidden ? { hidden } : {}) }), [hidden, page]);
  const items = data?.data || [];
  return (
    <div className="space-y-4">
      <OfferTabs tabs={[{ key: '', label: 'All' }, { key: 'false', label: 'Visible' }, { key: 'true', label: 'Hidden' }]} value={hidden} onChange={(k) => { setHidden(k); setPage(1); }} />
      {error ? <Card><ErrorState error={error} onRetry={reload} /></Card> : !loading && !items.length ? <Card><EmptyState title="No reviews here" /></Card> : (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2"><Stars value={r.rating} size="h-3.5 w-3.5" /><span className="text-xs text-slate-500">{r.donor?.name} → {r.shelter?.name} · {fmtDateTime(r.createdAt)}</span></span>
                {r.hidden ? (
                  <Button size="sm" variant="outline" icon={Eye} onClick={async () => { try { await offersApi.unhideReview(r.id); toast.success('Review visible again'); reload(); } catch (err) { toast.error(err); } }}>Show again</Button>
                ) : (
                  <Button size="sm" variant="ghost" icon={EyeOff} onClick={() => setHiding(r)}>Hide</Button>
                )}
              </div>
              {r.comment && <p className="mt-1 text-slate-700">“{r.comment}”</p>}
              {r.reply && <p className="mt-1 text-xs text-slate-600"><strong>NGO reply:</strong> {r.reply}</p>}
              {r.hidden && <p className="mt-1 text-xs text-red-600">Hidden: {r.hiddenReason}</p>}
            </li>
          ))}
        </ul>
      )}
      <Pager meta={data?.meta} onPage={setPage} />
      {hiding && (
        <ReasonModal title="Hide this review?" label="Reason (kept for admins)" confirmLabel="Hide review" presets={['Abusive language', 'Personal information', 'Not about this donation']} onClose={() => setHiding(null)}
          onSubmit={async (reason) => { await offersApi.hideReview(hiding.id, reason); toast.success('Review hidden'); reload(); }} />
      )}
    </div>
  );
}

function OfferActivity() {
  const [status, setStatus] = useState('ACTION_REQUIRED');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(() => offersApi.list({ page, limit: 10, ...(status ? { status } : {}) }), [status, page]);
  const items = data?.data || [];
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Every failed pickup, extension, last chance, NGO change and cancellation is recorded with who did it, their role, the reason and the time. Only donors decide escalated offers; nothing is reassigned automatically.</p>
      <OfferTabs tabs={[{ key: 'ACTION_REQUIRED', label: 'Waiting on donor' }, { key: 'CANCELLED', label: 'Cancelled' }, { key: 'COMPLETED', label: 'Completed' }, { key: '', label: 'All' }]} value={status} onChange={(k) => { setStatus(k); setPage(1); }} />
      {error ? <Card><ErrorState error={error} onRetry={reload} /></Card>
        : loading && !items.length ? <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="skeleton h-40 rounded-xl" />)}</div>
        : !items.length ? <Card><EmptyState icon={History} title="No offers here" message="Offers in this state will show here with their full activity log." /></Card>
        : <div className="space-y-3">{items.map((o) => <OfferCard key={o._id} offer={o} viewer="ADMIN" />)}</div>}
      <Pager meta={data?.meta} onPage={setPage} />
    </div>
  );
}

export default function TrustPage() {
  const [tab, setTab] = useState('disputes');
  return (
    <div className="space-y-6">
      <PageHeader title="Trust & safety" subtitle="Problem reports, offer activity logs and donor reviews." />
      <OfferTabs tabs={[{ key: 'disputes', label: 'Problem reports' }, { key: 'activity', label: 'Offer activity' }, { key: 'reviews', label: 'Reviews' }]} value={tab} onChange={setTab} />
      {tab === 'disputes' ? <Disputes /> : tab === 'activity' ? <OfferActivity /> : <Reviews />}
    </div>
  );
}
