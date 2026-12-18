import { AlertTriangle } from 'lucide-react';
import { Button } from './ui';

export default function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-3 rounded-full bg-red-50 p-3 text-red-500"><AlertTriangle className="h-6 w-6" aria-hidden /></div>
      <p className="text-sm font-semibold text-navy-900">Could not load this</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{error?.message || 'Something went wrong.'}</p>
      {onRetry && <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
