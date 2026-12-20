// Volunteer's explicit location-sharing switch with honest status.
import { useEffect } from 'react';
import { LocateFixed, LocateOff, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import { Button, Card } from '../ui';
import { dismissNotice, refresh, start, stop, useLocationSharing } from '../../lib/locationSharing';
import { ago, useNow } from '../../lib/useTracking';

const PERMISSION_TEXT = {
  granted: 'Allowed',
  prompt: 'Will ask when you start',
  unknown: 'Will ask when you start',
  denied: 'Blocked in browser settings',
  unsupported: 'Not supported by this browser',
};

export default function SharingControl({ activeCount }) {
  const s = useLocationSharing();
  const now = useNow(5000);
  useEffect(() => {
    refresh();
  }, []);
  const paused = !s.sharing && s.serverSharing;
  const noTask = activeCount === 0;
  const fresh = s.lastSentAt && now - new Date(s.lastSentAt).getTime() < 60000;

  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${s.sharing ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
            {s.sharing ? <LocateFixed className="h-6 w-6" aria-hidden /> : <LocateOff className="h-6 w-6" aria-hidden />}
          </span>
          <div className="space-y-1">
            <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
              {s.sharing ? 'Sharing your live location' : paused ? 'Location sharing paused' : 'Location sharing is off'}
              {s.sharing && fresh && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> LIVE
                </span>
              )}
            </p>
            <p className="text-sm text-slate-500">
              {s.sharing
                ? 'The shelter or NGO and the donors of the items you carry can see where you are until delivery is confirmed.'
                : paused
                  ? 'The page was reloaded, so your phone stopped sending. Resume or stop sharing.'
                  : 'Off by default. When on, only the shelter or NGO and the donors of your current deliveries (and admins) can see you. It stops by itself after delivery.'}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pt-1 text-xs text-slate-600">
              <dt className="text-slate-400">Permission</dt>
              <dd>{PERMISSION_TEXT[s.permission] || s.permission}</dd>
              <dt className="text-slate-400">Last sent</dt>
              <dd>{s.lastSentAt ? `${ago(s.lastSentAt, now)}` : 'Not yet'}{s.lastFix ? ` · accuracy ±${s.lastFix.accuracy} m` : ''}</dd>
            </dl>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          {s.sharing || paused ? (
            <>
              {paused && <Button onClick={start} loading={s.starting} icon={LocateFixed}>Resume</Button>}
              <Button variant="outline" onClick={stop} icon={LocateOff}>Stop sharing</Button>
            </>
          ) : (
            <Button onClick={start} loading={s.starting} disabled={!s.supported || noTask} icon={LocateFixed} size="lg">
              Start sharing location
            </Button>
          )}
        </div>
      </div>
      {noTask && !s.sharing && !paused && <p className="mt-3 text-xs text-slate-500">Claim a delivery task or accept an NGO pickup first. Sharing is only possible while a delivery is in progress.</p>}
      {(s.error || s.notice || s.gpsProblem || s.netProblem) && (
        <div className={`mt-4 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${s.error ? 'bg-red-50 text-red-700' : s.notice ? 'bg-sky-50 text-sky-800' : 'bg-amber-50 text-amber-800'}`}>
          {s.notice && !s.error ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
          <span className="flex-1">{s.error || s.notice || s.gpsProblem || s.netProblem}</span>
          {(s.error || s.notice) && (
            <button type="button" onClick={dismissNotice} className="text-current opacity-60 hover:opacity-100" aria-label="Dismiss"><X className="h-4 w-4" /></button>
          )}
        </div>
      )}
    </Card>
  );
}
