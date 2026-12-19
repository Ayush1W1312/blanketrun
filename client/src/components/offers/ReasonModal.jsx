// Asks for a short reason before a reject/cancel call; the reason is stored and shown to the other side.
import { useState } from 'react';
import { Button, Modal } from '../ui';

export default function ReasonModal({ title, label = 'Reason', confirmLabel, onSubmit, onClose, presets = [] }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (reason.trim().length < 3) {
      setError('Give a short reason (at least 3 characters)');
      return;
    }
    setBusy(true);
    try {
      await onSubmit(reason.trim());
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={title} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button variant="danger" onClick={submit} loading={busy}>{confirmLabel}</Button></>}>
      <div className="space-y-3">
        {presets.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p} type="button" onClick={() => setReason(p)} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 hover:bg-slate-200">{p}</button>
            ))}
          </div>
        )}
        <label className="block text-sm font-medium text-slate-700" htmlFor="reason-text">{label}</label>
        <textarea id="reason-text" maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} className="block min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200" />
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
