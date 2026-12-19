// Donor: direct offers made to NGOs, with status and cancel.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertOctagon, AlertTriangle, CalendarPlus, HandHeart, KeyRound, MessageSquare, Search, Star, XCircle } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import OfferCard from '../../components/offers/OfferCard';
import OfferTabs from '../../components/offers/OfferTabs';
import ReasonModal from '../../components/offers/ReasonModal';
import OfferMessages from '../../components/offers/OfferMessages';
import { DisputeModal, ReviewModal } from '../../components/offers/TrustModals';
import EscalationModal from '../../components/offers/EscalationModal';
import { Button, Card, EmptyState, PageSpinner, useToast } from '../../components/ui';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { OFFER_CANCELLABLE_STATUS, OFFER_OPEN_STATUS } from '../../lib/constants';

const TABS = [
  { key: 'open', label: 'Active', status: OFFER_OPEN_STATUS.join(',') },
  { key: 'done', label: 'Completed', status: 'COMPLETED' },
  { key: 'closed', label: 'Declined / cancelled', status: 'REJECTED,CANCELLED,EXPIRED' },
  { key: 'all', label: 'All' },
];

export default function MyOffers() {
  const toast = useToast();
  const [tab, setTab] = useState('open');
  const [page, setPage] = useState(1);
  const [cancelling, setCancelling] = useState(null);
  const [chat, setChat] = useState(null);
  const [trust, setTrust] = useState(null); // { kind: 'review' | 'dispute', offer }
  const [busy, setBusy] = useState(null);
  const [deciding, setDeciding] = useState(null);
  const navigate = useNavigate();

  const act = async (key, fn, msg) => {
    setBusy(key);
    try {
      await fn();
      if (msg) toast.success(msg);
      reload();
      return true;
    } catch (err) {
      toast.error(err);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const actionsFor = (o) => {
    const b = [];
    if (o.status === 'COMPLETED' && !o.review) b.push(<Button key="rate" size="sm" icon={Star} onClick={() => setTrust({ kind: 'review', offer: o })}>Rate this NGO</Button>);
    if (!['PENDING', 'REJECTED'].includes(o.status) && o.dispute?.status !== 'OPEN') b.push(<Button key="dispute" size="sm" variant="ghost" icon={AlertOctagon} onClick={() => setTrust({ kind: 'dispute', offer: o })}>Report a problem</Button>);
    if (!['REJECTED', 'CANCELLED', 'EXPIRED'].includes(o.status)) b.push(<Button key="chat" size="sm" variant="ghost" icon={MessageSquare} onClick={() => setChat(o)}>Messages</Button>);
    if (o.status === 'ACTION_REQUIRED' && o.actionReason === 'FAILED_PICKUPS') {
      b.push(<Button key="decide" size="sm" variant="danger" icon={AlertTriangle} onClick={() => setDeciding(o)}>Decide now</Button>);
      return b;
    }
    if (o.status === 'ACTION_REQUIRED') {
      if (!o.extensionUsed) b.push(<Button key="ext" size="sm" icon={CalendarPlus} loading={busy === `ext${o._id}`} onClick={() => act(`ext${o._id}`, () => offersApi.decide(o._id, 'EXTEND'), 'Window extended by 2 days')}>Extend 2 days</Button>);
      b.push(<Button key="else" size="sm" variant="outline" loading={busy === `else${o._id}`} onClick={async () => { if (await act(`else${o._id}`, () => offersApi.decide(o._id, 'GIVE_ELSEWHERE'), 'Offer closed. Pick another NGO.')) navigate('/donor/ngos'); }}>Give to another NGO</Button>);
      b.push(<Button key="cancel" size="sm" variant="outline" icon={XCircle} onClick={() => setCancelling(o)}>Cancel</Button>);
      return b;
    }
    if (o.status === 'COLLECTOR_ASSIGNED' && o.codeLocked) b.push(<Button key="code" size="sm" icon={KeyRound} loading={busy === `code${o._id}`} onClick={() => act(`code${o._id}`, () => offersApi.newCode(o._id), 'New code ready')}>Get a new code</Button>);
    if (['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTOR_ASSIGNED'].includes(o.status) && !o.extensionUsed) {
      b.push(<Button key="ext" size="sm" variant="outline" icon={CalendarPlus} loading={busy === `ext${o._id}`} onClick={() => act(`ext${o._id}`, () => offersApi.extend(o._id), 'Window extended by 2 days')}>Need 2 more days</Button>);
    }
    if (OFFER_CANCELLABLE_STATUS.includes(o.status)) b.push(<Button key="cancel" size="sm" variant="outline" icon={XCircle} onClick={() => setCancelling(o)}>Cancel offer</Button>);
    return b.length ? b : null;
  };
  const status = TABS.find((t) => t.key === tab).status;
  const { data, error, loading, reload } = useAsync(() => offersApi.list({ page, limit: 10, ...(status ? { status } : {}) }), [tab, page]);

  const items = data?.data || [];
  return (
    <div className="space-y-6">
      <PageHeader title="My offers" subtitle="Items you offered directly to NGOs." action={<Link to="/donor/ngos"><Button icon={Search}>Find NGOs</Button></Link>} />
      <OfferTabs tabs={TABS} value={tab} onChange={(k) => { setTab(k); setPage(1); }} />
      {error ? (
        <Card><ErrorState error={error} onRetry={reload} /></Card>
      ) : loading && !data ? (
        <PageSpinner />
      ) : items.length === 0 ? (
        <Card><EmptyState icon={HandHeart} title="No offers here" message="Find a verified NGO near you and offer what it needs." action={<Link to="/donor/ngos"><Button>Find NGOs</Button></Link>} /></Card>
      ) : (
        <>
          <ul className="space-y-3">
            {items.map((o) => (
              <OfferCard
                key={o._id}
                offer={o}
                viewer="DONOR"
                actions={actionsFor(o)}
              />
            ))}
          </ul>
          <Pager meta={data?.meta} onPage={setPage} />
        </>
      )}
      {deciding && <EscalationModal offer={deciding} onClose={() => setDeciding(null)} onDone={reload} />}
      {trust?.kind === 'review' && <ReviewModal offer={trust.offer} onClose={() => setTrust(null)} onDone={reload} />}
      {trust?.kind === 'dispute' && <DisputeModal offer={trust.offer} onClose={() => setTrust(null)} onDone={reload} />}
      {chat && <OfferMessages offer={chat} title={`Messages with ${chat.shelterId?.name || 'the NGO'}`} onClose={() => setChat(null)} />}
      {cancelling && (
        <ReasonModal
          title="Cancel this offer?"
          label="Why are you cancelling? The NGO will see this."
          confirmLabel="Cancel offer"
          presets={['Items no longer available', 'Gave them elsewhere', 'Cannot meet the pickup time']}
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
