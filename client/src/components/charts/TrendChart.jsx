// Daily bars (days are discrete counts, so no smoothed line between them). Items delivered per day (confirmed with the shelter's code), last N days. One series: no legend.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { DataTable } from './ChartCard';
import ChartTooltip from './ChartTooltip';
import { AXIS, SERIES, fmtDay } from './palette';

export default function TrendChart({ rows, title = 'Deliveries, last 30 days', subtitle = 'Items confirmed by shelters each day' }) {
  const total = rows.reduce((s, r) => s + r.quantity, 0);
  const table = (
    <div className="max-h-72 overflow-y-auto">
      <DataTable
        rowKey="date"
        rows={[...rows].reverse().filter((r) => r.quantity > 0)}
        columns={[
          { key: 'date', header: 'Day', render: (r) => fmtDay(r.date) },
          { key: 'quantity', header: 'Items delivered', numeric: true },
        ]}
      />
    </div>
  );
  return (
    <ChartCard title={title} subtitle={`${subtitle} · ${total} in total`} table={table} empty={total === 0 && <p className="py-10 text-center text-sm text-slate-500">No confirmed deliveries in this period yet.</p>}>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke={AXIS.grid} />
            <XAxis dataKey="date" tickFormatter={fmtDay} interval={6} tick={{ fill: AXIS.tick, fontSize: 12 }} axisLine={{ stroke: AXIS.line }} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: AXIS.tick, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip labelFormatter={fmtDay} />} cursor={{ fill: AXIS.grid, fillOpacity: 0.6 }} />
            <Bar dataKey="quantity" name="Items delivered" fill={SERIES.delivered} maxBarSize={20} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
