// Owner: M1. Stock per category and the append-only ledger.
import { useState } from 'react';
import { History, SlidersHorizontal, Warehouse } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Table, useToast } from '../../components/ui';
import { inventoryApi } from '../../api/inventory';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, CATEGORY_OPTIONS, fmtDateTime } from '../../lib/constants';

const TYPE_TONE = { DONATION_IN: 'success', RESERVE: 'info', RELEASE: 'warning', DISTRIBUTE: 'accent', ADJUST: 'neutral' };
const TYPE_OPTIONS = ['DONATION_IN', 'RESERVE', 'RELEASE', 'DISTRIBUTE', 'ADJUST'].map((t) => ({ value: t, label: t.replace('_', ' ') }));

function AdjustModal({ onClose, onDone }) {
  const toast = useToast();
  const [form, setForm] = useState({ category: 'BLANKET', delta: '', note: '' });
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    const delta = Number(form.delta);
    if (!Number.isInteger(delta) || delta === 0) return toast.error('Enter a whole number, positive to add or negative to remove');
    if (form.note.trim().length < 3) return toast.error('A note is required for every adjustment');
    setSaving(true);
    try {
      await inventoryApi.adjust({ category: form.category, delta, note: form.note.trim() });
      toast.success('Inventory adjusted and logged');
      onDone();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
    return undefined;
  };
  return (
    <Modal open onClose={onClose} title="Manual adjustment" size="sm" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={saving}>Save adjustment</Button></>}>
      <div className="space-y-4">
        <Select label="Item" options={CATEGORY_OPTIONS} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
        <Input label="Change" type="number" value={form.delta} onChange={(e) => setForm((f) => ({ ...f, delta: e.target.value }))} hint="e.g. 5 to add, -3 to remove damaged items" />
        <Input label="Reason" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} required />
      </div>
    </Modal>
  );
}

export default function InventoryPage() {
  const stock = useAsync(() => inventoryApi.list(), []);
  const [filter, setFilter] = useState({ category: '', type: '' });
  const [page, setPage] = useState(1);
  const ledger = useAsync(() => inventoryApi.ledger({ page, limit: 15, ...(filter.category ? { category: filter.category } : {}), ...(filter.type ? { type: filter.type } : {}) }), [page, filter.category, filter.type]);
  const [adjusting, setAdjusting] = useState(false);

  const stockCols = [
    { key: 'category', header: 'Item', render: (r) => <span className="font-medium text-navy-900">{CATEGORY_LABEL[r.category]}</span> },
    { key: 'available', header: 'Available', render: (r) => <span className="font-semibold text-emerald-700">{r.available}</span> },
    { key: 'reserved', header: 'Reserved', render: (r) => r.reserved },
    { key: 'distributed', header: 'Distributed', render: (r) => r.distributed },
    { key: 'total', header: 'Total received', render: (r) => r.available + r.reserved + r.distributed },
  ];
  const ledgerCols = [
    { key: 'createdAt', header: 'When', render: (e) => fmtDateTime(e.createdAt) },
    { key: 'type', header: 'Movement', render: (e) => <Badge tone={TYPE_TONE[e.type]}>{e.type.replace('_', ' ')}</Badge> },
    { key: 'category', header: 'Item', render: (e) => CATEGORY_LABEL[e.category] },
    { key: 'quantity', header: 'Qty', render: (e) => <span className={e.quantity < 0 ? 'text-red-600' : ''}>{e.quantity > 0 && e.type === 'ADJUST' ? '+' : ''}{e.quantity}</span> },
    { key: 'ref', header: 'Reference', render: (e) => <span className="text-xs text-slate-500">{e.refType}{e.refId ? ` · ${String(e.refId).slice(-6)}` : ''}</span> },
    { key: 'actor', header: 'By', render: (e) => e.actorId?.name || '-' },
    { key: 'note', header: 'Note', render: (e) => <span className="whitespace-normal text-xs text-slate-500">{e.note}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Inventory" subtitle="Every unit is accounted for: each movement has a ledger entry." action={<Button variant="outline" icon={SlidersHorizontal} onClick={() => setAdjusting(true)}>Adjust</Button>} />
      <Card title="Stock" bodyClassName="p-0">
        {stock.error ? <ErrorState error={stock.error} onRetry={stock.reload} /> : (
          <Table columns={stockCols} rows={stock.data || []} rowKey="category" loading={stock.loading} empty={<EmptyState icon={Warehouse} title="No stock yet" />} />
        )}
      </Card>
      <Card
        title="Ledger"
        subtitle="Append-only audit trail"
        bodyClassName="p-0"
        action={
          <div className="flex gap-2">
            <div className="w-36"><Select aria-label="Item filter" placeholder="All items" options={CATEGORY_OPTIONS} value={filter.category} onChange={(e) => { setFilter((f) => ({ ...f, category: e.target.value })); setPage(1); }} /></div>
            <div className="w-36"><Select aria-label="Movement filter" placeholder="All movements" options={TYPE_OPTIONS} value={filter.type} onChange={(e) => { setFilter((f) => ({ ...f, type: e.target.value })); setPage(1); }} /></div>
          </div>
        }
      >
        {ledger.error ? <ErrorState error={ledger.error} onRetry={ledger.reload} /> : (
          <>
            <Table columns={ledgerCols} rows={ledger.data?.data || []} loading={ledger.loading} empty={<EmptyState icon={History} title="No movements yet" />} />
            <Pager meta={ledger.data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
      {adjusting && <AdjustModal onClose={() => setAdjusting(false)} onDone={() => { setAdjusting(false); stock.reload(); ledger.reload(); }} />}
    </div>
  );
}
