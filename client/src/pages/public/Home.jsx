// Owner: M2. Live impact numbers come from /api/public/impact.
import { Link } from 'react-router-dom';
import ImpactNumbers, { useImpact } from '../../components/ImpactNumbers';
import Snowfall, { prefersReducedMotion, useSnowSetting } from '../../components/winter/Snowfall';
import StringLights from '../../components/winter/StringLights';
import WinterVillage from '../../components/winter/WinterVillage';
import {
  ArrowRight, Award, BarChart3, Boxes, Building2, Gift, Layers, Shirt, Snowflake, Wind, CalendarClock, CheckCircle2, Eye, Handshake, HeartHandshake, KeyRound, MapPin,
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

// What NGOs ask for most in a cold wave. Descriptions only: quantities come from each NGO's live requirements.
const ITEMS = [
  { icon: Layers, title: 'Blankets', text: 'Clean, folded blankets for night shelters.', tone: 'bg-ember-500/20 text-ember-300' },
  { icon: Wind, title: 'Jackets', text: 'Warm puffer and wool jackets, all sizes.', tone: 'bg-rose-500/20 text-rose-300' },
  { icon: Shirt, title: 'Sweaters', text: 'Knitted sweaters for adults and children.', tone: 'bg-sky-500/20 text-sky-300' },
  { icon: Gift, title: 'Caps & gloves', text: 'Woollen caps, gloves and socks.', tone: 'bg-emerald-500/20 text-emerald-300' },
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
  const [snow, toggleSnow] = useSnowSetting();
  const motion = !prefersReducedMotion();
  return (
    <>
      <section className="relative isolate -mt-[5.5rem] overflow-hidden bg-navy-950 pt-[5.5rem] text-white">
        {/* Night sky: navy base, warm amber glow on the left, cool aurora on the right. Decorative only. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_top_right,#1d2b52_0%,#0b1426_55%)]" />
        <div aria-hidden className="pointer-events-none absolute -left-48 top-10 -z-10 h-[34rem] w-[34rem] rounded-full bg-ember-500/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 -z-10 h-[28rem] w-[28rem] rounded-full bg-violet-500/15 blur-3xl" />
        <Snowfall active={snow} />
        <StringLights className="absolute inset-x-0 top-[5.25rem] -z-0 opacity-90" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-10 pt-14 sm:px-6 lg:grid-cols-[1fr_1.08fr] lg:gap-6 lg:pb-16 lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ice-100/85 sm:text-xs sm:tracking-[0.18em]">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ember-500 shadow-[0_0_10px_2px_rgba(224,142,59,0.7)]" />
              Every donation makes winter warmer
            </p>
            <h1 className="mt-5 text-balance text-[2.6rem] font-extrabold leading-[1.08] tracking-tight sm:text-6xl lg:text-[4.1rem]">
              Share <span className="bg-gradient-to-r from-ember-300 to-ember-500 bg-clip-text text-transparent">warmth.</span><br />
              Spread <span className="bg-gradient-to-r from-ember-400 to-ember-600 bg-clip-text text-transparent">hope.</span>
            </h1>
            <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-ice-100/85">
              Find a verified NGO near you, offer what it actually needs, hand items over with a one-time code,
              and follow your donation from your doorstep to someone who needs it.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link to="/register?role=DONOR" className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ember-400 to-ember-600 px-6 py-3.5 text-base font-semibold text-navy-950 shadow-lg shadow-ember-500/30 transition hover:brightness-110">
                Continue as Donor <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link to="/register?role=SHELTER" className="glass inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-semibold text-white transition hover:bg-white/10">
                <Building2 className="h-4 w-4" aria-hidden />Continue as NGO / shelter
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link to="/register?role=VOLUNTEER" className="inline-flex items-center gap-1.5 text-sm font-medium text-ice-200 underline-offset-4 hover:text-white hover:underline">
                <Truck className="h-4 w-4" aria-hidden />Volunteer to deliver
              </Link>
              {impact && (
                <p className="glass inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-ice-100/90">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span><strong className="font-semibold text-white">{impact.itemsDistributed.toLocaleString()}</strong> warm items delivered</span>
                  <span aria-hidden>·</span>
                  <span><strong className="font-semibold text-white">{impact.sheltersServed.toLocaleString()}</strong> shelters served</span>
                </p>
              )}
            </div>
          </div>

          <div className="relative">
            <div className="absolute right-1 top-0 z-10 flex gap-2">
              <button type="button" onClick={toggleSnow} aria-pressed={snow}
                className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-ice-100 hover:bg-white/10">
                <Snowflake className="h-3.5 w-3.5" aria-hidden />{snow ? 'Snow on' : 'Snow off'}
              </button>
            </div>
            <WinterVillage animate={motion} className="mx-auto max-w-[38rem] drop-shadow-[0_40px_60px_rgba(0,0,0,0.45)]" />
            {/* What the scene shows, as small glass tags (no numbers: those only come from live data). */}
            <span className="glass absolute left-[1%] top-[60%] hidden rounded-lg px-2.5 py-1 text-xs font-medium text-white sm:inline-flex">Donor pickup</span>
            <span className="glass absolute left-[22%] top-[14%] hidden items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-white sm:inline-flex">
              <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />Volunteer on the way
            </span>
            <span className="glass absolute right-[0%] top-[27%] hidden rounded-lg px-2.5 py-1 text-xs font-medium text-white sm:inline-flex">Verified NGO shelter</span>
          </div>
        </div>

        <div className="relative mx-auto max-w-6xl px-4 pb-14 sm:px-6">
          <div className="grid gap-4 lg:grid-cols-[1.1fr_2fr]">
            <div className="glass rounded-2xl p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ember-400">The problem</p>
              <ul className="mt-3 space-y-2.5">
                {PROBLEMS.map((p) => (
                  <li key={p} className="flex gap-3 text-sm leading-relaxed text-ice-100">
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ember-500" />{p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {ITEMS.map((it) => {
                const Icon = it.icon;
                return (
                  <Link key={it.title} to="/register?role=DONOR" className="glass group flex flex-col rounded-2xl p-4 transition hover:-translate-y-0.5 hover:bg-white/10">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${it.tone}`}><Icon className="h-5 w-5" aria-hidden /></span>
                    <span className="mt-3 font-semibold text-white">{it.title}</span>
                    <span className="mt-1 text-xs leading-relaxed text-ice-200/80">{it.text}</span>
                    <span className="mt-auto pt-3 text-xs font-semibold text-ember-400 group-hover:text-ember-300">Donate <ArrowRight className="inline h-3 w-3" aria-hidden /></span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {impact && (
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <p className="mb-5 text-sm font-semibold uppercase tracking-wider text-ember-700">Live impact</p>
            <ImpactNumbers impact={impact} />
            <p className="mt-5 text-xs text-slate-500">
              Counted only when a shelter confirms delivery. On this demo, figures include clearly labelled sample data.{' '}
              <Link to="/transparency" className="text-ember-700 hover:underline">How we decide who gets what</Link>
            </p>
          </div>
        </section>
      )}

      <section id="how-it-works" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-16 sm:px-6">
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
                <Icon className="h-6 w-6 text-ember-700" aria-hidden />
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
