import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FlaskConical, LogIn } from 'lucide-react';
import { Button, Input, useToast } from '../../components/ui';
import { HOME_BY_ROLE, useAuth } from '../../context/AuthContext';
import AuthCard from './AuthCard';

// Development builds only: the seeded sample accounts (npm run seed). Never rendered in a production build,
// and the password itself is never shown: it is SEED_DEFAULT_PASSWORD in server/.env.
const DEMO_ACCOUNTS = [
  { role: 'Donor', email: 'donor1@seed.blanketrun', note: 'Ayush Gusain: certificates, urgent pickup' },
  { role: 'Donor', email: 'donor2@seed.blanketrun', note: 'Clean donor' },
  { role: 'NGO (Dehradun)', email: 'ngo.doon@seed.blanketrun', note: 'Doon Winter Relief Trust: new offer, pickup in progress' },
  { role: 'NGO (Dehradun)', email: 'ngo.rajpur@seed.blanketrun', note: 'Rajpur Road Seva Samiti' },
  { role: 'NGO (Dehradun)', email: 'ngo.rispana@seed.blanketrun', note: 'Rispana Night Shelter: 3 failed pickups' },
  { role: 'Shelter (Delhi)', email: 'sheltera@seed.blanketrun', note: 'Shelter A, Kashmere Gate' },
  { role: 'Shelter (Delhi)', email: 'shelterb@seed.blanketrun', note: 'Shelter B, Sarai Kale Khan' },
  { role: 'Shelter (Delhi)', email: 'shelterc@seed.blanketrun', note: 'Shelter C, Yamuna Pushta' },
  { role: 'Shelter (Delhi)', email: 'shelterd@seed.blanketrun', note: 'Shelter D, Rohini (unverified)' },
  { role: 'Volunteer', email: 'volunteer1@seed.blanketrun', note: 'Riya: NGO pickup waiting for the code' },
  { role: 'Volunteer', email: 'volunteer2@seed.blanketrun', note: 'Arjun: available' },
  { role: 'Volunteer', email: 'volunteer3@seed.blanketrun', note: 'Sana: unavailable' },
  { role: 'Volunteer', email: 'volunteer4@seed.blanketrun', note: 'Dev: available' },
  { role: 'Admin', email: 'admin@seed.blanketrun', note: 'Verification, trust & safety' },
];

function DemoAccounts({ onPick }) {
  return (
    <details className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-navy-900">
        <FlaskConical className="h-4 w-4 text-ember-700" aria-hidden />Demo accounts (local development only)
      </summary>
      <p className="mt-2 text-xs text-slate-500">
        Password for every seeded account: the <code className="rounded bg-slate-100 px-1">SEED_DEFAULT_PASSWORD</code> value in <code className="rounded bg-slate-100 px-1">server/.env</code>.
        Use a separate browser profile or private window per role to stay signed in as several roles at once.
      </p>
      <ul className="mt-3 max-h-80 divide-y divide-slate-100 overflow-y-auto pr-1">
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.email} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="font-medium text-slate-800">{a.role}</p>
              <p className="truncate text-xs text-slate-500">{a.email} · {a.note}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => onPick(a.email)}>Use</Button>
          </li>
        ))}
      </ul>
    </details>
  );
}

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
          New here? <Link to="/register" className="font-medium text-ember-700 hover:underline">Create an account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={onChange} required />
        <Input label="Password" name="password" type="password" autoComplete="current-password" value={form.password} onChange={onChange} required />
        <Button type="submit" className="w-full" size="lg" icon={LogIn} loading={submitting}>Log in</Button>
      </form>
      {import.meta.env.DEV && <DemoAccounts onPick={(email) => setForm((f) => ({ ...f, email }))} />}
    </AuthCard>
  );
}
