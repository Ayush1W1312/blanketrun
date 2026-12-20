// NGO: after confirming receipt, mark the items as handed out to people. A photo is optional:
// without one, the donor's thank-you email carries BlanketRun's default image.
import { useEffect, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Button, Modal, useToast } from '../ui';
import { offersApi } from '../../api/offers';
import { resizeToDataUrl } from '../../lib/imageResize';
import { CATEGORY_LABEL } from '../../lib/constants';

const EMAIL_TOAST = {
  SENT: ['success', 'Marked as distributed. The thank-you email with the photo was sent to the donor.'],
  NOT_CONFIGURED: ['info', 'Marked as distributed. Email is not set up on this server yet, so no email was sent.'],
  FAILED: ['error', 'Marked as distributed, but the thank-you email could not be sent. You can retry from the offer.'],
};

export default function DistributeModal({ offer, onClose, onDone }) {
  const toast = useToast();
  const [photo, setPhoto] = useState(null);
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const items = `${offer.receivedQty} ${CATEGORY_LABEL[offer.category].toLowerCase()}`;

  useEffect(() => setError(''), [photo, note, checked]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPreparing(true);
    try {
      setPhoto(await resizeToDataUrl(file));
    } catch (err) {
      setError(err.message);
    } finally {
      setPreparing(false);
    }
  };

  const submit = async () => {
    if (!checked) {
      setError('Tick the box to confirm the items were handed out');
      return;
    }
    if (note && note.trim().length < 3) {
      setError('The note needs at least 3 characters, or leave it empty');
      return;
    }
    setBusy(true);
    try {
      const updated = await offersApi.distribute(offer._id, { photo, note: note.trim() || undefined });
      const [kind, msg] = EMAIL_TOAST[updated.distribution?.email?.status] || EMAIL_TOAST.FAILED;
      (toast[kind] || toast.success)(msg);
      onDone?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Mark as distributed"
      footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={submit} loading={busy} disabled={preparing}>Mark distributed and thank the donor</Button></>}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Did you hand out the <strong>{items}</strong> from {offer.donor?.name || 'this donor'} to people? Add a photo of the handover. We email it to the donor with a thank-you note from BlanketRun.
        </p>

        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Photo (optional)</p>
          {photo ? (
            <div className="relative inline-block">
              <img src={photo} alt="Distribution preview" className="max-h-48 rounded-lg ring-1 ring-slate-200" />
              <button type="button" onClick={() => setPhoto(null)} className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 text-slate-700 shadow hover:bg-white" aria-label="Remove photo">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-slate-300 px-4 py-5 text-sm text-slate-600 hover:border-ice-400 hover:bg-slate-50">
              <Camera className="h-6 w-6 text-slate-400" aria-hidden />
              <span>{preparing ? 'Preparing photo…' : 'Upload a photo (JPEG, PNG or WebP)'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} disabled={preparing} />
            </label>
          )}
          {!photo && <p className="mt-1.5 text-xs text-slate-500">No photo? The donor gets BlanketRun&apos;s thank-you picture instead, and the email says you did not add one.</p>}
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium text-slate-700" htmlFor="dist-note">Note to the donor (optional)</label>
          <textarea id="dist-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Given out at our night shelter on Sunday." className="block min-h-16 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200" />
        </div>

        <label className="flex items-start gap-3 rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-600" />
          <span>Yes, these {items} were handed out to people in need.</span>
        </label>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
