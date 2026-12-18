import { Hammer } from 'lucide-react';
import { Card, EmptyState } from './ui';

/**
 * Honest placeholder for a page whose feature is not built yet. The page's
 * owner replaces the page file (not App.jsx) when implementing it.
 */
export default function PlannedPage({ title, description, owner, phase }) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} />
      <Card>
        <EmptyState
          icon={Hammer}
          title="Not built yet"
          message={`${description} This page arrives in ${phase} (owner: ${owner}).`}
        />
      </Card>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
