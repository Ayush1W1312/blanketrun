// Owner: M2. POST /api/donations with multiple item rows.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Send, Trash2 } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import { Button, Card, Input, Select, useToast } from '../../components/ui';
import { donationsApi } from '../../api/donations';
import { CATEGORY_OPTIONS, CONDITION_OPTIONS } from '../../lib/constants';

// Plain counter: crypto.randomUUID needs HTTPS and the app is also opened over LAN IPs.
let rowSeq = 0;
const newRow = () => ({ key: `row-${(rowSeq += 1)}`, category: 'BLANKET', quantity: '', condition: 'NEW' });

export default function NewDonation() {
  const toast = useToast();
  const navigate = useNavigate();
  const [rows, setRows] = useState([newRow()]);
  const [pickupAddress, setPickupAddress] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const setRow = (key, field, value) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  const total = rows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);

  const onSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    rows.forEach((r, i) => {
      const q = Number(r.quantity);
      if (!Number.isInteger(q) || q < 1) errs[`items.${i}.quantity`] = 'Enter a whole number of at least 1';
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSubmitting(true);
    try {
      const body = { items: rows.map((r) => ({ category: r.category, quantity: Number(r.quantity), condition: r.condition })) };
      if (pickupAddress.trim()) body.pickupAddress = pickupAddress.trim();
      const donation = await donationsApi.create(body);
      toast.success('Thank you! Your donation is waiting for verification.');
      navigate(`/donor/donations/${donation._id}`);
    } catch (err) {
      toast.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Donate winter essentials" subtitle="List what you are giving. The collection centre checks every item before it is distributed." />
      <form onSubmit={onSubmit} noValidate>
        <Card title="Items" subtitle={`${total} item${total === 1 ? '' : 's'} in total`}>
          <div className="space-y-4">
            {rows.map((r, i) => (
              <div key={r.key} className="grid grid-cols-2 gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
                <Select label="Item" options={CATEGORY_OPTIONS} value={r.category} onChange={(e) => setRow(r.key, 'category', e.target.value)} />
                <Input label="Quantity" type="number" inputMode="numeric" min={1} value={r.quantity} onChange={(e) => setRow(r.key, 'quantity', e.target.value)} error={errors[`items.${i}.quantity`]} required />
                <Select label="Condition" options={CONDITION_OPTIONS} value={r.condition} onChange={(e) => setRow(r.key, 'condition', e.target.value)} />
                <Button
                  variant="ghost"
                  size="md"
                  icon={Trash2}
                  aria-label="Remove item"
                  disabled={rows.length === 1}
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  className="justify-self-end"
                />
              </div>
            ))}
            <Button variant="outline" size="sm" icon={Plus} onClick={() => setRows((rs) => [...rs, newRow()])} disabled={rows.length >= 20}>Add another item</Button>
          </div>
        </Card>
        <Card className="mt-6" title="Drop-off or pickup">
          <Input label="Pickup address (optional)" placeholder="Leave empty if you will drop items at the collection centre" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
        </Card>
        <div className="mt-6 flex justify-end">
          <Button type="submit" size="lg" icon={Send} loading={submitting}>Submit donation</Button>
        </div>
      </form>
    </div>
  );
}
