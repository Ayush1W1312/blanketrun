import { cn } from './cn';

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  info: 'bg-ice-100 text-navy-800 ring-ice-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200',
  danger: 'bg-red-50 text-red-700 ring-red-200',
  accent: 'bg-ember-50 text-ember-700 ring-ember-100',
};

/** Consistent colour for every status/label used in the app. */
export const STATUS_TONE = {
  // donations
  PENDING: 'warning',
  VERIFIED: 'success',
  REJECTED: 'danger',
  // needs
  OPEN: 'info',
  PARTIALLY_FULFILLED: 'warning',
  FULFILLED: 'success',
  // allocation runs
  DRAFT: 'info',
  APPROVED: 'success',
  DISCARDED: 'neutral',
  STALE: 'warning',
  // bundles
  RESERVED: 'info',
  ASSIGNED: 'accent',
  PICKED_UP: 'warning',
  CONFIRMED: 'success',
  CANCELLED: 'neutral',
  // direct offers
  ACCEPTED: 'success',
  PICKUP_SCHEDULED: 'info',
  COLLECTOR_ASSIGNED: 'accent',
  COLLECTED: 'warning',
  COMPLETED: 'success',
  ACTION_REQUIRED: 'danger',
  EXPIRED: 'neutral',
  // disputes
  OPEN_DISPUTE: 'danger',
  RESOLVED: 'success',
  DISMISSED: 'neutral',
  // NGO availability
  ACCEPTING: 'success',
  PAUSED: 'warning',
  NOT_ACCEPTING: 'neutral',
  // urgency / priority
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  CRITICAL: 'danger',
};

export default function Badge({ tone, status, className, children }) {
  const t = tone || STATUS_TONE[status] || 'neutral';
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[t], className)}>
      {children ?? (status ? status.replace(/_/g, ' ') : null)}
    </span>
  );
}
