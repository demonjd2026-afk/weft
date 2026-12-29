import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Columns2, Download, Eye, PenLine, Pin, PinOff, Play, Sparkles, Square, Trash2 } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Library, Note, Priority } from '../../../shared/types';
import { LIMITS } from '../../../shared/types';
import { api } from '../lib/api';
import { clock, duration, useElapsed } from '../lib/format';
import { keys, useCreateNote, useStoreNote, useTimer, useUpdateDetails } from '../lib/queries';
import { TEMPLATES } from '../lib/templates';
import { useToast } from '../lib/toast';
import { useDraft, type SaveState } from '../lib/useDraft';
import { Markdown } from './Markdown';
import { TagInput } from './TagInput';

const loadEditor = () => import('./Editor').then((m) => ({ default: m.Editor }));
const Editor = lazy(loadEditor);
// Fetched while the first page is being read, so the first note opens at once.
window.setTimeout(() => void loadEditor().catch(() => undefined), 2_500);

type Mode = 'write' | 'split' | 'read';
const modes: { id: Mode; label: string; icon: typeof Eye }[] = [
  { id: 'write', label: 'Write', icon: PenLine },
  { id: 'split', label: 'Split', icon: Columns2 },
  { id: 'read', label: 'Read', icon: Eye },
];
const stateText: Record<SaveState, string> = {
  saved: 'Saved',
  saving: 'Saving',
  unsaved: 'Editing',
  failed: 'Not saved',
  conflict: 'Changed elsewhere',
};

export function NotePane({ note, library, onReload }: { note: Note; library: Library; onReload: () => void }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const store = useStoreNote();
  const draft = useDraft(note);
  const details = useUpdateDetails(note.id);
  const timer = useTimer();
  const [mode, setMode] = useState<Mode>(() => (note.body ? 'split' : 'write'));
  const confirmDelete = useRef<HTMLDialogElement>(null);
  const create = useCreateNote((n) => void navigate(`/notes/${n.id}`));
  const { data: related } = useQuery({ queryKey: keys.related(note.id), queryFn: () => api.related(note.id) });

  const open = (id: string) => void navigate(`/notes/${id}`);
  const tags = library.tags.filter((t) => note.tagIds.includes(t.id));
  const isRunning = library.timer?.noteId === note.id;
  const elapsed = useElapsed(isRunning ? library.timer?.startedAt : undefined);
  const tracked = library.notes.find((n) => n.id === note.id)?.trackedSeconds ?? note.trackedSeconds;

  const download = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([`# ${draft.title || 'Untitled'}\n\n${draft.body}`], { type: 'text/markdown' })
    );
    link.download = `${(draft.title || 'Untitled').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'note'}.md`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1_000);
  };

  const toggle = (line: number, done: boolean) => {
    const lines = draft.body.split('\n');
    if (lines[line] === undefined) return;
    lines[line] = lines[line].replace(/\[[ xX]\]/, done ? '[x]' : '[ ]');
    draft.edit({ body: lines.join('\n') });
  };

  const suggest = useMutation({
    mutationFn: async () => {
      await draft.save();
      const { summary, tags: names } = await api.suggest(note.id);
      const merged = [...new Set([...tags.map((t) => t.name), ...names])].slice(0, LIMITS.tagsPerNote);
      return api.updateNote(note.id, 1, { summary, tags: merged });
    },
    onSuccess: store,
    onError: (err) => toast(err.message),
  });

  const remove = useMutation({
    mutationFn: () => api.deleteNote(note.id),
    onSuccess: () => {
      void navigate('/notes');
      client.removeQueries({ queryKey: keys.note(note.id) });
      void client.invalidateQueries();
    },
    onError: (err) => toast(err.message),
  });

  return (
    <article className="note" data-mode={mode}>
      <header className="note-bar">
        <button
          type="button"
          className="icon-button back"
          aria-label="Back to notes"
          onClick={() => void navigate('/notes')}
        >
          <ArrowLeft size={18} />
        </button>
        <span className="save-state" data-state={draft.state} role="status">
          {stateText[draft.state]}
          {draft.state === 'failed' && (
            <button type="button" onClick={() => void draft.save()}>
              Save again
            </button>
          )}
          {draft.state === 'conflict' && (
            <button type="button" onClick={onReload}>
              Load latest
            </button>
          )}
        </span>
        <div className="segmented" role="group" aria-label="View">
          {modes.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={note.pinned ? 'Unpin' : 'Pin'}
          title={note.pinned ? 'Unpin' : 'Pin'}
          onClick={() => details.mutate({ pinned: !note.pinned })}
        >
          {note.pinned ? <PinOff size={17} /> : <Pin size={17} />}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Download as Markdown"
          title="Download as Markdown"
          onClick={download}
        >
          <Download size={17} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Delete note"
          title="Delete note"
          onClick={() => confirmDelete.current?.showModal()}
        >
          <Trash2 size={17} />
        </button>
      </header>

      <div className="note-head">
        <input
          className="note-title"
          value={draft.title}
          maxLength={LIMITS.title}
          placeholder="Untitled"
          aria-label="Title"
          autoFocus={!note.title && !note.body}
          onChange={(e) => draft.edit({ title: e.target.value })}
        />
        <div className="note-facts">
          <select
            className={`priority p${note.priority}`}
            aria-label="Priority"
            value={note.priority}
            onChange={(e) => details.mutate({ priority: Number(e.target.value) as Priority })}
          >
            <option value={0}>No priority</option>
            <option value={1}>Low priority</option>
            <option value={2}>Medium priority</option>
            <option value={3}>High priority</option>
          </select>
          <button
            type="button"
            className="timer"
            data-running={isRunning}
            onClick={() => (isRunning ? timer.stop.mutate() : timer.start.mutate(note.id))}
          >
            {isRunning ? <Square size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
            {isRunning ? `Stop ${clock(elapsed)}` : 'Start timer'}
          </button>
          {tracked > 59 && <span className="tracked">{duration(tracked)} tracked</span>}
          <TagInput selected={tags} all={library.tags} onChange={(names) => details.mutate({ tags: names })} />
          <button
            type="button"
            className="suggest"
            disabled={suggest.isPending || !draft.body.trim()}
            onClick={() => suggest.mutate()}
          >
            <Sparkles size={14} /> {suggest.isPending ? 'Reading note' : 'Suggest tags and summary'}
          </button>
        </div>
        {note.summary && <p className="note-summary">{note.summary}</p>}
      </div>

      {!draft.body.trim() && (
        <div className="templates">
          <span>Start from</span>
          {TEMPLATES.map((t) => (
            <button key={t.name} type="button" className="chip" onClick={() => draft.edit({ body: t.body })}>
              {t.name}
            </button>
          ))}
        </div>
      )}

      <div className="note-body">
        {mode !== 'read' && (
          <Suspense fallback={<p className="editor quiet opening">Opening the editor</p>}>
            <Editor
              title={draft.title}
              value={draft.body}
              onChange={(body) => draft.edit({ body })}
              onSave={() => void draft.save()}
              notes={library.notes}
            />
          </Suspense>
        )}
        {mode !== 'write' && (
          <div className="preview prose" aria-label="Preview">
            {draft.body.trim() ? (
              <Markdown
                notes={library.notes}
                onOpen={open}
                onToggle={toggle}
                onCreate={(title) => create.mutate({ title })}
              >
                {draft.body}
              </Markdown>
            ) : (
              <p className="quiet">Your formatted note appears here.</p>
            )}
          </div>
        )}
      </div>

      {(note.backlinks.length > 0 || (related && related.length > 0)) && (
        <footer className="note-links">
          {note.backlinks.length > 0 && (
            <div>
              <h2>Linked from</h2>
              {note.backlinks.map((n) => (
                <button key={n.id} type="button" className="chip" onClick={() => open(n.id)}>
                  {n.title || 'Untitled'}
                </button>
              ))}
            </div>
          )}
          {related && related.length > 0 && (
            <div>
              <h2>Similar in meaning</h2>
              {related.map((n) => (
                <button key={n.id} type="button" className="chip" onClick={() => open(n.id)}>
                  {n.title || 'Untitled'}
                </button>
              ))}
            </div>
          )}
        </footer>
      )}

      <dialog ref={confirmDelete} className="confirm" aria-labelledby="delete-title">
        <h2 id="delete-title">Delete “{draft.title || 'Untitled'}”?</h2>
        <p>Its text and tracked time are removed for good.</p>
        <form method="dialog">
          <button className="button">Keep note</button>
          <button className="button danger" onClick={() => remove.mutate()}>
            Delete note
          </button>
        </form>
      </dialog>
    </article>
  );
}
