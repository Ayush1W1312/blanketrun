// Stock per item: available / reserved (on the way) / distributed (delivered), stacked.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { DataTable } from './ChartCard';
import ChartLegend from './Legend';
import ChartTooltip from './ChartTooltip';
import { AXIS, SERIES, SURFACE } from './palette';
import { CATEGORY_LABEL } from '../../lib/constants';

const KEYS = [
  { key: 'available', label: 'Available', color: SERIES.available },
  { key: 'reserved', label: 'Reserved (on the way)', color: SERIES.onTheWay },
  { key: 'distributed', label: 'Delivered', color: SERIES.delivered },
];

export default function StockChart({ rows }) {
  const data = rows.map((r) => ({ ...r, label: CATEGORY_LABEL[r.category] }));
  const empty = data.every((r) => r.available + r.reserved + r.distributed === 0);
  const table = (
    <DataTable
      rowKey="category"
      rows={data}
      columns={[
        { key: 'label', header: 'Item' },
        ...KEYS.map((k) => ({ key: k.key, header: k.label, numeric: true })),
        { key: 'total', header: 'Total received', numeric: true, render: (r) => r.available + r.reserved + r.distributed },
      ]}
    />
  );
  return (
    <ChartCard title="Stock by item" subtitle="Every unit received, by where it is now" table={table} empty={empty && <p className="py-10 text-center text-sm text-slate-500">No stock received yet.</p>}>
      <ChartLegend items={KEYS} />
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barSize={20}>
            <CartesianGrid horizontal={false} stroke={AXIS.grid} />
            <XAxis type="number" allowDecimals={false} tick={{ fill: AXIS.tick, fontSize: 12 }} axisLine={{ stroke: AXIS.line }} tickLine={false} />
            <YAxis type="category" dataKey="label" width={100} tick={{ fill: AXIS.text, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
            {KEYS.map((k, i) => (
              <Bar key={k.key} dataKey={k.key} name={k.label} stackId="s" fill={k.color} stroke={SURFACE} strokeWidth={2} radius={i === KEYS.length - 1 ? [0, 4, 4, 0] : 0} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
