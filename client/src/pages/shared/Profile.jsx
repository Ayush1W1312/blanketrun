import { useState } from 'react';
import { Save } from 'lucide-react';
import { PageHeader } from '../../components/PlannedPage';
import { Button, Card, Input, useToast } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { usersApi } from '../../api/users';
import { ROLE_LABEL } from '../../layouts/navConfig';

export default function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    const body = {};
    if (form.name !== user.name) body.name = form.name;
    if (form.phone.trim() && form.phone.trim() !== (user.phone || '')) body.phone = form.phone.trim();
    if (Object.keys(body).length === 0) {
      toast.info('Nothing to save');
      return;
    }
    setSaving(true);
    try {
      const updated = await usersApi.updateMe(body);
      setUser(updated);
      toast.success('Profile updated');
    } catch (err) {
      if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
      } else toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="My profile" subtitle={`${ROLE_LABEL[user.role]} account · ${user.email}`} />
      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          <Input label="Name" name="name" value={form.name} onChange={onChange} error={errors.name} required />
          <Input label="Phone" name="phone" type="tel" value={form.phone} onChange={onChange} error={errors.phone} />
          <Input label="Email" value={user.email} disabled hint="Email cannot be changed." />
          <div className="flex justify-end">
            <Button type="submit" icon={Save} loading={saving}>Save changes</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
