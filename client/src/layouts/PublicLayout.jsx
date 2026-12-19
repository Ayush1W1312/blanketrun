import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext';

const LINKS = [
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/transparency', label: 'How allocation works' },
  { to: '/certificates', label: 'Check a certificate' },
];

export default function PublicLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname]);
  // Landing and sign-in pages have a dark winter background: the navbar floats over it as a glass bar.
  const dark = ['/', '/login', '/register'].includes(location.pathname);

  const linkCls = ({ isActive }) => `whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors ${
    dark ? (isActive ? 'text-white' : 'text-ice-100/80 hover:text-white') : (isActive ? 'text-navy-900' : 'text-slate-600 hover:text-navy-900')}`;
  // One clear action on the right: the hero CTAs already handle sign-up.
  const actionCls = dark
    ? 'whitespace-nowrap rounded-xl bg-gradient-to-r from-ember-400 to-ember-600 px-5 py-2 text-sm font-semibold text-navy-950 shadow-md shadow-ember-500/25 hover:brightness-110'
    : 'whitespace-nowrap rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-navy-800';
  const action = <Link to={user ? HOME_BY_ROLE[user.role] : '/login'} className={actionCls}>{user ? 'My dashboard' : 'Log in'}</Link>;

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className={dark ? 'sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4' : 'sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur'}>
        <div className={dark
          ? 'mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 rounded-2xl border border-white/10 bg-navy-950/55 px-4 shadow-lg shadow-black/20 backdrop-blur-md sm:px-5'
          : 'mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6'}>
          <Logo light={dark} />
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Public">
            <span className="hidden items-center gap-1 md:flex">
              {LINKS.map((l) => (l.to.startsWith('/#')
                ? <a key={l.to} href={l.to} className={linkCls({ isActive: false })}>{l.label}</a>
                : <NavLink key={l.to} to={l.to} className={linkCls}>{l.label}</NavLink>))}
            </span>
            <span className="ml-1 shrink-0 sm:ml-3">{action}</span>
            <button type="button" className={`ml-1 rounded-md p-2 md:hidden ${dark ? 'text-ice-100 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-100'}`} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </nav>
        </div>
        {open && (
          <div className={dark ? 'mx-auto mt-2 max-w-6xl rounded-2xl border border-white/10 bg-navy-950/90 px-3 py-2 backdrop-blur-md md:hidden' : 'border-t border-slate-100 bg-white px-4 py-2 md:hidden'}>
            {LINKS.map((l) => (l.to.startsWith('/#')
              ? <a key={l.to} href={l.to} className={`block ${linkCls({ isActive: false })}`}>{l.label}</a>
              : <NavLink key={l.to} to={l.to} className={({ isActive }) => `block ${linkCls({ isActive })}`}>{l.label}</NavLink>))}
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
            {LINKS.map((l) => (l.to.startsWith('/#') ? <a key={l.to} href={l.to} className="hover:text-navy-900">{l.label}</a> : <Link key={l.to} to={l.to} className="hover:text-navy-900">{l.label}</Link>))}
          </p>
          <p>Hackathon MVP. Demo accounts and records marked [Seed] are sample data.</p>
        </div>
      </footer>
    </div>
  );
}
