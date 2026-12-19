// Donor: every certificate earned from completed donations, with a printable preview.
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, ExternalLink, Printer, Search } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import CertificateDocument from '../../components/offers/CertificateDocument';
import { Badge, Button, Card, EmptyState, Modal, PageSpinner } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { offersApi } from '../../api/offers';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, fmtDate } from '../../lib/constants';

/** The donor's own completed offer, in the certificate's shape (full name: it is their own record). */
export function certFromOffer(o, donorName) {
  return {
    certificateNo: o.certificateNo,
    donationId: String(o._id).slice(-8).toUpperCase(),
    issuedAt: o.completedAt,
    donor: (o.donor?.name || donorName || '').replace(/^\[Seed\]\s*/, ''),
    ngo: { name: o.shelterId?.name, city: o.shelterId?.city, verified: Boolean(o.shelterId?.verified) },
    category: o.category,
    condition: o.condition,
    quantity: o.receivedQty,
    offeredQty: o.quantity,
    handover: o.dropOff ? 'DROP_OFF' : 'CODE_VERIFIED',
    sample: Boolean(o.isSeed),
  };
}

export default function Certificates() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data, error, loading, reload } = useAsync(() => offersApi.list({ status: 'COMPLETED', limit: 100 }), []);
  const items = useMemo(() => (data?.data || []).filter((o) => o.certificateNo), [data]);
  const openNo = params.get('no');
  const open = items.find((o) => o.certificateNo === openNo);
  const close = () => setParams({}, { replace: true });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My certificates"
        subtitle="One for every donation an NGO confirmed receiving. Each can be checked publicly by its number."
        action={<Link to="/donor/ngos"><Button icon={Search}>Donate again</Button></Link>}
      />
      {error ? <Card><ErrorState error={error} onRetry={reload} /></Card> : loading && !data ? <PageSpinner /> : items.length === 0 ? (
        <Card><EmptyState icon={Award} title="No certificates yet" message="You get a certificate when the NGO confirms the quantity it received after the hand-over." action={<Link to="/donor/offers"><Button variant="outline">See my offers</Button></Link>} /></Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((o) => (
            <li key={o._id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Award className="h-5 w-5" aria-hidden /></span>
                {o.isSeed && <Badge tone="neutral">Sample</Badge>}
              </div>
              <p className="mt-3 font-semibold text-navy-900">{o.receivedQty} {CATEGORY_LABEL[o.category].toLowerCase()}</p>
              <p className="text-sm text-slate-600">{o.shelterId?.name}</p>
              <p className="mt-1 text-xs text-slate-500">Completed {fmtDate(o.completedAt)} · <span className="font-mono">{o.certificateNo}</span></p>
              <div className="mt-4 flex gap-2">
                <Button size="sm" icon={Award} onClick={() => setParams({ no: o.certificateNo })}>View certificate</Button>
                <Link to={`/certificates/${o.certificateNo}`} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="ghost" icon={ExternalLink}>Public page</Button></Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Modal open size="lg" onClose={close} title="Certificate preview" footer={<><Button variant="ghost" onClick={close}>Close</Button><Button icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button></>}>
          <CertificateDocument cert={certFromOffer(open, user.name)} />
        </Modal>
      )}
    </div>
  );
}
