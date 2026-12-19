// Shelter/NGO: report what you handed out. Shown publicly as NGO-reported; takes items off your stock on hand.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HandHelping, Plus } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { Button, Card, EmptyState, Input, PageSpinner, Select, Table, useToast } from '../../components/ui';
import { sheltersApi } from '../../api/shelters';
import useAsync from '../../lib/useAsync';
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_OPTIONS, fieldErrors, fmtDate } from '../../lib/constants';
import useMyShelter from './useMyShelter';

const today = () => new Date().toISOString().slice(0, 10);

export default function ShelterDistributions() {
  const toast = useToast();
  const { data: shelter, loading: sl, reload: reloadShelter } = useMyShelter();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(() => (shelter ? sheltersApi.distributions(shelter._id, { page, limit: 20 }) : Promise.resolve(null)), [shelter?._id, page]);
  const [form, setForm] = useState({ category: 'BLANKET', quantity: '', distributedOn: today(), beneficiaries: '', area: '', note: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  if (sl && shelter === undefined) return <PageSpinner />;
  if (!shelter) return <Card><EmptyState icon={HandHelping} title="Set up your shelter first" action={<Link to="/shelter/profile"><Button>Set up shelter</Button></Link>} /></Card>;

  const onHand = shelter.currentStock?.[form.category] ?? 0;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    const q = Number(form.quantity);
    const errs = {};
    if (!Number.isInteger(q) || q < 1) errs.quantity = 'Enter how many items were handed out';
    else if (q > onHand) errs.quantity = `Your stock on hand shows ${onHand}`;
    if (form.beneficiaries && !(Number(form.beneficiaries) >= 1)) errs.beneficiaries = 'Enter a number, or leave empty';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body = { category: form.category, quantity: q, distributedOn: new Date(`${form.distributedOn}T12:00:00`).toISOString() };
    if (form.beneficiaries) body.beneficiaries = Number(form.beneficiaries);
    if (form.area.trim()) body.area = form.area.trim();
    if (form.note.trim()) body.note = form.note.trim();
    setSaving(true);
    try {
      await sheltersApi.addDistribution(shelter._id, body);
      toast.success('Distribution recorded');
      setForm((f) => ({ ...f, quantity: '', beneficiaries: '', area: '', note: '' }));
      reload();
      reloadShelter();
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'on', header: 'Date', render: (d) => fmtDate(d.distributedOn) },
    { key: 'cat', header: 'Item', render: (d) => CATEGORY_LABEL[d.category] },
    { key: 'qty', header: 'Quantity', render: (d) => d.quantity },
    { key: 'ben', header: 'People', render: (d) => d.beneficiaries ?? '-' },
    { key: 'area', header: 'Where', render: (d) => <span className="whitespace-normal text-xs">{d.area || '-'}</span> },
    { key: 'note', header: 'Note', render: (d) => <span className="whitespace-normal text-xs text-slate-500">{d.note || ''}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Distributions" subtitle="Tell donors what you handed out. These are shown on your profile labelled “NGO-reported”." />
      <Card title="Record a distribution" subtitle={`Stock on hand: ${CATEGORIES.map((c) => `${CATEGORY_LABEL[c]} ${shelter.currentStock?.[c] ?? 0}`).join(' · ')}`}>
        <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-3">
          <Select label="Item" options={CATEGORY_OPTIONS} value={form.category} onChange={set('category')} />
          <Input label="Quantity handed out" type="number" min={1} max={onHand} value={form.quantity} onChange={set('quantity')} error={errors.quantity} hint={`${onHand} on hand`} required />
          <Input label="Date" type="date" max={today()} value={form.distributedOn} onChange={set('distributedOn')} error={errors.distributedOn} />
          <Input label="People reached (optional)" type="number" min={1} value={form.beneficiaries} onChange={set('beneficiaries')} error={errors.beneficiaries} />
          <Input label="Where (optional)" value={form.area} onChange={set('area')} maxLength={120} placeholder="e.g. Yamuna Bazaar night camp" />
          <Input label="Note (optional)" value={form.note} onChange={set('note')} maxLength={500} />
          <div className="flex justify-end sm:col-span-3"><Button type="submit" icon={Plus} loading={saving}>Record</Button></div>
        </form>
      </Card>
      <Card title="Reported distributions" bodyClassName="p-0">
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <>
            <Table columns={columns} rows={data?.data || []} loading={loading} empty={<EmptyState icon={HandHelping} title="Nothing reported yet" />} />
            <Pager meta={data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
