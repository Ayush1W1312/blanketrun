// Public: check a donation certificate by its number. No login, no personal data.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, BadgeCheck, Printer, Search, ShieldCheck } from 'lucide-react';
import { Button, Card, Input, PageSpinner } from '../../components/ui';
import { certificatesApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, CONDITION_LABEL, fmtDate } from '../../lib/constants';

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
        <Card className="border-2 border-emerald-200">
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Award className="h-7 w-7" aria-hidden /></div>
            <div>
              <p className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />Genuine BlanketRun certificate</p>
              <h2 className="mt-3 text-xl font-semibold text-navy-900">Certificate of donation</h2>
              <p className="font-mono text-sm text-slate-500">{data.certificateNo}</p>
            </div>
            <p className="text-base text-slate-700">
              Donor <strong>{data.donor}</strong> gave <strong>{data.quantity} {CATEGORY_LABEL[data.category].toLowerCase()}</strong> ({CONDITION_LABEL[data.condition].toLowerCase()}) to
              <strong> {data.ngo.name}</strong>{data.ngo.city ? `, ${data.ngo.city}` : ''}.
            </p>
            <p className="text-sm text-slate-500">Confirmed on {fmtDate(data.issuedAt)}</p>
            {data.ngo.verified && <p className="inline-flex items-center gap-1 text-xs text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />{data.ngo.name} is a verified organisation on BlanketRun</p>}
            <p className="text-xs text-slate-500">{data.confirmedBy} Donor shown by initials only.</p>
            <div className="print:hidden"><Button variant="outline" icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button></div>
          </div>
        </Card>
      )}
      <p className="text-center text-xs text-slate-400 print:hidden"><Link to="/" className="hover:underline">BlanketRun</Link></p>
    </div>
  );
}
