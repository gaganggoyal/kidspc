import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ActivityApi } from './ActivityShell';

export function draftKey(app: 'paint' | 'writer' | 'code', activity: ActivityApi) {
  // Unassigned v1 files have no provenance. Never guess who owns them.
  return 'kidpc.' + app + '.v2.' + (activity.owner ?? 'guest');
}

export function clearCreativeFiles() {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key && /^kidpc\.(paint|writer|code)\.(v1$|v2\.)/.test(key)) localStorage.removeItem(key);
  }
}

export const saveError = 'Could not save on this device. Ask a grown-up to check browser storage.';

export function useDraft(key: string) {
  const [failure, setFailure] = useState(false);
  const pending = useRef<null | (() => string)>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!pending.current) return;
    try {
      localStorage.setItem(key, pending.current());
      pending.current = null;
      setFailure(false);
    } catch {
      setFailure(true);
    }
  }, [key]);
  useLayoutEffect(() => {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
      flush();
    };
  }, [flush]);
  function edit(value: () => string) {
    pending.current = value;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  }
  return {
    edit,
    flush,
    failure,
    clear() {
      pending.current = null;
      try {
        localStorage.removeItem(key);
        setFailure(false);
      } catch {
        setFailure(true);
      }
    },
  };
}
