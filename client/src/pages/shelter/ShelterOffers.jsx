// Shelter/NGO: review direct offers from donors. Accepting reserves the quantity against the requirement.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Inbox, X, XCircle } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import OfferCard from '../../components/offers/OfferCard';
import OfferTabs from '../../components/offers/OfferTabs';
import ReasonModal from '../../components/offers/ReasonModal';
import { Button, Card, EmptyState, Input, Modal, PageSpinner, useToast } from '../../components/ui';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, OFFER_CANCELLABLE_STATUS } from '../../lib/constants';
import useMyShelter from './useMyShelter';

const TABS = [
  { key: 'pending', label: 'New offers', status: 'PENDING' },
  { key: 'accepted', label: 'Accepted', status: 'ACCEPTED,PICKUP_SCHEDULED,COLLECTOR_ASSIGNED,COLLECTED,ACTION_REQUIRED' },
  { key: 'done', label: 'Completed', status: 'COMPLETED' },
  { key: 'closed', label: 'Declined / cancelled', status: 'REJECTED,CANCELLED,EXPIRED' },
];

function AcceptModal({ offer, onClose, onDone }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const need = offer.needRequestId || {};
  const left = Math.max(0, (need.quantityNeeded || 0) - (need.fulfilledQty || 0) - (need.reservedQty || 0));
  const submit = async () => {
    setBusy(true);
    try {
      const res = await offersApi.accept(offer._id, note.trim() || undefined);
      toast.success(`Accepted. ${res.reservedQty} reserved against your ${CATEGORY_LABEL[offer.category].toLowerCase()} requirement.`);
      onDone();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Accept this offer?" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button icon={Check} onClick={submit} loading={busy}>Accept</Button></>}>
      <div className="space-y-3 text-sm text-slate-700">
        <p>Accepting reserves up to <strong>{Math.min(offer.quantity, left)}</strong> of the {offer.quantity} offered against your requirement (about {left} not yet received or reserved; items already on the way in bundles are also counted when you accept). The donor then has 3 days to hand them over.</p>
        {!offer.dropOff && <p>You will see the donor's exact pickup address after accepting.</p>}
        <Input label="Note to the donor (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. Our volunteer will call before coming" />
      </div>
    </Modal>
  );
}

export default function ShelterOffers() {
  const toast = useToast();
  const { data: shelter, loading: shelterLoading } = useMyShelter();
  const [tab, setTab] = useState('pending');
  const [page, setPage] = useState(1);
  const [accepting, setAccepting] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const status = TABS.find((t) => t.key === tab).status;
  const { data, error, loading, reload } = useAsync(() => offersApi.list({ page, limit: 10, status }), [tab, page]);

  if (shelterLoading && shelter === undefined) return <PageSpinner />;
  if (!shelter) return <Card><EmptyState icon={Inbox} title="Set up your shelter first" action={<Link to="/shelter/profile"><Button>Set up shelter</Button></Link>} /></Card>;

  const items = data?.data || [];
  const actionsFor = (o) => {
    if (o.status === 'PENDING') {
      return (
        <>
          <Button size="sm" variant="outline" icon={X} onClick={() => setRejecting(o)}>Decline</Button>
          <Button size="sm" icon={Check} onClick={() => setAccepting(o)}>Accept</Button>
        </>
      );
    }
    if (OFFER_CANCELLABLE_STATUS.includes(o.status)) return <Button size="sm" variant="outline" icon={XCircle} onClick={() => setCancelling(o)}>Cancel</Button>;
    return null;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Donation offers" subtitle="Donors offering items directly against your requirements." />
      {!shelter.verified && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Donors can find you and send offers only after an admin verifies your organisation.</p>}
      <OfferTabs tabs={TABS} value={tab} onChange={(k) => { setTab(k); setPage(1); }} />
      {error ? (
        <Card><ErrorState error={error} onRetry={reload} /></Card>
      ) : loading && !data ? (
        <PageSpinner />
      ) : items.length === 0 ? (
        <Card><EmptyState icon={Inbox} title="No offers here" message={tab === 'pending' ? 'Turn on “Open for direct offers” on a requirement so donors can offer items.' : undefined} action={tab === 'pending' ? <Link to="/shelter/needs"><Button variant="outline">Go to needs</Button></Link> : undefined} /></Card>
      ) : (
        <>
          <ul className="space-y-3">{items.map((o) => <OfferCard key={o._id} offer={o} viewer="SHELTER" actions={actionsFor(o)} />)}</ul>
          <Pager meta={data?.meta} onPage={setPage} />
        </>
      )}
      {accepting && <AcceptModal offer={accepting} onClose={() => setAccepting(null)} onDone={reload} />}
      {rejecting && (
        <ReasonModal
          title="Decline this offer?"
          label="Reason (the donor will see this)"
          confirmLabel="Decline offer"
          presets={['Requirement already covered', 'Condition not suitable', 'Too far for us to collect', 'Quantity too small']}
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await offersApi.reject(rejecting._id, reason);
            toast.success('Offer declined');
            reload();
          }}
        />
      )}
      {cancelling && (
        <ReasonModal
          title="Cancel this accepted offer?"
          label="Reason (the donor will see this). The reserved quantity is released."
          confirmLabel="Cancel offer"
          presets={['Requirement already covered', 'We cannot collect in time']}
          onClose={() => setCancelling(null)}
          onSubmit={async (reason) => {
            await offersApi.cancel(cancelling._id, reason);
            toast.success('Offer cancelled');
            reload();
          }}
        />
      )}
    </div>
  );
}
