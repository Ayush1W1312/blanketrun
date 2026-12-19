// Owner: M4. Bundles on their way to this shelter. When a volunteer arrives,
// the shelter opens the bundle and reads out its one-time delivery code.
import { useState } from 'react';
import { KeyRound, PackageOpen, RefreshCw } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import BundleCard from '../../components/BundleCard';
import { Button, Card, EmptyState, Modal, PageSpinner } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';
import useAsync from '../../lib/useAsync';
import { fmtDateTime } from '../../lib/constants';

function OtpModal({ bundle, onClose }) {
  const otp = useAsync(() => bundlesApi.deliveryOtp(bundle._id), [bundle._id]);
  return (
    <Modal open onClose={onClose} title={`Delivery code for ${bundle.code}`} size="sm">
      {otp.error && <ErrorState error={otp.error} onRetry={otp.reload} />}
      {!otp.data && !otp.error && <div role="status" className="space-y-2"><span className="sr-only">Loading…</span><div className="skeleton h-4 w-1/2" /><div className="skeleton h-4 w-3/4" /><div className="skeleton h-4 w-2/3" /></div>}
      {otp.data && (
        <div className="space-y-4 text-center">
          <p className="text-sm text-slate-600">Check the items first. Then read this code to the volunteer.</p>
          <p className="font-mono text-5xl font-bold tracking-[0.3em] text-navy-900" aria-label={`Code ${otp.data.otp.split('').join(' ')}`}>
            {otp.data.otp}
          </p>
          <p className="text-xs text-slate-500">
            Valid until {fmtDateTime(otp.data.expiresAt)} · {otp.data.attemptsLeft} attempt{otp.data.attemptsLeft === 1 ? '' : 's'} left
          </p>
          <p className="text-xs text-slate-500">Never share this code before the bundle is in your hands.</p>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={otp.reload}>
            Refresh
          </Button>
        </div>
      )}
    </Modal>
  );
}

export default function IncomingBundles() {
  const incoming = useAsync(() => bundlesApi.list({ status: 'RESERVED,ASSIGNED,PICKED_UP', limit: 50 }), []);
  const [otpFor, setOtpFor] = useState(null);
  const list = incoming.data?.data || [];

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Incoming bundles"
        subtitle="Supplies reserved for your shelter and on their way."
        action={<Button variant="outline" icon={RefreshCw} onClick={incoming.reload}>Refresh</Button>}
      />
      {incoming.loading && !incoming.data && <PageSpinner label="Loading bundles" />}
      {incoming.error && (
        <Card>
          <ErrorState error={incoming.error} onRetry={incoming.reload} />
        </Card>
      )}
      {incoming.data && list.length === 0 && (
        <Card>
          <EmptyState icon={PackageOpen} title="Nothing on the way yet" message="When an admin allocates supplies to your shelter, the bundles appear here." />
        </Card>
      )}
      <div className="space-y-4">
        {list.map((b) => (
          <BundleCard key={b._id} bundle={b} showVolunteer>
            {b.status === 'PICKED_UP' ? (
              <Button icon={KeyRound} onClick={() => setOtpFor(b)}>
                Volunteer is here: show delivery code
              </Button>
            ) : (
              <p className="text-sm text-slate-500">
                {b.status === 'RESERVED' ? 'Waiting for a volunteer to claim it.' : 'The volunteer will collect it and bring it to you.'}
              </p>
            )}
          </BundleCard>
        ))}
      </div>
      {otpFor && (
        <OtpModal
          bundle={otpFor}
          onClose={() => {
            setOtpFor(null);
            incoming.reload();
          }}
        />
      )}
    </div>
  );
}
