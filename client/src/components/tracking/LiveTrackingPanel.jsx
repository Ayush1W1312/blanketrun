// Card with the live map and the list, for donor, shelter, volunteer and admin.
import { Radio } from 'lucide-react';
import { Card, EmptyState, Spinner } from '../ui';
import LiveTrackingMap, { MapLegend } from './LiveTrackingMap';
import TrackingList from './TrackingList';
import { useNow, useTrackingFeed } from '../../lib/useTracking';

const MODE_TEXT = {
  connecting: 'Connecting…',
  live: 'Live updates on',
  polling: 'Live link lost: refreshing every 15 s',
  error: 'Live tracking is unavailable',
};

export function FeedMode({ mode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${mode === 'live' ? 'text-emerald-700' : mode === 'error' ? 'text-red-600' : 'text-amber-700'}`}>
      <Radio className="h-3.5 w-3.5" aria-hidden /> {MODE_TEXT[mode]}
    </span>
  );
}

/** feed: optional result of useTrackingFeed (when the page also needs the views). */
export default function LiveTrackingPanel({ role, title, subtitle, emptyTitle, emptyMessage, self = null, feed: given, height }) {
  const own = useTrackingFeed(!given);
  const feed = given || own;
  const now = useNow(5000);
  const { views, mode, loaded, clockOffset } = feed;

  return (
    <Card title={title} subtitle={subtitle} action={<FeedMode mode={mode} />} bodyClassName="p-0">
      {!loaded ? (
        <div className="flex justify-center py-10"><Spinner /></div>
      ) : !views.length && !self ? (
        <EmptyState icon={Radio} title={emptyTitle} message={emptyMessage} />
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="overflow-hidden lg:rounded-bl-xl">
            <LiveTrackingMap views={views} now={now} clockOffset={clockOffset} self={self} height={height} />
            <div className="border-t border-slate-100 px-5 py-3"><MapLegend showSelf={Boolean(self)} /></div>
          </div>
          <div className="max-h-[460px] overflow-y-auto border-t border-slate-100 lg:border-l lg:border-t-0">
            {views.length ? (
              <TrackingList views={views} now={now} clockOffset={clockOffset} role={role} self={self} />
            ) : (
              <p className="px-5 py-6 text-sm text-slate-500">{emptyMessage}</p>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
