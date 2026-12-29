import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { Library, Note, Task } from '../../../shared/types';
import { api, type NoteChanges } from './api';
import { useToast } from './toast';

export const keys = {
  library: ['library'] as const,
  note: (id: string) => ['note', id] as const,
  related: (id: string) => ['related', id] as const,
  graph: ['graph'] as const,
  time: ['time'] as const,
  tasks: ['tasks'] as const,
  messages: ['messages'] as const,
};

export const useLibrary = () => useQuery({ queryKey: keys.library, queryFn: api.library });
export const useNote = (id: string) => useQuery({ queryKey: keys.note(id), queryFn: () => api.note(id) });

/** Links by meaning arrive a few seconds after new notes are saved, so look again a few times until they do. */
export const useGraph = () =>
  useQuery({
    queryKey: keys.graph,
    queryFn: api.graph,
    refetchInterval: ({ state }) => (state.data?.meaning.length === 0 && state.dataUpdateCount < 8 ? 3_000 : false),
  });
export const useTime = () => useQuery({ queryKey: keys.time, queryFn: api.time, refetchInterval: 60_000 });
export const useTasks = () => useQuery({ queryKey: keys.tasks, queryFn: api.tasks });

/** Ticks at once and puts the tick back if the server refuses. */
export function useSetTask() {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ task, done }: { task: Task; done: boolean }) => api.setTask(task, done),
    onMutate: ({ task, done }) => {
      client.setQueryData<Task[]>(keys.tasks, (old) =>
        old?.map((t) => (t.noteId === task.noteId && t.line === task.line ? { ...t, done } : t))
      );
    },
    onError: (err) => toast(err.message),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.tasks });
      void client.invalidateQueries({ queryKey: ['note'] });
      void client.invalidateQueries({ queryKey: keys.library });
    },
  });
}

/** Puts a saved note in the cache and refreshes everything derived from it. */
export function useStoreNote() {
  const client = useQueryClient();
  return useCallback(
    (note: Note) => {
      client.setQueryData(keys.note(note.id), note);
      void client.invalidateQueries({ queryKey: keys.library });
      void client.invalidateQueries({ queryKey: keys.graph });
      void client.invalidateQueries({ queryKey: keys.tasks });
      void client.invalidateQueries({ queryKey: ['related'] });
      void client.invalidateQueries({ queryKey: ['note'], predicate: (q) => q.queryKey[1] !== note.id });
    },
    [client]
  );
}

export function useCreateNote(onCreated: (note: Note) => void) {
  const store = useStoreNote();
  const toast = useToast();
  return useMutation({
    mutationFn: api.createNote,
    onSuccess: (note) => {
      store(note);
      onCreated(note);
    },
    onError: (err) => toast(err.message),
  });
}

/** For priority, pin, tags and summary. Text goes through the draft hook instead. */
export function useUpdateDetails(id: string) {
  const client = useQueryClient();
  const store = useStoreNote();
  const toast = useToast();
  return useMutation({
    mutationFn: (changes: Omit<NoteChanges, 'title' | 'body'>) =>
      api.updateNote(id, client.getQueryData<Note>(keys.note(id))?.revision ?? 1, changes),
    onSuccess: store,
    onError: (err) => toast(err.message),
  });
}

export function useTimer() {
  const client = useQueryClient();
  const toast = useToast();
  const settle = () => {
    void client.invalidateQueries({ queryKey: keys.library });
    void client.invalidateQueries({ queryKey: keys.time });
  };
  const patch = (timer: Library['timer']) =>
    client.setQueryData<Library>(keys.library, (old) => old && { ...old, timer });
  const start = useMutation({
    mutationFn: api.startTimer,
    onSuccess: patch,
    onSettled: settle,
    onError: (e) => toast(e.message),
  });
  const stop = useMutation({
    mutationFn: api.stopTimer,
    onSuccess: () => patch(null),
    onSettled: settle,
    onError: (e) => toast(e.message),
  });
  return { start, stop };
}

export function useLoadSamples() {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationKey: ['samples'],
    mutationFn: api.loadSamples,
    onSuccess: (library) => {
      client.setQueryData(keys.library, library);
      void client.invalidateQueries();
    },
    onError: (err) => toast(err.message),
  });
}
