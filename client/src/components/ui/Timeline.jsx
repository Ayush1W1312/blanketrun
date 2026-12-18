import { cn } from './cn';

/**
 * Vertical timeline. items: [{ key, title, description?, at?: Date|string, state: 'done'|'current'|'upcoming' }]
 */
export default function Timeline({ items }) {
  return (
    <ol className="relative space-y-6 border-l-2 border-slate-200 pl-6">
      {items.map((item) => (
        <li key={item.key} className="relative">
          <span
            className={cn(
              'absolute -left-[33px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white',
              item.state === 'done' && 'bg-emerald-500',
              item.state === 'current' && 'bg-ember-500',
              item.state === 'upcoming' && 'bg-slate-300',
            )}
            aria-hidden
          />
          <p className={cn('text-sm font-semibold', item.state === 'upcoming' ? 'text-slate-400' : 'text-navy-900')}>{item.title}</p>
          {item.description && <p className="mt-0.5 text-sm text-slate-600">{item.description}</p>}
          {item.at && <time className="mt-0.5 block text-xs text-slate-400">{new Date(item.at).toLocaleString()}</time>}
        </li>
      ))}
    </ol>
  );
}
