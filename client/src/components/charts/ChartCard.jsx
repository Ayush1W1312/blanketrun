// Card for a chart with a "Show as table" toggle: every chart has a table view.
import { useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { Card } from '../ui';

export function DataTable({ columns, rows, rowKey }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            {columns.map((c) => (
              <th key={c.key} className={c.numeric ? 'px-3 py-2 text-right' : 'px-3 py-2'}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[rowKey]} className="border-b border-slate-100 last:border-0">
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? 'px-3 py-2 text-right tabular-nums' : 'px-3 py-2'}>{c.render ? c.render(r) : r[c.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ChartCard({ title, subtitle, table, children, empty }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card
      title={title}
      subtitle={subtitle}
      action={
        !empty && (
          <button
            type="button"
            onClick={() => setAsTable((t) => !t)}
            aria-pressed={asTable}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            {asTable ? <BarChart3 className="h-3.5 w-3.5" aria-hidden /> : <Table2 className="h-3.5 w-3.5" aria-hidden />}
            {asTable ? 'Show chart' : 'Show as table'}
          </button>
        )
      }
    >
      {empty || (asTable ? table : children)}
    </Card>
  );
}
