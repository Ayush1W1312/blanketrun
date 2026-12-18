// Owner: M4. Bundles waiting for a volunteer (oldest first). Claiming is atomic on the server.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardCheck, Power } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import BundleCard from '../../components/BundleCard';
import { Button, Card, EmptyState, PageSpinner, useToast } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';
import { useAuth } from '../../context/AuthContext';
import useAsync from '../../lib/useAsync';

export default function OpenTasks() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [claiming, setClaiming] = useState(null);
  const open = useAsync(() => bundlesApi.list({ open: true, page, limit: 10 }), [page]);

  const claim = async (b) => {
    setClaiming(b._id);
    try {
      await bundlesApi.claim(b._id);
      toast.success(`Bundle ${b.code} is yours. Collect it from the centre and scan its QR.`);
      navigate('/volunteer/my-tasks');
    } catch (err) {
      toast.error(err);
      open.reload();
    } finally {
      setClaiming(null);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Open tasks" subtitle="Deliveries waiting for a volunteer. Claim one and it is reserved for you." />
      {!user.isAvailable && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Power className="h-4 w-4 text-slate-400" aria-hidden /> You are offline. Go available to claim tasks.
            </p>
            <Link to="/volunteer">
              <Button size="sm">Go to availability</Button>
            </Link>
          </div>
        </Card>
      )}
      {open.loading && !open.data && <PageSpinner label="Loading tasks" />}
      {open.error && (
        <Card>
          <ErrorState error={open.error} onRetry={open.reload} />
        </Card>
      )}
      {open.data && open.data.data.length === 0 && (
        <Card>
          <EmptyState icon={ClipboardCheck} title="No open tasks" message="New tasks appear here when an admin approves an allocation. You will get a notification." />
        </Card>
      )}
      <div className="space-y-4">
        {open.data?.data.map((b) => (
          <BundleCard key={b._id} bundle={b}>
            <Button onClick={() => claim(b)} loading={claiming === b._id} disabled={!user.isAvailable || Boolean(claiming)}>
              Claim this delivery
            </Button>
          </BundleCard>
        ))}
      </div>
      <Pager meta={open.data?.meta} onPage={setPage} />
    </div>
  );
}
