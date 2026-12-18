import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { Button, Input, useToast } from '../../components/ui';
import { HOME_BY_ROLE, useAuth } from '../../context/AuthContext';
import AuthCard from './AuthCard';

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(form.email, form.password);
      toast.success(`Welcome back, ${user.name}`);
      const from = location.state?.from;
      navigate(from && from.startsWith(HOME_BY_ROLE[user.role]) ? from : HOME_BY_ROLE[user.role], { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Log in to BlanketRun"
      subtitle="Donors, shelters, volunteers and admins all sign in here."
      footer={
        <>
          New here? <Link to="/register" className="font-medium text-ember-600 hover:text-ember-700">Create an account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={onChange} required />
        <Input label="Password" name="password" type="password" autoComplete="current-password" value={form.password} onChange={onChange} required />
        <Button type="submit" className="w-full" size="lg" icon={LogIn} loading={submitting}>Log in</Button>
      </form>
    </AuthCard>
  );
}
