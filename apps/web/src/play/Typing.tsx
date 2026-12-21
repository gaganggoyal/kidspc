import { later, every, cancel, gameNow } from './gameTime';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivityApi } from './ActivityShell';

/**
 * Typing Garden.
 *
 * Keyboard literacy is the least glamorous and most useful thing on the
 * Explorer track -- a child who cannot find the keys cannot use anything else
 * here. The plant is the whole reward loop: it grows one stage per word, so
 * progress is visible after ten seconds rather than after a lesson.
 */
const WORDS: Record<string, string[]> = {
  easy: ['sun', 'cat', 'dog', 'run', 'red', 'big', 'top', 'hat', 'bus', 'cup', 'pen', 'box'],
  medium: ['garden', 'yellow', 'rocket', 'planet', 'bridge', 'monkey', 'window', 'pencil'],
  hard: ['keyboard', 'elephant', 'mountain', 'computer', 'birthday', 'sandwich', 'umbrella'],
};

const STAGES = ['🌱', '🌿', '🪴', '🌷', '🌻', '🌳'];

export function TypingGame({ activity }: { activity: ActivityApi }) {
  const [level, setLevel] = useState<keyof typeof WORDS>('easy');
  const [word, setWord] = useState('');
  const [typed, setTyped] = useState('');
  const [grown, setGrown] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const startedAt = useRef<number | null>(null);
  const advance = useRef<ReturnType<typeof later> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // The shell can unmount this mid-word when a child's time runs out.
  useEffect(
    () => () => {
      if (advance.current) cancel(advance.current);
    },
    [],
  );

  const nextWord = useCallback((forLevel: keyof typeof WORDS) => {
    if (advance.current) cancel(advance.current);
    advance.current = null;
    const list = WORDS[forLevel]!;
    setWord(list[Math.floor(Math.random() * list.length)]!);
    setTyped('');
  }, []);

  useEffect(() => nextWord(level), [level, nextWord]);

  /*
   * The keyboard is the entire interface here, so focus has to find its way
   * back to the input -- but only from nowhere.
   *
   * This used to reclaim focus every 1.5 seconds unconditionally, which on the
   * device this is built for was close to a trap: a child pressing right on the
   * remote to reach "Back" got there, and then had the focus pulled out from
   * under them before they could press it. Reaching a button and being unable
   * to use it is worse than not reaching it.
   *
   * So the rule is the one useAutoFocusFirst already uses: claim focus when
   * nothing has it, never when something does.
   */
  useEffect(() => {
    const reclaim = () => {
      const active = document.activeElement;
      if (!active || active === document.body) inputRef.current?.focus();
    };
    reclaim();
    const timer = every(reclaim, 1500);
    window.addEventListener('focus', reclaim);
    return () => {
      cancel(timer);
      window.removeEventListener('focus', reclaim);
    };
  }, []);

  const onChange = (value: string) => {
    if (advance.current || !word) return;
    if (startedAt.current === null) startedAt.current = gameNow();
    const lower = value.toLowerCase().slice(0, word.length);
    let good = correct;
    let bad = mistakes;
    for (let i = typed.length; i < lower.length; i++) {
      if (lower[i] === word[i]) good++;
      else bad++;
    }
    setCorrect(good);
    setMistakes(bad);
    setTyped(lower);

    if (lower === word) {
      const grownNow = grown + 1;
      setGrown(grownNow);
      const minutes = (gameNow() - (startedAt.current ?? gameNow())) / 60_000;
      const wpm = minutes > 0 ? good / 5 / minutes : 0;
      const accuracy = good + bad > 0 ? (good / (good + bad)) * 100 : 100;

      activity.report('words_written', grownNow);
      if (grownNow % 5 === 0) {
        activity.report('words_per_minute', Math.min(200, Math.round(wpm)));
        activity.report('accuracy_pct', Math.round(accuracy));
      }
      advance.current = later(() => nextWord(level), 350);
    }
  };

  const accuracy =
    correct + mistakes > 0 ? Math.round((correct / (correct + mistakes)) * 100) : 100;
  const stage = STAGES[Math.min(STAGES.length - 1, Math.floor(grown / 3))]!;
  const best = activity.best('words_written');

  return (
    <div className="play-stage">
      <div className="chips" role="group" aria-label="Difficulty">
        {(Object.keys(WORDS) as Array<keyof typeof WORDS>).map((id) => (
          <button
            key={id}
            className="chip"
            aria-pressed={level === id}
            onClick={() => {
              if (!advance.current) setLevel(id);
            }}
          >
            {id}
          </button>
        ))}
      </div>

      <div style={{ fontSize: '5em', lineHeight: 1 }} aria-hidden="true">
        {stage}
      </div>

      <p className="muted" style={{ margin: 0 }}>
        {grown} word{grown === 1 ? '' : 's'} grown
        {best !== null && best > grown ? ` · best ${best}` : ''} · {accuracy}% accurate
      </p>

      <div className="typing-word" aria-label={`Type the word ${word}`}>
        {word.split('').map((letter, index) => {
          const state =
            index >= typed.length ? 'pending' : typed[index] === letter ? 'right' : 'wrong';
          return (
            <span key={index} className={`letter ${state}`}>
              {letter}
            </span>
          );
        })}
      </div>

      {/* Invisible but real: mobile and TV keyboards only appear for a focused
          input, so a synthetic key handler would lock out half the devices. */}
      <input
        ref={inputRef}
        className="typing-input"
        value={typed}
        onKeyDown={(e) => {
          if (e.repeat) e.preventDefault();
        }}
        onPaste={(e) => e.preventDefault()}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Type here"
      />
    </div>
  );
}
