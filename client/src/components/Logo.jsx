import { Link } from 'react-router-dom';

export default function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className="flex items-center gap-2" aria-label="BlanketRun home">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <rect width="32" height="32" rx="8" fill={light ? '#ffffff' : '#0F1A2E'} />
        <path d="M7 11h18v4H7zM7 17h18v4H7z" fill={light ? '#0F1A2E' : '#BFE0F5'} />
        <circle cx="24" cy="9" r="3" fill="#E08E3B" />
      </svg>
      <span className={`text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-navy-900'}`}>
        Blanket<span className="text-ember-500">Run</span>
      </span>
    </Link>
  );
}
