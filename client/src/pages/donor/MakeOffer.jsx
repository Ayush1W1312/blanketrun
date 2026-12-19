// Donor: offer items to one NGO requirement (photos, pickup or drop-off, consent, preferred times).
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Camera, Lock, Plus, Send, X } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import LocationPicker from '../../components/LocationPicker';
import ErrorState from '../../components/ErrorState';
import { Button, Card, Field, Input, PageSpinner, Select, useToast } from '../../components/ui';
import { discoverApi, offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { resizeToDataUrl } from '../../lib/imageResize';
import { CATEGORY_LABEL, CONDITION_LABEL, fieldErrors, fmtDate } from '../../lib/constants';

const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function MakeOffer() {
  const { id, needId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const origin = params.get('lat') ? { lat: Number(params.get('lat')), lng: Number(params.get('lng')) } : null;
  const { data: ngo, error, loading, reload } = useAsync(() => discoverApi.ngo(id, origin), [id]);
  const req = ngo?.requirements.find((r) => r.id === needId);

  const [form, setForm] = useState({ quantity: '', condition: '', description: '', dropOff: false, pickupArea: '', pickupAddress: '', pickupLocation: origin, shareAddressConsent: false });
  const [photos, setPhotos] = useState([]);
  const [slots, setSlots] = useState([]);
  const [errors, setErrors] = useState({});
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (req && !form.condition) setForm((f) => ({ ...f, condition: req.acceptedConditions[0] }));
  }, [req, form.condition]);

  if (loading && !ngo) return <PageSpinner label="Loading" />;
  if (error) return <Card><ErrorState error={error} onRetry={reload} /></Card>;
  if (!req) return <Card><ErrorState error={{ message: 'This requirement is no longer active.' }} /></Card>;

  const back = `/donor/ngos/${id}${origin ? `?lat=${origin.lat}&lng=${origin.lng}` : ''}`;
  if (!req.openForOffers || ngo.donationAvailability !== 'ACCEPTING') {
    return (
      <Card>
        <ErrorState error={{ message: ngo.donationAvailability !== 'ACCEPTING' ? ngo.availabilityNote || 'This NGO is not accepting offers right now.' : 'This requirement is not open for offers right now.' }} />
        <div className="mt-4 text-center"><Link to={back}><Button variant="outline">Back to NGO</Button></Link></div>
      </Card>
    );
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, 3 - photos.length);
    e.target.value = '';
    if (!files.length) return;
    setBusyPhoto(true);
    try {
      const urls = [];
      for (const f of files) urls.push(await resizeToDataUrl(f));
      setPhotos((p) => [...p, ...urls].slice(0, 3));
      setErrors((x) => ({ ...x, photos: undefined }));
    } catch (err) {
      setErrors((x) => ({ ...x, photos: err.message }));
    } finally {
      setBusyPhoto(false);
    }
  };

  const addSlot = () => {
    const from = new Date(Date.now() + 24 * 3600 * 1000);
    from.setMinutes(0, 0, 0);
    setSlots((s) => [...s, { from: toLocalInput(from), to: toLocalInput(new Date(from.getTime() + 2 * 3600 * 1000)) }]);
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    const qty = Number(form.quantity);
    if (!Number.isInteger(qty) || qty < 1) errs.quantity = 'Enter how many items you are giving';
    if (!form.dropOff) {
      if (form.pickupArea.trim().length < 2) errs.pickupArea = 'Area or locality is required';
      if (form.pickupAddress.trim().length < 5) errs.pickupAddress = 'Full pickup address is required';
      if (!form.pickupLocation) errs.pickupLocation = 'Click the map to mark the pickup point';
      if (!form.shareAddressConsent) errs.shareAddressConsent = 'Allow sharing the address after the NGO accepts, or choose drop-off';
    }
    const badSlot = slots.findIndex((s) => !s.from || !s.to || new Date(s.to) <= new Date(s.from));
    if (badSlot >= 0) errs.slots = `Time ${badSlot + 1} must end after it starts`;
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body = { shelterId: id, needRequestId: needId, quantity: qty, condition: form.condition };
    if (form.description.trim()) body.description = form.description.trim();
    if (photos.length) body.photos = photos;
    if (form.dropOff) body.dropOff = true;
    else Object.assign(body, { pickupArea: form.pickupArea.trim(), pickupAddress: form.pickupAddress.trim(), pickupLocation: form.pickupLocation, shareAddressConsent: true });
    if (slots.length) body.preferredSlots = slots.map((s) => ({ from: new Date(s.from).toISOString(), to: new Date(s.to).toISOString() }));

    setSaving(true);
    try {
      await offersApi.create(body);
      toast.success(`Offer sent to ${ngo.name}`);
      navigate('/donor/offers');
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) {
        setErrors(fe);
        toast.error(Object.values(fe)[0]);
      } else toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const warnings = [];
  const q = Number(form.quantity);
  if (q && q < req.minOfferQty) warnings.push(`${ngo.name} prefers at least ${req.minOfferQty} per offer. You can still send it; the NGO decides.`);
  if (q && q > req.remaining) warnings.push(`Only ${req.remaining} are still needed. The NGO may accept part of your offer.`);

  return (
    <div className="max-w-3xl space-y-6">
      <Link to={back} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-900"><ArrowLeft className="h-4 w-4" aria-hidden />Back to {ngo.name}</Link>
      <PageHeader title={`Offer ${CATEGORY_LABEL[req.category].toLowerCase()} to ${ngo.name}`} subtitle={`${req.remaining} ${req.unit} still needed${req.deadline ? ` · needed by ${fmtDate(req.deadline)}` : ''}. The NGO reviews your offer before anything is collected.`} />
      <form onSubmit={submit} noValidate className="space-y-6">
        <Card title="What you are giving">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={`Quantity (${req.unit})`} type="number" min={1} inputMode="numeric" value={form.quantity} onChange={set('quantity')} error={errors.quantity} required />
            <Select label="Condition" options={req.acceptedConditions.map((c) => ({ value: c, label: CONDITION_LABEL[c] }))} value={form.condition} onChange={set('condition')} error={errors.condition} hint="Only the conditions this NGO accepts are listed." />
            <div className="sm:col-span-2">
              <Field id="desc" label="Description (optional)" error={errors.description}>
                <textarea id="desc" maxLength={1000} value={form.description} onChange={set('description')} placeholder="Sizes, colours, anything the NGO should know" className="block min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200" />
              </Field>
            </div>
          </div>
          {warnings.map((w) => <p key={w} className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{w}</p>)}
        </Card>

        <Card title="Photos (optional, up to 3)" subtitle="Photos help the NGO decide. They are resized on your device before upload and shown only to this NGO and admins.">
          <div className="flex flex-wrap items-center gap-3">
            {photos.map((p, i) => (
              <div key={p.slice(-24)} className="relative">
                <img src={p} alt={`Photo ${i + 1}`} className="h-24 w-24 rounded-lg object-cover ring-1 ring-slate-200" />
                <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))} className="absolute -right-2 -top-2 rounded-full bg-white p-1 text-slate-500 shadow ring-1 ring-slate-200 hover:text-red-600"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            {photos.length < 3 && (
              <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-ember-400 hover:text-ember-700">
                <Camera className="h-5 w-5" aria-hidden />{busyPhoto ? 'Resizing…' : 'Add photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={addPhotos} disabled={busyPhoto} />
              </label>
            )}
          </div>
          {errors.photos && <p className="mt-2 text-xs text-red-600" role="alert">{errors.photos}</p>}
        </Card>

        <Card title="Handover">
          <div className="space-y-4">
            {req.dropOffAllowed && (
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.dropOff} onChange={set('dropOff')} className="mt-0.5" />
                <span>I will drop the items off at {ngo.name} myself<span className="block text-xs text-slate-500">{ngo.address}</span></span>
              </label>
            )}
            {!form.dropOff && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Area / locality" value={form.pickupArea} onChange={set('pickupArea')} error={errors.pickupArea} hint="Shown to the NGO before it accepts." required />
                  <Input label="Full pickup address" value={form.pickupAddress} onChange={set('pickupAddress')} error={errors.pickupAddress} hint="Shared only after acceptance." required />
                </div>
                <Field id="pickup-map" label="Pickup point" error={errors.pickupLocation} required>
                  <LocationPicker value={form.pickupLocation} onChange={(pickupLocation) => setForm((f) => ({ ...f, pickupLocation }))} height={240} emptyHint="Click the map to mark where items can be collected" />
                </Field>
                {req.maxPickupKm && <p className="text-xs text-slate-500">This NGO usually collects within {req.maxPickupKm} km. Farther offers are flagged for the NGO, not blocked.</p>}
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={form.shareAddressConsent} onChange={set('shareAddressConsent')} className="mt-0.5" />
                  <span><Lock className="mr-1 inline h-3.5 w-3.5 text-slate-400" aria-hidden />Share my exact address and pin with {ngo.name} only after it accepts this offer.</span>
                </label>
                {errors.shareAddressConsent && <p className="text-xs text-red-600" role="alert">{errors.shareAddressConsent}</p>}
              </>
            )}
            <div>
              <p className="text-sm font-medium text-slate-700">Times that suit you (optional, up to 3)</p>
              <div className="mt-2 space-y-2">
                {slots.map((s, i) => (
                  <div key={i} className="flex flex-wrap items-end gap-2">
                    <Input label="From" type="datetime-local" value={s.from} onChange={(e) => setSlots((x) => x.map((y, j) => (j === i ? { ...y, from: e.target.value } : y)))} />
                    <Input label="To" type="datetime-local" value={s.to} onChange={(e) => setSlots((x) => x.map((y, j) => (j === i ? { ...y, to: e.target.value } : y)))} />
                    <button type="button" aria-label={`Remove time ${i + 1}`} onClick={() => setSlots((x) => x.filter((_, j) => j !== i))} className="mb-2 rounded p-1 text-slate-400 hover:text-red-500"><X className="h-4 w-4" /></button>
                  </div>
                ))}
                {slots.length < 3 && <Button type="button" size="sm" variant="outline" icon={Plus} onClick={addSlot}>Add a time</Button>}
                {errors.slots && <p className="text-xs text-red-600" role="alert">{errors.slots}</p>}
              </div>
            </div>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" icon={Send} loading={saving}>Send offer</Button>
        </div>
      </form>
    </div>
  );
}
