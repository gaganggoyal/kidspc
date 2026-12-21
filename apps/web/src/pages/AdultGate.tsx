import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setChildToken, type HouseholdDto } from '../api';
import { useBackKey, useSpatialNavigation } from '../tv';

type RequestApproval = (purpose: string) => Promise<string | null>;
const Approval = createContext<RequestApproval>(async () => null);
export function useApproval() {
  return useContext(Approval);
}

function Challenge({
  purpose,
  action,
  onResult,
}: {
  purpose: string;
  action: boolean;
  onResult: (token: string | null) => void;
}) {
  const [emailCode, setEmailCode] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const password = useRef<HTMLInputElement>(null);
  const send = async () => {
    setBusy(true);
    try {
      const { guardian } = await api<HouseholdDto>('/me');
      await api('/auth/email/code', { method: 'POST', body: { email: guardian.email } });
      setEmailCode(true);
      setError('');
    } catch {
      setError('Could not send a code. Try again later.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="page card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const value = password.current!.value;
        password.current!.value = '';
        try {
          const data = await api<{ approval?: string }>('/auth/adult', {
            method: 'POST',
            body: { action, ...(emailCode ? { code: value.trim() } : { password: value }) },
          });
          if (password.current && !document.hidden) onResult(data.approval ?? 'unlocked');
        } catch {
          setError('Could not confirm. Check your password or request a fresh code.');
          setBusy(false);
        }
      }}
    >
      <h1>{purpose}</h1>
      <label>
        {emailCode ? 'Enter the six digits sent to the parent email' : 'Enter the parent password'}
        <input
          key={String(emailCode)}
          ref={password}
          autoFocus
          required
          autoComplete="off"
          type="password"
          inputMode={emailCode ? 'numeric' : 'text'}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        Confirm
      </button>
      <button type="button" disabled={busy} onClick={() => void send()}>
        Email me a code
      </button>
      <button type="button" disabled={busy} onClick={() => onResult(null)}>
        Cancel
      </button>
    </form>
  );
}

// Unlock state lives only for this mount. A new profile, reload or return
// from play always starts locked, even when the sign-in cookie is still valid.
export function AdultGate({ children }: { children: React.ReactNode }) {
  const [epoch, setEpoch] = useState(0);
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<{
    purpose: string;
    resolve: (token: string | null) => void;
  } | null>(null);
  const navigate = useNavigate();
  useSpatialNavigation();
  useBackKey(() => navigate('/household', { replace: true }));
  useEffect(() => {
    setChildToken(null);
    let timer: ReturnType<typeof setTimeout>;
    let expires = Date.now() + 120000;
    const lock = () => {
      setEpoch((v) => v + 1);
      setOpen(false);
      setRequest(null);
    };
    const touch = (event?: Event) => {
      if (Date.now() >= expires) {
        event?.stopImmediatePropagation();
        event?.preventDefault();
        lock();
      }
      expires = Date.now() + 120000;
      clearTimeout(timer);
      timer = setTimeout(lock, 120000);
    };
    const hide = () => {
      if (document.hidden) lock();
    };
    touch();
    const events = ['keydown', 'pointerdown', 'click', 'input'];
    events.forEach((k) => window.addEventListener(k, touch, true));
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', lock);
    return () => {
      clearTimeout(timer);
      events.forEach((k) => window.removeEventListener(k, touch, true));
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', lock);
    };
  }, []);
  if (!open)
    return (
      <Challenge
        key={epoch}
        purpose="Unlock parent settings"
        action={false}
        onResult={(value) => (value ? setOpen(true) : navigate('/household', { replace: true }))}
      />
    );
  return (
    <Approval.Provider
      value={(purpose) => new Promise((resolve) => setRequest({ purpose, resolve }))}
    >
      <div hidden={!!request}>{children}</div>
      {request && (
        <Challenge
          purpose={request.purpose}
          action
          onResult={(value) => {
            setRequest(null);
            request.resolve(value);
          }}
        />
      )}
    </Approval.Provider>
  );
}
