import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import Logo from '../components/Logo';
import Snowfall, { useSnowSetting } from '../components/winter/Snowfall';
import NotificationBell from '../components/NotificationBell';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext';
import { cn } from '../components/ui';
import { NAV, PROFILE_LINK, ROLE_LABEL } from './navConfig';

function NavItem({ item, onClick }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          isActive ? 'bg-white/10 text-white shadow-[inset_3px_0_0_0_var(--color-ember-500)] [&>svg]:text-ember-400' : 'text-ice-200/80 hover:bg-white/5 hover:text-white',
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      {item.label}
    </NavLink>
  );
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const items = NAV[user.role] || [];
  const [snow] = useSnowSetting();

  useEffect(() => setOpen(false), [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const sidebar = (
    <div className="relative isolate flex h-full flex-col overflow-hidden bg-gradient-to-b from-navy-900 to-navy-950 px-4 py-5">
      <Snowfall active={snow} density={0.45} className="-z-10 opacity-70" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 -z-10 h-64 w-64 rounded-full bg-ember-500/15 blur-3xl" />
      <div className="px-2">
        <Logo to={HOME_BY_ROLE[user.role]} light />
      </div>
      <nav className="mt-8 flex-1 space-y-1" aria-label="Main">
        {items.map((item) => (
          <NavItem key={item.to} item={item} />
        ))}
      </nav>
      <div className="space-y-1 border-t border-white/10 pt-4">
        <NavItem item={PROFILE_LINK} />
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ice-200/80 hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%]">
            {sidebar}
            <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded p-1 text-ice-200 hover:text-white" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <span className="rounded-full bg-ice-100 px-2.5 py-0.5 text-xs font-semibold text-navy-800">{ROLE_LABEL[user.role]}</span>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <div className="text-right">
            <p className="text-sm font-medium text-navy-900">{user.name}</p>
            <p className="hidden text-xs text-slate-500 sm:block">{user.email}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <Outlet />
      </main>
    </div>
  );
}
