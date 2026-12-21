import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { findApp } from '@kidpc/shared';
import { api } from '../api';
import { useSessionClock } from '../session';
import { useAutoFocusFirst, useBackKey, useSpatialNavigation } from '../tv';
import { SoundToggle } from './kit';

export type ProgressMetric =
  | 'score'
  | 'level'
  | 'accuracy_pct'
  | 'words_per_minute'
  | 'words_written'
  | 'puzzles_solved'
  | 'minutes_practised';

export interface ActivityApi {
  owner?: string;
  milestone?: () => void;
  /**
   * Report a result. Numbers only, by design -- a child's own words, drawings
   * and code stay on their device and are never sent anywhere.
   */
  report: (metric: ProgressMetric, value: number) => void;
  /** Personal best for a metric, if the server has one. */
  best: (metric: ProgressMetric) => number | null;
}

/**
 * The frame every local activity runs inside.
 *
 * It owns the session -- starting it, keeping it alive, showing the countdown,
 * and ending it when time runs out -- so an activity is only ever a game. That
 * separation is what stops every activity inventing its own slightly
 * wrong idea of when a child's time is up.
 */
export function ActivityShell({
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
  const { session, remaining, warning, ending } = useSessionClock(appId, state?.sessionId);
  const bests = useRef<Map<string, number>>(new Map());

  const leave = useCallback(() => navigate('/kid'), [navigate]);

  useEffect(() => {
    void api<{ progress: Array<{ appId: string; metric: string; best: number }> }>('/progress', {
      as: 'child',
    })
      .then(({ progress }) => {
        for (const row of progress) {
          if (row.appId === appId) bests.current.set(row.metric, row.best);
        }
      })
      .catch(() => {
        // A missing personal best is a cosmetic loss, never a reason to stop
        // a child from playing.
      });
  }, [appId]);

  useBackKey(leave);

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

  /*
   * Land somewhere on entry.
   *
   * Only claims focus when nothing has it, and child effects run before parent
   * ones, so an activity that focuses its own control still wins. This is for
   * the ones that do not -- Paint, Piano, Block Puzzles -- where a remote
   * otherwise arrived at a screen with no focus at all and nothing to move from.
   */
  useAutoFocusFirst([appId]);

  /*
   * One object for the life of the mount.
   *
   * The games hold this in dependency lists -- Block Puzzles runs its program
   * from an effect that depends on it -- so a fresh object every render meant
   * every heartbeat tore that effect down and rebuilt it, restarting the timer
   * mid-run. Nothing inside it needs to change: the bests are a ref and the
   * appId is fixed for the mount, so the identity may as well be fixed too.
   */
  const activityApi = useMemo<ActivityApi>(
    () => ({
      owner: session ? session.householdId + '.' + session.childId : undefined,
      report: (metric, value) => {
        const previous = bests.current.get(metric);
        if (previous === undefined || value > previous) bests.current.set(metric, value);
        void api('/progress', {
          method: 'POST',
          as: 'child',
          body: { appId, metric, value: Math.round(value * 100) / 100 },
        }).catch(() => {
          // Progress is a nice-to-have. Never interrupt play for it.
        });
      },
      best: (metric) => bests.current.get(metric) ?? null,
    }),
    [appId, session],
  );

  const low = remaining !== null && remaining <= 5;

  return (
    <div className="tv activity">
      <header className="activity-bar">
        <button onClick={leave} aria-label="Back to my apps">
          ← Back
        </button>
        <h1>
          <span className="bar-glyph" aria-hidden="true">
            {findApp(appId)?.glyph}
          </span>
          {title}
        </h1>
        {!ending && <SoundToggle />}
        {!ending && warning && (
          <button
            autoFocus
            aria-live="polite"
            onClick={() => document.querySelector<HTMLElement>('[data-focus-root] button')?.focus()}
          >
            Still here? Press OK to keep playing
          </button>
        )}
        <span className={`clock ${low ? 'low' : ''}`} aria-live="polite">
          {ending
            ? 'Finished'
            : remaining === null
              ? '…'
              : remaining === 0
                ? 'Time is up'
                : `${remaining} min left`}
        </span>
      </header>

      <main className="activity-body" data-focus-root>
        {ending ? (
          <div className="stack" style={{ textAlign: 'center', maxWidth: '30ch', margin: 'auto' }}>
            <h2>{ending}</h2>
            <button className="primary" onClick={leave}>
              Back to my apps
            </button>
          </div>
        ) : session ? (
          children(activityApi)
        ) : (
          <div className="skeleton" style={{ width: '90%', height: '70%' }} />
        )}
      </main>
    </div>
  );
}
