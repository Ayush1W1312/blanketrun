import { cn } from './cn';

/** Pass real numbers from the API only. `value` null/undefined shows a dash. */
export default function StatCard({ label, value, hint, icon: Icon, tone = 'navy', loading }) {
  const iconTone = {
    navy: 'bg-navy-100 text-navy-800',
    ice: 'bg-ice-100 text-ice-500',
    ember: 'bg-ember-50 text-ember-600',
    green: 'bg-emerald-50 text-emerald-600',
  }[tone];
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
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
    </div>
  );
}
