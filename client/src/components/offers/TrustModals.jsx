// Donor review, NGO reply, and "report a problem" dialogs.
import { useState } from 'react';
import { Star } from 'lucide-react';
import { Button, Modal, Select, useToast } from '../ui';
import { offersApi } from '../../api/offers';
import { DISPUTE_REASON_OPTIONS } from '../../lib/constants';

const area = 'block min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-ice-500 focus:outline-none focus:ring-2 focus:ring-ice-200';

function useRun(onDone, onClose, success) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      toast.success(success);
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

export function ReviewModal({ offer, onClose, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const { busy, error, run } = useRun(onDone, onClose, 'Thanks for your review');
  const name = offer.shelterId?.name || 'this NGO';
  return (
    <Modal open onClose={onClose} title={`Rate ${name}`} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={() => run(() => offersApi.review(offer._id, rating, comment.trim() || undefined))} loading={busy} disabled={!rating}>Submit review</Button></>}>
      <div className="space-y-3 text-sm">
        <p>How was giving to {name}? Your first name is shown with the review.</p>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i === 1 ? '' : 's'}`} onClick={() => setRating(i)} className="rounded p-1 hover:bg-amber-50">
              <Star className={`h-7 w-7 ${i <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} aria-hidden />
            </button>
          ))}
          {rating > 0 && <span className="self-center text-sm text-slate-600">{rating} / 5</span>}
        </div>
        <label htmlFor="rv-comment" className="block font-medium text-slate-700">Comment (optional)</label>
        <textarea id="rv-comment" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} className={area} />
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function ReplyModal({ offer, onClose, onDone }) {
  const [text, setText] = useState('');
  const { busy, error, run } = useRun(onDone, onClose, 'Reply posted');
  return (
    <Modal open onClose={onClose} title="Reply to this review" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button onClick={() => run(() => offersApi.replyReview(offer._id, text.trim()))} loading={busy} disabled={text.trim().length < 2}>Post reply</Button></>}>
      <div className="space-y-3 text-sm">
        <p className="rounded-lg bg-slate-50 px-3 py-2">“{offer.review?.comment || `${offer.review?.rating} out of 5`}”</p>
        <p className="text-xs text-slate-500">You can reply once. The reply is public on your profile.</p>
        <label htmlFor="rp-text" className="sr-only">Reply</label>
        <textarea id="rp-text" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className={area} />
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function DisputeModal({ offer, onClose, onDone }) {
  const [reason, setReason] = useState('QUANTITY_MISMATCH');
  const [description, setDescription] = useState('');
  const { busy, error, run } = useRun(onDone, onClose, 'Report sent. A BlanketRun admin will review it.');
  return (
    <Modal open onClose={onClose} title="Report a problem" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button variant="danger" onClick={() => run(() => offersApi.openDispute(offer._id, reason, description.trim()))} loading={busy} disabled={description.trim().length < 10}>Send report</Button></>}>
      <div className="space-y-3 text-sm">
        <p>An admin reviews every report and can correct the received quantity. The other side is told a report was made.</p>
        <Select label="What went wrong?" options={DISPUTE_REASON_OPTIONS} value={reason} onChange={(e) => setReason(e.target.value)} />
        <label htmlFor="dp-text" className="block font-medium text-slate-700">Details (at least 10 characters)</label>
        <textarea id="dp-text" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className={area} />
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
