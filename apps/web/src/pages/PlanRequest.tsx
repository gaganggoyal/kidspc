import { useState } from 'react';
import {
  MAX_CHILDREN,
  type Plan,
  formatInr,
  monthlyPriceInr,
  extraChildPriceInr,
} from '@kidpc/shared';
import { ApiError, api } from '../api';
import { currentReferral } from '../referral';

export function PlanRequest({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [contactName, setContactName] = useState('');
  const [children, setChildren] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{
    quotedInr: number;
    message: string;
  } | null>(null);

  const referralCode = currentReferral();
  // Shown live as the household size changes, and computed from the same
  // function the server prices with -- so the figure on screen is the figure in
  // the confirmation email rather than a second implementation of the rules.
  const quoted = monthlyPriceInr(plan, children);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ quotedInr: number; message: string }>('/orders', {
        method: 'POST',
        body: {
          email,
          contactName: contactName || undefined,
          planId: plan.id,
          children,
          referralCode: referralCode ?? undefined,
        },
        as: 'none',
      });
      setDone(result);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.userMessage
          : 'We could not send that. Check your connection and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="request-panel" role="status">
        <h3>On the waitlist</h3>
        {/* The server's words, not ours: one promise, written once. */}
        <p>{done.message}</p>
        <p className="small muted">
          {plan.name}, {children} {children === 1 ? 'child' : 'children'} —{' '}
          {formatInr(done.quotedInr)} per month (estimate).
        </p>
        <button onClick={onClose}>Close</button>
      </div>
    );
  }

  return (
    <form className="request-panel" onSubmit={submit}>
      <h3>
        {plan.name} — {formatInr(quoted)}
        <span className="muted"> / month</span>
      </h3>
      <p className="small muted">
        Estimated monthly price. Join the waitlist for availability updates. No subscription starts.
      </p>
      <div className="field">
        <label htmlFor="order-email">Your email</label>
        <input
          id="order-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="order-name">Your name (optional)</label>
        <input
          id="order-name"
          type="text"
          autoComplete="name"
          value={contactName}
          onChange={(e) => setContactName(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="order-children">How many children?</label>
        <select
          id="order-children"
          value={children}
          onChange={(e) => setChildren(Number(e.target.value))}
        >
          {Array.from({ length: MAX_CHILDREN }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? 'child' : 'children'}
              {n > plan.includedChildren ? ` — ${formatInr(monthlyPriceInr(plan, n))}/month` : ''}
            </option>
          ))}
        </select>
        <div className="small muted" style={{ marginTop: 6 }}>
          Up to {plan.includedChildren} children are included. Each additional child adds{' '}
          {formatInr(extraChildPriceInr(plan))} per month.
        </div>
      </div>

      {error && (
        <div className="notice bad" role="alert">
          {error}
        </div>
      )}

      <div className="row">
        <button className="primary" type="submit" disabled={busy}>
          {busy ? 'Sending…' : 'Join waitlist'}
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
