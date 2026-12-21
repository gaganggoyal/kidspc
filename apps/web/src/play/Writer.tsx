import { later, cancel } from './gameTime';
import { useEffect, useRef, useState } from 'react';
import type { ActivityApi } from './ActivityShell';

/**
 * Story Writer.
 *
 * What a child writes stays on their device. The server learns how many words
 * they wrote and nothing else -- storing children's own prose would turn a
 * homework tool into a repository of their private expression, which is a much
 * heavier thing to hold and is not needed to show they are learning.
 */
import { draftKey, useDraft, saveError } from './drafts';
const PROMPTS = [
  'The day my bicycle learned to talk',
  'A letter to someone a hundred years from now',
  'What I would do with one extra hour every day',
  'The best thing about my street',
  'If I could invent one new animal',
];

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

export function WriterPad({ activity }: { activity: ActivityApi }) {
  const key = draftKey('writer', activity);
  const draft = useDraft(key);
  const [text, setText] = useState('');

  const [prompt, setPrompt] = useState(() => PROMPTS[Math.floor(Math.random() * PROMPTS.length)]!);
  const reported = useRef(0);

  useEffect(() => {
    try {
      setText(localStorage.getItem(key) ?? '');
    } catch {
      // Storage unavailable. Start blank rather than refusing to open.
    }
  }, [key]);

  useEffect(() => {
    const timer = later(() => {
      const value = text;
      const words = countWords(value);
      // Report at milestones, not on every keystroke.
      if (words >= reported.current + 25) {
        reported.current = words;
        activity.report('words_written', words);
      }
    }, 800);
    return () => cancel(timer);
  }, [text, activity]);

  const words = countWords(text);

  return (
    <div className="writer-layout">
      <div className="spread">
        <div>
          <strong>Try writing about:</strong> <span className="muted">{prompt}</span>
        </div>
        <div className="row">
          <button onClick={() => setPrompt(PROMPTS[Math.floor(Math.random() * PROMPTS.length)]!)}>
            Another idea
          </button>
        </div>
      </div>

      <textarea
        className="writer-pad"
        value={text}
        onChange={(e) => {
          const value = e.target.value;
          draft.edit(() => value);
          setText(value);
        }}
        placeholder="Start typing…"
        aria-label="Your writing"
        spellCheck
      />

      <div className="spread small muted">
        <span>
          {words} word{words === 1 ? '' : 's'}
          {activity.best('words_written') ? ` · best ${activity.best('words_written')}` : ''}
        </span>
        <span>
          {draft.failure ? (
            <strong role="alert">{saveError}</strong>
          ) : (
            'Saves automatically on this device'
          )}
        </span>
      </div>
    </div>
  );
}
