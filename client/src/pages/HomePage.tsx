import { ArrowUpRight, Play, Sparkles, Square } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AskBox } from '../components/AssistantPanel';
import { Markdown } from '../components/Markdown';
import { TaskList } from '../components/TaskList';
import { WeaveStage } from '../components/WeaveStage';
import { WeekBars } from '../components/WeekBars';
import { api } from '../lib/api';
import { ago, duration } from '../lib/format';
import { useCreateNote, useGraph, useLibrary, useTasks, useTimer } from '../lib/queries';
import { useShell } from '../lib/shell';
import { STARTERS } from '../lib/starters';
import { useStream } from '../lib/useStream';

function greeting() {
  const hour = new Date().getHours();
  return hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function HomePage() {
  const navigate = useNavigate();
  const { chat, openAssistant } = useShell();
  const { data: library } = useLibrary();
  const { data: graph } = useGraph();
  const { data: tasks } = useTasks();
  const timer = useTimer();
  const brief = useStream();
  const create = useCreateNote((n) => void navigate(`/notes/${n.id}`));
  const [showDone, setShowDone] = useState(false);
  const open = (id: string) => void navigate(`/notes/${id}`);
  const tagsById = useMemo(() => new Map(library?.tags.map((t) => [t.id, t])), [library?.tags]);

  if (!library) return <main className="home" aria-busy="true" />;
  const openTasks = tasks?.filter((t) => !t.done) ?? [];
  const doneTasks = tasks?.filter((t) => t.done) ?? [];
  const share = tasks?.length ? doneTasks.length / tasks.length : 0;

  return (
    <main className="home">
      <section className="stage frame">
        {graph && (
          <WeaveStage
            library={library}
            graph={graph}
            showMeaning
            shift={0.26}
            zoom={false}
            onSelect={(id) => id && open(id)}
          />
        )}
        <div className="stage-text">
          <h1>{greeting()}</h1>
          <p>
            {plural(library.notes.length, 'note')} joined by {plural(graph?.edges.length ?? 0, 'link')}.{' '}
            {graph && graph.meaning.length > 0 && `Weft found ${graph.meaning.length} more you didn’t write.`}
          </p>
          <AskBox chat={chat} onAsk={openAssistant} rows={1} placeholder="Ask your notes anything" />
          <div className="starters">
            {STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={chat.busy}
                onClick={() => {
                  void chat.ask(s);
                  openAssistant();
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="panel frame tasks">
        <header>
          <h2>Open tasks</h2>
          <button type="button" className="text-button" aria-pressed={showDone} onClick={() => setShowDone((d) => !d)}>
            {showDone ? 'Hide done' : 'Show done'}
          </button>
          <svg
            className="ring"
            viewBox="0 0 36 36"
            role="img"
            aria-label={`${doneTasks.length} of ${tasks?.length ?? 0} done`}
          >
            <circle cx="18" cy="18" r="15" />
            <circle cx="18" cy="18" r="15" pathLength={1} strokeDasharray={`${share} 1`} />
            <text x="18" y="22" textAnchor="middle">
              {openTasks.length}
            </text>
          </svg>
        </header>
        <div className="scroll">
          <TaskList tasks={showDone ? [...openTasks, ...doneTasks] : openTasks} />
          {tasks && openTasks.length === 0 && (
            <p className="quiet">Nothing open. Write “- [ ] something” in any note and it lands here.</p>
          )}
        </div>
      </section>

      <section className="panel frame recent">
        <header>
          <h2>Recent notes</h2>
          <Link className="text-button" to="/notes">
            All notes
          </Link>
        </header>
        <div className="scroll cards">
          {library.notes.slice(0, 9).map((n) => {
            const tag = tagsById.get(n.tagIds[0]);
            const running = library.timer?.noteId === n.id;
            return (
              <article key={n.id} className={`card c${tag?.color ?? 'none'}`}>
                <button type="button" className="card-open" onClick={() => open(n.id)}>
                  <strong>{n.title || 'Untitled'}</strong>
                  <span>{n.excerpt || 'No text yet'}</span>
                </button>
                <footer>
                  <span>{n.trackedSeconds > 59 ? duration(n.trackedSeconds) : ago(n.updatedAt)}</span>
                  <button
                    type="button"
                    className="card-timer"
                    data-running={running}
                    aria-label={running ? 'Stop timer' : `Start timer on ${n.title || 'Untitled'}`}
                    onClick={() => (running ? timer.stop.mutate() : timer.start.mutate(n.id))}
                  >
                    {running ? <Square size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />}
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>

      <div className="home-side">
        <section className="panel frame brief">
          <header>
            <h2>Briefing</h2>
            <button
              type="button"
              className="text-button"
              disabled={brief.status === 'running'}
              onClick={() => void brief.start(api.brief)}
            >
              <Sparkles size={14} /> {brief.status === 'idle' ? 'Brief me' : 'Again'}
            </button>
          </header>
          <div className="scroll" aria-live="polite">
            {brief.text ? (
              <div className="prose">
                <Markdown notes={library.notes} onOpen={open} onCreate={(title) => create.mutate({ title })}>
                  {brief.text}
                </Markdown>
              </div>
            ) : brief.status === 'running' ? (
              <p className="working">
                <span className="shuttle" aria-hidden="true" /> Reading your notes and tasks
              </p>
            ) : (
              <p className="quiet">
                {brief.error ?? 'What matters most right now, read from your notes, priorities and open tasks.'}
              </p>
            )}
          </div>
        </section>
        <section className="panel frame week">
          <header>
            <h2>This week</h2>
            <Link className="text-button" to="/time" aria-label="Open time">
              <ArrowUpRight size={16} />
            </Link>
          </header>
          <WeekBars compact />
        </section>
      </div>
    </main>
  );
}
