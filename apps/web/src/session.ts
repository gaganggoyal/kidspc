import { useEffect, useRef, useState } from 'react';
import { ApiError, api, type SessionDto } from './api';

export const endings: Record<string, string> = {
  parent_ended: 'Your grown-up ended this session.',
  budget_exhausted: 'Time for a break. See you next time!',
  outside_window: 'Time for a break. See you next time!',
  idle_timeout: 'We stopped while you were away.',
  child_ended: 'Play finished.',
  system_error: 'We lost the connection. Play has stopped.',
  shutdown: 'The computer has switched off.',
};

const POLL = 2000;
const GRACE = 8000;

// No input contents or timings leave this device, just a bit per poll.
export function watchSession(
  session: SessionDto,
  update: (minutes: number, warning: boolean) => void,
  finish: (reason: string) => void,
) {
  let deadline = Date.parse(session.deadline);
  let idle = Date.parse(session.idleDeadline);
  let onlineUntil = Date.now() + GRACE;
  let dirty = false;
  let stopped = false;
  let pending = false;
  let alarm: ReturnType<typeof setTimeout>;
  const path = '/sessions/' + session.id;
  const close = (reason: string) => {
    if (stopped) return;
    stopped = true;
    clearTimeout(alarm);
    finish(reason);
  };
  const check = () => {
    if (stopped) return false;
    const now = Date.now();
    if (!Number.isFinite(deadline + idle)) close('child_ended');
    else if (now >= deadline) close('budget_exhausted');
    else if (now >= idle || document.hidden) close('idle_timeout');
    else if (now >= onlineUntil) close('system_error');
    if (stopped) return false;
    clearTimeout(alarm);
    alarm = setTimeout(check, Math.min(deadline, idle, onlineUntil) - now);
    update(Math.ceil((deadline - now) / 60000), idle - now <= 30000);
    return true;
  };
  const input = (event: Event) => {
    if (stopped || Date.now() >= Math.min(deadline, idle, onlineUntil) || document.hidden) {
      event.preventDefault();
      event.stopImmediatePropagation();
      check();
      return;
    }
    if (event instanceof KeyboardEvent && event.repeat) return;
    if (event.type === 'pointermove' && !(event as PointerEvent).buttons) return;
    dirty = true;
    idle = Date.now() + session.idleTimeoutMinutes * 60000;
    check();
  };
  const beat = async () => {
    if (!check() || pending) return;
    pending = true;
    const active = dirty;
    dirty = false;
    try {
      const view = await api<SessionDto | null>(path + '/heartbeat', {
        as: 'child',
        method: 'POST',
        body: { active },
      });
      if (!check()) return;
      if (
        !view ||
        view.id !== session.id ||
        !['active', 'ready'].includes(view.state) ||
        view.autoLaunchAppId !== session.autoLaunchAppId
      ) {
        close(view?.endReason ?? 'child_ended');
        return;
      }
      deadline = Math.min(deadline, Date.parse(view.deadline));
      onlineUntil = Date.now() + GRACE;
      check();
    } catch (error) {
      if (error instanceof ApiError && error.status < 500)
        close(error.status === 404 ? 'parent_ended' : 'child_ended');
      else dirty ||= active;
    } finally {
      pending = false;
    }
  };
  const hide = () => close('idle_timeout');
  const events = ['keydown', 'pointerdown', 'pointermove', 'input', 'click'];
  for (const event of events) window.addEventListener(event, input, true);
  document.addEventListener('visibilitychange', beat);
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', beat);
  window.addEventListener('online', beat);
  const timer = setInterval(beat, POLL);
  check();
  return () => {
    stopped = true;
    clearTimeout(alarm);
    clearInterval(timer);
    for (const event of events) window.removeEventListener(event, input, true);
    document.removeEventListener('visibilitychange', beat);
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('pageshow', beat);
    window.removeEventListener('online', beat);
  };
}

export function useSessionClock(appId?: string, sessionId?: string) {
  const [session, setSession] = useState<SessionDto | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [warning, setWarning] = useState(false);
  const [reason, setReason] = useState('');
  const id = useRef(sessionId);
  useEffect(() => {
    let cancelled = false;
    void api<SessionDto | null>('/sessions/current', { as: 'child' })
      .then((view) => {
        if (cancelled) return;
        if (
          !view ||
          (sessionId && sessionId !== view.id) ||
          (appId && view.autoLaunchAppId !== appId)
        ) {
          setReason('child_ended');
          return;
        }
        id.current = view.id;
        if (!['active', 'ready'].includes(view.state)) setReason(view.endReason ?? 'child_ended');
        else if (!(Date.parse(view.deadline) > Date.now())) setReason('budget_exhausted');
        else if (!(Date.parse(view.idleDeadline) > Date.now()) || document.hidden)
          setReason('idle_timeout');
        else setSession(view);
      })
      .catch((error) => {
        if (!cancelled)
          setReason(
            error instanceof ApiError && error.status === 404 ? 'parent_ended' : 'system_error',
          );
      });
    return () => {
      cancelled = true;
    };
  }, [appId, sessionId]);
  useEffect(() => {
    if (session && !reason)
      return watchSession(
        session,
        (mins, idle) => {
          setRemaining(mins);
          setWarning(idle);
        },
        setReason,
      );
  }, [session, reason]);
  // Passive effects run after React has removed the game and flushed its drafts.
  useEffect(() => {
    if (!reason || !id.current) return;
    const path = '/sessions/' + encodeURIComponent(id.current);
    void (async () => {
      if (['idle_timeout', 'system_error', 'budget_exhausted'].includes(reason))
        await api(path + '/end', { as: 'child', method: 'POST', body: { reason } });
      await api(path + '/ack', { as: 'child', method: 'POST' });
    })().catch(() => {
      /* A disconnected device cannot confirm a stop. */
    });
  }, [reason]);
  return {
    session,
    remaining,
    warning,
    ending: reason ? (endings[reason] ?? endings.child_ended) : null,
  };
}
