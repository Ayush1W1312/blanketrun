// Verification documents (admins only). PDF/JPEG/PNG up to 2 MB, read in the browser and sent as data.
import { useState } from 'react';
import { FileText, Trash2, Upload } from 'lucide-react';
import { Badge, Button, Card, Select, useToast } from '../../components/ui';
import { sheltersApi } from '../../api/shelters';
import useAsync from '../../lib/useAsync';
import { DOCUMENT_KIND_LABEL, DOCUMENT_KIND_OPTIONS, fmtDate } from '../../lib/constants';

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error('Could not read the file'));
  r.readAsDataURL(file);
});

export default function ShelterDocuments({ shelterId }) {
  const toast = useToast();
  const { data: docs, reload } = useAsync(() => sheltersApi.documents(shelterId), [shelterId]);
  const [kind, setKind] = useState('REGISTRATION');
  const [busy, setBusy] = useState(false);

  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return toast.error('Use a PDF, JPEG or PNG file');
    if (file.size > 2 * 1024 * 1024) return toast.error('The file is larger than 2 MB');
    setBusy(true);
    try {
      await sheltersApi.uploadDocument(shelterId, { kind, filename: file.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 120), file: await readAsDataUrl(file) });
      toast.success('Uploaded. An admin will review it.');
      reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const open = async (d) => {
    try {
      const blob = await sheltersApi.documentFile(shelterId, d._id);
      window.open(URL.createObjectURL(blob), '_blank', 'noopener');
    } catch (err) {
      toast.error(err);
    }
  };

  const remove = async (d) => {
    try {
      await sheltersApi.deleteDocument(shelterId, d._id);
      toast.success('Deleted');
      reload();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <Card title="Verification documents" subtitle="Seen only by BlanketRun admins. Up to 6 files, PDF/JPEG/PNG, 2 MB each.">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-64"><Select label="Document type" options={DOCUMENT_KIND_OPTIONS} value={kind} onChange={(e) => setKind(e.target.value)} /></div>
          <label className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
            <Upload className="h-4 w-4" aria-hidden />{busy ? 'Uploading…' : 'Choose file'}
            <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={upload} disabled={busy} />
          </label>
        </div>
        {docs?.length ? (
          <ul className="divide-y divide-slate-100">
            {docs.map((d) => (
              <li key={d._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <button type="button" onClick={() => open(d)} className="inline-flex items-center gap-2 text-left text-navy-900 hover:underline"><FileText className="h-4 w-4 text-slate-400" aria-hidden />{DOCUMENT_KIND_LABEL[d.kind]} · {d.filename}</button>
                <span className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">{fmtDate(d.createdAt)}</span>
                  <Badge status={d.status === 'PENDING' ? 'PENDING' : d.status === 'ACCEPTED' ? 'VERIFIED' : 'REJECTED'}>{d.status.toLowerCase()}</Badge>
                  {d.status !== 'ACCEPTED' && <button type="button" aria-label={`Delete ${d.filename}`} onClick={() => remove(d)} className="rounded p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                </span>
                {d.reviewNote && <p className="w-full text-xs text-slate-500">Admin: {d.reviewNote}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-500">No documents uploaded.</p>}
      </div>
    </Card>
  );
}
