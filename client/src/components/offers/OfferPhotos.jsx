// Offer photos are fetched with the auth header and shown from object URLs.
import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { offersApi } from '../../api/offers';

export default function OfferPhotos({ offer, size = 'h-20 w-20' }) {
  const ids = offer.photos || [];
  const [urls, setUrls] = useState({});
  const [failed, setFailed] = useState({});

  useEffect(() => {
    let alive = true;
    const made = [];
    ids.forEach((pid) => {
      offersApi
        .photo(offer._id, pid)
        .then((blob) => {
          const u = URL.createObjectURL(blob);
          made.push(u);
          if (alive) setUrls((m) => ({ ...m, [pid]: u }));
          else URL.revokeObjectURL(u);
        })
        .catch(() => alive && setFailed((m) => ({ ...m, [pid]: true })));
    });
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer._id, ids.join(',')]);

  if (!ids.length) return <p className="text-xs text-slate-500">No photos</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {ids.map((pid, i) =>
        urls[pid] ? (
          <a key={pid} href={urls[pid]} target="_blank" rel="noreferrer" title="Open photo">
            <img src={urls[pid]} alt={`Offer photo ${i + 1}`} className={`${size} rounded-lg object-cover ring-1 ring-slate-200`} />
          </a>
        ) : (
          <div key={pid} className={`${size} flex items-center justify-center rounded-lg bg-slate-100 text-slate-400`}>
            {failed[pid] ? <ImageOff className="h-5 w-5" aria-label="Photo could not load" /> : <span className="text-[10px]">Loading</span>}
          </div>
        ),
      )}
    </div>
  );
}
