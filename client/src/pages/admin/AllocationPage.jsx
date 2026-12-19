// Owner: M3. Live priority ranking -> draft run -> edit -> approve (reserves stock, creates bundles).
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, CloudSnow, History, PackageCheck, RefreshCw, Scale, Sparkles, Trash2 } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { Badge, Button, Card, EmptyState, Modal, Table, cn, useToast } from '../../components/ui';
import { allocationsApi } from '../../api/allocations';
import useAsync from '../../lib/useAsync';
import { CATEGORIES, CATEGORY_LABEL, fmtDateTime } from '../../lib/constants';

const WEATHER_TEXT = {
  'open-meteo': 'Cold-wave boost from live Open-Meteo forecast',
  off: 'Weather boost is off (WEATHER_MODE=off)',
  unavailable: 'Weather service unavailable: no cold-wave boost applied',
};

function Scores({ line }) {
  const s = line.scores;
  return (
    <span className="text-xs text-slate-500" title="Shortage · Scale · Urgency · Time since delivery">
      S {Math.round(s.S)} · P {Math.round(s.P)} · U {Math.round(s.U)}
      {s.weatherBoost > 0 && <span className="text-sky-700"> (+{s.weatherBoost} cold)</span>} · T {Math.round(s.T)}
    </span>
  );
}

function PriorityCell({ line }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-navy-900">{line.priority}</span>
        <Badge status={line.priorityLabel}>{line.priorityLabel}</Badge>
      </div>
      <Scores line={line} />
    </div>
  );
}

const shelterName = (line) => line.shelterName || line.shelterId?.name || 'Shelter';

function PreviewCard({ category, preview, onGenerate, generating }) {
  const lines = preview.data?.lines || [];
  const stock = preview.data?.stock;
  const cols = [
    { key: 'rank', header: '#', render: (l) => <span className="text-slate-500">{l.rank}</span> },
    { key: 'shelter', header: 'Shelter', render: (l) => <span className="font-medium text-navy-900">{shelterName(l)}</span> },
    { key: 'unmet', header: 'Unmet', render: (l) => <span>{l.unmet}{l.pending > 0 && <span className="block text-xs text-slate-500">{l.pending} on the way</span>}</span> },
    { key: 'priority', header: 'Priority', render: (l) => <PriorityCell line={l} /> },
    { key: 'suggested', header: 'Would get', render: (l) => <span className="font-semibold">{l.suggestedQty}</span> },
    { key: 'why', header: 'Why', render: (l) => <span className="block max-w-md whitespace-normal text-xs text-slate-600">{l.explanation}</span> },
  ];
  return (
    <Card
      title="Live priority"
      subtitle={stock ? `${stock.available} ${CATEGORY_LABEL[category].toLowerCase()} available · ${lines.length} shelter${lines.length === 1 ? '' : 's'} with unmet need` : 'Ranking of verified shelters with an active need'}
      bodyClassName="p-0"
      action={
        <Button icon={Sparkles} onClick={onGenerate} loading={generating} disabled={!stock || stock.available === 0 || lines.length === 0}>
          Generate draft
        </Button>
      }
    >
      {preview.error ? (
        <ErrorState error={preview.error} onRetry={preview.reload} />
      ) : (
        <>
          {preview.data && (
            <p className="flex items-center gap-2 border-b border-slate-100 px-5 py-2 text-xs text-slate-500">
              <CloudSnow className="h-3.5 w-3.5" aria-hidden /> {WEATHER_TEXT[preview.data.weather.source]}
            </p>
          )}
          <Table
            columns={cols}
            rows={lines}
            rowKey="needRequestId"
            loading={preview.loading}
            empty={<EmptyState icon={Scale} title="Nothing to rank" message={`No verified shelter has an unmet ${CATEGORY_LABEL[category].toLowerCase()} need right now.`} />}
          />
        </>
      )}
    </Card>
  );
}

function DraftCard({ run, onChanged, onApproved }) {
  const toast = useToast();
  const [qty, setQty] = useState({});
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setQty(Object.fromEntries(run.lines.map((l) => [l.shelterId._id, String(l.finalQty)])));
  }, [run]);

  const stale = run.status === 'STALE';
  const available = run.currentStock?.available ?? 0;
  const values = run.lines.map((l) => ({ line: l, value: Number(qty[l.shelterId._id] ?? l.finalQty) }));
  const total = values.reduce((s, v) => s + (Number.isFinite(v.value) ? v.value : 0), 0);
  const invalid = values.some((v) => !Number.isInteger(v.value) || v.value < 0 || v.value > v.line.unmet);
  const dirty = values.some((v) => v.value !== v.line.finalQty);
  const overStock = total > available;

  const act = async (name, fn) => {
    setBusy(name);
    try {
      await fn();
    } catch (err) {
      toast.error(err);
      if (err.code === 'STALE_ALLOCATION' || err.code === 'ALREADY_PROCESSED') onChanged();
    } finally {
      setBusy('');
    }
  };

  const save = () =>
    act('save', async () => {
      await allocationsApi.updateLines(run._id, values.map((v) => ({ shelterId: v.line.shelterId._id, finalQty: v.value })));
      toast.success('Quantities saved');
      onChanged();
    });

  const approve = () =>
    act('approve', async () => {
      const res = await allocationsApi.approve(run._id);
      setConfirming(false);
      toast.success(`Approved: ${res.bundles.length} bundle${res.bundles.length === 1 ? '' : 's'} reserved`);
      onApproved(res);
    }).finally(() => setConfirming(false));

  const discard = () =>
    act('discard', async () => {
      await allocationsApi.discard(run._id);
      toast.success('Draft discarded');
      onChanged();
    });

  const cols = [
    { key: 'rank', header: '#', render: (l) => <span className="text-slate-500">{l.rank}</span> },
    { key: 'shelter', header: 'Shelter', render: (l) => <span className="font-medium text-navy-900">{shelterName(l)}</span> },
    { key: 'priority', header: 'Priority', render: (l) => <PriorityCell line={l} /> },
    { key: 'unmet', header: 'Unmet', render: (l) => l.unmet },
    { key: 'suggested', header: 'Suggested', render: (l) => l.suggestedQty },
    {
      key: 'final',
      header: 'Final',
      render: (l) => {
        const v = Number(qty[l.shelterId._id]);
        const bad = !Number.isInteger(v) || v < 0 || v > l.unmet;
        return (
          <input
            type="number"
            min={0}
            max={l.unmet}
            aria-label={`Final quantity for ${shelterName(l)}`}
            disabled={stale}
            value={qty[l.shelterId._id] ?? ''}
            onChange={(e) => setQty((q) => ({ ...q, [l.shelterId._id]: e.target.value }))}
            className={cn('h-9 w-20 rounded-lg border px-2 text-sm', bad ? 'border-red-400 bg-red-50' : 'border-slate-300')}
          />
        );
      },
    },
    { key: 'why', header: 'Why', render: (l) => <span className="block max-w-sm whitespace-normal text-xs text-slate-600">{l.explanation}</span> },
  ];

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          Draft run <Badge status={run.status}>{run.status}</Badge>
        </span>
      }
      subtitle={`Generated ${fmtDateTime(run.createdAt)} by ${run.generatedBy?.name || 'admin'} · stock at run ${run.stockAtRun}`}
      bodyClassName="p-0"
    >
      {stale && (
        <div className="flex items-start gap-3 border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Needs or stock changed after this draft was made ({run.statusHistory?.at(-1)?.note?.toLowerCase() || 'inputs changed'}). It can no longer be approved.
            Discard it and generate a new one.
          </span>
        </div>
      )}
      <Table columns={cols} rows={run.lines} rowKey="needRequestId" />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
        <p className={cn('text-sm', overStock ? 'text-red-600' : 'text-slate-600')}>
          Total <span className="font-semibold">{total}</span> of {available} available
          {overStock && ' · more than available stock'}
          {invalid && <span className="text-red-600"> · each quantity must be 0 to its unmet need</span>}
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" icon={Trash2} onClick={discard} loading={busy === 'discard'}>
            Discard
          </Button>
          {!stale && (
            <>
              <Button variant="outline" onClick={save} loading={busy === 'save'} disabled={!dirty || invalid || overStock}>
                Save edits
              </Button>
              <Button icon={CheckCircle2} onClick={() => setConfirming(true)} disabled={dirty || invalid || overStock || total === 0}>
                Approve &amp; reserve
              </Button>
            </>
          )}
        </div>
      </div>
      {dirty && !stale && <p className="px-5 pb-4 text-xs text-slate-500">Save your edits before approving.</p>}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Approve allocation?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button onClick={approve} loading={busy === 'approve'}>
              Approve
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This reserves <span className="font-semibold">{total} {CATEGORY_LABEL[run.category].toLowerCase()}</span> and creates{' '}
          {run.lines.filter((l) => l.finalQty > 0).length} bundles ready for volunteers. Reserved stock cannot be used by another run.
        </p>
      </Modal>
    </Card>
  );
}

function BundlesList({ bundles }) {
  if (!bundles?.length) return null;
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {bundles.map((b) => (
        <li key={b._id || b.bundleId} className="flex items-center justify-between px-4 py-2 text-sm">
          <span className="font-mono font-semibold text-navy-900">{b.code}</span>
          <span className="text-slate-600">{b.shelterId?.name || ''}</span>
          <span>{b.quantity}</span>
          {b.status && <Badge status={b.status}>{b.status}</Badge>}
        </li>
      ))}
    </ul>
  );
}

function RunModal({ id, onClose }) {
  const run = useAsync(() => allocationsApi.get(id), [id]);
  const r = run.data;
  return (
    <Modal open onClose={onClose} title="Allocation run" size="lg">
      {run.error && <ErrorState error={run.error} onRetry={run.reload} />}
      {!r && !run.error && <div role="status" className="space-y-2"><span className="sr-only">Loading…</span><div className="skeleton h-4 w-1/2" /><div className="skeleton h-4 w-3/4" /><div className="skeleton h-4 w-2/3" /></div>}
      {r && (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Badge status={r.status}>{r.status}</Badge>
            <span>{CATEGORY_LABEL[r.category]}</span>
            <span className="text-slate-500">Generated {fmtDateTime(r.createdAt)} by {r.generatedBy?.name}</span>
            {r.approvedAt && <span className="text-slate-500">Approved {fmtDateTime(r.approvedAt)} by {r.approvedBy?.name}</span>}
          </div>
          <p className="text-xs text-slate-500">{WEATHER_TEXT[r.weather?.source]}</p>
          <ul className="space-y-2">
            {r.lines.map((l) => (
              <li key={l.needRequestId} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-navy-900">#{l.rank} {shelterName(l)}</span>
                  <span>
                    <span className="font-semibold">{l.finalQty}</span>
                    <span className="text-slate-500"> / unmet {l.unmet}{l.finalQty !== l.suggestedQty && ` (suggested ${l.suggestedQty})`}</span>
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{l.explanation}</p>
              </li>
            ))}
          </ul>
          {r.bundles?.length > 0 && (
            <div>
              <h3 className="mb-2 font-semibold text-navy-900">Bundles</h3>
              <BundlesList bundles={r.bundles} />
            </div>
          )}
          <div>
            <h3 className="mb-2 font-semibold text-navy-900">History</h3>
            <ul className="space-y-1 text-xs text-slate-600">
              {r.statusHistory.map((h, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <li key={i}>
                  {fmtDateTime(h.at)} · <span className="font-medium">{h.status}</span>{h.note ? ` · ${h.note}` : ''}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function AllocationPage() {
  const toast = useToast();
  const [category, setCategory] = useState('BLANKET');
  const [tick, setTick] = useState(0);
  const [page, setPage] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [approved, setApproved] = useState(null);
  const [openRun, setOpenRun] = useState(null);
  const refresh = () => setTick((t) => t + 1);

  const preview = useAsync(() => allocationsApi.priority(category), [category, tick]);
  const latest = useAsync(async () => {
    const res = await allocationsApi.list({ category, limit: 1 });
    const top = res.data[0];
    return top && (top.status === 'DRAFT' || top.status === 'STALE') ? allocationsApi.get(top._id) : null;
  }, [category, tick]);
  const history = useAsync(() => allocationsApi.list({ category, page, limit: 8 }), [category, page, tick]);

  useEffect(() => {
    setApproved(null);
    setPage(1);
  }, [category]);

  const generate = async () => {
    setGenerating(true);
    try {
      await allocationsApi.generate(category);
      setApproved(null);
      toast.success('Draft generated. Review and approve it below.');
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setGenerating(false);
    }
  };

  const historyCols = useMemo(
    () => [
      { key: 'createdAt', header: 'Generated', render: (r) => fmtDateTime(r.createdAt) },
      { key: 'status', header: 'Status', render: (r) => <Badge status={r.status}>{r.status}</Badge> },
      { key: 'shelters', header: 'Shelters', render: (r) => r.shelters },
      { key: 'totalQty', header: 'Units', render: (r) => r.totalQty },
      { key: 'stock', header: 'Stock at run', render: (r) => r.stockAtRun },
      { key: 'by', header: 'By', render: (r) => r.generatedBy?.name || '-' },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Allocation" subtitle="Ranks shelters by shortage, scale, urgency and time since last delivery. You review, edit and approve." />

      <div role="tablist" aria-label="Item" className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={cn('rounded-full px-4 py-1.5 text-sm font-medium', category === c ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
          >
            {CATEGORY_LABEL[c]}
          </button>
        ))}
        <Button variant="ghost" size="sm" icon={RefreshCw} onClick={refresh} className="ml-auto">
          Refresh
        </Button>
      </div>

      {approved && (
        <Card
          title={
            <span className="flex items-center gap-2 text-emerald-700">
              <PackageCheck className="h-5 w-5" aria-hidden /> Approved: stock reserved
            </span>
          }
          subtitle="These bundles are ready for volunteers to claim."
          action={<Button variant="ghost" size="sm" onClick={() => setApproved(null)}>Dismiss</Button>}
        >
          <BundlesList bundles={approved.run.bundles} />
        </Card>
      )}

      {latest.error && <ErrorState error={latest.error} onRetry={latest.reload} />}
      {latest.data && <DraftCard run={latest.data} onChanged={refresh} onApproved={(res) => { setApproved(res); refresh(); }} />}

      {/* While a draft is open it already shows the ranking; the live preview returns once it is approved, discarded or stale. */}
      {latest.data?.status !== 'DRAFT' && <PreviewCard category={category} preview={preview} onGenerate={generate} generating={generating} />}

      <Card title="Runs" subtitle="Every draft, approval and discard is kept" bodyClassName="p-0">
        {history.error ? (
          <ErrorState error={history.error} onRetry={history.reload} />
        ) : (
          <>
            <Table
              columns={historyCols}
              rows={history.data?.data || []}
              loading={history.loading}
              onRowClick={(r) => setOpenRun(r._id)}
              empty={<EmptyState icon={History} title="No runs yet" message="Generate a draft to start." />}
            />
            <Pager meta={history.data?.meta} onPage={setPage} />
          </>
        )}
      </Card>

      {openRun && <RunModal id={openRun} onClose={() => setOpenRun(null)} />}
    </div>
  );
}
