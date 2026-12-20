// Volunteer turns down an NGO pickup: a reason plus a short note that only the NGO reads.
import { useState } from 'react';
import { Button, Modal } from '../ui';

const PRESETS = ['Not available at that time', 'Too far from me', 'No vehicle today', 'Unwell'];
const box = 'block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200';

export default function DeclinePickupModal({ offer, onSubmit, onClose }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const ngo = offer.shelterId?.name || 'the NGO';

  const submit = async () => {
    const e = {};
    if (reason.trim().length < 3) e.reason = 'Give a reason (at least 3 characters)';
    if (note.trim().length < 3) e.note = `Write a short note for ${ngo} (at least 3 characters)`;
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await onSubmit(reason.trim(), note.trim());
      onClose();
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Decline this pickup?"
      footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button variant="danger" onClick={submit} loading={busy}>Decline and tell the NGO</Button></>}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{ngo} will get your reason and note and choose another collector. The donor is only told that the collector is changing.</p>
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700" htmlFor="decline-reason">Reason</label>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p} type="button" onClick={() => { setReason(p); setErrors((x) => ({ ...x, reason: undefined })); }} className={`rounded-full px-3 py-1 text-xs ${reason === p ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{p}</button>
            ))}
          </div>
          <input id="decline-reason" maxLength={120} value={reason} onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: undefined })); }} placeholder="Or type your own reason" className={box} />
          {errors.reason && <p className="text-xs text-red-600" role="alert">{errors.reason}</p>}
        </div>
        <div className="space-y-1">
          <label className="block text-sm font-medium text-slate-700" htmlFor="decline-note">Short note to {ngo}</label>
          <textarea id="decline-note" maxLength={300} value={note} onChange={(e) => { setNote(e.target.value); setErrors((x) => ({ ...x, note: undefined })); }} placeholder="e.g. I can do it tomorrow evening if that helps." className={`${box} min-h-20`} />
          <p className="text-right text-xs text-slate-400">{note.length}/300</p>
          {errors.note && <p className="text-xs text-red-600" role="alert">{errors.note}</p>}
        </div>
        {errors.form && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{errors.form}</p>}
      </div>
    </Modal>
  );
}
