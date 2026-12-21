import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ApiError, api } from '../api';
import { useBackKey } from '../tv';
import { useSessionClock } from '../session';

type Status =
  | { kind: 'connecting' }
  | { kind: 'streaming' }
  | { kind: 'unavailable'; message: string; detail?: string }
  | { kind: 'ended'; message: string };

/** Close codes the gateway defines. Mirrors `services/api/src/routes/stream.ts`. */
const CLOSE_REASON: Record<number, string> = {
  4401: 'That link expired. Go back and open your computer again.',
  4404: 'This session has finished.',
  4502: 'Your computer is not responding. Try starting it again.',
  4503: 'development-driver',
};

export function Viewer() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<WebSocket | null>(null);

  const [status, setStatus] = useState<Status>({ kind: 'connecting' });
  const { remaining, session, ending } = useSessionClock(undefined, sessionId);

  const leave = useCallback(
    (message?: string) => {
      socketRef.current?.close();
      navigate('/kid', message ? { state: { message } } : undefined);
    },
    [navigate],
  );

  useBackKey(() => leave());
  useEffect(() => {
    if (!session || ending) return;
    let cancelled = false;

    const connect = async () => {
      try {
        // Tickets live 30 seconds and are bound to this session, so one is
        // fetched per connection attempt rather than held.
        const { ticket, path } = await api<{ ticket: string; path: string }>(
          `/sessions/${sessionId}/ticket`,
          { method: 'POST', as: 'child' },
        );
        if (cancelled) return;

        const url = new URL(path, window.location.href);
        url.protocol = url.protocol.replace('http', 'ws');
        url.searchParams.set('ticket', ticket);

        const socket = new WebSocket(url, ['binary']);
        socket.binaryType = 'arraybuffer';
        socketRef.current = socket;

        socket.onopen = () => {
          if (!cancelled) setStatus({ kind: 'streaming' });
          /*
           * INTEGRATION POINT -- remote framebuffer decoding.
           *
           * The gateway is protocol-agnostic: it moves bytes between this
           * socket and the desktop's VNC listener without inspecting them.
           * Rendering them needs an RFB client (noVNC's `RFB` class) attached
           * to `canvasRef`, driven by this socket.
           *
           * It is not wired up here on purpose: the development driver has no
           * desktop behind it, so noVNC would be an untestable dependency
           * shipped on faith. Wire it when the container image below can
           * actually be built and connected to.
           */
        };
        socket.onclose = (event) => {
          if (cancelled) return;
          const reason = CLOSE_REASON[event.code];
          if (reason === 'development-driver') {
            setStatus({
              kind: 'unavailable',
              message: 'This is a simulated session.',
              detail:
                'The server is running the development desktop driver, which has no real computer behind it. Everything else — your time, your apps, your limits — is real.',
            });
          } else if (reason) {
            setStatus({ kind: 'unavailable', message: reason });
          } else if (event.code !== 1000) {
            setStatus({ kind: 'unavailable', message: 'The connection dropped.' });
          }
        };
        socket.onerror = () => {
          if (!cancelled) setStatus({ kind: 'unavailable', message: 'The connection dropped.' });
        };
      } catch (cause) {
        if (cancelled) return;
        setStatus({
          kind: 'unavailable',
          message: cause instanceof ApiError ? cause.userMessage : 'Could not connect.',
        });
      }
    };

    void connect();
    return () => {
      cancelled = true;
      socketRef.current?.close();
    };
  }, [sessionId, session, ending]);

  if (ending)
    return (
      <main id="content" tabIndex={-1} className="page">
        <h1>{ending}</h1>
        <button onClick={() => leave()}>Back to my apps</button>
      </main>
    );
  const lowOnTime = remaining !== null && remaining <= 5;

  return (
    <div className="viewer">
      {status.kind === 'streaming' ? (
        <canvas ref={canvasRef} aria-label="Your computer" />
      ) : (
        <div className="placeholder stack">
          {status.kind === 'connecting' && <h2>Starting your computer…</h2>}
          {status.kind === 'unavailable' && (
            <>
              <h2>{status.message}</h2>
              {status.detail && <p className="small">{status.detail}</p>}
            </>
          )}
          {status.kind === 'ended' && <h2>{status.message}</h2>}
          {status.kind !== 'connecting' && (
            <button className="primary" onClick={() => leave()}>
              Back to my apps
            </button>
          )}
        </div>
      )}

      <div className="overlay">
        <span aria-live="polite">
          {remaining === null
            ? '…'
            : remaining === 0
              ? 'Time is up'
              : `${remaining} minute${remaining === 1 ? '' : 's'} left`}
          {lowOnTime && remaining! > 0 && ' — time to save your work!'}
        </span>
        <button onClick={() => void endSession(sessionId, leave)}>I'm done</button>
      </div>
    </div>
  );
}

async function endSession(sessionId: string, leave: (message?: string) => void) {
  try {
    await api(`/sessions/${sessionId}/end`, { method: 'POST', as: 'child' });
  } catch {
    // Ending is best-effort from the client's side; the reaper will collect
    // the desktop regardless, so never trap a child on this screen.
  }
  leave('See you next time!');
}
