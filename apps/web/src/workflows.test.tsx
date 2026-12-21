// @vitest-environment jsdom
import { EchoGame } from './play/Echo';
import { TablesGame } from './play/Tables';
import { IndiaGame } from './play/India';
import { BlocksGame } from './play/Blocks';
import { Playground } from './play/Code';
import { paths } from './play/paths';
import { GameSlot, type Game } from './play/games';
import { recordPreviewBest } from './play/previewProgress';
import { act, lazy, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import {
  CATALOG,
  challengeForWeek,
  findApp,
  localApps,
  nextChallengeAt,
  PLANS,
  formatInr,
  monthlyPriceInr,
} from '@kidpc/shared';
import type { SessionDto } from './api';
import { ActivityShell } from './play/ActivityShell';
import { DemoShell } from './play/DemoShell';
import { NumbersGame } from './play/Numbers';
import { SpellGame } from './play/Spell';
import { PaintCanvas } from './play/Paint';
import { WriterPad } from './play/Writer';
import { TypingGame } from './play/Typing';
import { clearCreativeFiles, draftKey } from './play/drafts';
import { disposeGame, later } from './play/gameTime';
import { ParentDashboard } from './pages/ParentDashboard';
import { ShowAGrownUp } from './pages/ShowAGrownUp';
import { HomeChapters } from './pages/home/chapters';
import { PlanRequest } from './pages/PlanRequest';
import { TryIt } from './pages/TryIt';
import { watchSession } from './session';
import { isBackKey } from './tv';

let root: Root;
const request = vi.fn();
const response = (data: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => data,
});
const activity = { report: vi.fn(), best: () => null };
const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const button = (label: string) => {
  const result = [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(label),
  );
  if (!result) throw Error('Missing button ' + label);
  return result;
};
async function render(node: ReactNode) {
  await act(async () => {
    root.render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        {node}
      </MemoryRouter>,
    );
  });
}
async function click(label: string) {
  await act(async () => button(label).click());
}
function input(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}
function key(key: string, keyCode = 0, target: EventTarget = window, repeat = false) {
  const event = new KeyboardEvent('keydown', {
    key,
    keyCode,
    repeat,
    cancelable: true,
    bubbles: true,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}
async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', request.mockReset());
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(q('#root'));
  localStorage.clear();
  activity.report.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  disposeGame();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function lease(ms = 60000): SessionDto {
  return {
    id: 'one',
    childId: 'child',
    householdId: 'family',
    state: 'active',
    delivery: 'local',
    deadline: new Date(Date.now() + ms).toISOString(),
    idleDeadline: new Date(Date.now() + 120000).toISOString(),
    idleTimeoutMinutes: 2,
    remainingMinutes: 1,
    grantedMinutes: 1,
    autoLaunchAppId: 'writer',
    endReason: null,
    localRoute: '/play/writer',
    streamPath: null,
  };
}
it.each(['404', 'missing', 'ended', 'expired'])(
  'unmounts and acknowledges a %s session',
  async (mode) => {
    const session = lease();
    let ack = false;
    request.mockImplementation(async (path: string) => {
      if (path.endsWith('/current')) return response(session);
      if (path.endsWith('/heartbeat'))
        return mode === '404'
          ? response({}, 404)
          : mode === 'missing'
            ? response(null)
            : response(
                mode === 'expired'
                  ? { ...session, deadline: new Date().toISOString() }
                  : { ...session, state: 'terminated', endReason: 'parent_ended' },
              );
      if (path.endsWith('/ack'))
        ack =
          !q('textarea') && localStorage.getItem('kidpc.writer.v2.family.child') === 'Last line';
      return response({ progress: [] });
    });
    await render(
      <ActivityShell appId="writer" title="Writer">
        {(api) => <WriterPad activity={api} />}
      </ActivityShell>,
    );
    await tick(1850);
    input(q('textarea'), 'Last line');
    await tick(150);
    expect(q('textarea')).toBeNull();
    expect(ack).toBe(true);
    expect(document.body.textContent).toContain('Finished');
  },
);
it('cuts off at the exact server millisecond despite a rounded minute', async () => {
  const finish = vi.fn();
  const off = watchSession(lease(1273), vi.fn(), finish);
  await tick(1272);
  expect(finish).not.toHaveBeenCalled();
  await tick(1);
  expect(finish).toHaveBeenCalledWith('budget_exhausted');
  off();
});
it('retries offline, recovers, then stops even with a hung request', async () => {
  const session = lease();
  request
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce(response(session))
    .mockImplementation(() => new Promise(() => {}));
  const finish = vi.fn();
  const off = watchSession(session, vi.fn(), finish);
  await tick(11999);
  expect(finish).not.toHaveBeenCalled();
  await tick(1);
  expect(finish).toHaveBeenCalledWith('system_error');
  off();
});
it('blocks the first input after sleep before reconnect', () => {
  const finish = vi.fn();
  const off = watchSession(lease(), vi.fn(), finish);
  vi.setSystemTime(Date.now() + 10000);
  expect(key('Enter').defaultPrevented).toBe(true);
  window.dispatchEvent(new Event('online'));
  expect(finish).toHaveBeenCalledWith('system_error');
  off();
});
it('warns and resumes on input, then ends when backgrounded', async () => {
  const session = lease(300000);
  request.mockResolvedValue(response(session));
  const finish = vi.fn(),
    update = vi.fn();
  const off = watchSession(session, update, finish);
  await tick(90000);
  expect(update).toHaveBeenLastCalledWith(4, true);
  key('Enter');
  expect(update).toHaveBeenLastCalledWith(4, false);
  await tick(2000);
  expect(request.mock.calls.at(-1)?.[1].body).toBe('{"active":true}');
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(finish).toHaveBeenCalledWith('idle_timeout');
  off();
});
it('isolates sibling and guest files and flushes immediately on exit', async () => {
  localStorage.setItem('kidpc.writer.v1', 'legacy');
  for (const owner of ['home.1', 'home.2', 'other.1', undefined]) {
    const api = { ...activity, owner };
    await render(<WriterPad activity={api} />);
    expect(q<HTMLTextAreaElement>('textarea').value).toBe('');
    input(q('textarea'), owner ?? 'guest');
    await render(null);
    expect(localStorage.getItem(draftKey('writer', api))).toBe(owner ?? 'guest');
  }
  for (const app of ['writer', 'paint', 'code'] as const)
    expect(
      new Set(['home.1', 'home.2', undefined].map((owner) => draftKey(app, { ...activity, owner })))
        .size,
    ).toBe(3);
  localStorage.setItem('unrelated', 'keep');
  clearCreativeFiles();
  expect(localStorage.length).toBe(1);
});
it('flushes pagehide and visibility edits and reports quota failure', async () => {
  await render(<WriterPad activity={activity} />);
  for (const type of ['pagehide', 'visibilitychange']) {
    input(q('textarea'), type);
    act(() => {
      (type === 'pagehide' ? window : document).dispatchEvent(new Event(type));
    });
    expect(localStorage.getItem(draftKey('writer', activity))).toBe(type);
  }
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  input(q('textarea'), 'unsaved');
  await tick(800);
  expect(document.body.textContent).toContain('Could not save');
  expect(q<HTMLTextAreaElement>('textarea').value).toBe('unsaved');
});
it('locks typing completion across repeats, paste and a level switch', async () => {
  await render(<TypingGame activity={activity} />);
  const el = q<HTMLInputElement>('.typing-input'),
    word = q('.typing-word').textContent!;
  input(el, word.slice(0, -1));
  input(el, word);
  input(el, word + 'x');
  input(el, word + 'xx');
  expect(key('x', 0, el, true).defaultPrevented).toBe(true);
  expect(el.dispatchEvent(new Event('paste', { cancelable: true, bubbles: true }))).toBe(false);
  await click('medium');
  expect(button('easy').getAttribute('aria-pressed')).toBe('true');
  await tick(349);
  input(el, word + 'x');
  await tick(1);
  await click('medium');
  expect(button('medium').getAttribute('aria-pressed')).toBe('true');
  expect(activity.report).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain('100% accurate');
});
it('moves the Paint cursor, stamps with OK and names every brush and colour', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const ctx = {
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('drawing');
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 100, 100),
  );
  await render(<PaintCanvas activity={activity} />);
  const canvas = q('canvas');
  const tools = document.querySelectorAll('.paint-tools [role=group] button');
  expect(tools.length).toBe(14);
  for (const tool of tools)
    expect(tool.getAttribute('aria-label')).toContain(tool.textContent!.trim());
  await click('Large');
  key('ArrowRight', 0, canvas);
  expect(q('.paint-cursor').style.left).toBe('54%');
  expect(ctx.arc).not.toHaveBeenCalled();
  key('Enter', 0, canvas);
  expect(ctx.arc).toHaveBeenCalledWith(54, 50, 18, 0, 2 * Math.PI);
  await click('Blue');
  canvas.focus();
  for (let i = 0; i < 12; i++) key('ArrowRight', 0, canvas);
  expect(document.activeElement).toBe(button('Blue'));
  await render(null);
  expect(localStorage.getItem(draftKey('paint', activity))).toBe('drawing');
});

it('titles each grown-up card with the current activity even after playing other games', async () => {
  const apps = localApps(CATALOG);
  expect(apps).toHaveLength(19);
  recordPreviewBest('typing', 'words_per_minute', 21);
  for (const app of apps) {
    await render(
      <DemoShell key={app.id} app={app}>
        {() => null}
      </DemoShell>,
    );
    await click('Show a grown-up');
    expect(q('[role=dialog] .cert-title').textContent, app.id).toBe(app.name);
    expect(q('.cert-stats dt')?.textContent).toBe(
      app.id === 'typing' ? 'Typing Garden — Typing speed' : undefined,
    );
  }
});

it.each(['spell', 'numbers'])(
  'isolates %s input, pauses timers and restores focus for all TV Back keys',
  async (appId) => {
    const Game = appId === 'spell' ? SpellGame : NumbersGame;
    await render(<DemoShell app={findApp(appId)!}>{(api) => <Game activity={api} />}</DemoShell>);
    const trigger = button('Show a grown-up');
    for (const back of ['Escape', 'Backspace', 'BrowserBack', 'GoBack', 'XF86Back', 461, 10009]) {
      const timer = vi.fn();
      later(timer, 100);
      await click('Show a grown-up');
      const panel = q('[role=dialog]');
      expect(panel.contains(document.activeElement)).toBe(true);
      key('Tab');
      expect(panel.contains(document.activeElement)).toBe(true);
      for (const c of 'abcdefghijklmnopqrstuvwxyz1234') key(c);
      expect(q('.slot.filled,.answer.right')).toBeNull();
      await tick(1200);
      expect(timer).not.toHaveBeenCalled();
      key(typeof back === 'string' ? back : 'Unidentified', typeof back === 'number' ? back : 0);
      expect(q('[role=dialog]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
      await tick(100);
      expect(timer).toHaveBeenCalledTimes(1);
    }
    expect(isBackKey(new KeyboardEvent('keydown', { key: 'Enter' }))).toBe(false);
    if (appId === 'numbers') {
      key('1');
      expect(q('.answer.right')).toBeTruthy();
    } else {
      for (const c of 'abcdefghijklmnopqrstuvwxyz') key(c);
      expect(q('.slot.filled')).toBeTruthy();
    }
  },
);

it('gates share, copy and WhatsApp with an anonymous outgoing preview', async () => {
  const share = vi.fn(),
    writeText = vi.fn();
  vi.stubGlobal('navigator', { share, clipboard: { writeText } });
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  await render(
    <ShowAGrownUp
      open
      onClose={() => {}}
      app={findApp('writer')!}
      childName="Mira"
      achievements={[{ label: 'Stars', value: '878' }]}
    />,
  );
  expect(document.body.textContent).not.toMatch(/Share with family|Copy the words/);
  await click('Review sharing');
  const preview = () => q('.sheet-actions strong + p').textContent!;
  const plain = preview();
  expect(plain).not.toMatch(/Mira|878|Stars/);
  await click('Share with family');
  await click('Copy the words');
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ text: plain }));
  expect(writeText).toHaveBeenCalledWith(plain);
  vi.stubGlobal('navigator', {});
  await click('Share with family');
  expect(new URL(String(open.mock.calls[0]?.[0])).searchParams.get('text')).toBe(plain);
  for (const box of document.querySelectorAll<HTMLInputElement>('input[type=checkbox]'))
    act(() => box.click());
  expect(preview()).toContain('Mira');
  expect(preview()).toContain('878');
});

const recommended = {
  dailyMinutes: 45,
  weeklyMinutes: 210,
  allowedWindows: [{ days: [1, 2], start: '16:00', end: '18:30' }],
  allowedAppIds: ['typing', 'numbers'],
  sessionSummaries: true,
  idleTimeoutMinutes: 10,
};
function mockHousehold() {
  let policy = {
    ...recommended,
    dailyMinutes: 15,
    allowedWindows: [],
    allowedAppIds: ['paint'],
  } as typeof recommended;
  const save = vi.fn();
  let polls = 0;
  request.mockImplementation(async (path: string, init: RequestInit) => {
    if (path.endsWith('/adult')) return response({ approval: 'single-use' });
    if (path.endsWith('/me'))
      return response({
        guardian: { id: 'gdn_sample', email: 'parent@example.com', timezone: 'Asia/Kolkata' },
        verification: null,
        children: ['Mira', 'Sam'].map((name) => ({
          id: name,
          displayName: name,
          age: 8,
          avatarId: 'fox',
          band: 'explorer',
          consentGranted: true,
          policy,
        })),
      });
    if (path.endsWith('/usage'))
      return response({
        history: [{ dayKey: '2026-01-01', minutes: 8 }],
        sessions: [
          {
            startedAt: '2026-01-01',
            id: '1',
            app: 'numbers',
            minutes: 8,
            endReason: 'parent_ended',
          },
        ],
      });
    if (path.endsWith('/reset')) {
      if (JSON.parse(String(init.body)).scope === 'session') return response({ stoppedId: 'one' });
      policy = recommended;
    }
    if (path.endsWith('/stops/one')) return response({ acknowledged: ++polls === 2 });
    if (path.endsWith('/policy')) save(JSON.parse(String(init.body)), init.headers);
    return response({});
  });
  return save;
}
async function confirm() {
  const el = q<HTMLInputElement>('input[type=password]');
  input(el, 'parent secret');
  await act(async () => {
    el.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}
it('relocks adult settings on Back, return from play, profile switch, inactivity and reload', async () => {
  mockHousehold();
  const app = (
    <Routes>
      <Route path="/" element={<ParentDashboard />} />
      <Route path="/household" element={<Link to="/">Parent settings</Link>} />
    </Routes>
  );
  await render(app);
  expect(request).not.toHaveBeenCalled();
  const locked = () => expect(q('h1').textContent).toContain('Unlock');
  locked();
  await confirm();
  expect(document.body.textContent).not.toContain('Add fictional test profile');
  expect(document.body.textContent).toContain('Parent verification is unavailable');
  expect(q('#refer p').textContent).not.toContain('Mira');
  await click('Sam');
  locked();
  await confirm();
  await tick(120000);
  locked();
  await confirm();
  key('GoBack');
  await act(async () => q('a').click());
  locked();
  await confirm();
  await render(<p>Child play</p>);
  await render(app);
  locked();
  await confirm();
  await render(null);
  await render(app);
  locked();
});
it('replaces unsaved edits on Reset to recommended → Save and explains usage', async () => {
  const save = mockHousehold();
  await render(<ParentDashboard />);
  await confirm();
  expect(q('.bars + details').textContent).toMatch(/2026-01-01.*8/);
  expect(document.body.textContent).toMatch(/Number Ninja · 8 min\s*· Your grown-up ended/);
  input(q('#daily'), '58');
  await click('Number Ninja');
  expect(document.body.textContent).toContain('Unsaved changes');
  await click('Reset to recommended');
  await confirm();
  expect(q<HTMLInputElement>('#daily').value).toBe('45');
  expect(q<HTMLInputElement>('[aria-label="Start time"]').value).toBe('16:00');
  expect(button('Number Ninja').getAttribute('aria-pressed')).toBe('true');
  expect(document.body.textContent).not.toContain('Unsaved changes');
  await click('Save limits');
  expect(save).not.toHaveBeenCalled();
  await confirm();
  expect(save).toHaveBeenCalledWith(
    recommended,
    expect.objectContaining({ 'x-adult-approval': 'single-use' }),
  );
});
it('retires wrong answers individually and locks a solved quick round until Next', async () => {
  await render(<HomeChapters />);
  const answers = () => [...document.querySelectorAll<HTMLButtonElement>('.quick .answers button')];
  const disabled = () => answers().map((b) => b.disabled);
  await click('10');
  expect(disabled()).toEqual([true, false, false, false]);
  expect(q('.quick .wrong').textContent).toBe('10');
  expect(q('.quick [role=status]').textContent).toBe('Try again. You can do it!');
  await click('11');
  expect(disabled()).toEqual([true, false, true, false]);
  await click('12');
  expect(disabled()).toEqual([true, true, true, true]);
  expect(q('.quick .correct').textContent).toBe('12');
  expect(document.querySelectorAll('.quick .wrong')).toHaveLength(2);
  await click('14');
  expect(q('.quick [role=status]').textContent).toBe('You got it!');
  await click('Next round');
  expect(disabled()).toEqual([false, false, false, false]);
  expect(q('.quick .correct, .quick .wrong')).toBeNull();
  expect(document.activeElement).toBe(answers()[0]);
});

it('plays a hero round, filters by input and ends a fictional session', async () => {
  await render(<HomeChapters />);
  expect(q('.hero a').getAttribute('href')).toBe('/try/numbers');
  await click('12');
  expect(q('.quick [role=status]').textContent).toContain('You got it');
  await click('Next round');
  expect(q('.quick h2').textContent).toContain('14');
  for (const device of ['Touch', 'Keyboard', 'Remote']) {
    await click(device);
    const picks = document.querySelectorAll('.picks a');
    expect(picks).toHaveLength(3);
    for (const link of picks) expect(link.textContent).toContain(device);
  }
  await click('10 min');
  act(() => q('input[type=checkbox]').click());
  expect(q('[aria-label="Sample Household Preview"] [role=status]').textContent).toMatch(
    /10 min left · Number Ninja$/,
  );
  await click('End sample session');
  expect(document.body.textContent).toContain('Your grown-up ended');
  expect(request).not.toHaveBeenCalled();
});
it('shows the calculator estimate for each household size', async () => {
  for (const plan of PLANS) {
    await render(<PlanRequest key={plan.id} plan={plan} onClose={() => {}} />);
    for (let n = 1; n <= 8; n++) {
      input(q('select'), String(n));
      expect(q('h3').textContent).toContain(formatInr(monthlyPriceInr(plan, n)));
    }
  }
});
it('changes the weekly challenge exactly at Monday midnight IST', async () => {
  const sunday = new Date('2026-12-20T23:59:59.999+05:30');
  const monday = new Date(+sunday + 1);
  expect(nextChallengeAt(sunday)).toBe(+monday);
  vi.setSystemTime(sunday);
  await render(<TryIt />);
  expect(q('.arcade-hero h2').textContent).toBe(challengeForWeek(sunday).title);
  await tick(1);
  expect(q('.arcade-hero h2').textContent).toBe(challengeForWeek(monday).title);
  expect(challengeForWeek(monday)).not.toEqual(challengeForWeek(sunday));
});

it('offers a focused retry when the game chunk fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const Failed = lazy<Game>(async () => {
    throw Error('Network unavailable');
  });
  await render(<GameSlot Game={Failed} activity={activity} />);
  expect(q('[role=alert]').textContent).toContain('connection');
  expect(document.activeElement).toBe(button('Try again'));
});

it('shares the exact anonymous referral until an unlocked parent chooses a name', async () => {
  mockHousehold();
  const share = vi.fn(),
    writeText = vi.fn();
  vi.stubGlobal('navigator', { share, clipboard: { writeText } });
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  await render(<ParentDashboard />);
  expect(q('#refer')).toBeNull();
  await confirm();
  const message = q('#refer p').textContent!;
  expect(message).not.toMatch(/Mira|Sam|Number Ninja|8 min/);
  await click('Copy message');
  await click('Share it');
  expect(writeText).toHaveBeenCalledWith(message);
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ text: message }));
  vi.stubGlobal('navigator', {});
  await click('Share it');
  expect(new URL(String(open.mock.calls[0]?.[0])).searchParams.get('text')).toBe(message);
  act(() => q('#refer input').click());
  expect(q('#refer p').textContent).toContain('Mira');
});

const steps: Record<string, Game> = {
  echo: EchoGame,
  spell: SpellGame,
  tables: TablesGame,
  india: IndiaGame,
  blocks: BlocksGame,
  code: Playground,
};
async function startPath(path: (typeof paths)[number]) {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  await render(
    <Routes>
      <Route path="/" element={<TryIt />} />
      {[path.first, path.next].map((id) => {
        const Step = steps[id]!;
        return (
          <Route
            key={id}
            path={'/try/' + id}
            element={
              <DemoShell key={id} app={findApp(id)!}>
                {(api) => <Step activity={api} />}
              </DemoShell>
            }
          />
        );
      })}
    </Routes>,
  );
  const link = q('.picks a[href="/try/' + path.first + '"]');
  expect(link.textContent).toContain(path.input);
  await act(async () => link.click());
  expect(document.body.textContent).toContain(path.task);
}

it('keeps Colour Echo outstanding when Next opens Spell It before the first milestone', async () => {
  const path = paths.find((p) => p.first === 'echo')!;
  await startPath(path);
  const next = q('.activity-about a');
  expect(next.textContent).toBe('Next · Spell It');
  await act(async () => next.click());
  for (const c of 'cat') key(c);
  expect(q('main a').getAttribute('href')).toBe('/try/echo');
  expect(document.body.textContent).not.toContain(path.takeaway);
});

it.each(paths)('completes both real activities before the ages $ages takeaway', async (path) => {
  await startPath(path);
  const assertNext = (selector: string) => {
    const link = q(selector);
    expect(link.textContent).toBe('Next · ' + findApp(path.next)?.name);
    expect(link.getAttribute('href')).toBe('/try/' + path.next);
  };
  assertNext('.activity-about a');
  if (path.first === 'echo') {
    await click('Start');
    for (let round = 1; round <= 4; round++) {
      await tick(5200);
      for (let i = 0; i < round; i++) key('ArrowUp');
    }
  } else if (path.first === 'tables') {
    for (let i = 0; i < 3; i++) {
      const choice = [...document.querySelectorAll<HTMLButtonElement>('.answer')].find(
        (el) => el.firstChild?.textContent === '4',
      )!;
      act(() => choice.click());
      await tick(550);
    }
  } else {
    key('g');
    key('g');
    key('g');
    await click('Run');
    for (let i = 0; i < 3; i++) await tick(420);
  }
  expect(q('main h2')?.textContent).toContain('First step complete');
  assertNext('main a');
  assertNext('.activity-about a');
  await act(async () => q(path.first === 'echo' ? '.activity-about a' : 'main a').click());
  expect(document.body.textContent).toContain(path.task);
  expect(document.body.textContent).not.toContain(path.takeaway);
  if (path.next === 'spell') {
    for (const c of 'cat') key(c);
  } else if (path.next === 'india') {
    for (let i = 0; i < 3; i++) {
      await click('Amaravati');
      await tick(910);
    }
  } else {
    await click('Run');
    expect(document.body.textContent).not.toContain(path.takeaway);
    input(q('textarea'), '<h1>Hi family</h1>');
    await click('Run');
  }
  expect(q('main').textContent).toContain(path.takeaway);
});

it('shows stop confirmation only after the TV acknowledges', async () => {
  mockHousehold();
  await render(<ParentDashboard />);
  await confirm();
  await click('Stop their session now');
  await tick(1000);
  expect(document.body.textContent).toContain('Waiting for the TV');
  await tick(1000);
  expect(document.body.textContent).toContain('TV confirmed play has stopped.');
});

it('acknowledges a stop during the transition from launcher to game', async () => {
  request.mockImplementation(async (path: string) =>
    path.endsWith('/current') ? response({}, 404) : response({ progress: [] }),
  );
  await render(
    <Routes>
      <Route
        path="/"
        element={
          <Link state={{ sessionId: 'one' }} to="/play">
            Launch
          </Link>
        }
      />
      <Route
        path="/play"
        element={
          <ActivityShell appId="writer" title="Writer">
            {() => <textarea />}
          </ActivityShell>
        }
      />
    </Routes>,
  );
  await act(async () => q('a').click());
  expect(q('textarea')).toBeNull();
  expect(document.body.textContent).toContain('Your grown-up ended');
  expect(request.mock.calls.map(([path]) => path)).toContain('/v1/sessions/one/ack');
});
