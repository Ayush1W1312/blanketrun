import Snowfall, { useSnowSetting } from '../../components/winter/Snowfall';
import StringLights from '../../components/winter/StringLights';

// Sign-in / sign-up shell: winter night background, crisp white card for the form.
export default function AuthCard({ title, subtitle, children, footer }) {
  const [snow] = useSnowSetting();
  return (
    <div className="relative isolate -mt-[5.5rem] flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden bg-navy-950 px-4 pb-14 pt-[8.5rem]">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_top_right,#1d2b52_0%,#0b1426_60%)]" />
      <div aria-hidden className="pointer-events-none absolute -left-40 bottom-0 -z-10 h-[28rem] w-[28rem] rounded-full bg-ember-500/15 blur-3xl" />
      <Snowfall active={snow} density={0.7} className="-z-10" />
      <StringLights className="absolute inset-x-0 top-[5.25rem] -z-10 opacity-80" />
      <div className="w-full max-w-md">
        <div className="rounded-2xl border border-white/10 bg-white p-6 shadow-2xl shadow-black/40 sm:p-8">
          <h1 className="text-xl font-semibold text-navy-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <p className="auth-footer mt-4 text-center text-sm text-ice-100/85">{footer}</p>}
      </div>
    </div>
  );
}
