import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { NoteList } from '../components/NoteList';
import { NotePane } from '../components/NotePane';
import { StartNote } from '../components/StartNote';
import { useLibrary, useNote } from '../lib/queries';
import type { Library } from '../../../shared/types';

function OpenNote({ id, library }: { id: string; library: Library }) {
  const { data, error, refetch } = useNote(id);
  const [version, setVersion] = useState(0);
  if (error && !data) {
    return (
      <div className="empty">
        <h2>This note can’t be opened</h2>
        <p>{error.message}</p>
      </div>
    );
  }
  if (!data) return <div className="empty" aria-busy="true" />;
  return (
    <NotePane
      key={`${id}:${version}`}
      note={data}
      library={library}
      onReload={() => void refetch().then(() => setVersion((v) => v + 1))}
    />
  );
}

export function NotesPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { data: library, error, failureReason, refetch } = useLibrary();

  if (!library) {
    return (
      <main className="empty tall frame" aria-busy={!error}>
        {(error ?? failureReason) && (
          <>
            <h1>{error ? 'Your notes didn’t load' : 'Waking the database'}</h1>
            <p>{(error ?? failureReason)?.message}</p>
            {error && (
              <button type="button" className="button primary" onClick={() => void refetch()}>
                Try again
              </button>
            )}
          </>
        )}
      </main>
    );
  }
  return (
    <main className="notes frame" data-open={Boolean(id)} data-empty={library.notes.length === 0}>
      {library.notes.length > 0 && <NoteList library={library} activeId={id} tagId={params.get('tag')} />}
      {id ? <OpenNote key={id} id={id} library={library} /> : <StartNote first={library.notes.length === 0} />}
    </main>
  );
}
