import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext';

const LINKS = [
  { to: '/transparency', label: 'How allocation works' },
  { to: '/certificates', label: 'Check a certificate' },
];

export default function PublicLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname]);

  const linkCls = ({ isActive }) => `rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'text-navy-900' : 'text-slate-600 hover:text-navy-900'}`;
  // One clear action on the right: the hero CTAs already handle sign-up.
  const action = user ? (
    <Link to={HOME_BY_ROLE[user.role]} className="whitespace-nowrap rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800">My dashboard</Link>
  ) : (
    <Link to="/login" className="whitespace-nowrap rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-navy-800">Log in</Link>
  );

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-1" aria-label="Public">
            <span className="hidden items-center gap-1 md:flex">
              {LINKS.map((l) => <NavLink key={l.to} to={l.to} className={linkCls}>{l.label}</NavLink>)}
            </span>
            <span className="ml-1 shrink-0 sm:ml-2">{action}</span>
            <button type="button" className="ml-1 rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </nav>
        </div>
        {open && (
          <div className="border-t border-slate-100 bg-white px-4 py-2 md:hidden">
            {LINKS.map((l) => <NavLink key={l.to} to={l.to} className={({ isActive }) => `block ${linkCls({ isActive })}`}>{l.label}</NavLink>)}
          </div>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:justify-between sm:px-6">
          <p>BlanketRun - Every Blanket Counts. Every Need Matters.</p>
          <p className="flex flex-wrap gap-4">
            {LINKS.map((l) => <Link key={l.to} to={l.to} className="hover:text-navy-900">{l.label}</Link>)}
          </p>
          <p>Hackathon MVP. Demo accounts and records marked [Seed] are sample data.</p>
        </div>
      </footer>
    </div>
  );
}
