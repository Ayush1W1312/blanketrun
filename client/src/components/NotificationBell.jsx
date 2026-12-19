// Owner: M4. Unread count polled every 15s (only while the tab is visible) plus a dropdown.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationsApi } from '../api/notifications';
import { cn } from './ui';
import { fmtDateTime } from '../lib/constants';

const POLL_MS = 15000;

export default function NotificationBell() {
  const navigate = useNavigate();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const ref = useRef(null);

  const refreshCount = useCallback(async () => {
    try {
      setCount(await notificationsApi.unreadCount());
    } catch {
      /* the next poll retries; the header must never break */
    }
  }, []);

  const loadList = useCallback(async () => {
    try {
      setError(null);
      const res = await notificationsApi.list({ limit: 10 });
      setItems(res.data);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    refreshCount();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') refreshCount();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [refreshCount]);

  useEffect(() => {
    if (!open) return undefined;
    loadList();
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, loadList]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) {
      try {
        await notificationsApi.markRead(n._id);
      } catch {
        /* still navigate */
      }
      refreshCount();
    }
    if (n.link) navigate(n.link);
  };

  const markAll = async () => {
    await notificationsApi.markAllRead();
    await Promise.all([refreshCount(), loadList()]);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" aria-hidden />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ember-500 px-1 text-[11px] font-bold text-navy-950">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-[1100] mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-navy-900">Notifications</p>
            {count > 0 && (
              <button type="button" onClick={markAll} className="inline-flex items-center gap-1 text-xs font-medium text-ember-700 hover:underline">
                <CheckCheck className="h-3.5 w-3.5" aria-hidden /> Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {error && <li className="px-4 py-6 text-center text-sm text-red-600">Could not load notifications.</li>}
            {!error && items === null && [0, 1, 2].map((i) => <li key={i} aria-hidden className="space-y-2 px-4 py-3"><div className="skeleton h-3.5 w-2/3" /><div className="skeleton h-3 w-full" /></li>)}
            {!error && items?.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Nothing yet.</li>}
            {items?.map((n) => (
              <li key={n._id}>
                <button type="button" onClick={() => openItem(n)} className={cn('block w-full px-4 py-3 text-left hover:bg-slate-50', !n.read && 'bg-ice-50')}>
                  <p className="flex items-center gap-2 text-sm font-medium text-navy-900">
                    {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-ember-500" aria-label="unread" />}
                    {n.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{fmtDateTime(n.createdAt)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
