import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Fibres } from '../components/Fibres';
import { Markdown } from '../components/Markdown';
import { WeaveStage } from '../components/WeaveStage';
import { EXAMPLE, EXAMPLE_ANSWERS, EXAMPLE_NOTE, EXAMPLE_PASSAGES, EXAMPLE_WEEK } from '../lib/example';
import { duration } from '../lib/format';
import { useLibrary, useLoadSamples } from '../lib/queries';
import { TAGLINE } from '../lib/tagline';
import { useToast } from '../lib/toast';

const touch = window.matchMedia('(pointer: coarse)').matches;

/** The way in. Samples are offered only to someone whose library is still empty. */
function Enter() {
  const navigate = useNavigate();
  const { data: library } = useLibrary();
  const samples = useLoadSamples();
  return (
    <div className="row">
      <Link to="/home" className="button primary">
        Open Weft
      </Link>
      {library?.notes.length === 0 && (
        <button
          type="button"
          className="button"
          disabled={samples.isPending}
          onClick={() => samples.mutate(undefined, { onSuccess: () => void navigate('/home') })}
        >
          {samples.isPending ? 'Weaving six notes' : 'Start with sample notes'}
        </button>
      )}
    </div>
  );
}

function AskDemo() {
  const [picked, setPicked] = useState(0);
  const { question, answer, source } = EXAMPLE_ANSWERS[picked];
  return (
    <div className="ask-demo" id="ask">
      <div className="ask-demo-questions" role="group" aria-label="Example questions">
        {EXAMPLE_ANSWERS.map((a, i) => (
          <button key={a.question} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)}>
            {a.question}
          </button>
        ))}
      </div>
      <p key={question} className="ask-demo-answer" aria-live="polite">
        {answer} <b>{source + 1}</b>
      </p>
      <ol>
        {EXAMPLE_PASSAGES.map((p, i) => (
          <li key={p.title} className={`c${p.color}`} data-source={i === source}>
            <strong>
              <b>{i + 1}</b> {p.title}
            </strong>
            <p>
              {p.before}
              <mark>{p.passage}</mark>
              {p.after}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function WriteDemo() {
  const [text, setText] = useState(EXAMPLE_NOTE);
  const toast = useToast();
  const explain = () => toast('In Weft, this opens the linked note.');
  return (
    <div className="write-demo">
      <textarea
        aria-label="Try writing markdown"
        spellCheck={false}
        maxLength={2_000}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="prose">
        <Markdown notes={EXAMPLE.library.notes} onOpen={explain} onCreate={explain}>
          {text}
        </Markdown>
      </div>
    </div>
  );
}

function TimeDemo() {
  const peak = Math.max(...EXAMPLE_WEEK.map((d) => d.minutes.reduce((a, b) => a + b, 0)));
  return (
    <div className="days" role="img" aria-label="Example week of tracked time, coloured by tag">
      {EXAMPLE_WEEK.map((d) => (
        <div key={d.day} className="day">
          <span className="day-total">{duration(d.minutes.reduce((a, b) => a + b, 0) * 60)}</span>
          <div className="day-stack">
            {d.minutes.map(
              (m, i) =>
                m > 0 && (
                  <i key={EXAMPLE.library.tags[i].id} className={`c${i}`} style={{ height: `${(m / peak) * 100}%` }} />
                )
            )}
          </div>
          <span>{d.day}</span>
        </div>
      ))}
    </div>
  );
}

export function LandingPage() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="landing">
      <header className="landing-bar">
        <Link to="/" className="brand" aria-label="Weft">
          <img src="/weft.svg" alt="" width={28} height={28} />
          <span>
            Weft <small>{TAGLINE}</small>
          </span>
        </Link>
        <nav aria-label="On this page">
          <a href="#ask">Ask</a>
          <a href="#weave">Weave</a>
          <a href="#write">Write</a>
          <a href="#time">Time</a>
        </nav>
        <Link to="/home" className="button">
          Open Weft
        </Link>
      </header>

      <main>
        <section className="landing-hero">
          <Fibres />
          <div>
            <h1>Your notes already know the answer</h1>
            <p>
              Weft links what you write, finds the threads you missed, and answers questions with the note it came from.
            </p>
            <Enter />
          </div>
          <AskDemo />
        </section>

        <section className="landing-weave" id="weave">
          <WeaveStage
            library={EXAMPLE.library}
            graph={EXAMPLE.graph}
            showMeaning
            shift={0.23}
            zoom={false}
            flat={touch}
            selected={selected}
            onSelect={setSelected}
          />
          <div>
            <h2>See the links you didn’t write</h2>
            <p>
              Bright threads are links you made. Dotted ones join notes that mean similar things, found by comparing the
              text itself.{' '}
              {touch ? 'Tap a note to see its links.' : 'Drag to turn it, or pick a note to see its links.'}
            </p>
          </div>
        </section>

        <section className="landing-write" id="write">
          <div>
            <h2>Write plainly, and let it take shape</h2>
            <p>
              Type markdown and watch it render as you go. In the app you can also ask for a passage to be improved,
              shortened or turned into tasks, and you approve each change. Edit this one, nothing here is saved.
            </p>
          </div>
          <WriteDemo />
        </section>

        <section className="landing-time" id="time">
          <TimeDemo />
          <div>
            <h2>Know where the week went</h2>
            <p>
              Press play on any note and the clock runs until you stop it. Your week adds itself up by note and by tag.
            </p>
          </div>
        </section>

        <section className="landing-built">
          <h2>Built on Databricks, end to end</h2>
          <dl>
            <div>
              <dt>Lakebase Postgres</dt>
              <dd>
                Notes, tags, time and embeddings live in one database, so search by words and by meaning run together.
              </dd>
            </div>
            <div>
              <dt>Model Serving</dt>
              <dd>Answers, rewrites and embeddings all come from models served by Databricks.</dd>
            </div>
            <div>
              <dt>Databricks Apps</dt>
              <dd>You sign in with your workspace account, and every query is limited to notes you own.</dd>
            </div>
          </dl>
        </section>
      </main>

      <footer className="landing-foot">
        <p>
          Made by Jayanth Dolai
          <br />
          for Databricks AppQuest 2026
        </p>
        <dl>
          <div>
            <dt>
              <kbd>⌘ K</kbd>
            </dt>
            <dd>Search from any page</dd>
          </div>
          <div>
            <dt>
              <kbd>⌘ J</kbd>
            </dt>
            <dd>Ask beside any page</dd>
          </div>
        </dl>
        <nav aria-label="Author">
          <a href="https://www.linkedin.com/in/jayanth-dolai-7b115213a/" target="_blank" rel="noreferrer">
            LinkedIn <ArrowUpRight size={15} />
          </a>
          <a href="https://github.com/demonjd2026-afk" target="_blank" rel="noreferrer">
            GitHub <ArrowUpRight size={15} />
          </a>
        </nav>
      </footer>
    </div>
  );
}
