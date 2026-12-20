// Volunteer: pickups an NGO assigned to you from a donor's home (direct offers).
import { useState } from 'react';
import { Check, KeyRound, MessageSquare, PackageOpen, TruckIcon, X } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import OfferCard from '../../components/offers/OfferCard';
import OfferTabs from '../../components/offers/OfferTabs';
import OfferMessages from '../../components/offers/OfferMessages';
import { CodeModal } from '../../components/offers/HandoverModals';
import ReasonModal from '../../components/offers/ReasonModal';
import DeclinePickupModal from '../../components/offers/DeclinePickupModal';
import { Button, Card, EmptyState, PageSpinner, useToast } from '../../components/ui';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';

const TABS = [
  { key: 'todo', label: 'To collect', status: 'COLLECTOR_ASSIGNED' },
  { key: 'done', label: 'Collected', status: 'COLLECTED,COMPLETED' },
];

export default function OfferPickups() {
  const [tab, setTab] = useState('todo');
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const [accepting, setAccepting] = useState(null);
  const status = TABS.find((t) => t.key === tab).status;
  const { data, error, loading, reload } = useAsync(() => offersApi.list({ limit: 50, status }), [tab]);
  const items = data?.data || [];

  const accept = async (o) => {
    setAccepting(o._id);
    try {
      await offersApi.acceptCollection(o._id);
      toast.success('Pickup accepted. The donor’s address is now visible and you can share your live location.');
      reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setAccepting(null);
    }
  };

  const actionsFor = (o) => {
    if (o.status !== 'COLLECTOR_ASSIGNED') return null;
    // The NGO asked; the volunteer has not answered yet.
    if (o.awaitingCollectorReply) {
      return (
        <>
          <Button size="sm" variant="ghost" icon={X} onClick={() => setDialog({ kind: 'decline', offer: o })}>Decline</Button>
          <Button size="sm" icon={Check} loading={accepting === o._id} onClick={() => accept(o)}>Accept pickup</Button>
        </>
      );
    }
    return (
      <>
        <Button size="sm" variant="ghost" icon={MessageSquare} onClick={() => setDialog({ kind: 'chat', offer: o })}>Messages</Button>
        <Button size="sm" variant="ghost" icon={TruckIcon} onClick={() => setDialog({ kind: 'fail', offer: o })}>Pickup failed</Button>
        <Button size="sm" icon={KeyRound} onClick={() => setDialog({ kind: 'code', offer: o })}>Enter donor's code</Button>
      </>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title="NGO pickups" subtitle="Items an NGO asked you to collect straight from a donor. Accept to see the donor's exact address, or decline with a reason for the NGO. The address is visible only until you collect." />
      <OfferTabs tabs={TABS} value={tab} onChange={setTab} />
      {error ? <Card><ErrorState error={error} onRetry={reload} /></Card> : loading && !data ? <PageSpinner /> : items.length === 0 ? (
        <Card><EmptyState icon={PackageOpen} title={tab === 'todo' ? 'No pickups assigned to you' : 'Nothing collected yet'} message={tab === 'todo' ? 'When an NGO picks you as the collector for a donor’s offer, it shows up here.' : undefined} /></Card>
      ) : (
        <ul className="space-y-3">{items.map((o) => <OfferCard key={o._id} offer={o} viewer="VOLUNTEER" actions={actionsFor(o)} />)}</ul>
      )}
      {dialog?.kind === 'chat' && <OfferMessages offer={dialog.offer} title="Messages with the donor and NGO" onClose={() => setDialog(null)} />}
      {dialog?.kind === 'fail' && (
        <ReasonModal
          title="Could not collect these items?"
          label="What happened? The donor and the NGO see this. The NGO will reschedule; this pickup leaves your list."
          confirmLabel="Report failed pickup"
          presets={['Donor not at home', 'Donor unreachable on phone', 'Address could not be found']}
          onClose={() => setDialog(null)}
          onSubmit={async (reason) => {
            await offersApi.pickupFailed(dialog.offer._id, reason);
            toast.success('Failed attempt recorded. The NGO will reschedule.');
            reload();
          }}
        />
      )}
      {dialog?.kind === 'decline' && (
        <DeclinePickupModal
          offer={dialog.offer}
          onClose={() => setDialog(null)}
          onSubmit={async (reason, note) => {
            await offersApi.declineCollection(dialog.offer._id, reason, note);
            toast.success('Pickup declined. The NGO got your reason and note.');
            reload();
          }}
        />
      )}
      {dialog?.kind === 'code' && <CodeModal offer={dialog.offer} onClose={() => setDialog(null)} onDone={reload} />}
    </div>
  );
}
