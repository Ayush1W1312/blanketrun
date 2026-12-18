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

export function PageSpinner({ label = 'Loading' }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-slate-500">
      <Spinner size="lg" label={label} />
      <p className="text-sm">{label}...</p>
    </div>
  );
}
