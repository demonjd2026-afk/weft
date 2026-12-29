import { Play, Square } from 'lucide-react';
import { Link } from 'react-router';
import { SampleButton } from '../components/SampleButton';
import { WeekBars } from '../components/WeekBars';
import { clock, duration, useElapsed } from '../lib/format';
import { useLibrary, useTimer } from '../lib/queries';
import { useShell } from '../lib/shell';
import { useWeek, weekday } from '../lib/useWeek';

export function TimePage() {
  const { week, error } = useWeek();
  const { data: library } = useLibrary();
  const { createNote } = useShell();
  const { start, stop } = useTimer();
  const running = library?.timer;
  const elapsed = useElapsed(running?.startedAt);
  const busiest = week?.days.reduce((a, b) => (b.total > a.total ? b : a));
  const empty = library?.notes.length === 0;
  const quick = library?.notes.slice(0, 6) ?? [];

  return (
    <main className="time">
      <section className="panel frame time-now" data-running={Boolean(running)}>
        <header>
          <h1>Time</h1>
        </header>
        <strong className="time-clock">{clock(elapsed)}</strong>
        {running ? (
          <>
            <p>
              On <Link to={`/notes/${running.noteId}`}>{running.noteTitle || 'Untitled'}</Link>
            </p>
            <button type="button" className="button primary" onClick={() => stop.mutate()}>
              <Square size={13} fill="currentColor" /> Stop timer
            </button>
          </>
        ) : (
          <p>{empty ? 'Time is kept per note. Add one, then press play on it.' : 'Pick a note to start the clock.'}</p>
        )}
        {empty && (
          <div className="row">
            <SampleButton />
            <button type="button" className="button" onClick={() => createNote({})}>
              Write a note
            </button>
          </div>
        )}
        <div className="scroll quick">
          {quick
            .filter((n) => n.id !== running?.noteId)
            .map((n) => (
              <button key={n.id} type="button" onClick={() => start.mutate(n.id)}>
                <Play size={12} fill="currentColor" /> <span>{n.title || 'Untitled'}</span>
              </button>
            ))}
        </div>
      </section>

      <section className="panel frame time-week">
        <header>
          <h2>Last seven days</h2>
          {week && week.total > 0 && busiest && (
            <p>
              {duration(week.total)} tracked. {weekday(busiest.day, 'long')} was the longest, at{' '}
              {duration(busiest.total)}.
            </p>
          )}
        </header>
        {error ? <p className="quiet">{error.message}</p> : <WeekBars />}
      </section>

      <section className="panel frame time-rank">
        <header>
          <h2>By note</h2>
        </header>
        {week?.total === 0 && <p className="quiet">The notes you spend longest on will rank here.</p>}
        <ol className="scroll ranked">
          {week?.notes.map((n) => (
            <li key={n.id} className={n.color}>
              <Link to={`/notes/${n.id}`}>{n.title}</Link>
              <span>{duration(n.seconds)}</span>
              <i style={{ width: `${(n.seconds / week.notes[0].seconds) * 100}%` }} />
            </li>
          ))}
        </ol>
      </section>

      <section className="panel frame time-tags">
        <header>
          <h2>By tag</h2>
        </header>
        {week?.total === 0 && <p className="quiet">Your week, split by the tags on each note.</p>}
        {week && week.total > 0 && (
          <div
            className="split"
            role="img"
            aria-label={week.tags.map((t) => `${t.name} ${duration(t.seconds)}`).join(', ')}
          >
            {week.tags.map((t) => (
              <i key={t.id} className={t.color} style={{ flexGrow: t.seconds }} />
            ))}
          </div>
        )}
        <ol className="scroll split-key">
          {week?.tags.map((t) => (
            <li key={t.id} className={t.color}>
              <i /> <span>{t.name}</span> <b>{Math.round((t.seconds / week.total) * 100)}%</b>{' '}
              <span>{duration(t.seconds)}</span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
