import { useEffect, useRef, useState } from 'react';
import {
  PRODUCT_NAME,
  type CatalogApp,
  challengeForWeek,
  referralLink,
  whatsappShareUrl,
} from '@kidpc/shared';

import { useBackKey } from '../tv';
import { pauseGame, resumeGame } from '../play/gameTime';
export interface Achievement {
  label: string;
  value: string;
}

/**
 * "Show a grown-up."
 *
 * This is the only thing in the product that is designed to leave the house,
 * and every constraint on it follows from who is allowed to do the leaving.
 *
 * A child may not share anything with anyone. Not to another child, not to a
 * feed, not to us. DPDP 2023 s.9 rules out the tracking that a social feature
 * would need, and safeguarding rules out the feature itself. So the child's
 * half of this is a button that opens a card on their own screen and calls a
 * grown-up over. The grown-up's half is a share sheet on their own phone, with
 * text they can read before they send it, going to people they chose.
 *
 * Nothing is uploaded at any point. The card is assembled in the browser from
 * numbers the browser already has, the share text is a string handed to the
 * operating system, and if nobody presses anything then nothing happens and we
 * never learn that the card was opened. That is not a limitation we are working
 * around -- it is the reason a parent is willing to press share at all.
 */
export function ShowAGrownUp({
  open,
  onClose,
  app,
  achievements,
  childName,
  askForName = false,
  referralCode,
}: {
  open: boolean;
  onClose: () => void;
  app: CatalogApp;
  achievements: readonly Achievement[];
  childName?: string | null;
  /** The preview has no account, so it offers a name field. Stays on-device. */
  askForName?: boolean;
  /** Present only for a signed-in parent; the preview shares a plain link. */
  referralCode?: string | null;
}) {
  const [name, setName] = useState(childName ?? '');
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const [adult, setAdult] = useState(false);
  const [includeName, setIncludeName] = useState(false);
  const [scores, setScores] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useBackKey(onClose, open);
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    const sheet = panel.current!;
    const siblings = Array.from(sheet.parentElement!.children).filter((el) => el !== sheet);
    for (const el of siblings) el.setAttribute('inert', '');
    pauseGame();
    closeRef.current?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const controls = [
        ...sheet.querySelectorAll<HTMLElement>('button:not(:disabled),input,a[href]'),
      ];
      const i = controls.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      controls[(i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
    };
    const contain = (e: FocusEvent) => {
      if (!sheet.contains(e.target as Node)) closeRef.current?.focus();
    };
    document.addEventListener('focusin', contain);
    window.addEventListener('keydown', trap, true);
    return () => {
      document.removeEventListener('focusin', contain);
      window.removeEventListener('keydown', trap, true);
      for (const el of siblings) el.removeAttribute('inert');
      resumeGame();
      trigger?.focus();
    };
  }, [open]);

  if (!open) return null;

  const weekly = challengeForWeek(new Date());
  const challenge = weekly.appId === app.id ? weekly : null;
  const origin = window.location.origin;

  const who = name.trim();
  const link = referralCode ? referralLink(origin, referralCode) : origin;

  const shareText = [
    includeName && who
      ? who + ' played on ' + PRODUCT_NAME + '.'
      : 'Try the free ' + PRODUCT_NAME + ' arcade.',
    ...(scores ? achievements.map((a) => a.label + ' ' + a.value) : []),
    link,
  ].join('\n');

  const share = async () => {
    // The Web Share API is the right thing on the phones this actually happens
    // on. `navigator.share` rejects with AbortError when the sheet is
    // dismissed, which is a person changing their mind rather than a failure.
    if (navigator.share) {
      try {
        await navigator.share({ title: PRODUCT_NAME, text: shareText });
        return;
      } catch {
        return;
      }
    }
    window.open(whatsappShareUrl(shareText), '_blank', 'noopener,noreferrer');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div ref={panel} className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Show a grown-up">
        <div className="certificate" id="certificate">
          <p className="cert-eyebrow">{PRODUCT_NAME}</p>
          <h2 className="cert-title">{app.name}</h2>
          <p className="cert-date">
            {who && `${who} · `}
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </p>

          {challenge && (
            <div className="cert-challenge">
              <span className="cert-label">This week&apos;s challenge</span>
              <strong>{challenge.title}</strong>
              <p className="muted small">{challenge.prompt}</p>
            </div>
          )}

          {achievements.length > 0 && (
            <dl className="cert-stats">
              {achievements.map((a) => (
                <div key={a.label}>
                  <dt>{a.label}</dt>
                  <dd>{a.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <p className="cert-note">{challenge?.grownUp ?? app.tagline}</p>
        </div>

        <div className="sheet-actions no-print">
          {askForName && (
            <div className="field">
              <label htmlFor="cert-name">Your first name</label>
              <input
                id="cert-name"
                type="text"
                maxLength={24}
                autoComplete="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Optional"
              />
              <div className="small muted" style={{ marginTop: 6 }}>
                The card stays here. A grown-up can choose to include your name in a message.
              </div>
            </div>
          )}

          {!adult ? (
            <button onClick={() => setAdult(true)}>I’m a grown-up · Review sharing</button>
          ) : (
            <>
              {who && (
                <label>
                  <input
                    type="checkbox"
                    checked={includeName}
                    onChange={(e) => setIncludeName(e.target.checked)}
                  />{' '}
                  Include first name
                </label>
              )}
              {achievements.length > 0 && (
                <label>
                  <input
                    type="checkbox"
                    checked={scores}
                    onChange={(e) => setScores(e.target.checked)}
                  />{' '}
                  Include scores
                </label>
              )}
              <strong>Message to share</strong>
              <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{shareText}</p>
              <button className="primary" onClick={() => void share()}>
                Share with family
              </button>

              <button onClick={() => void copy()}>{copied ? 'Copied ✓' : 'Copy the words'}</button>
            </>
          )}
          <div className="row">
            <button ref={closeRef} onClick={onClose}>
              Close
            </button>
          </div>

          <p className="small muted" style={{ margin: 0 }}>
            Nothing has been uploaded. The card was made on this device, and sharing it opens your
            own phone&apos;s share sheet — you choose who sees it, and you can read it first.
          </p>
        </div>
      </div>
    </div>
  );
}
