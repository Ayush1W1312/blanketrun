import EmptyState from './EmptyState';

/**
 * columns: [{ key, header, render?: (row) => node, className? }]
 * rows: array of objects (rowKey picks the React key, default "_id")
 */
export default function Table({ columns, rows, rowKey = '_id', loading, empty, onRowClick }) {
  return (
    <div className="overflow-x-auto">
      <span className="sr-only" role="status">{loading ? 'Loading rows' : ''}</span>
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 ${c.className || ''}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {loading && rows.length === 0 ? (
            [0, 1, 2, 3].map((i) => (
              <tr key={`sk${i}`} aria-hidden>
                {columns.map((c, j) => (
                  <td key={c.key} className="px-4 py-3.5"><div className={`skeleton h-4 ${j === 0 ? 'w-24' : j % 2 ? 'w-32' : 'w-16'}`} /></td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>{empty || <EmptyState title="Nothing here yet" />}</td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={row[rowKey]}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={onRowClick ? 'cursor-pointer hover:bg-ice-50' : undefined}
              >
                {columns.map((c) => (
                  <td key={c.key} className={`whitespace-nowrap px-4 py-3 text-slate-700 ${c.className || ''}`}>
                    {c.render ? c.render(row) : row[c.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
