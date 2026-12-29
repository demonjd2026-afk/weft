import { Pin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { Library, NoteSummary } from '../../../shared/types';
import { ago, duration } from '../lib/format';

const STRAND = 11;
const MAX_STRANDS = 6;
const priorityName = ['', 'Low priority', 'Medium priority', 'High priority'];

interface Strand {
  id: string;
  color: number;
  first: number;
  last: number;
}

/** A thread starts at the first visible note with a tag and ends at the last one. */
function strandsFor(notes: NoteSummary[], tags: Library['tags']): Strand[] {
  return tags.slice(0, MAX_STRANDS).flatMap(({ id, color }) => {
    const at = notes.flatMap((n, i) => (n.tagIds.includes(id) ? [i] : []));
    return at.length > 0 ? [{ id, color, first: at[0], last: at[at.length - 1] }] : [];
  });
}

function Threads({ strands, index, tagIds }: { strands: Strand[]; index: number; tagIds: string[] }) {
  return (
    <span className="threads" style={{ width: Math.max(1, strands.length) * STRAND + 6 }} aria-hidden="true">
      {strands.map((s, i) => (
        <span key={s.id} className={`strand c${s.color}`} style={{ left: i * STRAND + 4 }}>
          {index >= s.first && index <= s.last && (
            <i style={{ top: index === s.first ? 26 : 0, bottom: index === s.last ? 'calc(100% - 26px)' : 0 }} />
          )}
          {tagIds.includes(s.id) && <b />}
        </span>
      ))}
    </span>
  );
}

export function NoteList({ library, activeId, tagId }: { library: Library; activeId?: string; tagId: string | null }) {
  const [sort, setSort] = useState<'recent' | 'priority'>('recent');
  const tag = library.tags.find((t) => t.id === tagId);
  const notes = useMemo(() => {
    const visible = tag ? library.notes.filter((n) => n.tagIds.includes(tag.id)) : library.notes;
    if (sort === 'recent') return visible;
    return [...visible].sort((a, b) => b.priority - a.priority || b.updatedAt.localeCompare(a.updatedAt));
  }, [library.notes, tag, sort]);
  const strands = useMemo(() => strandsFor(notes, library.tags), [notes, library.tags]);

  return (
    <section className="note-list" aria-label="Notes">
      <header>
        <h1>{tag ? tag.name : 'Notes'}</h1>
        <label>
          <span className="visually-hidden">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="recent">Recently edited</option>
            <option value="priority">Highest priority</option>
          </select>
        </label>
      </header>
      <ol>
        {notes.map((note, index) => (
          <li key={note.id}>
            <Link
              to={`/notes/${note.id}${tag ? `?tag=${tag.id}` : ''}`}
              className="note-row"
              aria-current={note.id === activeId ? 'page' : undefined}
            >
              <Threads strands={strands} index={index} tagIds={note.tagIds} />
              <span className="note-row-text">
                <span className="note-row-title">
                  <strong>{note.title || 'Untitled'}</strong>
                  {note.pinned && <Pin size={13} aria-label="Pinned" />}
                </span>
                <span className="note-row-excerpt">{note.excerpt || 'No text yet'}</span>
                <span className="note-row-meta">
                  {note.priority > 0 && <em className={`p${note.priority}`}>{priorityName[note.priority]}</em>}
                  <span>{ago(note.updatedAt)}</span>
                  {note.trackedSeconds > 59 && <span>{duration(note.trackedSeconds)}</span>}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
