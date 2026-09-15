import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Check, Music2, Sparkles } from 'lucide-react';

export const landingMetadata: Metadata = {
  title: 'Breezy Piano | Find your way around the piano',
  description: 'Build a joyful piano practice with chord discovery, songs, and an AI coach.',
  openGraph: {
    title: 'Breezy Piano | Find your way around the piano',
    description: 'A joyful place to explore chords and build a piano practice.',
    images: ['/demo-keyboard.jpg'],
  },
};

export const metadata = landingMetadata;

const plans = [
  {
    title: 'Gratis',
    description: 'Free forever. No account required.',
    features: [
      'Practice in your browser',
      'Your progress stays locally on your device',
      'Bring your own OpenAI API key',
      'Full AI features, including voice and realtime',
      'Your API key stays local to your browser',
      'No managed AI credits included',
    ],
  },
  {
    title: 'Pianista',
    description: 'For building a practice that follows you.',
    features: [
      'Account-backed progress and backup',
      'Sync non-secret data across devices',
      '100 managed text-AI sessions each month',
      'No API key required',
      'Unused sessions expire monthly',
      'Managed voice and realtime AI are not included',
    ],
  },
  {
    title: 'Virtuoso',
    description: 'For deeper coaching and more ambitious practice.',
    features: [
      'Much more managed AI usage',
      'Managed voice and realtime AI',
      'Advanced practice insights',
      'Higher limits for regular learners',
      'Priority access to new AI features',
      'Payment and checkout are not available yet',
    ],
    comingSoon: true,
  },
];

export default function LandingPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#11100d] text-[#f7f2e9]">
      <section className="relative isolate border-b border-white/10">
        <div className="absolute -right-32 -top-40 -z-10 size-[34rem] rounded-full bg-amber-300/10 blur-3xl" />
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="Breezy Piano home">
            <span className="grid size-9 place-items-center rounded-xl bg-amber-300 text-[#241c0d]"><Music2 className="size-5" /></span>
            Breezy Piano
          </Link>
          <a href="https://app.breezypiano.com" className="text-sm text-amber-100/75 transition hover:text-amber-100">Open the app <ArrowRight className="ml-1 inline size-4" /></a>
        </nav>

        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1fr_0.9fr] lg:gap-20 lg:pb-28 lg:pt-20">
          <div>
            <p className="mb-5 flex items-center gap-2 text-sm font-medium uppercase tracking-[0.2em] text-teal-200"><Sparkles className="size-4" /> Piano, made personal</p>
            <h1 className="max-w-3xl text-5xl font-semibold leading-[0.98] tracking-[-0.05em] sm:text-7xl">Make music your habit.</h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#c8c0b2] sm:text-xl">Breezy Piano helps you find your way around the piano, one beautiful chord and one joyful practice at a time.</p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <a href="https://app.breezypiano.com" className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-6 py-3 font-semibold text-[#241c0d] transition hover:bg-amber-200">Try now <ArrowRight className="size-4" /></a>
              <Link href="#plans" className="rounded-full border border-white/15 px-6 py-3 text-sm font-medium text-[#e4ddcf] transition hover:border-white/30 hover:bg-white/5">See plans</Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl">
            <div className="absolute -inset-4 rounded-[2rem] bg-teal-200/10 blur-2xl" />
            <div className="relative overflow-hidden rounded-[1.5rem] border border-white/15 bg-[#24211b] p-2 shadow-2xl shadow-black/40">
              <Image src="/demo-keyboard.jpg" alt="Breezy Piano chord explorer" width={960} height={640} className="aspect-[1.4] w-full rounded-[1rem] object-cover opacity-90" priority />
              <div className="absolute bottom-6 left-6 rounded-xl border border-white/15 bg-[#171611]/90 px-4 py-3 backdrop-blur">
                <p className="text-xs uppercase tracking-[0.15em] text-teal-200">Listen · learn · play</p>
                <p className="mt-1 text-lg font-medium">Your next chord is closer.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="max-w-2xl">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-amber-200">A calmer way to practice</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">Less friction. More time making music.</h2>
          <p className="mt-5 text-lg leading-8 text-[#c8c0b2]">Explore chords, hear how they move, and keep the songs you are learning close at hand.</p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            ['Explore', 'Turn “what chord is that?” into a shape you can see, hear, and understand.'],
            ['Practice', 'Keep your songs and progress in one focused space that feels good to return to.'],
            ['Coach', 'Ask the AI coach for musical context, chord ideas, and a little momentum.'],
          ].map(([title, description]) => <article key={title} className="rounded-2xl border border-white/10 bg-white/[0.035] p-6"><div className="mb-12 size-2 rounded-full bg-teal-200" /><h3 className="text-xl font-semibold">{title}</h3><p className="mt-3 leading-7 text-[#b8b0a3]">{description}</p></article>)}
        </div>
      </section>

      <section id="plans" className="border-y border-white/10 bg-[#191813] px-5 py-20 sm:px-8 lg:py-28">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl"><p className="text-sm font-medium uppercase tracking-[0.2em] text-teal-200">Find your next level</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">Start anywhere. Keep getting better.</h2><p className="mt-5 text-lg leading-8 text-[#c8c0b2]">Start free, bring your own AI, or let Breezy Piano keep your progress moving across devices.</p></div>
          <div className="mt-12 grid gap-5 lg:grid-cols-3">
            {plans.map((plan) => <PlanCard key={plan.title} {...plan} />)}
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-8 text-sm text-[#918a7e] sm:flex-row sm:items-center sm:justify-between sm:px-8"><span>© {new Date().getFullYear()} Breezy Piano</span><a href="https://app.breezypiano.com" className="text-amber-100/80 hover:text-amber-100">Try Breezy Piano <ArrowRight className="ml-1 inline size-4" /></a></footer>
    </main>
  );
}

function PlanCard({ title, description, features, comingSoon = false }: { title: string; description: string; features: string[]; comingSoon?: boolean }) {
  return <article className={`rounded-2xl border p-7 sm:p-8 ${comingSoon ? 'border-teal-200/25 bg-teal-200/[0.04]' : 'border-amber-200/25 bg-amber-200/[0.05]'}`}>
    <div className="flex items-start justify-between gap-4"><h3 className="text-2xl font-semibold">{title}</h3>{comingSoon ? <span className="rounded-full border border-teal-200/25 px-3 py-1 text-xs font-medium text-teal-100">Coming soon</span> : null}</div>
    <p className="mt-3 max-w-md leading-7 text-[#b8b0a3]">{description}</p>
    <ul className="mt-7 space-y-3">{features.map((feature) => <li key={feature} className="flex gap-3 text-sm text-[#e5ded1]"><Check className="mt-0.5 size-4 shrink-0 text-teal-200" />{feature}</li>)}</ul>
    {comingSoon ? <p className="mt-8 text-sm text-teal-100/70">Virtuoso is coming soon. Payment and checkout are not available yet.</p> : <a href="https://app.breezypiano.com" className="mt-8 inline-flex items-center gap-2 font-medium text-amber-200 hover:text-amber-100">{title === 'Gratis' ? 'Start playing' : 'Become a Pianista'} <ArrowRight className="size-4" /></a>}
  </article>;
}
