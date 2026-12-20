// "Handed out" block on a completed offer: the photo (or default image) for the donor and NGO,
// and, for the NGO, what really happened to the thank-you email (with a retry).
import { useEffect, useState } from 'react';
import { HeartHandshake, Mail, MailWarning, RotateCw } from 'lucide-react';
import { Button, useToast } from '../ui';
import { offersApi } from '../../api/offers';
import { fmtDateTime } from '../../lib/constants';

const EMAIL_TEXT = {
  SENT: 'Thank-you email sent to the donor',
  NOT_CONFIGURED: 'Email is not set up on this server, so no email was sent',
  FAILED: 'Thank-you email could not be sent',
};

export default function DistributionInfo({ offer, viewer, onChange }) {
  const toast = useToast();
  const d = offer.distribution;
  const [url, setUrl] = useState(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!d) return undefined;
    let alive = true;
    let made = null;
    offersApi.distributionPhoto(offer._id).then((blob) => {
      made = URL.createObjectURL(blob);
      if (alive) setUrl(made);
      else URL.revokeObjectURL(made);
    }).catch(() => {});
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [offer._id, d]);

  if (!d) return null;
  const email = d.email;

  const retry = async () => {
    setRetrying(true);
    try {
      const updated = await offersApi.resendThanks(offer._id);
      const st = updated.distribution?.email?.status;
      if (st === 'SENT') toast.success('Thank-you email sent to the donor');
      else toast.error(st === 'NOT_CONFIGURED' ? 'Email is still not set up on this server' : updated.distribution?.email?.error || 'Could not send the email');
      onChange?.();
    } catch (err) {
      toast.error(err);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-start gap-3 rounded-lg bg-sky-50 px-3 py-3 text-xs text-sky-900">
      {url && (
        <a href={url} target="_blank" rel="noreferrer" title="Open photo">
          <img src={url} alt={d.hasCustomPhoto ? 'Photo of the items being handed out' : 'BlanketRun thank-you picture'} className="h-16 w-28 rounded-md object-cover ring-1 ring-sky-200" />
        </a>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex items-center gap-1.5 font-semibold"><HeartHandshake className="h-4 w-4" aria-hidden />Handed out to people on {fmtDateTime(d.at)}</p>
        <p className="text-sky-800">{d.hasCustomPhoto ? 'Photo shared by the NGO.' : 'No photo was added; the BlanketRun picture was used.'}{d.note ? ` Note: “${d.note}”` : ''}</p>
        {email && (viewer === 'SHELTER' || viewer === 'ADMIN') && (
          <div className={`flex flex-wrap items-center gap-2 ${email.status === 'SENT' ? 'text-emerald-800' : 'text-red-700'}`}>
            {email.status === 'SENT' ? <Mail className="h-3.5 w-3.5" aria-hidden /> : <MailWarning className="h-3.5 w-3.5" aria-hidden />}
            <span>{EMAIL_TEXT[email.status] || 'Email not sent yet'}{email.status === 'FAILED' && email.error ? `: ${email.error}` : ''}</span>
            {viewer === 'SHELTER' && email.status !== 'SENT' && (
              <Button size="sm" variant="outline" icon={RotateCw} loading={retrying} onClick={retry}>Retry email</Button>
            )}
          </div>
        )}
        {viewer === 'DONOR' && d.emailSent && <p className="text-sky-800">We also emailed you this photo with a thank-you note.</p>}
      </div>
    </div>
  );
}
