/* oxlint-disable jsx-a11y/prefer-tag-over-role -- This CSS keyboard is a composite illustration exposed as one accessible image. */
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Check, Music2, Sparkles, MoveUpRight } from 'lucide-react';
import { BreezyPianoLogo } from './sidebar-brand';
import './marketing-page.css';

const plans = [
  {
    title: 'Gratis',
    description: 'Free browser practice. No account required.',
    features: [
      'Your progress stays in this browser',
      'Add your own OpenAI API key in Settings to use AI chat, voice, and realtime',
      'Your key is stored in your browser',
      'No managed AI credits included',
    ],
  },
  {
    title: 'Pianista',
    description: 'For building a practice that follows you.',
    features: [
      'Account-backed progress and backup',
      'Sync non-secret data across devices',
      '100 managed AI credits per month by default',
      'Sign in with eligible access to use managed text chat without your own API key',
      'Unused credits expire monthly',
    ],
  },
  {
    title: 'Virtuoso',
    description: 'For deeper coaching and more ambitious practice.',
    features: [],
    comingSoon: true,
  },
];

export function MarketingPage({ appHref }: { appHref: string }) {
  return (
    <main className="marketing-page">
      <a className="marketing-skip" href="#practice">
        Skip to the practice
      </a>
      <header className="marketing-header marketing-wrap">
        <Link
          href="/"
          className="marketing-brand"
          aria-label="Breezy Piano home"
        >
          <BreezyPianoLogo />
          Breezy Piano<span className="marketing-brand-dot">.</span>
        </Link>
        <nav aria-label="Main navigation">
          <a href="#practice" className="marketing-practice-link">
            The practice
          </a>
          <a href="#plans">See plans</a>
          <a href={appHref} className="marketing-button marketing-button-small">
            Get started <ArrowRight aria-hidden="true" size={16} />
          </a>
        </nav>
      </header>

      <section
        className="marketing-hero marketing-wrap"
        aria-labelledby="marketing-title"
      >
        <div className="marketing-hero-copy">
          <h1 id="marketing-title">
            Explore piano chords <em>with a coach in your corner.</em>
          </h1>
          <p className="marketing-intro">
            Ask about chords, song ideas, or what to practice next. Your AI
            coach can use your saved songs and recent practice as context.
          </p>
          <a href={appHref} className="marketing-button">
            Get started <ArrowRight aria-hidden="true" size={18} />
          </a>
          <p className="marketing-footnote">
            Practice free in your browser. AI chat needs your own OpenAI API key
            or an eligible signed-in account for managed text chat.{' '}
            <a href="#plans">AI chat access</a>
          </p>
        </div>
        <section
          className="marketing-chord-art"
          aria-labelledby="coach-example-title"
        >
          <h2 id="coach-example-title">
            <Sparkles size={18} aria-hidden="true" /> Example coach chat
          </h2>
          <p className="marketing-example-question">
            “How do I play a C major chord?”
          </p>
          <div className="marketing-example-answer">
            <p className="marketing-example-speaker">AI coach</p>
            <p>
              C major uses C, E, and G. Start on middle C and skip one white key
              to E, then another to G. Try playing C, E, and G together.
            </p>
            <div
              className="marketing-art-keyboard"
              role="img"
              aria-label="Illustration of a C major chord with C, E, and G highlighted on a piano keyboard"
            >
              {['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'].map((note, i) => (
                <div
                  key={i}
                  className={`marketing-white-key ${[0, 2, 4].includes(i) ? 'marketing-key-active' : ''}`}
                  aria-hidden="true"
                >
                  <span>{note}</span>
                  {[0, 1, 3, 4, 5].includes(i) && (
                    <div className="marketing-black-key" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </section>

      <section
        id="practice"
        className="marketing-practice marketing-wrap"
        aria-labelledby="practice-title"
      >
        <div className="marketing-section-heading">
          <h2 id="practice-title">Pick up where curiosity takes you</h2>
          <p>
            Coming back to piano? Start with a chord you want to understand or a
            song idea you’d like to try.
          </p>
        </div>
        <div className="marketing-features">
          <article className="marketing-feature marketing-feature-explore">
            <MoveUpRight aria-hidden="true" size={23} />
            <h3>Explore chords</h3>
            <p>
              Ask which notes make a chord and why they work together. The coach
              can show the shape on a keyboard in chat so you can hear the chord
              and try it yourself.
            </p>
          </article>
          <article className="marketing-feature">
            <Music2 aria-hidden="true" size={23} />
            <h3>Try a song idea</h3>
            <p>
              Ask for a progression to play or ideas for a song you’re working
              on. Save your own arrangements and come back to them when you’re
              ready to play.
            </p>
          </article>
          <article className="marketing-feature marketing-feature-coach">
            <Sparkles aria-hidden="true" size={23} />
            <h3>Choose what to practice</h3>
            <p>
              Ask the coach for a small exercise, or ask it to open a saved
              song, play a chord, or slow down a song’s playback.
            </p>
          </article>
        </div>
        <div className="marketing-product">
          <div>
            <h2>Use the chord explorer on your own</h2>
            <p>
              Look up a chord, hear different inversions, and pin shapes you
              want to revisit.
            </p>
          </div>
          <Image
            src="/demo-keyboard.jpg"
            alt="Illustration of piano keys"
            width={800}
            height={144}
            loading="lazy"
            unoptimized
          />
        </div>
      </section>

      <section
        id="plans"
        className="marketing-plans"
        aria-labelledby="plans-title"
      >
        <div className="marketing-wrap">
          <div className="marketing-section-heading">
            <h2 id="plans-title">Plans and AI chat access</h2>
            <p>
              The chord explorer and browser practice are available without AI
              chat.
            </p>
          </div>
          <div className="marketing-plan-grid">
            {plans.map((plan, i) => (
              <article
                key={plan.title}
                className={`marketing-plan ${i === 1 ? 'marketing-plan-featured' : ''}`}
              >
                <div className="marketing-plan-title">
                  <h3>{plan.title}</h3>
                  {plan.comingSoon && (
                    <span className="marketing-badge">Coming soon</span>
                  )}
                </div>
                <p>{plan.description}</p>
                {plan.features.length > 0 && (
                  <ul>
                    {plan.features.map((feature) => (
                      <li key={feature}>
                        <Check aria-hidden="true" size={16} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                )}
                {plan.comingSoon ? (
                  <p className="marketing-plan-soon">
                    Virtuoso is coming soon. Payment and checkout are not
                    available yet.
                  </p>
                ) : (
                  <a href={appHref} className="marketing-button">
                    Get started <ArrowRight aria-hidden="true" size={17} />
                  </a>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="marketing-closing marketing-wrap">
        <h2>Try a chord in Breezy Piano</h2>
        <a href={appHref} className="marketing-button">
          Get started <ArrowRight aria-hidden="true" size={18} />
        </a>
      </section>
      <footer className="marketing-footer marketing-wrap">
        <Link href="/" className="marketing-brand">
          <BreezyPianoLogo />
          Breezy Piano.
        </Link>
        <span>© {new Date().getFullYear()} Breezy Piano</span>
      </footer>
    </main>
  );
}
