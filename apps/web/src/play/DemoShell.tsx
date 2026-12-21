import { useCallback, useEffect, useMemo, useState } from 'react';
import { paths } from './paths';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AGE_BAND_SPECS, challengeForWeek, findApp } from '@kidpc/shared';
import type { ActivityApi } from './ActivityShell';
import { previewAchievements, previewBest, recordPreviewBest } from './previewProgress';
import { useAutoFocusFirst, useBackKey, useSpatialNavigation } from '../tv';
import { SoundToggle } from './kit';
import { ShowAGrownUp } from '../pages/ShowAGrownUp';
import { inputs } from '../pages/AppTile';
import { BUILDS, samples } from './about';

/**
 * The frame the public preview runs inside.
 *
 * A deliberate twin of ActivityShell, not a mode of it. The two shells have
 * opposite jobs -- one enforces a household's rules, the other has no household
 * to enforce -- and folding them together would have meant a session, a clock
 * and a set of limits all carrying an `if (demo)` past every line. The games
 * cannot tell the difference, which is the only thing that has to be true.
 *
 * What this shell does NOT have is as considered as what it does:
 *
 * - **No clock, and no cut-off.** Nothing counts down and nothing locks. Timing
 *   a child out of a free preview to sell a subscription is using a child to
 *   pressure their parent, and the home page promises we do not do that. The
 *   limits are the product; withholding them is not a sample of the product.
 * - **No modal.** The invitation below is a bar the child can dismiss, shown
 *   once, addressed to the adult. Nothing ever covers the game.
 * - **No account, no request, no beacon.** This shell makes no network calls at
 *   all. Serving it costs one static file, which is why it can be free.
 */
const INVITE_AFTER_MS = 3 * 60_000;

export function DemoShell({
  appId,
  title,
  children,
}: {
  appId: string;
  title: string;
  children: (api: ActivityApi) => React.ReactNode;
}) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const path = paths.find(
    (p) => state?.path === p.first && (p.first === appId || p.next === appId),
  );
  const [complete, setComplete] = useState(false);
  // Following the About link early must not award an unplayed milestone.
  const other = path && (appId === path.first ? path.next : path.first);
  const next = other && state.completed !== other ? other : undefined;
  const nextLink = next && (
    <Link
      className={complete ? 'btn primary' : undefined}
      to={'/try/' + next}
      state={{ path: path?.first, completed: complete ? appId : undefined }}
    >
      Next · {findApp(next)?.name}
    </Link>
  );
  useAutoFocusFirst([complete], complete);
  const [inviting, setInviting] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showing, setShowing] = useState(false);
  const challenge = challengeForWeek(new Date());

  const leave = useCallback(() => navigate('/try'), [navigate]);

  useEffect(() => {
    document.querySelector('.tv.activity')?.scrollIntoView?.();
    const timer = setTimeout(() => setInviting(true), INVITE_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  // Disabled while the card is open, or Escape would close it and leave the
  // activity in one press.
  useBackKey(leave, !showing);

  /*
   * Arrow keys move between the controls inside an activity, not just between
   * the screens that lead to one.
   *
   * This was mounted on the profile picker, the keypad and the launcher -- the
   * path *to* an activity -- and then stopped at the door. A child on a TV
   * could reach Number Ninja and could not reach its second answer: focus
   * landed on one button and the D-pad did nothing, because a browser's own
   * focus model only understands Tab order and a remote has no Tab key.
   *
   * It returns early inside a text field, so the typing and writing activities
   * keep their arrow keys for the caret.
   */
  useSpatialNavigation();

  // Stable for the life of the mount, for the reason ActivityShell's is: the
  // games treat this as a dependency, and a new object each render makes their
  // dependency lists mean nothing.
  const activityApi = useMemo<ActivityApi>(
    () => ({
      milestone: path ? () => setComplete(true) : undefined,
      report: (metric, value) => recordPreviewBest(appId, metric, value),
      best: (metric) => previewBest(appId, metric),
    }),
    [appId, path],
  );

  return (
    <>
      <div className="tv activity">
        <header className="activity-bar">
          <button onClick={leave} aria-label="Back to the activities">
            ← Back
          </button>
          <h1>
            <span className="bar-glyph" aria-hidden="true">
              {findApp(appId)?.glyph}
            </span>
            {title}
          </h1>
          <SoundToggle />
          <div className="row" style={{ gap: 8 }}>
            <span className="pill">Free preview</span>
            <button
              onClick={(e) => {
                e.currentTarget.focus();
                setShowing(true);
              }}
            >
              Show a grown-up
            </button>
          </div>
        </header>

        {path && !complete && <div className="notice small">{path.task}</div>}
        <main id="content" tabIndex={-1} className="activity-body" data-focus-root>
          {complete && path ? (
            <section className="card stack" role="status">
              {nextLink ? (
                <>
                  <h2>{appId === path.first ? 'First step complete!' : 'Step complete!'}</h2>
                  {nextLink}
                </>
              ) : (
                <>
                  <h2>Path complete!</h2>
                  <p>For parents · {path.takeaway}</p>
                  <Link to="/try">Return to the arcade</Link>
                </>
              )}
            </section>
          ) : (
            children(activityApi)
          )}
        </main>
      </div>
      <AboutActivity appId={appId} pathActive={!!path} nextLink={nextLink} />

      {inviting && !dismissed && (
        <aside className="invite-bar no-print">
          <p>Parents can preview time limits. Child profiles await verification.</p>
          <div className="row">
            <Link to="/#plans" className="btn primary">
              See the plans
            </Link>
            <button onClick={() => setDismissed(true)}>Not now</button>
          </div>
        </aside>
      )}

      {showing && (
        <ShowAGrownUp
          open={showing}
          onClose={() => setShowing(false)}
          challenge={challenge}
          achievements={previewAchievements()}
          askForName
        />
      )}
    </>
  );
}

/**
 * Under the game, for the grown-up: what it is good for, who it suits, and how
 * it plays on a television. This page is also the game's page in search
 * results, and a page that is only a game says nothing to the parent who found
 * it there.
 */
function AboutActivity({
  appId,
  pathActive,
  nextLink,
}: {
  appId: string;
  pathActive: boolean;
  nextLink: React.ReactNode;
}) {
  const app = findApp(appId);
  if (!app) return null;
  const [task, related] = samples[appId]!;
  const band = AGE_BAND_SPECS[app.minBand];
  return (
    <section className="activity-about no-print" aria-labelledby="about-activity">
      <h2 id="about-activity">About {app.name}</h2>
      <p className="lede">{app.tagline}</p>
      <p>Try this · {task}</p>
      <ul>
        {BUILDS[app.id] && (
          <li>
            <strong>What it builds:</strong> {BUILDS[app.id]}
          </li>
        )}
        <li>
          <strong>Ages:</strong> {band.minAge} and up — part of the {band.label} set.
        </li>
        <li>
          <strong>On a TV:</strong> {inputs(appId)}.
        </li>
        <li>
          <strong>Free:</strong> no sign-up and no adverts. Nothing your child does here is
          uploaded.
        </li>
      </ul>
      <p className="row">
        {nextLink || (
          <Link to={'/try/' + related}>
            {pathActive ? 'More' : 'Next'} · {findApp(related)?.name}
          </Link>
        )}
        <Link to="/try">More free games</Link>
        <Link to="/">How Online Kids PC works</Link>
      </p>
    </section>
  );
}
