import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { HeartHandshake, Home, Truck, UserPlus } from 'lucide-react';
import { Button, Input, cn, useToast } from '../../components/ui';
import { HOME_BY_ROLE, useAuth } from '../../context/AuthContext';
import AuthCard from './AuthCard';

const ROLES = [
  { value: 'DONOR', label: 'Donor', desc: 'Give blankets & warm clothes', icon: HeartHandshake },
  { value: 'SHELTER', label: 'Shelter', desc: 'Request what you need', icon: Home },
  { value: 'VOLUNTEER', label: 'Volunteer', desc: 'Deliver bundles', icon: Truck },
];

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole = ROLES.some((r) => r.value === params.get('role')) ? params.get('role') : 'DONOR';
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role: initialRole });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSubmitting(true);
    const body = { name: form.name, email: form.email, password: form.password, role: form.role };
    if (form.phone.trim()) body.phone = form.phone.trim();
    try {
      const user = await register(body);
      toast.success('Account created. Welcome to BlanketRun!');
      navigate(user.role === 'SHELTER' ? '/shelter/profile' : HOME_BY_ROLE[user.role], { replace: true });
    } catch (err) {
      if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Create your account"
      subtitle="Choose how you want to help."
      footer={
        <>
          Already registered? <Link to="/login" className="font-medium text-ember-600 hover:text-ember-700">Log in</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

        <fieldset>
          <legend className="mb-1.5 block text-sm font-medium text-slate-700">I am a</legend>
          <div className="grid grid-cols-3 gap-2">
            {ROLES.map((r) => {
              const Icon = r.icon;
              const active = form.role === r.value;
              return (
                <label
                  key={r.value}
                  className={cn(
                    'flex cursor-pointer flex-col items-center rounded-lg border p-3 text-center transition-colors',
                    active ? 'border-ember-500 bg-ember-50 ring-1 ring-ember-500' : 'border-slate-200 hover:border-slate-300',
                  )}
                >
                  <input type="radio" name="role" value={r.value} checked={active} onChange={onChange} className="sr-only" />
                  <Icon className={cn('h-5 w-5', active ? 'text-ember-600' : 'text-slate-500')} aria-hidden />
                  <span className="mt-1 text-sm font-medium text-navy-900">{r.label}</span>
                  <span className="mt-0.5 hidden text-xs text-slate-500 sm:block">{r.desc}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <Input label={form.role === 'SHELTER' ? 'Your name (shelter manager)' : 'Full name'} name="name" autoComplete="name" value={form.name} onChange={onChange} error={fieldErrors.name} required />
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={onChange} error={fieldErrors.email} required />
        <Input label="Password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters" value={form.password} onChange={onChange} error={fieldErrors.password} required />
        <Input label="Phone (optional)" name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={onChange} error={fieldErrors.phone} />
        {form.role === 'SHELTER' && (
          <p className="rounded-lg bg-ice-50 px-3 py-2 text-xs text-navy-800">
            After signing up you will add your shelter details. An admin verifies new shelters before they receive allocations.
          </p>
        )}
        <Button type="submit" className="w-full" size="lg" icon={UserPlus} loading={submitting}>Create account</Button>
      </form>
    </AuthCard>
  );
}
