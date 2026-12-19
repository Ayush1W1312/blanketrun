// Owner: M2. Explains the allocation algorithm (docs/allocation.md) in plain language,
// with live aggregate impact from /api/public/impact.
import ImpactNumbers, { useImpact } from '../../components/ImpactNumbers';
import TrendChart from '../../components/charts/TrendChart';
import { CATEGORY_LABEL } from '../../lib/constants';
const FACTORS = [
  { key: 'S', name: 'Shortage', weight: '35%', text: 'Unmet need compared with the number of people the shelter serves. 0% coverage scores highest.' },
  { key: 'P', name: 'Scale', weight: '30%', text: 'How large this shelter’s unmet need is compared with the largest unmet need right now.' },
  { key: 'U', name: 'Urgency', weight: '20%', text: 'Low 25, Medium 50, High 75, Critical 100. A cold-wave forecast adds up to +15.' },
  { key: 'T', name: 'Time since last delivery', weight: '15%', text: 'Grows over 14 days. A shelter that never received a delivery scores the maximum.' },
];

export default function Transparency() {
  const { data: impact } = useImpact();
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-navy-900">How BlanketRun decides who gets what</h1>
      <p className="mt-4 text-slate-600">
        No black box. Allocation is a fixed, rule-based formula. The same inputs always give the same result,
        and every recommendation comes with a plain-English reason. A human admin reviews and approves every allocation.
      </p>

      <div className="mt-8 rounded-xl bg-navy-900 p-5 font-mono text-sm text-ice-100">
        Priority = 0.35·S + 0.30·P + 0.20·U + 0.15·T
      </div>

      <dl className="mt-8 space-y-4">
        {FACTORS.map((f) => (
          <div key={f.key} className="rounded-xl border border-slate-200 bg-white p-5">
            <dt className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ice-100 font-semibold text-navy-800">{f.key}</span>
              <span className="font-semibold text-navy-900">{f.name}</span>
              <span className="ml-auto rounded-full bg-ember-50 px-2 py-0.5 text-xs font-medium text-ember-700">{f.weight}</span>
            </dt>
            <dd className="mt-2 text-sm text-slate-600">{f.text}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-12 text-xl font-semibold text-navy-900">From score to blankets</h2>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-slate-600">
        <li>Each shelter’s share is proportional to <em>priority × unmet need</em>.</li>
        <li>No shelter ever receives more than its unmet need; leftovers go to the others.</li>
        <li>Rounding uses the largest-remainder method so totals match available stock exactly.</li>
        <li>Stock is reserved atomically: the same blanket can never be promised to two shelters.</li>
        <li>Delivery counts only when the shelter confirms it with a one-time code.</li>
      </ul>

      {impact && (
        <section className="mt-14 space-y-6">
          <h2 className="text-xl font-semibold text-navy-900">Impact so far</h2>
          <ImpactNumbers impact={impact} />
          {Object.keys(impact.byCategory).length > 0 && (
            <p className="text-sm text-slate-600">
              {Object.entries(impact.byCategory).map(([c, q]) => `${q} ${CATEGORY_LABEL[c].toLowerCase()}`).join(' · ')}
            </p>
          )}
          <TrendChart rows={impact.trend} title="Deliveries, last 30 days" subtitle="Items confirmed by shelters each day" />
          <p className="text-xs text-slate-500">Aggregate numbers only. No names or personal details are published.</p>
        </section>
      )}
    </div>
  );
}
