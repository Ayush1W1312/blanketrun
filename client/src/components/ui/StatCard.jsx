import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from './cn';

/** Pass real numbers from the API only. `value` null/undefined shows a dash. */
/** With `to`, the whole card is a link (e.g. Certificates -> /donor/certificates). */
export default function StatCard({ label, value, hint, icon: Icon, tone = 'navy', loading, to }) {
  const iconTone = {
    navy: 'bg-navy-100 text-navy-800',
    ice: 'bg-ice-100 text-ice-500',
    ember: 'bg-ember-50 text-ember-600',
    green: 'bg-emerald-50 text-emerald-600',
  }[tone];
  const Wrapper = to ? Link : 'div';
  return (
    <Wrapper {...(to ? { to } : {})} className={cn('block rounded-xl border border-slate-200 bg-white p-5 shadow-sm', to && 'group transition hover:border-ember-500 hover:shadow-md focus-visible:border-ember-500')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          {loading ? (
            <div className="mt-2 h-8 w-20 animate-pulse rounded bg-slate-100" />
          ) : (
            <p className="mt-1 text-3xl font-semibold tracking-tight text-navy-900">{value ?? '-'}</p>
          )}
        </div>
        {Icon && (
          <div className={cn('rounded-lg p-2.5', iconTone)}>
            <Icon className="h-5 w-5" aria-hidden />
          </div>
        )}
      </div>
      {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
      {to && <p className="mt-2 inline-flex items-center gap-0.5 text-xs font-medium text-ember-600 group-hover:text-ember-700">View all<ChevronRight className="h-3.5 w-3.5" aria-hidden /></p>}
    </Wrapper>
  );
}
