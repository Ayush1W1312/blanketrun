// Owner: M4. The volunteer's active deliveries: scan QR at pickup, then enter the shelter's code.
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, QrCode } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import BundleCard from '../../components/BundleCard';
import { Button, Card, EmptyState, PageSpinner } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';
import useAsync from '../../lib/useAsync';

const STEP_TEXT = {
  ASSIGNED: 'Step 1 of 2: collect the bundle from the collection centre and scan the QR code on it.',
  PICKED_UP: 'Step 2 of 2: hand it over at the shelter and enter the 6-digit code the shelter shows you.',
};

export default function MyTasks() {
  const tasks = useAsync(() => bundlesApi.list({ status: 'ASSIGNED,PICKED_UP', limit: 50 }), []);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="My deliveries" subtitle="Bundles you have claimed." />
      {tasks.loading && !tasks.data && <PageSpinner label="Loading your deliveries" />}
      {tasks.error && (
        <Card>
          <ErrorState error={tasks.error} onRetry={tasks.reload} />
        </Card>
      )}
      {tasks.data && tasks.data.data.length === 0 && (
        <Card>
          <EmptyState
            icon={ClipboardCheck}
            title="No active deliveries"
            message="Claim an open task to start."
            action={
              <Link to="/volunteer/tasks">
                <Button size="sm">See open tasks</Button>
              </Link>
            }
          />
        </Card>
      )}
      <div className="space-y-4">
        {tasks.data?.data.map((b) => (
          <BundleCard key={b._id} bundle={b}>
            <p className="w-full text-sm text-slate-600">{STEP_TEXT[b.status]}</p>
            {b.status === 'ASSIGNED' && (
              <Link to={`/volunteer/scan?bundle=${b._id}`}>
                <Button icon={QrCode}>Scan pickup QR</Button>
              </Link>
            )}
            {b.status === 'PICKED_UP' && (
              <Link to={`/volunteer/confirm?bundle=${b._id}`}>
                <Button icon={CheckCircle2}>Confirm delivery</Button>
              </Link>
            )}
          </BundleCard>
        ))}
      </div>
    </div>
  );
}
