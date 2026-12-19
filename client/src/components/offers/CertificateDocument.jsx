// A BlanketRun donation certificate: a verified record of what an NGO confirmed receiving.
// Used by the public check page (/certificates/:no) and the donor's /donor/certificates.
import { useState } from 'react';
import { Award, BadgeCheck, KeyRound, Package, ShieldCheck } from 'lucide-react';
import { CATEGORY_LABEL, CONDITION_LABEL, fmtDate } from '../../lib/constants';

const apiBase = import.meta.env.VITE_API_URL || '/api';

/**
 * cert: { certificateNo, donationId, issuedAt, donor, ngo: { name, city, verified }, category, condition,
 *         quantity (received), offeredQty, handover: 'CODE_VERIFIED' | 'DROP_OFF', sample }
 */
export default function CertificateDocument({ cert }) {
  const [qrFailed, setQrFailed] = useState(false);
  const verifyPath = `/certificates/${cert.certificateNo}`;
  const verifyUrl = `${window.location.origin}${verifyPath}`;
  return (
    <article className="relative overflow-hidden rounded-2xl border-2 border-emerald-200 bg-white p-6 sm:p-8 print:border print:shadow-none">
      {cert.sample && (
        <p className="absolute right-0 top-0 rounded-bl-lg bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-800">Sample certificate · demo data</p>
      )}
      <header className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Award className="h-7 w-7" aria-hidden /></div>
        <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />Verified donation record</p>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-navy-900">Certificate of donation</h2>
        <p className="mt-1 text-sm text-slate-500">This certifies that</p>
        <p className="mt-1 text-xl font-semibold text-navy-900">{cert.donor}</p>
        <p className="mt-1 text-sm text-slate-500">donated warm essentials that were received and confirmed by</p>
        <p className="mt-1 text-lg font-semibold text-navy-900">{cert.ngo.name}{cert.ngo.city ? `, ${cert.ngo.city}` : ''}</p>
        {cert.ngo.verified && <p className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />Verified organisation on BlanketRun</p>}
      </header>

      <dl className="mt-6 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
        <div><dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Certificate no.</dt><dd className="mt-0.5 font-mono text-navy-900">{cert.certificateNo}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Donation ID</dt><dd className="mt-0.5 font-mono text-navy-900">{cert.donationId}</dd></div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Verified item &amp; quantity received</dt>
          <dd className="mt-0.5 text-navy-900"><strong>{cert.quantity}</strong> {CATEGORY_LABEL[cert.category]?.toLowerCase()} ({CONDITION_LABEL[cert.condition]?.toLowerCase()}){cert.offeredQty && cert.offeredQty !== cert.quantity ? <span className="text-slate-500"> · {cert.offeredQty} offered</span> : null}</dd>
        </div>
        <div><dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Completed on</dt><dd className="mt-0.5 text-navy-900">{fmtDate(cert.issuedAt)}</dd></div>
      </dl>

      <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
        {cert.handover === 'DROP_OFF' ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-ice-100 px-3 py-1.5 text-xs font-semibold text-navy-800"><Package className="h-4 w-4" aria-hidden />Dropped off at the NGO · receipt confirmed by the NGO</span>
        ) : (
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800"><KeyRound className="h-4 w-4" aria-hidden />OTP-verified hand-over</span>
        )}
        <div className="flex items-center gap-3">
          {qrFailed ? (
            <span className="flex h-20 w-20 items-center justify-center rounded-md bg-slate-50 text-center text-[10px] leading-tight text-slate-500 ring-1 ring-slate-200">QR unavailable: use the link</span>
          ) : (
            <img src={`${apiBase}/public/certificates/${encodeURIComponent(cert.certificateNo)}/qr.svg`} alt={`QR code to verify certificate ${cert.certificateNo}`} onError={() => setQrFailed(true)} className="h-20 w-20 rounded-md ring-1 ring-slate-200" />
          )}
          <p className="max-w-[12rem] text-xs text-slate-500">Scan or visit<br /><a href={verifyPath} className="break-all font-medium text-ember-700 hover:underline">{verifyUrl}</a></p>
        </div>
      </div>

      <footer className="mt-6 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
        The receiving NGO confirmed this quantity on BlanketRun after the hand-over. <strong className="text-slate-700">This is a verified donation record, not a tax-deductible receipt</strong>;
        ask the NGO directly for an 80G receipt if it is eligible to issue one.
      </footer>
    </article>
  );
}
