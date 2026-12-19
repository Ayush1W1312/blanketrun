import { Link, NavLink, Outlet } from 'react-router-dom';
import Logo from '../components/Logo';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext';

export default function PublicLayout() {
  const { user } = useAuth();
  const linkCls = ({ isActive }) => `text-sm font-medium ${isActive ? 'text-navy-900' : 'text-slate-600 hover:text-navy-900'}`;

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-5" aria-label="Public">
            <span className="hidden items-center gap-5 md:flex">
              <NavLink to="/transparency" className={linkCls}>How allocation works</NavLink>
              <NavLink to="/certificates" className={linkCls}>Check a certificate</NavLink>
            </span>
            {user ? (
              <Link to={HOME_BY_ROLE[user.role]} className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
                My dashboard
              </Link>
            ) : (
              <>
                <NavLink to="/login" className={linkCls}>Log in</NavLink>
                <Link to="/register" className="rounded-lg bg-ember-500 px-4 py-2 text-sm font-medium text-white hover:bg-ember-600">
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:justify-between sm:px-6">
          <p>BlanketRun - Every Blanket Counts. Every Need Matters.</p>
          <p className="flex flex-wrap gap-4">
            <Link to="/transparency" className="hover:text-navy-900">How allocation works</Link>
            <Link to="/certificates" className="hover:text-navy-900">Check a certificate</Link>
          </p>
          <p>Hackathon MVP. Demo accounts use clearly labelled sample data.</p>
        </div>
      </footer>
    </div>
  );
}
