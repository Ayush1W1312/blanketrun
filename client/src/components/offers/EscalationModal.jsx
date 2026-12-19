// Donor's choice after repeated failed pickups. Nothing happens until the donor confirms one option:
// change NGO (a new offer the other NGO must accept), one last chance (once), or cancel.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRightLeft, MapPin, RotateCcw, XCircle } from 'lucide-react';
import { Button, Modal, Spinner, cn, useToast } from '../ui';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, fmtDateTime } from '../../lib/constants';
import Stars from './Stars';

const OPTIONS = [
  { key: 'change', icon: ArrowRightLeft, title: 'Change NGO', text: 'Offer the same items to another nearby verified NGO that needs them. That NGO accepts or declines.' },
  { key: 'last', icon: RotateCcw, title: 'Give one last chance', text: 'The NGO gets one final attempt. If it fails again, it comes straight back to you.' },
  { key: 'cancel', icon: XCircle, title: 'Cancel donation', text: 'Close this offer. The reserved quantity is released for other donors.' },
];

export function UrgentBanner({ offer, onDecide, compact = false }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
        <div>
          <p className="font-semibold text-red-800">Urgent action required{offer.isSeed ? ' (sample offer)' : ''}</p>
          <p className="mt-0.5 text-sm text-red-700">
            {offer.shelterId?.name || 'The NGO'} could not collect your {offer.quantity} {CATEGORY_LABEL[offer.category]?.toLowerCase()} after {offer.failedPickupAttempts} attempts.
            {offer.decisionDueAt && ` Decide by ${fmtDateTime(offer.decisionDueAt)}, otherwise the offer expires and the reservation is released.`} Nothing moves to another NGO unless you choose it.
          </p>
        </div>
      </div>
      {!compact && <Button variant="danger" onClick={() => onDecide(offer)} className="shrink-0">Decide now</Button>}
    </div>
  );
}

export default function EscalationModal({ offer, onClose, onDone }) {
  const toast = useToast();
  const lastChanceLeft = !offer.finalChanceUsed;
  const [choice, setChoice] = useState(lastChanceLeft ? null : 'change');
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const alts = useAsync(() => (choice === 'change' ? offersApi.alternatives(offer._id) : Promise.resolve(null)), [choice]);

  const submit = async () => {
    setError('');
    const why = reason.trim();
    if (choice === 'cancel' && why.length < 3) return setError('Say briefly why you are cancelling (the NGO sees this)');
    if (choice === 'change' && !target) return setError('Choose an NGO');
    setBusy(true);
    try {
      if (choice === 'change') {
        await offersApi.decide(offer._id, 'CHANGE_NGO', why || undefined, { shelterId: target.id, needRequestId: target.requirement.id });
        toast.success(`Offer sent to ${target.name}. They will accept or decline.`);
      } else if (choice === 'last') {
        await offersApi.decide(offer._id, 'FINAL_CHANCE', why || undefined);
        toast.success('The NGO has one final attempt to collect.');
      } else {
        await offersApi.decide(offer._id, 'CANCEL', why);
        toast.success('Offer cancelled. The reservation was released.');
      }
      onDone?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmLabel = { change: 'Send to this NGO', last: 'Give one last chance', cancel: 'Cancel donation' }[choice] || 'Confirm';
  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title="Pickup failed 3 times: what next?"
      footer={<><Button variant="ghost" onClick={onClose}>Decide later</Button><Button variant={choice === 'cancel' ? 'danger' : 'primary'} onClick={submit} loading={busy} disabled={!choice}>{confirmLabel}</Button></>}
    >
      <div className="space-y-4 text-sm">
        <UrgentBanner offer={offer} compact />
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Your decision">
          {OPTIONS.map((o) => {
            const disabled = o.key === 'last' && !lastChanceLeft;
            const Icon = o.icon;
            return (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={choice === o.key}
                disabled={disabled}
                onClick={() => { setChoice(o.key); setError(''); }}
                className={cn('rounded-lg border p-3 text-left transition', choice === o.key ? 'border-ember-500 bg-ember-50 ring-1 ring-ember-500' : 'border-slate-200 hover:border-slate-300', disabled && 'cursor-not-allowed opacity-50')}
              >
                <Icon className="h-5 w-5 text-ember-600" aria-hidden />
                <p className="mt-2 font-semibold text-navy-900">{o.title}</p>
                <p className="mt-1 text-xs text-slate-600">{disabled ? 'Already used once for this offer.' : o.text}</p>
              </button>
            );
          })}
        </div>

        {choice === 'change' && (
          <div>
            <p className="mb-2 font-medium text-slate-700">Verified NGOs near your pickup point that need {CATEGORY_LABEL[offer.category]?.toLowerCase()}</p>
            {alts.loading ? <Spinner /> : alts.error ? <p className="text-red-600">{alts.error.message}</p> : !alts.data?.length ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-600">No other verified NGO nearby needs this item right now. Give one last chance, cancel, or <Link to="/donor/ngos" className="text-ember-600 hover:underline">browse NGOs</Link>.</p>
            ) : (
              <ul className="max-h-64 space-y-2 overflow-y-auto">
                {alts.data.map((n) => (
                  <li key={n.id}>
                    <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-3', target?.id === n.id ? 'border-ember-500 bg-ember-50' : 'border-slate-200 hover:border-slate-300')}>
                      <input type="radio" name="alt" className="mt-1" checked={target?.id === n.id} onChange={() => setTarget(n)} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-navy-900">{n.name}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5" aria-hidden />{n.city || n.address}{n.distanceKm != null && ` · ${n.distanceKm} km`}
                          {n.rating?.count > 0 && <Stars value={n.rating.average} count={n.rating.count} size="h-3 w-3" />}
                        </span>
                        <span className="mt-1 block text-xs text-navy-800">Needs {n.requirement.remaining} {n.requirement.unit} · {n.requirement.urgency.toLowerCase()} urgency</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {choice && (
          <div>
            <label htmlFor="esc-reason" className="block text-sm font-medium text-slate-700">{choice === 'cancel' ? 'Reason (required, the NGO sees this)' : 'Note (optional, saved in the activity log)'}</label>
            <textarea id="esc-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 block min-h-16 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200" />
          </div>
        )}
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
