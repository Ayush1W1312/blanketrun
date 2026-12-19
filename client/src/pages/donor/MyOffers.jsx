// Donor: direct offers made to NGOs, with status and cancel.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HandHeart, Search, XCircle } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import OfferCard from '../../components/offers/OfferCard';
import OfferTabs from '../../components/offers/OfferTabs';
import ReasonModal from '../../components/offers/ReasonModal';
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
                actions={OFFER_CANCELLABLE_STATUS.includes(o.status) ? <Button size="sm" variant="outline" icon={XCircle} onClick={() => setCancelling(o)}>Cancel offer</Button> : null}
              />
            ))}
          </ul>
          <Pager meta={data?.meta} onPage={setPage} />
        </>
      )}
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
