// Owner: M4. Every bundle: print its pickup QR, assign volunteers, cancel, and audit verifications.
import { useState } from 'react';
import { Copy, Download, Package, QrCode, UserMinus, UserPlus, XCircle } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import ErrorState from '../../components/ErrorState';
import Pager from '../../components/Pager';
import { BUNDLE_STATUS_TEXT, shortName } from '../../components/BundleCard';
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Table, cn, useToast } from '../../components/ui';
import { bundlesApi } from '../../api/bundles';
import { usersApi } from '../../api/users';
import useAsync from '../../lib/useAsync';
import { CATEGORY_LABEL, CATEGORY_OPTIONS, fmtDateTime } from '../../lib/constants';

const TABS = [
  { value: '', label: 'All' },
  { value: 'RESERVED', label: 'Reserved' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'PICKED_UP', label: 'On the way' },
  { value: 'CONFIRMED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function QrModal({ bundle, onClose }) {
  const toast = useToast();
  const qr = useAsync(() => bundlesApi.qr(bundle._id), [bundle._id]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(qr.data.payload);
      toast.success('Code text copied');
    } catch {
      toast.error('Copy is blocked here. Select the text and copy it.');
    }
  };
  return (
    <Modal open onClose={onClose} title={`Pickup QR · ${bundle.code}`} size="sm">
      {qr.error && <ErrorState error={qr.error} onRetry={qr.reload} />}
      {!qr.data && !qr.error && <p className="text-sm text-slate-500">Generating…</p>}
      {qr.data && (
        <div className="space-y-4 text-center">
          <img src={qr.data.qrDataUrl} alt={`Pickup QR for ${bundle.code}`} className="mx-auto h-64 w-64" />
          <p className="text-sm text-slate-600">
            Stick this on the bundle. Only the assigned volunteer can use it, once. Valid until {fmtDateTime(qr.data.expiresAt)}.
          </p>
          <textarea readOnly value={qr.data.payload} rows={3} aria-label="Pickup code text" className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[10px]" />
          <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" icon={Copy} onClick={copy}>
              Copy text
            </Button>
            <a href={qr.data.qrDataUrl} download={`${bundle.code}.png`}>
              <Button size="sm" icon={Download}>
                Download PNG
              </Button>
            </a>
          </div>
        </div>
      )}
    </Modal>
  );
}

function AssignModal({ bundle, onClose, onDone }) {
  const toast = useToast();
  const vols = useAsync(() => usersApi.list({ role: 'VOLUNTEER', limit: 100 }), []);
  const [volunteerId, setVolunteerId] = useState('');
  const [saving, setSaving] = useState(false);
  const options = (vols.data?.data || []).map((v) => ({
    value: v._id,
    label: `${shortName(v.name)}${v.isAvailable ? '' : ' (offline)'}`,
    disabled: !v.isAvailable,
  }));
  const save = async () => {
    setSaving(true);
    try {
      await bundlesApi.assign(bundle._id, volunteerId);
      toast.success(`${bundle.code} assigned`);
      onDone();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Assign ${bundle.code}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!volunteerId}>
            Assign
          </Button>
        </>
      }
    >
      {vols.error ? (
        <ErrorState error={vols.error} onRetry={vols.reload} />
      ) : (
        <Select label="Volunteer" placeholder={vols.loading ? 'Loading…' : 'Choose a volunteer'} options={options} value={volunteerId} onChange={(e) => setVolunteerId(e.target.value)} hint="Only volunteers who are available can be assigned." />
      )}
    </Modal>
  );
}

function CancelModal({ bundle, onClose, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await bundlesApi.cancel(bundle._id, reason.trim());
      toast.success(`${bundle.code} cancelled; ${bundle.quantity} back in stock`);
      onDone();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Cancel ${bundle.code}?`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="danger" onClick={save} loading={saving} disabled={reason.trim().length < 3}>
            Cancel bundle
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          {bundle.quantity} {CATEGORY_LABEL[bundle.category].toLowerCase()} go back to available stock and can be allocated again. The shelter and volunteer are notified.
        </p>
        <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} required />
      </div>
    </Modal>
  );
}

function DetailModal({ id, onClose }) {
  const b = useAsync(() => bundlesApi.get(id), [id]);
  const d = b.data;
  return (
    <Modal open onClose={onClose} title={d ? `Bundle ${d.code}` : 'Bundle'} size="lg">
      {b.error && <ErrorState error={b.error} onRetry={b.reload} />}
      {!d && !b.error && <div role="status" className="space-y-2"><span className="sr-only">Loading…</span><div className="skeleton h-4 w-1/2" /><div className="skeleton h-4 w-3/4" /><div className="skeleton h-4 w-2/3" /></div>}
      {d && (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Badge status={d.status}>{d.status}</Badge>
            <span>
              {d.quantity} {CATEGORY_LABEL[d.category].toLowerCase()} → {shortName(d.shelterId?.name)}
            </span>
            {d.volunteerId && <span className="text-slate-500">Volunteer: {shortName(d.volunteerId.name)}</span>}
          </div>
          <div>
            <h3 className="mb-2 font-semibold text-navy-900">History</h3>
            <ul className="space-y-1 text-xs text-slate-600">
              {d.statusHistory.map((h, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <li key={i}>
                  {fmtDateTime(h.at)} · <span className="font-medium">{h.status}</span>
                  {h.by?.name ? ` · ${shortName(h.by.name)}` : ''}
                  {h.note ? ` · ${h.note}` : ''}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 font-semibold text-navy-900">Verification attempts</h3>
            {d.verificationLogs.length === 0 ? (
              <p className="text-xs text-slate-500">None yet.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {d.verificationLogs.map((l) => (
                  <li key={l._id} className={cn(l.success ? 'text-emerald-700' : 'text-red-600')}>
                    {fmtDateTime(l.createdAt)} · {l.type} · {l.success ? 'OK' : l.reason} · {shortName(l.actorId?.name)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function BundlesPage() {
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null); // { kind, bundle }
  const toast = useToast();
  const list = useAsync(
    () => bundlesApi.list({ page, limit: 15, ...(status ? { status } : {}), ...(category ? { category } : {}) }),
    [page, status, category],
  );
  const close = () => setModal(null);
  const done = () => {
    setModal(null);
    list.reload();
  };

  const unassign = async (b) => {
    try {
      await bundlesApi.unassign(b._id);
      toast.success(`${b.code} is open again`);
      list.reload();
    } catch (err) {
      toast.error(err);
    }
  };

  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };

  const cols = [
    { key: 'code', header: 'Bundle', render: (b) => <span className="font-mono font-semibold text-navy-900">{b.code}</span> },
    { key: 'item', header: 'Items', render: (b) => `${b.quantity} ${CATEGORY_LABEL[b.category].toLowerCase()}` },
    { key: 'shelter', header: 'Shelter', render: (b) => shortName(b.shelterId?.name) },
    { key: 'volunteer', header: 'Volunteer', render: (b) => shortName(b.volunteerId?.name) || <span className="text-slate-400">-</span> },
    {
      key: 'status',
      header: 'Status',
      render: (b) => (
        <span title={BUNDLE_STATUS_TEXT[b.status]}>
          <Badge status={b.status}>{b.status.replace('_', ' ')}</Badge>
        </span>
      ),
    },
    { key: 'updatedAt', header: 'Updated', render: (b) => fmtDateTime(b.updatedAt) },
    {
      key: 'actions',
      header: '',
      render: (b) => (
        <div className="flex justify-end gap-1">
          {['RESERVED', 'ASSIGNED'].includes(b.status) && (
            <Button size="sm" variant="ghost" icon={QrCode} onClick={stop(() => setModal({ kind: 'qr', bundle: b }))}>
              QR
            </Button>
          )}
          {b.status === 'RESERVED' && (
            <Button size="sm" variant="ghost" icon={UserPlus} onClick={stop(() => setModal({ kind: 'assign', bundle: b }))}>
              Assign
            </Button>
          )}
          {b.status === 'ASSIGNED' && (
            <Button size="sm" variant="ghost" icon={UserMinus} onClick={stop(() => unassign(b))}>
              Unassign
            </Button>
          )}
          {['RESERVED', 'ASSIGNED'].includes(b.status) && (
            <Button size="sm" variant="ghost" icon={XCircle} className="text-red-600" onClick={stop(() => setModal({ kind: 'cancel', bundle: b }))}>
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Bundles" subtitle="Created when an allocation is approved. Click a row for its history and verification log." />
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Status" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.value || 'all'}
              type="button"
              role="tab"
              aria-selected={status === t.value}
              onClick={() => {
                setStatus(t.value);
                setPage(1);
              }}
              className={cn('rounded-full px-4 py-1.5 text-sm font-medium', status === t.value ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="ml-auto w-40">
          <Select
            aria-label="Item filter"
            placeholder="All items"
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>
      <Card bodyClassName="p-0">
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : (
          <>
            <Table
              columns={cols}
              rows={list.data?.data || []}
              loading={list.loading}
              onRowClick={(b) => setModal({ kind: 'detail', bundle: b })}
              empty={<EmptyState icon={Package} title="No bundles" message="Approve an allocation to create bundles." />}
            />
            <Pager meta={list.data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
      {modal?.kind === 'qr' && <QrModal bundle={modal.bundle} onClose={close} />}
      {modal?.kind === 'assign' && <AssignModal bundle={modal.bundle} onClose={close} onDone={done} />}
      {modal?.kind === 'cancel' && <CancelModal bundle={modal.bundle} onClose={close} onDone={done} />}
      {modal?.kind === 'detail' && <DetailModal id={modal.bundle._id} onClose={close} />}
    </div>
  );
}
