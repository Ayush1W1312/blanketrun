// Owner: M2. Create or edit the shelter profile with a map pin.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, ShieldCheck, ShieldAlert } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import LocationPicker from '../../components/LocationPicker';
import ErrorState from '../../components/ErrorState';
import { Button, Card, Field, Input, PageSpinner, Select, useToast } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { sheltersApi } from '../../api/shelters';
import { CATEGORIES, CATEGORY_LABEL, URGENCY_OPTIONS, fieldErrors } from '../../lib/constants';
import useMyShelter from './useMyShelter';

const empty = { name: '', address: '', peopleServed: '', urgency: 'MEDIUM', location: null, currentStock: {} };

export default function ShelterProfile() {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data: shelter, loading, error, reload } = useMyShelter();
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!shelter) return;
    setForm({
      name: shelter.name,
      address: shelter.address,
      peopleServed: String(shelter.peopleServed),
      urgency: shelter.urgency,
      location: { lat: shelter.location.coordinates[1], lng: shelter.location.coordinates[0] },
      currentStock: Object.fromEntries(CATEGORIES.map((c) => [c, String(shelter.currentStock?.[c] ?? 0)])),
    });
  }, [shelter]);

  if (loading && shelter === undefined) return <PageSpinner label="Loading shelter" />;
  if (error) return <Card><ErrorState error={error} onRetry={reload} /></Card>;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.location) errs.location = 'Click the map to place your shelter';
    const people = Number(form.peopleServed);
    if (!Number.isInteger(people) || people < 1) errs.peopleServed = 'Enter the number of people you serve';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body = {
      name: form.name.trim(),
      address: form.address.trim(),
      peopleServed: people,
      urgency: form.urgency,
      location: form.location,
      currentStock: Object.fromEntries(CATEGORIES.map((c) => [c, Math.max(0, Number(form.currentStock[c]) || 0)])),
    };
    setSaving(true);
    try {
      if (shelter) {
        await sheltersApi.update(shelter._id, body);
        toast.success('Shelter profile saved');
        reload();
      } else {
        await sheltersApi.create(body);
        await refreshUser();
        toast.success('Shelter created. An admin will verify it shortly.');
        navigate('/shelter');
      }
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={shelter ? 'Shelter profile' : 'Set up your shelter'}
        subtitle={shelter ? 'Keep these details current so allocation stays fair.' : 'Tell us where you are and how many people you serve.'}
      />
      {shelter && (
        <div className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm ${shelter.verified ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
          {shelter.verified ? <ShieldCheck className="h-5 w-5" aria-hidden /> : <ShieldAlert className="h-5 w-5" aria-hidden />}
          {shelter.verified ? 'Verified. Your needs are included in allocation.' : 'Waiting for admin verification. Your needs will be included once verified.'}
        </div>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        <Card title="Details">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Input label="Shelter name" value={form.name} onChange={set('name')} error={errors.name} required /></div>
            <div className="sm:col-span-2"><Input label="Address" value={form.address} onChange={set('address')} error={errors.address} required /></div>
            <Input label="People served" type="number" min={1} inputMode="numeric" value={form.peopleServed} onChange={set('peopleServed')} error={errors.peopleServed} required />
            <Select label="Overall urgency" options={URGENCY_OPTIONS} value={form.urgency} onChange={set('urgency')} />
          </div>
        </Card>
        <Card title="Location" subtitle="Used for the map and for cold-wave forecasts.">
          <Field id="loc" error={errors.location}>
            <LocationPicker value={form.location} onChange={(location) => setForm((f) => ({ ...f, location }))} />
          </Field>
        </Card>
        <Card title="Current stock" subtitle="What you already have on hand.">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {CATEGORIES.map((c) => (
              <Input key={c} label={CATEGORY_LABEL[c]} type="number" min={0} inputMode="numeric" value={form.currentStock[c] ?? '0'} onChange={(e) => setForm((f) => ({ ...f, currentStock: { ...f.currentStock, [c]: e.target.value } }))} />
            ))}
          </div>
        </Card>
        <div className="flex justify-end">
          <Button type="submit" size="lg" icon={Save} loading={saving}>{shelter ? 'Save changes' : 'Create shelter'}</Button>
        </div>
      </form>
    </div>
  );
}
