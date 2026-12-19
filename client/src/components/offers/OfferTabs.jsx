import { cn } from '../ui';

/** Pill tabs that map to an offer status filter. */
export default function OfferTabs({ tabs, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)} className={cn('rounded-full px-4 py-1.5 text-sm font-medium', value === t.key ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
