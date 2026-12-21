import { useState } from 'react';
import { endings } from '../session';

export function SampleHousehold() {
  const [minutes, setMinutes] = useState(20);
  const [paint, setPaint] = useState(true);
  const [ended, setEnded] = useState('');
  return (
    <section className="card stack" aria-label="Sample Household Preview">
      <h3>Sample Household Preview</h3>
      <p>Mira, age 8, is fictional. Try a limit or end her pretend session. Nothing is saved.</p>
      <div className="row">
        {[10, 20, 30].map((n) => (
          <button key={n} aria-pressed={minutes === n} onClick={() => setMinutes(n)}>
            {n} min
          </button>
        ))}
      </div>
      <label>
        <input type="checkbox" checked={paint} onChange={(e) => setPaint(e.target.checked)} /> Allow
        Paint
      </label>
      <div className="notice" role="status">
        {ended
          ? endings[ended]
          : `Mira’s TV · ${minutes} min left · Number Ninja${paint ? ' · Paint' : ''}`}
      </div>
      <div className="row">
        {ended ? (
          <button onClick={() => setEnded('')}>Start again</button>
        ) : (
          <>
            <button onClick={() => setEnded('parent_ended')}>End sample session</button>
            <button onClick={() => setEnded('budget_exhausted')}>Skip to time limit</button>
          </>
        )}
      </div>
    </section>
  );
}
