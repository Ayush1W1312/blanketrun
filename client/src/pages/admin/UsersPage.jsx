// Owner: M1. Live: GET /api/users?role=&page=&limit=
import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import { Badge, Button, Card, EmptyState, Select, Table, useToast } from '../../components/ui';
import { usersApi } from '../../api/users';
import { ROLE_LABEL } from '../../layouts/navConfig';

const ROLE_OPTIONS = Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }));
const LIMIT = 20;

export default function UsersPage() {
  const toast = useToast();
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    usersApi
      .list({ page, limit: LIMIT, ...(role ? { role } : {}) })
      .then(({ data, meta: m }) => {
        if (cancelled) return;
        setRows(data);
        setMeta(m);
      })
      .catch((err) => !cancelled && toast.error(err))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [role, page, toast]);

  const columns = [
    { key: 'name', header: 'Name', render: (u) => <span className="font-medium text-navy-900">{u.name}</span> },
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Role', render: (u) => <Badge tone="info">{ROLE_LABEL[u.role]}</Badge> },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <div className="flex gap-1.5">
          {!u.isActive && <Badge tone="danger">Disabled</Badge>}
          {u.role === 'VOLUNTEER' && <Badge tone={u.isAvailable ? 'success' : 'neutral'}>{u.isAvailable ? 'Available' : 'Offline'}</Badge>}
          {u.isSeed && <Badge tone="neutral">Seed data</Badge>}
        </div>
      ),
    },
    { key: 'createdAt', header: 'Joined', render: (u) => new Date(u.createdAt).toLocaleDateString() },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Users" subtitle={meta ? `${meta.total} accounts` : 'All accounts on the platform'} />
      <Card
        bodyClassName="p-0"
        title="Accounts"
        action={
          <div className="w-44">
            <Select
              aria-label="Filter by role"
              placeholder="All roles"
              options={ROLE_OPTIONS}
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
            />
          </div>
        }
      >
        <Table columns={columns} rows={rows} loading={loading} empty={<EmptyState icon={Users} title="No users found" />} />
        {meta && meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-600">
            <span>Page {meta.page} of {meta.totalPages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
