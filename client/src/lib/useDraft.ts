import { useCallback, useEffect, useRef, useState } from 'react';
import type { Note } from '../../../shared/types';
import { api, ApiError } from './api';
import { useStoreNote } from './queries';

export type SaveState = 'saved' | 'saving' | 'unsaved' | 'failed' | 'conflict';
interface Text {
  title: string;
  body: string;
}

const DELAY_MS = 700;

/**
 * Local copy of a note's text that saves itself. Saves never overlap: typing during a save
 * queues exactly one more, sent with the revision the first one returned.
 * Mount with key={note.id} so each note gets its own draft.
 */
export function useDraft(note: Note) {
  const store = useStoreNote();
  const [text, setText] = useState<Text>({ title: note.title, body: note.body });
  const [state, setState] = useState<SaveState>('saved');
  const latest = useRef<Text>(text);
  const saved = useRef<Text>(text);
  const revision = useRef(note.revision);
  const busy = useRef<Promise<void> | null>(null);
  const timer = useRef<number>(undefined);

  const save = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    if (busy.current) return busy.current;
    const run = async () => {
      while (latest.current !== saved.current) {
        const sending = latest.current;
        setState('saving');
        try {
          const result = await api.updateNote(note.id, revision.current, sending);
          revision.current = result.revision;
          saved.current = sending;
          store(result);
        } catch (err) {
          setState(err instanceof ApiError && err.status === 409 ? 'conflict' : 'failed');
          return;
        }
      }
      setState('saved');
    };
    busy.current = run().finally(() => {
      busy.current = null;
    });
    return busy.current;
  }, [note.id, store]);

  const edit = useCallback(
    (changes: Partial<Text>) => {
      latest.current = { ...latest.current, ...changes };
      setText(latest.current);
      setState('unsaved');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void save(), DELAY_MS);
    },
    [save]
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current !== saved.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      void save();
    };
  }, [save]);

  return { ...text, state, edit, save };
}
