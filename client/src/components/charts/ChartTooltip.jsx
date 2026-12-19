// Tooltip body for Recharts: names and numbers in text colours, colour only in the swatch.
export default function ChartTooltip({ active, payload, label, labelFormatter, unit = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-slate-900">{labelFormatter ? labelFormatter(label) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-700">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color || p.fill || p.stroke }} aria-hidden />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-slate-900">{p.value}{unit}</span>
        </p>
      ))}
    </div>
  );
}
