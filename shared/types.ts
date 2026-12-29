/** Contract between the API and the browser. Both sides import it, so drift is a compile error. */

export type Priority = 0 | 1 | 2 | 3;

export interface Tag {
  id: string;
  name: string;
  color: number;
  count: number;
}

export interface NoteSummary {
  id: string;
  title: string;
  excerpt: string;
  priority: Priority;
  pinned: boolean;
  tagIds: string[];
  trackedSeconds: number;
  updatedAt: string;
}

export interface NoteRef {
  id: string;
  title: string;
}

export interface Note extends NoteSummary {
  body: string;
  summary: string | null;
  revision: number;
  createdAt: string;
  backlinks: NoteRef[];
}

export interface RelatedNote extends NoteRef {
  similarity: number;
}

export interface RunningTimer {
  noteId: string;
  noteTitle: string;
  startedAt: string;
}

export interface Library {
  notes: NoteSummary[];
  tags: Tag[];
  timer: RunningTimer | null;
}

export interface SearchHit extends NoteRef {
  snippet: string;
  matchedBy: 'meaning' | 'words' | 'both';
}

export interface SearchResult {
  hits: SearchHit[];
  /** True when the embedding model could not be reached and only word matching ran. */
  wordsOnly: boolean;
}

export interface Graph {
  /** Links people wrote with [[ ]]. */
  edges: { source: string; target: string }[];
  /** Unlinked notes whose text is close in meaning. */
  meaning: { source: string; target: string; similarity: number }[];
}

export interface Task {
  noteId: string;
  noteTitle: string;
  priority: Priority;
  /** Line of the note's body, counted from 0. */
  line: number;
  text: string;
  done: boolean;
}

export const ASSIST_ACTIONS = ['improve', 'shorten', 'continue', 'tasks'] as const;
export type AssistAction = (typeof ASSIST_ACTIONS)[number];

/** Events sent by POST /api/kb/assist and /api/kb/brief. */
export type TextEvent = { type: 'token'; text: string } | { type: 'done' } | { type: 'error'; message: string };

export interface TimeReport {
  days: { day: string; entries: { noteId: string; title: string; seconds: number }[] }[];
}

export interface Citation {
  n: number;
  noteId: string;
  title: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
}

export interface Suggestion {
  summary: string;
  tags: string[];
}

/** Events sent by POST /api/kb/ask, one JSON object per SSE data line. */
export type AskEvent =
  | { type: 'sources'; sources: Citation[] }
  | { type: 'token'; text: string }
  | { type: 'done'; message: ChatMessage }
  | { type: 'error'; message: string };

export const LIMITS = { title: 200, body: 100_000, tag: 32, tagsPerNote: 12, question: 2_000, assist: 12_000 } as const;
export const TAG_COLORS = 8;
