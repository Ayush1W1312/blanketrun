// Admin: one shelter's verification documents (view, accept, reject with a note) and its direct-donation insights.
import { useState } from 'react';
import { Check, FileText, X } from 'lucide-react';
import { Badge, Button, Input, Modal, PageSpinner, useToast } from '../../components/ui';
import { sheltersApi } from '../../api/shelters';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { DOCUMENT_KIND_LABEL, fmtDate } from '../../lib/constants';
import { InsightsView } from '../shelter/ShelterInsights';

export function ShelterDocsModal({ shelter, onClose, onChanged }) {
  const toast = useToast();
  const { data: docs, loading, reload } = useAsync(() => sheltersApi.documents(shelter._id), [shelter._id]);
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState('');

  const open = async (d) => {
    try {
      const blob = await sheltersApi.documentFile(shelter._id, d._id);
      window.open(URL.createObjectURL(blob), '_blank', 'noopener');
    } catch (err) {
      toast.error(err);
    }
  };
  const review = async (d, status, n) => {
    try {
      await sheltersApi.reviewDocument(shelter._id, d._id, status, n);
      toast.success(`Document ${status.toLowerCase()}`);
      setRejecting(null);
      setNote('');
      reload();
      onChanged();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Documents: ${shelter.name}`} size="lg">
      {loading && !docs ? <PageSpinner compact /> : !docs?.length ? <p className="text-sm text-slate-500">This shelter has not uploaded any documents.</p> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {docs.map((d) => (
            <li key={d._id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => open(d)} className="inline-flex items-center gap-2 text-navy-900 hover:underline"><FileText className="h-4 w-4 text-slate-400" aria-hidden />{DOCUMENT_KIND_LABEL[d.kind]} · {d.filename}</button>
                <span className="flex items-center gap-2 text-xs text-slate-500">{fmtDate(d.createdAt)} · {Math.round(d.bytes / 1024)} KB <Badge status={d.status === 'PENDING' ? 'PENDING' : d.status === 'ACCEPTED' ? 'VERIFIED' : 'REJECTED'}>{d.status.toLowerCase()}</Badge></span>
              </div>
              {d.reviewNote && <p className="text-xs text-slate-500">Note: {d.reviewNote}</p>}
              {rejecting === d._id ? (
                <div className="flex items-end gap-2">
                  <div className="flex-1"><Input label="Why rejected? (the shelter sees this)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></div>
                  <Button size="sm" variant="ghost" onClick={() => setRejecting(null)}>Back</Button>
                  <Button size="sm" variant="danger" disabled={note.trim().length < 3} onClick={() => review(d, 'REJECTED', note.trim())}>Reject</Button>
                </div>
              ) : (
                <div className="flex justify-end gap-2">
                  {d.status !== 'ACCEPTED' && <Button size="sm" icon={Check} onClick={() => review(d, 'ACCEPTED')}>Accept</Button>}
                  {d.status !== 'REJECTED' && <Button size="sm" variant="outline" icon={X} onClick={() => { setRejecting(d._id); setNote(''); }}>Reject</Button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export function ShelterInsightsModal({ shelter, onClose }) {
  const { data, error, loading } = useAsync(() => offersApi.insights(shelter._id), [shelter._id]);
  return (
    <Modal open onClose={onClose} title={`Direct donations: ${shelter.name}`} size="lg">
      {loading && !data ? <PageSpinner compact /> : error ? <p className="text-sm text-red-600">{error.message}</p> : <InsightsView data={data} />}
    </Modal>
  );
}
