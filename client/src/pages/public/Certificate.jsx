// Public: check a donation certificate by its number. No login, no personal data.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Printer, Search } from 'lucide-react';
import { Button, Input, PageSpinner } from '../../components/ui';
import CertificateDocument from '../../components/offers/CertificateDocument';
import { certificatesApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';

function Lookup({ initial = '', error }) {
  const navigate = useNavigate();
  const [no, setNo] = useState(initial);
  return (
    <form onSubmit={(e) => { e.preventDefault(); navigate(`/certificates/${no.trim().toUpperCase()}`); }} className="flex items-end gap-2 print:hidden">
      <div className="flex-1"><Input label="Certificate number" value={no} onChange={(e) => setNo(e.target.value)} placeholder="BR-XXXXXXXXXX" error={error} /></div>
      <Button type="submit" icon={Search} disabled={no.trim().length < 5}>Check</Button>
    </form>
  );
}

export default function Certificate() {
  const { no } = useParams();
  const { data, error, loading } = useAsync(() => (no ? certificatesApi.get(no) : Promise.resolve(null)), [no]);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold text-navy-900">Check a donation certificate</h1>
        <p className="mt-1 text-sm text-slate-500">Every certificate is issued only after the receiving NGO confirms the quantity on BlanketRun.</p>
      </div>
      <Lookup key={no} initial={no || ''} error={error ? (error.status === 404 ? 'No certificate with this number.' : error.message) : undefined} />
      {no && loading && <PageSpinner label="Checking" />}
      {data && (
        <div className="space-y-4">
          <CertificateDocument cert={data} />
          <p className="text-center text-xs text-slate-500">Donor shown by initials only on the public page.</p>
          <div className="text-center print:hidden"><Button variant="outline" icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button></div>
        </div>
      )}
      <p className="text-center text-xs text-slate-400 print:hidden"><Link to="/" className="hover:underline">BlanketRun</Link></p>
    </div>
  );
}
