// Owner: M4. Availability toggle is live (PATCH /api/users/me/availability).
// Phase 4 adds task counts and the current delivery here.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Power } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import { Button, Card, cn, useToast } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { usersApi } from '../../api/users';

export default function VolunteerDashboard() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const available = Boolean(user.isAvailable);

  const toggle = async () => {
    setSaving(true);
    try {
      const updated = await usersApi.setAvailability(!available);
      setUser(updated);
      toast.success(updated.isAvailable ? 'You are available for deliveries' : 'You are now offline');
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={`Hi, ${user.name.replace(/^\[Seed\]\s*/, '')}`} subtitle="Thank you for helping deliver warmth." />
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className={cn('flex h-12 w-12 items-center justify-center rounded-full', available ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400')}>
              <Power className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-navy-900">{available ? 'Available for deliveries' : 'Offline'}</p>
              <p className="text-sm text-slate-500">
                {available ? 'You can claim open delivery tasks.' : 'Go available to claim delivery tasks.'}
              </p>
            </div>
          </div>
          <Button variant={available ? 'outline' : 'primary'} onClick={toggle} loading={saving} size="lg" aria-pressed={available}>
            {available ? 'Go offline' : 'Go available'}
          </Button>
        </div>
      </Card>
      <Card title="Delivery tasks">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-slate-600">Browse bundles waiting for a volunteer.</p>
          <Link to="/volunteer/tasks" className="inline-flex items-center gap-2 text-sm font-medium text-ember-600 hover:text-ember-700">
            <ClipboardCheck className="h-4 w-4" aria-hidden /> Open tasks
          </Link>
        </div>
      </Card>
    </div>
  );
}
