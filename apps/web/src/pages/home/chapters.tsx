import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PLANS,
  findApp,
  formatInr,
  monthlyPriceInr,
  extraChildPriceInr,
  type PlanId,
} from '@kidpc/shared';
import { SampleHousehold } from '../SampleHousehold';
import { faqs } from '../../faq';
import { inputs } from '../AppTile';
import { Explainer } from '../Explainer';
import { HowItWorks } from '../HowItWorks';
import { PlanRequest } from '../PlanRequest';
import { SiteFooter, SiteHeader } from '../SiteChrome';

function Kicker({ n, title }: { n: string; title: string }) {
  return (
    <p className="kicker">
      <span className="kicker-n">{n}</span>
      <span>{title}</span>
    </p>
  );
}

/** A label, not a control. The headings are what a screen reader walks. */
export function ChapterRail({ n, title }: { n: string; title: string }) {
  return (
    <div className="chapter-rail" aria-hidden="true">
      <span className="chapter-rail-n">{n}</span>
      <span>{title}</span>
    </div>
  );
}

const rounds = [
  { question: '7 + 5', choices: [10, 12, 11, 14], answer: 12 },
  { question: '14 − 6', choices: [6, 7, 9, 8], answer: 8 },
  { question: '3 × 5', choices: [15, 10, 20, 12], answer: 15 },
];
function MiniRound() {
  const [index, setIndex] = useState(0);
  const [choice, pick] = useState<number>();
  const { question, choices, answer } = rounds[index]!;
  return (
    <div className="hero-art">
      <div className="tv-frame">
        <section aria-label="Number Ninja quick round" className="tv-screen stage quick">
          <strong>Number Ninja</strong>
          <h2>{question} = ?</h2>
          <div className="answers">
            {choices.map((n, i) => (
              <button key={i} aria-pressed={choice === n} onClick={() => pick(n)}>
                {n}
              </button>
            ))}
          </div>
          <div role="status">
            {choice === undefined
              ? 'Pick an answer with the arrows and OK, or tap.'
              : choice === answer
                ? 'You got it!'
                : 'Try again. You can do it!'}
          </div>
          {choice !== undefined && (
            <div className="row">
              <button
                onClick={() => {
                  setIndex((index + 1) % rounds.length);
                  pick(undefined);
                  document.querySelector<HTMLElement>('.quick button')?.focus();
                }}
              >
                Next round
              </button>
              <Link to="/try/numbers">Full game →</Link>
            </div>
          )}
        </section>
      </div>
      <div className="tv-stand" />
    </div>
  );
}
const devices = {
  Remote: ['numbers', 'echo', 'memory'],
  Touch: ['paint', 'piano', 'slide'],
  Keyboard: ['typing', 'writer', 'code'],
};
export function HomeChapters() {
  const [device, setDevice] = useState<keyof typeof devices>('Remote');
  const [request, setRequest] = useState<PlanId>();
  return (
    <>
      <SiteHeader home />
      <main id="content" tabIndex={-1}>
        <section
          className="hero chapter chapter-hero"
          data-ch="00"
          data-title="The screen"
          data-focus-root
        >
          <div className="hero-copy">
            <h1>Turn your TV into a place to play and learn.</h1>
            <p className="lede">19 free activities for ages 5–16. No account, ads or chat.</p>
            <div className="row">
              <Link to="/try/numbers" className="btn primary big">
                Play Number Ninja
              </Link>
              <Link to="/try">Explore all 19 activities</Link>
            </div>
            <p className="small muted">
              Parent accounts are open. Child profiles await parent verification.
            </p>
          </div>
          <MiniRound />
        </section>
        <section className="band" data-ch="01" data-title="Activities">
          <div className="home-section stack">
            <Kicker n="01" title="Activities" />
            <h2>What are you playing with?</h2>
            <div className="row">
              {(Object.keys(devices) as Array<keyof typeof devices>).map((d) => (
                <button key={d} aria-pressed={device === d} onClick={() => setDevice(d)}>
                  {d}
                </button>
              ))}
            </div>
            <div className="picks" aria-live="polite">
              {devices[device].map((id) => (
                <Link key={id} className="card stack" to={'/try/' + id}>
                  <strong>
                    {findApp(id)?.glyph} {findApp(id)?.name}
                  </strong>
                  <small>{inputs(id)}</small>
                </Link>
              ))}
            </div>
            <Link to="/try">All 19 activities and learning paths →</Link>
          </div>
        </section>
        <section className="home-section stack" data-ch="02" data-title="Family controls">
          <Kicker n="02" title="Family controls" />
          <h2>Try Parent Controls (Demo)</h2>
          <p>
            Limits apply to household sessions only. The Free Arcade and the rest of your TV browser
            stay separate.
          </p>
          <SampleHousehold />
          <p>
            <Link to="/signin?new=1">Open a parent account</Link> · Child profiles need verification,
            which is not yet available.
          </p>
        </section>
        <section className="band" id="plans" data-ch="03" data-title="Plans">
          <div className="home-section">
            <Kicker n="03" title="Plans" />
            <h2>What’s available?</h2>
            <div className="plans">
              <article className="card stack">
                <h3>Free Arcade</h3>
                <strong>Available now</strong>
                <p>Play all 19 activities instantly. No account, ads or chat.</p>
                <Link className="btn primary" to="/try">
                  Play free
                </Link>
              </article>
              {PLANS.map((plan) => (
                <article className="card stack" key={plan.id}>
                  <h3>{plan.id === 'lite' ? 'Lite (Family Controls)' : 'Pro'}</h3>
                  <strong>{plan.id === 'lite' ? 'Preview' : 'Coming soon'}</strong>
                  <p>
                    {plan.id === 'lite'
                      ? 'Try sample time limits and app controls. Real profiles await parent verification.'
                      : 'A streamed desktop is in development. Waitlist only.'}
                  </p>
                  <p>
                    Estimated {formatInr(monthlyPriceInr(plan, 1))}/month for up to{' '}
                    {plan.includedChildren} children. Add {formatInr(extraChildPriceInr(plan))} per
                    extra child.
                  </p>
                  {request === plan.id ? (
                    <PlanRequest plan={plan} onClose={() => setRequest(undefined)} />
                  ) : (
                    <button onClick={() => setRequest(plan.id)}>Join {plan.name} waitlist</button>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="home-section stack" id="safety" data-ch="04" data-title="Privacy">
          <Kicker n="04" title="Privacy" />
          <h2>Creations stay on this device</h2>
          <p>
            Drawings, stories and code stay in this browser. Guest drafts are shared with anyone
            using the Free Arcade here. Clearing browser storage removes them.
          </p>
          <details id="how">
            <summary>How family setup will work after verification opens</summary>
            <Explainer index="05" label="Tour" />
            <HowItWorks index="06" label="Setup" />
          </details>
          {faqs().map(({ q, a }) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <Link to="/contact">Contact support →</Link>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
