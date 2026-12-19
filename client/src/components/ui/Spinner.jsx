import { cn } from './cn';

const SIZES = { sm: 'h-4 w-4 border-2', md: 'h-6 w-6 border-2', lg: 'h-10 w-10 border-[3px]' };

export default function Spinner({ size = 'md', className, label }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <span className={cn('animate-spin rounded-full border-current border-r-transparent text-ice-500', SIZES[size], className)} />
      <span className="sr-only">{label || 'Loading'}</span>
    </span>
  );
}

/** Skeleton lines for a block of content (cards, lists). */
export function Skeleton({ className }) {
  return <div aria-hidden className={cn('skeleton', className)} />;
}

/**
 * Page/section loading state: a content-shaped skeleton (heading, stat row, list) instead of a
 * bare spinner, with the label kept for screen readers. `compact` is for modals and panels.
 */
export function PageSpinner({ label = 'Loading', compact = false }) {
  return (
    <div role="status" aria-live="polite" className={cn('w-full', compact ? 'space-y-3 py-2' : 'space-y-6 py-2')}>
      <span className="sr-only">{label}…</span>
      {!compact && (
        <>
          <div className="space-y-2">
            <Skeleton className="h-7 w-64 max-w-[70%]" />
            <Skeleton className="h-4 w-96 max-w-[90%]" />
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
        </>
      )}
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
            <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="hidden h-8 w-24 sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
