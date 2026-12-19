import { Star } from 'lucide-react';

/** Read-only star rating; the number is always shown too, so it is never conveyed by colour/shape alone. */
export default function Stars({ value, count, size = 'h-4 w-4' }) {
  if (value == null) return <span className="text-xs text-slate-500">No ratings yet</span>;
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Rated ${value} out of 5${count != null ? ` from ${count} review${count === 1 ? '' : 's'}` : ''}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} aria-hidden />
      ))}
      <span className="ml-1 text-xs font-medium text-slate-700">{value}{count != null && <span className="font-normal text-slate-500"> ({count})</span>}</span>
    </span>
  );
}
