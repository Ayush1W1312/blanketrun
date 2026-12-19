// NGO-side hand-over dialogs: pickup slot, collector, code entry, receipt confirmation.
import { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, useToast } from '../ui';
import { offersApi } from '../../api/offers';
import { fmtDateTime } from '../../lib/constants';

const toLocal = (d) => { const x = new Date(d); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function useSubmit(fn, onDone, onClose, success) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (...args) => {
    setBusy(true);
    setError('');
    try {
      await fn(...args);
      if (success) toast.success(success);
      onDone();
      onClose();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function ScheduleModal({ offer, onClose, onDone }) {
  const start = offer.pickupSlot?.from || offer.preferredSlots?.[0]?.from || new Date(Date.now() + 2 * 3600e3);
  const end = offer.pickupSlot?.to || offer.preferredSlots?.[0]?.to || new Date(new Date(start).getTime() + 2 * 3600e3);
  const [from, setFrom] = useState(toLocal(start));
  const [to, setTo] = useState(toLocal(end));
  const { busy, error, run } = useSubmit(() => offersApi.schedule(offer._id, new Date(from).toISOString(), new Date(to).toISOString()), onDone, onClose, 'Slot saved. The donor was notified.');
  return (
    <Modal open onClose={onClose} title={offer.dropOff ? 'Set the drop-off time' : 'Schedule the pickup'} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={() => run()} loading={busy}>Save slot</Button></>}>
      <div className="space-y-3 text-sm">
        {offer.preferredSlots?.length > 0 && (
          <div>
            <p className="font-medium text-slate-700">Donor's preferred times</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {offer.preferredSlots.map((s) => (
                <button key={s.from} type="button" onClick={() => { setFrom(toLocal(s.from)); setTo(toLocal(s.to)); }} className="rounded-full bg-ice-50 px-3 py-1 text-xs text-navy-800 ring-1 ring-ice-200 hover:bg-ice-100">{fmtDateTime(s.from)} – {fmtDateTime(s.to)}</button>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="From" type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label="To" type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <p className="text-xs text-slate-500">Must start before {fmtDateTime(offer.windowEndsAt)} (end of the collection window).</p>
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function CollectorModal({ offer, onClose, onDone }) {
  const [kind, setKind] = useState('VOLUNTEER');
  const [volunteers, setVolunteers] = useState(null);
  const [volunteerId, setVolunteerId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  useEffect(() => { offersApi.collectors().then(setVolunteers).catch(() => setVolunteers([])); }, []);
  const body = kind === 'VOLUNTEER' ? { kind, volunteerId } : { kind, name: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) };
  const { busy, error, run } = useSubmit(() => offersApi.assignCollector(offer._id, body), onDone, onClose, 'Collector assigned. The donor now has a hand-over code.');
  const ready = kind === 'VOLUNTEER' ? Boolean(volunteerId) : name.trim().length >= 2;
  return (
    <Modal open onClose={onClose} title="Who will collect?" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={() => run()} loading={busy} disabled={!ready}>Assign</Button></>}>
      <div className="space-y-3 text-sm">
        <div className="flex gap-4">
          <label className="flex items-center gap-1.5"><input type="radio" name="kind" checked={kind === 'VOLUNTEER'} onChange={() => setKind('VOLUNTEER')} />BlanketRun volunteer</label>
          <label className="flex items-center gap-1.5"><input type="radio" name="kind" checked={kind === 'STAFF'} onChange={() => setKind('STAFF')} />Our own staff</label>
        </div>
        {kind === 'VOLUNTEER' ? (
          volunteers && volunteers.length === 0 ? <p className="text-xs text-amber-700">No volunteers are available right now. Send your own staff instead.</p> : (
            <Select label="Available volunteer" placeholder={volunteers ? 'Choose' : 'Loading…'} options={(volunteers || []).map((v) => ({ value: v.id, label: v.name }))} value={volunteerId} onChange={(e) => setVolunteerId(e.target.value)} hint="The volunteer sees the donor's address only until collection." />
          )
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            <Input label="Phone (shown to the donor)" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} />
          </div>
        )}
        <p className="text-xs text-slate-500">A new 6-digit code is created for the donor. The collector enters it at hand-over.</p>
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function CodeModal({ offer, onClose, onDone, title = 'Enter the donor’s code' }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useSubmit(() => offersApi.collect(offer._id, code), onDone, onClose, 'Collected. The NGO can now confirm what arrived.');
  return (
    <Modal open onClose={onClose} title={title} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={() => run()} loading={busy} disabled={!/^\d{6}$/.test(code)}>Confirm collection</Button></>}>
      <div className="space-y-3 text-sm">
        <p>Ask the donor for the 6-digit code shown in their app when they hand over the items.{offer.codeAttemptsLeft != null && ` ${offer.codeAttemptsLeft} attempts left.`}</p>
        <Input label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="font-mono text-lg tracking-[0.3em]" />
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function ConfirmModal({ offer, onClose, onDone }) {
  const [qty, setQty] = useState(String(offer.quantity));
  const [note, setNote] = useState('');
  const n = Number(qty);
  const valid = Number.isInteger(n) && n >= 0 && n <= offer.quantity && (n === offer.quantity || note.trim().length >= 3);
  const { busy, error, run } = useSubmit(() => offersApi.confirm(offer._id, n, note.trim() || undefined), onDone, onClose, n > 0 ? 'Receipt confirmed. The donor gets a certificate.' : 'Recorded');
  return (
    <Modal open onClose={onClose} title="Confirm what you received" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={() => run()} loading={busy} disabled={!valid}>Confirm</Button></>}>
      <div className="space-y-3 text-sm">
        <p>The donor offered <strong>{offer.quantity}</strong>. Count what actually arrived in usable condition: only this number is added to your requirement and to the donor's certificate.</p>
        <Input label="Quantity received" type="number" min={0} max={offer.quantity} value={qty} onChange={(e) => setQty(e.target.value)} />
        {n < offer.quantity && <Input label="What happened to the rest? (required)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. 2 blankets were torn" />}
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
