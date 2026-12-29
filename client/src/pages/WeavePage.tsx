import { MessageCircleQuestion, PanelRightOpen, Play, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { SampleButton } from '../components/SampleButton';
import { WeaveStage } from '../components/WeaveStage';
import { EXAMPLE } from '../lib/example';
import { ago, duration } from '../lib/format';
import { useGraph, useLibrary, useTimer } from '../lib/queries';
import { useShell } from '../lib/shell';

export function WeavePage() {
  const navigate = useNavigate();
  const { chat, openAssistant, createNote } = useShell();
  const { start } = useTimer();
  const { data: ownLibrary } = useLibrary();
  const { data: ownGraph, error } = useGraph();
  const empty = ownLibrary?.notes.length === 0;
  const library = empty ? EXAMPLE.library : ownLibrary;
  const graph = empty ? EXAMPLE.graph : ownGraph;
  const [selected, setSelected] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [showMeaning, setShowMeaning] = useState(true);
  const [flat, setFlat] = useState(false);

  const note = library?.notes.find((n) => n.id === selected);
  const neighbours = useMemo(() => {
    if (!graph || !library || !selected) return { linked: [], close: [] };
    const titles = new Map(library.notes.map((n) => [n.id, n.title || 'Untitled']));
    const other = (e: { source: string; target: string }) =>
      e.source === selected ? e.target : e.target === selected ? e.source : null;
    const pick = (list: { source: string; target: string }[]) =>
      [...new Set(list.flatMap((e) => other(e) ?? []))].map((id) => ({ id, title: titles.get(id) ?? 'Untitled' }));
    return { linked: pick(graph.edges), close: pick(graph.meaning) };
  }, [graph, library, selected]);

  return (
    <main className="weave frame">
      {library && graph && (
        <WeaveStage
          library={library}
          graph={graph}
          selected={selected}
          tag={tag}
          showMeaning={showMeaning}
          key={empty ? 'example' : 'own'}
          shift={empty ? 0.16 : note ? -0.17 : 0}
          flat={flat}
          onSelect={empty ? () => undefined : setSelected}
        />
      )}
      {error && <p className="quiet">{error.message}</p>}
      <header className="weave-head">
        <h1>Weave</h1>
        <p>Bright threads are links you wrote. Dotted ones join notes that mean similar things.</p>
        {empty && (
          <>
            <p>This is an example. Your own notes replace it as soon as you have one.</p>
            <div className="row">
              <SampleButton />
              <button type="button" className="button" onClick={() => createNote({})}>
                Write a note
              </button>
            </div>
          </>
        )}
      </header>
      <div className="weave-tools">
        <div className="segmented" role="group" aria-label="View">
          <button type="button" aria-pressed={!flat} onClick={() => setFlat(false)}>
            3D
          </button>
          <button type="button" aria-pressed={flat} onClick={() => setFlat(true)}>
            Flat
          </button>
        </div>
        <button
          type="button"
          className="tag cnone"
          aria-pressed={showMeaning}
          onClick={() => setShowMeaning((m) => !m)}
        >
          Links by meaning
        </button>
        {library?.tags.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tag c${t.color}`}
            aria-pressed={tag === t.id}
            onClick={() => setTag(tag === t.id ? null : t.id)}
          >
            {t.name}
          </button>
        ))}
      </div>

      {note && (
        <aside className="inspector" aria-label={note.title}>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => setSelected(null)}>
            <X size={16} />
          </button>
          <h2>{note.title || 'Untitled'}</h2>
          <p className="inspector-meta">
            Edited {ago(note.updatedAt)}
            {note.trackedSeconds > 59 && `, ${duration(note.trackedSeconds)} tracked`}
          </p>
          <p>{note.excerpt}</p>
          <div className="row">
            <button type="button" className="button primary" onClick={() => void navigate(`/notes/${note.id}`)}>
              <PanelRightOpen size={15} /> Open
            </button>
            <button
              type="button"
              className="button"
              disabled={chat.busy}
              onClick={() => {
                void chat.ask(`Explain “${note.title || 'Untitled'}” and how it connects to my other notes.`);
                openAssistant();
              }}
            >
              <MessageCircleQuestion size={15} /> Explain
            </button>
            <button
              type="button"
              className="button"
              aria-label="Start timer"
              title="Start timer"
              onClick={() => start.mutate(note.id)}
            >
              <Play size={14} fill="currentColor" />
            </button>
          </div>
          {neighbours.linked.length > 0 && (
            <>
              <h3>Linked</h3>
              {neighbours.linked.map((n) => (
                <button key={n.id} type="button" className="chip" onClick={() => setSelected(n.id)}>
                  {n.title}
                </button>
              ))}
            </>
          )}
          {neighbours.close.length > 0 && (
            <>
              <h3>Similar in meaning</h3>
              {neighbours.close.map((n) => (
                <button key={n.id} type="button" className="chip" onClick={() => setSelected(n.id)}>
                  {n.title}
                </button>
              ))}
            </>
          )}
        </aside>
      )}
    </main>
  );
}
