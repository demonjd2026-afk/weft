import type {
  AskEvent,
  AssistAction,
  ChatMessage,
  Graph,
  Library,
  Note,
  Priority,
  RelatedNote,
  RunningTimer,
  SearchResult,
  Suggestion,
  Task,
  TextEvent,
  TimeReport,
} from '../../../shared/types';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function send(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api/kb${path}`, {
      method,
      signal,
      headers: { 'X-Weft': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, 'Weft can’t reach the server. Check your connection.');
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, detail?.error ?? 'Something failed on the server.');
  }
  return res;
}

const json = async <T>(path: string, method?: string, body?: unknown, signal?: AbortSignal) =>
  (await (await send(path, method, body, signal)).json()) as T;

export interface NoteChanges {
  title?: string;
  body?: string;
  priority?: Priority;
  pinned?: boolean;
  tags?: string[];
  summary?: string;
}

async function* events<E>(path: string, body: unknown, signal: AbortSignal): AsyncGenerator<E> {
  const res = await send(path, 'POST', body, signal);
  if (!res.body) return;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    pending += value;
    const parts = pending.split('\n\n');
    pending = parts.pop() ?? '';
    for (const part of parts) if (part.startsWith('data: ')) yield JSON.parse(part.slice(6)) as E;
  }
}

export const api = {
  library: () => json<Library>('/library'),
  note: (id: string) => json<Note>(`/notes/${id}`),
  createNote: (input: { title?: string; body?: string; tags?: string[] }) => json<Note>('/notes', 'POST', input),
  updateNote: (id: string, revision: number, changes: NoteChanges) =>
    json<Note>(`/notes/${id}`, 'PATCH', { revision, ...changes }),
  deleteNote: (id: string) => send(`/notes/${id}`, 'DELETE'),
  related: (id: string) => json<RelatedNote[]>(`/notes/${id}/related`),
  suggest: (id: string) => json<Suggestion>(`/notes/${id}/suggest`, 'POST'),
  startTimer: (id: string) => json<RunningTimer>(`/notes/${id}/timer`, 'POST'),
  stopTimer: () => send('/timer', 'DELETE'),
  graph: () => json<Graph>('/graph'),
  time: () => json<TimeReport>(`/time?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`),
  search: (q: string, signal: AbortSignal) =>
    json<SearchResult>(`/search?q=${encodeURIComponent(q)}`, 'GET', undefined, signal),
  loadSamples: () => json<Library>('/samples', 'POST'),
  messages: () => json<ChatMessage[]>('/messages'),
  clearMessages: () => send('/messages', 'DELETE'),

  tasks: () => json<Task[]>('/tasks'),
  setTask: (task: Task, done: boolean) =>
    send(`/notes/${task.noteId}/task`, 'PATCH', { line: task.line, text: task.text, done }),
  ask: (question: string, signal: AbortSignal) => events<AskEvent>('/ask', { question }, signal),
  assist: (action: AssistAction, title: string, text: string, signal: AbortSignal) =>
    events<TextEvent>('/assist', { action, title, text }, signal),
  brief: (signal: AbortSignal) => events<TextEvent>('/brief', {}, signal),
};
