// Chat on one offer (donor, NGO, assigned collector). Polls every 10 s while open.
import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { Button, Modal, Spinner } from '../ui';
import { offersApi } from '../../api/offers';
import { fmtDateTime } from '../../lib/constants';

export default function OfferMessages({ offer, title, onClose, readOnly }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    let alive = true;
    const load = () => offersApi.messages(offer._id).then((m) => alive && setItems(m)).catch((e) => alive && setError(e.message));
    load();
    const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); };
  }, [offer._id]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [items]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    setError('');
    try {
      const m = await offersApi.sendMessage(offer._id, text.trim());
      setItems((x) => [...(x || []), m]);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const closed = readOnly || ['REJECTED', 'CANCELLED', 'EXPIRED'].includes(offer.status);
  return (
    <Modal open onClose={onClose} title={title || 'Messages'} size="lg">
      <div className="space-y-3">
        <p className="text-xs text-slate-500">Only the donor, the NGO and the assigned collector can read this. No phone numbers needed.</p>
        <div className="max-h-80 min-h-40 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3" aria-live="polite">
          {items === null ? (
            <div className="flex justify-center py-6"><Spinner /></div>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No messages yet.</p>
          ) : (
            items.map((m) => (
              <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${m.mine ? 'bg-navy-900 text-white' : 'bg-white text-slate-800 ring-1 ring-slate-200'}`}>
                  <p className={`text-[11px] font-medium ${m.mine ? 'text-ice-200' : 'text-slate-500'}`}>{m.from} · {fmtDateTime(m.at)}</p>
                  <p className="whitespace-pre-line">{m.text}</p>
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
        {closed ? (
          <p className="text-xs text-slate-500">This conversation is read-only.</p>
        ) : (
          <form onSubmit={send} className="flex gap-2">
            <label htmlFor="msg-text" className="sr-only">Message</label>
            <input id="msg-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Type a message" className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200" />
            <Button type="submit" icon={Send} loading={sending} disabled={!text.trim()}>Send</Button>
          </form>
        )}
      </div>
    </Modal>
  );
}
