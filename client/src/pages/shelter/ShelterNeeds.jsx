// Owner: M2. Needs by form or by typing a message (rule-based parser + review step).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, MessageSquareText, Pencil, Plus, Sparkles, X } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import { Badge, Button, Card, EmptyState, Input, Modal, PageSpinner, Select, Table, useToast } from '../../components/ui';
import { needsApi } from '../../api/needs';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, CATEGORY_OPTIONS, CONDITION_OPTIONS, UNIT_OPTIONS, URGENCY_OPTIONS, fmtDate } from '../../lib/constants';
import useMyShelter from './useMyShelter';

/** Creates the need, or updates the open one for that category (one active need per category). */
async function saveNeed(activeByCat, { category, quantityNeeded, urgency, note, source, rawMessage, offerSettings }) {
  const existing = activeByCat[category];
  const extra = { ...(offerSettings || {}) };
  if (note) extra.note = note;
  if (source) extra.source = source;
  if (rawMessage) extra.rawMessage = rawMessage;
  if (existing) return needsApi.update(existing._id, { quantityNeeded, urgency, ...extra });
  return needsApi.create({ category, quantityNeeded, urgency, ...extra });
}

function MessageBox({ activeByCat, onSaved }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [draft, setDraft] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  const parse = async () => {
    setParsing(true);
    try {
      const res = await needsApi.parse(text);
      setDraft({ ...res, items: res.items.map((i) => ({ ...i, quantityNeeded: i.quantityNeeded ?? '' })) });
    } catch (err) {
      toast.error(err);
    } finally {
      setParsing(false);
    }
  };

  const update = (idx, field, value) => setDraft((d) => ({ ...d, items: d.items.map((it, i) => (i === idx ? { ...it, [field]: value } : it)) }));

  const confirm = async () => {
    const bad = draft.items.find((i) => !Number.isInteger(Number(i.quantityNeeded)) || Number(i.quantityNeeded) < 1);
    if (bad) {
      toast.error(`Enter a quantity for ${CATEGORY_LABEL[bad.category]}`);
      return;
    }
    setSaving(true);
    try {
      for (const it of draft.items) {
        await saveNeed(activeByCat, { category: it.category, quantityNeeded: Number(it.quantityNeeded), urgency: it.urgency, source: 'MESSAGE', rawMessage: text.trim() });
      }
      toast.success('Needs saved');
      setDraft(null);
      setText('');
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Type your need like a message" subtitle='English or Hinglish, e.g. "humein 40 kambal chahiye urgent, 15 sweater bhi"'>
      <div className="space-y-3">
        <textarea
          className="block min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200"
          placeholder="40 kambal chahiye urgent, 20 jacket aur 30 topi bhi"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          aria-label="Need message"
        />
        <div className="flex justify-end">
          <Button icon={Sparkles} onClick={parse} loading={parsing} disabled={text.trim().length < 2}>Read my message</Button>
        </div>
        {draft && (
          <div className="rounded-lg border border-ice-200 bg-ice-50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-navy-900">Check before saving</p>
              <span className="text-xs text-slate-500">Confidence {Math.round(draft.confidence * 100)}%</span>
            </div>
            {draft.items.length === 0 ? (
              <p className="text-sm text-slate-600">We could not find any items. Try something like “40 blankets, 10 jackets”, or use the form below.</p>
            ) : (
              <div className="space-y-2">
                {draft.items.map((it, i) => (
                  <div key={it.category} className="grid grid-cols-[1fr_90px_130px_auto] items-end gap-2">
                    <div className="pb-2 text-sm font-medium text-navy-900">
                      {CATEGORY_LABEL[it.category]}
                      {activeByCat[it.category] && <span className="block text-xs font-normal text-slate-500">updates your open need</span>}
                    </div>
                    <Input aria-label="Quantity" type="number" min={1} value={it.quantityNeeded} onChange={(e) => update(i, 'quantityNeeded', e.target.value)} error={it.quantityNeeded === '' ? 'Add quantity' : undefined} />
                    <Select aria-label="Urgency" options={URGENCY_OPTIONS} value={it.urgency} onChange={(e) => update(i, 'urgency', e.target.value)} />
                    <button type="button" className="mb-2 rounded p-1 text-slate-400 hover:text-red-500" aria-label="Remove" onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, j) => j !== i) }))}><X className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            )}
            {draft.unparsed.length > 0 && <p className="mt-3 text-xs text-slate-500">Not used: {draft.unparsed.join(', ')}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDraft(null)}>Discard</Button>
              <Button onClick={confirm} loading={saving} disabled={draft.items.length === 0}>Save {draft.items.length} need{draft.items.length === 1 ? '' : 's'}</Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function NeedForm({ open, onClose, need, activeByCat, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    category: need?.category || 'BLANKET',
    quantityNeeded: need ? String(need.quantityNeeded) : '',
    urgency: need?.urgency || 'MEDIUM',
    note: need?.note || '',
    acceptingOffers: need ? need.acceptingOffers !== false : true,
    acceptedConditions: need?.acceptedConditions?.length ? need.acceptedConditions : ['NEW', 'GOOD', 'USABLE'],
    unit: need?.unit || 'pieces',
    minOfferQty: String(need?.minOfferQty || 1),
    maxPickupKm: need?.maxPickupKm ? String(need.maxPickupKm) : '',
    deadline: need?.deadline ? new Date(need.deadline).toISOString().slice(0, 10) : '',
    dropOffAllowed: Boolean(need?.dropOffAllowed),
  }));
  const toggleCondition = (c) => setForm((f) => ({ ...f, acceptedConditions: f.acceptedConditions.includes(c) ? f.acceptedConditions.filter((x) => x !== c) : [...f.acceptedConditions, c] }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    const q = Number(form.quantityNeeded);
    if (!Number.isInteger(q) || q < 1) {
      toast.error('Quantity must be at least 1');
      return;
    }
    const minQ = Number(form.minOfferQty);
    const maxKm = form.maxPickupKm === '' ? null : Number(form.maxPickupKm);
    if (!form.acceptedConditions.length) return toast.error('Pick at least one accepted condition');
    if (!Number.isInteger(minQ) || minQ < 1) return toast.error('Minimum per offer must be at least 1');
    if (maxKm !== null && (!(maxKm >= 1) || maxKm > 500)) return toast.error('Pickup distance must be between 1 and 500 km');
    if (form.deadline && new Date(`${form.deadline}T23:59:59`) < new Date()) return toast.error('Deadline must be today or later');
    const offerSettings = {
      acceptingOffers: form.acceptingOffers,
      acceptedConditions: form.acceptedConditions,
      unit: form.unit,
      minOfferQty: minQ,
      maxPickupKm: maxKm,
      dropOffAllowed: form.dropOffAllowed,
      deadline: form.deadline ? new Date(`${form.deadline}T23:59:59`).toISOString() : null,
    };
    setSaving(true);
    try {
      await saveNeed(activeByCat, { category: form.category, quantityNeeded: q, urgency: form.urgency, note: form.note.trim() || undefined, source: 'FORM', offerSettings });
      toast.success(need || activeByCat[form.category] ? 'Need updated' : 'Need posted');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={need ? `Update ${CATEGORY_LABEL[need.category].toLowerCase()} need` : 'Post a need'} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={saving}>Save</Button></>}>
      <div className="space-y-4">
        <Select label="Item" options={CATEGORY_OPTIONS} value={form.category} onChange={set('category')} disabled={Boolean(need)} />
        {!need && activeByCat[form.category] && <p className="text-xs text-amber-700">You already have an open {CATEGORY_LABEL[form.category].toLowerCase()} need; saving will update it.</p>}
        <Input label="Total quantity needed" type="number" min={1} value={form.quantityNeeded} onChange={set('quantityNeeded')} hint={need ? `${need.fulfilledQty} already received` : undefined} required />
        <Select label="Urgency" options={URGENCY_OPTIONS} value={form.urgency} onChange={set('urgency')} />
        <Input label="Note (optional)" value={form.note} onChange={set('note')} placeholder="e.g. many children, temperatures dropping" hint="Donors see this on your profile." />
        <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold text-navy-900">Direct offers from donors</legend>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.acceptingOffers} onChange={(e) => setForm((f) => ({ ...f, acceptingOffers: e.target.checked }))} />
            Open for direct offers
          </label>
          {form.acceptingOffers && (
            <>
              <div>
                <p className="text-sm font-medium text-slate-700">Accepted condition</p>
                <div className="mt-1 flex gap-4">
                  {CONDITION_OPTIONS.map((c) => (
                    <label key={c.value} className="flex items-center gap-1.5 text-sm text-slate-700">
                      <input type="checkbox" checked={form.acceptedConditions.includes(c.value)} onChange={() => toggleCondition(c.value)} />{c.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Select label="Unit" options={UNIT_OPTIONS} value={form.unit} onChange={set('unit')} />
                <Input label="Needed by (optional)" type="date" value={form.deadline} onChange={set('deadline')} />
                <Input label="Minimum per offer" type="number" min={1} value={form.minOfferQty} onChange={set('minOfferQty')} hint="Smaller offers are flagged, not blocked." />
                <Input label="Max pickup distance, km (optional)" type="number" min={1} max={500} value={form.maxPickupKm} onChange={set('maxPickupKm')} hint="Farther offers are flagged." />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.dropOffAllowed} onChange={(e) => setForm((f) => ({ ...f, dropOffAllowed: e.target.checked }))} />
                Donors may drop items off at our address
              </label>
            </>
          )}
        </fieldset>
      </div>
    </Modal>
  );
}

export default function ShelterNeeds() {
  const toast = useToast();
  const { data: shelter, loading: shelterLoading } = useMyShelter();
  const { data, error, loading, reload } = useAsync(() => needsApi.list({ limit: 100 }), []);
  const [editing, setEditing] = useState(null); // null | 'new' | need

  if (shelterLoading && shelter === undefined) return <PageSpinner />;
  if (!shelter) {
    return <Card><EmptyState icon={ClipboardList} title="Set up your shelter first" action={<Link to="/shelter/profile"><Button>Set up shelter</Button></Link>} /></Card>;
  }

  const all = data?.data || [];
  const active = all.filter((n) => ['OPEN', 'PARTIALLY_FULFILLED'].includes(n.status));
  const activeByCat = Object.fromEntries(active.map((n) => [n.category, n]));

  const cancel = async (n) => {
    try {
      await needsApi.update(n._id, { status: 'CANCELLED' });
      toast.success('Need cancelled');
      reload();
    } catch (err) {
      toast.error(err);
    }
  };

  const columns = [
    { key: 'category', header: 'Item', render: (n) => CATEGORY_LABEL[n.category] },
    { key: 'qty', header: 'Needed', render: (n) => n.quantityNeeded },
    { key: 'got', header: 'Received', render: (n) => n.fulfilledQty },
    { key: 'reserved', header: 'Reserved (offers)', render: (n) => n.reservedQty || 0 },
    { key: 'offers', header: 'Direct offers', render: (n) => (n.acceptingOffers === false ? <span className="text-xs text-slate-500">closed</span> : <span className="text-xs text-emerald-700">open{n.deadline ? ` until ${fmtDate(n.deadline)}` : ''}</span>) },
    { key: 'urgency', header: 'Urgency', render: (n) => <Badge status={n.urgency} /> },
    { key: 'status', header: 'Status', render: (n) => <Badge status={n.status} /> },
    { key: 'src', header: 'Source', render: (n) => (n.source === 'MESSAGE' ? <span title={n.rawMessage} className="inline-flex items-center gap-1 text-xs text-slate-500"><MessageSquareText className="h-3.5 w-3.5" /> message</span> : <span className="text-xs text-slate-500">form</span>) },
    { key: 'updated', header: 'Updated', render: (n) => fmtDate(n.updatedAt) },
    {
      key: 'actions',
      header: '',
      render: (n) =>
        activeByCat[n.category]?._id === n._id ? (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(n)}>Edit</Button>
            <Button size="sm" variant="ghost" onClick={() => cancel(n)}>Cancel</Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Needs" subtitle="Keep these current: allocation uses them directly." action={<Button icon={Plus} onClick={() => setEditing('new')}>Post a need</Button>} />
      <MessageBox activeByCat={activeByCat} onSaved={reload} />
      <Card title="Your needs" bodyClassName="p-0">
        {error ? <ErrorState error={error} onRetry={reload} /> : (
          <Table columns={columns} rows={all} loading={loading} empty={<EmptyState icon={ClipboardList} title="No needs posted yet" />} />
        )}
      </Card>
      {editing && (
        <NeedForm open onClose={() => setEditing(null)} need={editing === 'new' ? null : editing} activeByCat={activeByCat} onSaved={reload} />
      )}
    </div>
  );
}
