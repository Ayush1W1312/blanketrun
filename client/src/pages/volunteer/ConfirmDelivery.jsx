// Owner: M4. Hand over at the shelter: the shelter shows a 6-digit code, the volunteer enters it.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, PackageCheck } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import BundleCard from '../../components/BundleCard';
import { Button, Card, EmptyState, PageSpinner, useToast } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';
import useAsync from '../../lib/useAsync';

export default function ConfirmDelivery() {
  const toast = useToast();
  const [params] = useSearchParams();
  const tasks = useAsync(() => bundlesApi.list({ status: 'PICKED_UP', limit: 50 }), []);
  const [selected, setSelected] = useState(params.get('bundle') || '');
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(null);

  const list = tasks.data?.data || [];
  useEffect(() => {
    if (list.length && !list.some((b) => b._id === selected)) setSelected(list[0]._id);
  }, [list, selected]);
  const bundle = list.find((b) => b._id === selected);

  const submit = async (e) => {
    e.preventDefault();
    setMessage('');
    setSubmitting(true);
    try {
      const res = await bundlesApi.confirmDelivery(selected, otp);
      setDone(res);
      toast.success('Delivery confirmed. Thank you!');
    } catch (err) {
      setMessage(err.message);
      if (err.code === 'OTP_LOCKED' || err.code === 'INVALID_BUNDLE_STATE') tasks.reload();
    } finally {
      setSubmitting(false);
      setOtp('');
    }
  };

  if (done) {
    return (
      <div className="max-w-2xl space-y-6">
        <PageHeader title="Delivered" subtitle="The shelter's stock, the donors' timelines and the dashboard are updated." />
        <BundleCard bundle={done}>
          <p className="flex w-full items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden /> Delivery confirmed with the shelter's code.
          </p>
          <Link to="/volunteer/tasks">
            <Button>Find another task</Button>
          </Link>
        </BundleCard>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Confirm delivery" subtitle="Ask the shelter to open the bundle in BlanketRun and read you the 6-digit code." />
      {tasks.loading && !tasks.data && <PageSpinner label="Loading" />}
      {tasks.error && (
        <Card>
          <ErrorState error={tasks.error} onRetry={tasks.reload} />
        </Card>
      )}
      {tasks.data && list.length === 0 && (
        <Card>
          <EmptyState icon={PackageCheck} title="Nothing to deliver" message="Scan a pickup QR first; then the bundle appears here." action={<Link to="/volunteer/my-tasks"><Button size="sm">My deliveries</Button></Link>} />
        </Card>
      )}
      {list.length > 0 && (
        <>
          {list.length > 1 && (
            <label className="block text-sm font-medium text-slate-700">
              Bundle
              <select value={selected} onChange={(e) => setSelected(e.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                {list.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.code} · {b.shelterId?.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {bundle && <BundleCard bundle={bundle} />}
          <Card title="Delivery code">
            <form onSubmit={submit} className="space-y-3">
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                aria-label="6-digit delivery code"
                placeholder="••••••"
                className="h-14 w-full rounded-lg border border-slate-300 text-center font-mono text-3xl tracking-[0.5em] focus:border-ember-500 focus:outline-none focus:ring-2 focus:ring-ember-100"
              />
              {message && <p className="text-sm text-red-600" role="alert">{message}</p>}
              <Button type="submit" size="lg" icon={KeyRound} loading={submitting} disabled={otp.length !== 6 || !selected} className="w-full">
                Confirm delivery
              </Button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
