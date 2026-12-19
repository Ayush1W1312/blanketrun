// Per shelter with an active need: delivered + on the way + still needed = total needed.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard, { DataTable } from './ChartCard';
import ChartLegend from './Legend';
import ChartTooltip from './ChartTooltip';
import { AXIS, SERIES, SURFACE, shortShelter } from './palette';

const KEYS = [
  { key: 'fulfilled', label: 'Delivered', color: SERIES.delivered },
  { key: 'onTheWay', label: 'On the way', color: SERIES.onTheWay },
  { key: 'stillNeeded', label: 'Still needed', color: SERIES.stillNeeded },
];

export default function DemandChart({ rows }) {
  const data = rows.slice(0, 10).map((r) => ({ ...r, label: shortShelter(r.name), id: String(r.shelterId) }));
  const table = (
    <DataTable
      rowKey="id"
      rows={data}
      columns={[
        { key: 'name', header: 'Shelter', render: (r) => `${shortShelter(r.name)}${r.verified ? '' : ' (unverified)'}` },
        { key: 'needed', header: 'Needed', numeric: true },
        ...KEYS.map((k) => ({ key: k.key, header: k.label, numeric: true })),
      ]}
    />
  );
  return (
    <ChartCard
      title="Shelter demand"
      subtitle={rows.length > 10 ? `Top 10 of ${rows.length} shelters by what is still needed` : 'Active needs: what has arrived, what is on the way, what is still missing'}
      table={table}
      empty={!data.length && <p className="py-10 text-center text-sm text-slate-500">No shelter has an open need right now.</p>}
    >
      <ChartLegend items={KEYS} />
      <div style={{ height: Math.max(160, data.length * 44 + 40) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barSize={20}>
            <CartesianGrid horizontal={false} stroke={AXIS.grid} />
            <XAxis type="number" allowDecimals={false} tick={{ fill: AXIS.tick, fontSize: 12 }} axisLine={{ stroke: AXIS.line }} tickLine={false} />
            <YAxis type="category" dataKey="label" width={170} tick={{ fill: AXIS.text, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
            {KEYS.map((k, i) => (
              <Bar key={k.key} dataKey={k.key} name={k.label} stackId="d" fill={k.color} stroke={SURFACE} strokeWidth={2} radius={i === KEYS.length - 1 ? [0, 4, 4, 0] : 0} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
