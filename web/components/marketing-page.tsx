/* oxlint-disable jsx-a11y/prefer-tag-over-role -- This CSS keyboard is a composite illustration exposed as one accessible image. */
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Music2,
  Sparkles,
  Headphones,
  MoveUpRight,
} from 'lucide-react';
import { BreezyPianoLogo } from './sidebar-brand';
import './marketing-page.css';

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

export function MarketingPage({ appHref }: { appHref: string }) {
  return (
    <main className="marketing-page">
      <a className="marketing-skip" href="#practice">
        Skip to the practice
      </a>
      <header className="marketing-header marketing-wrap">
        <Link href="/" className="marketing-brand" aria-label="Breezy Piano home">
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
          <p className="marketing-eyebrow">
            <span /> A little practice. A lot of possibility.
          </p>
          <h1 id="marketing-title">
            Find your
            <br />
            way to <em>play.</em>
          </h1>
          <p className="marketing-intro">
            A beautiful chord. A song you love. That feeling when it finally
            clicks. Make room for more of it with Breezy Piano.
          </p>
          <a href={appHref} className="marketing-button">
            Get started <ArrowRight aria-hidden="true" size={18} />
          </a>
          <p className="marketing-footnote">
            Free to explore. Right in your browser.
          </p>
        </div>
        <div
          className="marketing-chord-art"
          role="img"
          aria-label="Illustration of a C major chord with C, E, and G highlighted on a piano keyboard"
        >
          <div className="marketing-art-top">
            <span>THE JOY OF FINDING YOUR SOUND</span>
            <Music2 size={22} aria-hidden="true" />
          </div>
          <div className="marketing-orbit marketing-orbit-one" />
          <div className="marketing-orbit marketing-orbit-two" />
          <div className="marketing-chord-name">
            C<span>major</span>
          </div>
          <div className="marketing-note-mark">
            Three notes.
            <br />A lovely place to start.
          </div>
          <div className="marketing-art-keyboard" aria-hidden="true">
            {['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'].map((note, i) => (
              <div
                key={i}
                className={`marketing-white-key ${[0, 2, 4].includes(i) ? 'marketing-key-active' : ''}`}
              >
                <span>{note}</span>
                {[0, 1, 3, 4, 5].includes(i) && (
                  <div className="marketing-black-key" />
                )}
              </div>
            ))}
          </div>
          <div className="marketing-art-bottom">
            <span>01 / A MOMENT OF DISCOVERY</span>
            <span>C · E · G</span>
          </div>
        </div>
      </section>

      <div className="marketing-ribbon">
        <div className="marketing-wrap">
          <span>
            <Music2 aria-hidden="true" size={17} /> Follow your curiosity
          </span>
          <span>
            <Headphones aria-hidden="true" size={17} /> Learn by listening
          </span>
          <span>
            <Sparkles aria-hidden="true" size={17} /> Find your own rhythm
          </span>
        </div>
      </div>

      <section
        id="practice"
        className="marketing-practice marketing-wrap"
        aria-labelledby="practice-title"
      >
        <div className="marketing-section-heading">
          <p className="marketing-eyebrow">LESS FRICTION, MORE MUSIC</p>
          <h2 id="practice-title">
            Your practice.
            <br />
            <em>Your kind of progress.</em>
          </h2>
          <p>
            There’s no single way to become a pianist.
            <br />
            Start with what makes you want to sit down and play.
          </p>
        </div>
        <div className="marketing-features">
          <article className="marketing-feature marketing-feature-explore">
            <div className="marketing-feature-top">
              <span>01 / EXPLORE</span>
              <MoveUpRight aria-hidden="true" size={23} />
            </div>
            <div className="marketing-chord-chips" aria-hidden="true">
              <span>C</span>
              <span>F</span>
              <span>G</span>
              <span>Am</span>
            </div>
            <h3>
              Make sense of
              <br />
              beautiful sounds.
            </h3>
            <p>
              See the shape of a chord, hear how it feels, and discover where it
              could take you next.
            </p>
          </article>
          <article className="marketing-feature">
            <div className="marketing-feature-top">
              <span>02 / PRACTICE</span>
              <Music2 aria-hidden="true" size={23} />
            </div>
            <div className="marketing-practice-lines" aria-hidden="true">
              <span>One song you love.</span>
              <span>One more time.</span>
              <span>A little more yours.</span>
            </div>
            <h3>
              Keep the music
              <br />
              you love close.
            </h3>
            <p>
              Bring your songs and your progress into one focused space that
              feels good to return to.
            </p>
          </article>
          <article className="marketing-feature marketing-feature-coach">
            <div className="marketing-feature-top">
              <span>03 / COACH</span>
              <Sparkles aria-hidden="true" size={23} />
            </div>
            <div className="marketing-coach-example">
              <span>YOU COULD ASK</span>
              <p>
                “Why do these chords
                <br />
                sound so good together?”
              </p>
            </div>
            <h3>
              A little guidance.
              <br />A new possibility.
            </h3>
            <p>
              Ask your AI coach for musical context, chord ideas, or a little
              momentum when you need it.
            </p>
          </article>
        </div>
        <div className="marketing-product">
          <div>
            <p className="marketing-eyebrow">FROM CURIOUS TO CONNECTED</p>
            <h2>
              See it. Hear it.
              <br />
              <em>Make it yours.</em>
            </h2>
            <p>
              Put a sound to a name and a shape to a feeling. The chord explorer
              helps you find your way around the keys.
            </p>
          </div>
          <Image
            src="/demo-keyboard.jpg"
            alt="Breezy Piano chord explorer showing piano keys and chord controls"
            width={960}
            height={640}
            loading="lazy"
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
            <p className="marketing-eyebrow">ROOM TO GROW</p>
            <h2 id="plans-title">
              Start small.
              <br />
              <em>Go wherever music takes you.</em>
            </h2>
            <p>
              From a first chord to a practice that follows you.
              <br />
              Choose the space that fits.
            </p>
          </div>
          <div className="marketing-plan-grid">
            {plans.map((plan, i) => (
              <article
                key={plan.title}
                className={`marketing-plan ${i === 1 ? 'marketing-plan-featured' : ''}`}
              >
                <div className="marketing-plan-label">
                  <span>0{i + 1}</span>
                  <span>
                    {i === 0
                      ? 'YOUR FIRST NOTE'
                      : i === 1
                        ? 'YOUR DAILY PRACTICE'
                        : 'YOUR NEXT CHAPTER'}
                  </span>
                </div>
                <div className="marketing-plan-title">
                  <h3>{plan.title}</h3>
                  {plan.comingSoon && (
                    <span className="marketing-badge">Coming soon</span>
                  )}
                </div>
                <p>{plan.description}</p>
                <ul>
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Check aria-hidden="true" size={16} />
                      {feature}
                    </li>
                  ))}
                </ul>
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
        <p className="marketing-eyebrow">THE KEYS ARE WAITING</p>
        <h2>
          A little time.
          <br />
          <em>A little more music.</em>
        </h2>
        <a href={appHref} className="marketing-button">
          Get started <ArrowRight aria-hidden="true" size={18} />
        </a>
      </section>
      <footer className="marketing-footer marketing-wrap">
        <Link href="/" className="marketing-brand">
          <BreezyPianoLogo />
          Breezy Piano.
        </Link>
        <span>A joyful place to find your sound.</span>
        <div className="marketing-footer-links">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <span>© {new Date().getFullYear()} Breezy Piano</span>
        </div>
      </footer>
    </main>
  );
}
