// Owner: M2. Live impact numbers come from /api/public/impact.
import { Link } from 'react-router-dom';
import ImpactNumbers, { useImpact } from '../../components/ImpactNumbers';
import {
  ArrowRight, Award, BarChart3, Boxes, CalendarClock, CheckCircle2, Eye, Handshake, HeartHandshake, KeyRound, MapPin,
  PackageCheck, Scale, Search, ShieldCheck, ThermometerSnowflake, Truck,
} from 'lucide-react';

// The GiveLoop lifecycle, in the order a donation actually moves through the app.
const LIFECYCLE = [
  { icon: Search, title: 'Discover', text: 'Find verified NGOs near you, on a map or by city, with their open needs.' },
  { icon: MapPin, title: 'Match', text: 'NGOs that need exactly what you have rank first, then by distance.' },
  { icon: HeartHandshake, title: 'Offer', text: 'Send quantity, condition and photos against one requirement.' },
  { icon: Handshake, title: 'Accept', text: 'The NGO accepts or declines with a reason. Accepting reserves the quantity.' },
  { icon: CalendarClock, title: 'Coordinate', text: 'The NGO schedules a pickup and assigns a volunteer or its own staff.' },
  { icon: Truck, title: 'Collect', text: 'The collector comes to you. Three failed attempts and you decide what happens.' },
  { icon: KeyRound, title: 'Verify', text: 'You tell the collector a 6-digit code only when you hand the items over.' },
  { icon: PackageCheck, title: 'Confirm', text: 'The NGO confirms the quantity it actually received.' },
  { icon: Award, title: 'Certify', text: 'You get a verified donation record anyone can check by its number.' },
  { icon: BarChart3, title: 'Track impact', text: 'See every donation, its timeline and what NGOs distributed.' },
];

const PROBLEMS = [
  'Donations are scattered and nobody tracks them.',
  'Shelters’ real needs are unknown, so some get too much and others nothing.',
  'Pickups get missed and nobody records what actually arrived.',
  'Donors never learn where their items went.',
];

const PILLARS = [
  { icon: ShieldCheck, title: 'Verified NGOs', text: 'Admins check registration details. Unverified NGOs are always labelled as such.' },
  { icon: Boxes, title: 'No double-claims', text: 'Accepting an offer reserves the quantity atomically, so nothing is promised twice.' },
  { icon: ThermometerSnowflake, title: 'Cold-wave aware', text: 'Real 3-day forecasts raise priority for shelters facing freezing nights.' },
  { icon: Scale, title: 'Explainable', text: 'Every match and allocation shows why: need, urgency, distance and history.' },
];

export default function Home() {
  const { data: impact } = useImpact();
  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy-950 text-white">
        {/* Soft ambient light: navy base with an amber glow. Decorative only. */}
        <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 -z-10 h-[32rem] w-[32rem] rounded-full bg-ember-500/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-48 right-0 -z-10 h-[30rem] w-[30rem] rounded-full bg-ice-500/15 blur-3xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-24">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ember-100/90">Every blanket counts. Every need matters.</p>
            <h1 className="mt-4 text-balance text-4xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Winter donations that reach the shelters that <span className="text-ember-500">need them most.</span>
            </h1>
            <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-ice-100/85">
              Find a verified NGO near you, offer what it actually needs, hand items over with a one-time code,
              and get a verified record once the NGO confirms what arrived.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link to="/register?role=DONOR" className="inline-flex items-center justify-center gap-2 rounded-xl bg-ember-500 px-6 py-3.5 text-base font-semibold text-navy-950 shadow-lg shadow-ember-500/25 hover:bg-ember-100">
                Continue as Donor <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link to="/register?role=SHELTER" className="inline-flex items-center justify-center rounded-xl bg-white px-6 py-3.5 text-base font-semibold text-navy-950 hover:bg-ice-100">
                Continue as NGO / shelter
              </Link>
            </div>
            <Link to="/register?role=VOLUNTEER" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-ice-200 underline-offset-4 hover:text-white hover:underline">
              <Truck className="h-4 w-4" aria-hidden />Volunteer to deliver
            </Link>
          </div>

          <div className="rounded-2xl bg-white/[0.06] p-6 ring-1 ring-white/10 backdrop-blur sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ember-500">The problem</p>
            <ul className="mt-4 space-y-3.5">
              {PROBLEMS.map((p) => (
                <li key={p} className="flex gap-3 text-[0.95rem] leading-relaxed text-ice-100">
                  <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ember-500" />{p}
                </li>
              ))}
            </ul>
            <p className="mt-6 border-t border-white/10 pt-4 text-sm leading-relaxed text-ice-200/80">
              BlanketRun connects donors straight to verified NGOs, with code-verified pickups and a record of what was received.
            </p>
          </div>
        </div>
      </section>

      {impact && (
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <p className="mb-5 text-sm font-semibold uppercase tracking-wider text-ember-600">Live impact</p>
            <ImpactNumbers impact={impact} />
            <p className="mt-5 text-xs text-slate-500">
              Counted only when a shelter confirms delivery. On this demo, figures include clearly labelled sample data.{' '}
              <Link to="/transparency" className="text-ember-600 hover:underline">How we decide who gets what</Link>
            </p>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-balance text-3xl font-bold tracking-tight text-navy-900">From your cupboard to a shelter, step by step</h2>
          <p className="mt-3 text-slate-600">Ten steps, each recorded in the app, so nothing is promised twice and nothing goes missing quietly.</p>
        </div>
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {LIFECYCLE.map((s, i) => {
            const Icon = s.icon;
            return (
              <li key={s.title} className="relative rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ice-100 text-navy-800"><Icon className="h-5 w-5" aria-hidden /></span>
                  <span className="text-xs font-semibold tabular-nums text-slate-400">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <h3 className="mt-3 font-semibold text-navy-900">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.text}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="bg-ice-50">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {PILLARS.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.title}>
                <Icon className="h-6 w-6 text-ember-600" aria-hidden />
                <h3 className="mt-3 font-semibold text-navy-900">{p.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{p.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:gap-3">
          <Eye className="h-5 w-5 shrink-0" aria-hidden />
          <p>
            <strong>Sample data:</strong> this is a hackathon demo. NGOs, people and donations whose names start with <code className="rounded bg-amber-100 px-1">[Seed]</code> are
            fictional, and certificates for them are marked as samples. Real accounts you create are kept separate.
          </p>
          <CheckCircle2 className="hidden h-5 w-5 shrink-0 text-amber-700 sm:block" aria-hidden />
        </div>
      </section>
    </>
  );
}
