import type { Graph, RelatedNote, SearchHit, SearchResult } from '../../shared/types';
import type { Ai } from './ai';
import type { Db } from './db';
import type { Names } from './schema';

/** Small, because a call with more texts than the workspace allows per second is refused every time. */
const EMBED_BATCH = 5;
/** Standard constant for reciprocal rank fusion. */
const RRF_K = 60;
/** Something is always the closest. Below this, two notes are not worth calling similar. */
const ALIKE = 0.5;
/** In a search list, matches by meaning alone fade fast, so only the closest few are shown. */
const MEANING_ONLY = 3;

export interface Passage {
  noteId: string;
  title: string;
  content: string;
  matchedBy: SearchHit['matchedBy'];
}

export const toVector = (v: number[]) => `[${v.join(',')}]`;

/** Keeps embeddings current and finds passages by meaning and by words together. */
export class Retrieval {
  private readonly running = new Map<string, Promise<void>>();
  private readonly queued = new Map<string, Promise<void>>();

  constructor(
    private readonly db: Db,
    private readonly n: Names,
    private readonly ai: Ai
  ) {}

  /**
   * Embeds every passage of this owner that has no vector yet. One run per owner at a time.
   * Everyone who arrives mid-run shares the single run that follows, which catches what was saved in between.
   */
  catchUp(owner: string): Promise<void> {
    const queued = this.queued.get(owner);
    if (queued) return queued;
    const current = this.running.get(owner);
    if (!current) return this.run(owner);
    const next = current
      .catch(() => undefined)
      .then(() => {
        this.queued.delete(owner);
        return this.run(owner);
      });
    this.queued.set(owner, next);
    return next;
  }

  private run(owner: string): Promise<void> {
    const run = this.embedPending(owner).finally(() => {
      if (this.running.get(owner) === run) this.running.delete(owner);
    });
    this.running.set(owner, run);
    return run;
  }

  private async embedPending(owner: string) {
    const { schema: s, vector: v } = this.n;
    for (;;) {
      const { rows } = await this.db.query<{ id: string; embed_input: string }>(
        `SELECT id::text, embed_input FROM ${s}.chunks WHERE owner = $1 AND embedding IS NULL ORDER BY id LIMIT ${EMBED_BATCH}`,
        [owner]
      );
      if (rows.length === 0) return;
      const vectors = await this.ai.embed(rows.map((r) => r.embed_input));
      // A passage edited meanwhile was deleted and reinserted under a new id, so a stale vector lands nowhere.
      await this.db.query(
        `UPDATE ${s}.chunks c SET embedding = u.e::${v}.vector FROM unnest($1::bigint[], $2::text[]) AS u(id, e) WHERE c.id = u.id`,
        [rows.map((r) => r.id), vectors.map(toVector)]
      );
    }
  }

  async passages(owner: string, question: string, limit: number): Promise<{ passages: Passage[]; wordsOnly: boolean }> {
    const { schema: s, vector: v } = this.n;
    let vector: string | null = null;
    try {
      await this.catchUp(owner);
      vector = toVector((await this.ai.embed([question]))[0]);
    } catch (err) {
      console.warn('[weft] Embedding unavailable, falling back to word search:', (err as Error).message);
    }
    const { rows } = await this.db.query<{
      note_id: string;
      title: string;
      content: string;
      by_meaning: boolean;
      by_words: boolean;
    }>(
      `WITH wanted AS (
         SELECT nullif(replace(plainto_tsquery('english', $2)::text, '&', '|'), '')::tsquery AS q
       ), meaning AS (
         SELECT id, row_number() OVER (ORDER BY embedding OPERATOR(${v}.<=>) $3::${v}.vector) AS rank
           FROM ${s}.chunks WHERE owner = $1 AND embedding IS NOT NULL AND $3::text IS NOT NULL
          ORDER BY rank LIMIT 24
       ), words AS (
         SELECT c.id, row_number() OVER (ORDER BY ts_rank_cd(c.words, wanted.q) DESC, c.id) AS rank
           FROM ${s}.chunks c, wanted WHERE c.owner = $1 AND c.words @@ wanted.q
          ORDER BY rank LIMIT 24
       )
       SELECT c.note_id, n.title, c.content, meaning.id IS NOT NULL AS by_meaning, words.id IS NOT NULL AS by_words
         FROM meaning FULL JOIN words USING (id)
         JOIN ${s}.chunks c USING (id) JOIN ${s}.notes n ON n.id = c.note_id
        ORDER BY coalesce(1.0 / (${RRF_K} + meaning.rank), 0) + coalesce(1.0 / (${RRF_K} + words.rank), 0) DESC, c.id
        LIMIT $4`,
      [owner, question, vector, limit]
    );
    return {
      wordsOnly: vector === null,
      passages: rows.map((r) => ({
        noteId: r.note_id,
        title: r.title,
        content: r.content,
        matchedBy: r.by_meaning && r.by_words ? 'both' : r.by_meaning ? 'meaning' : 'words',
      })),
    };
  }

  async search(owner: string, query: string): Promise<SearchResult> {
    const { passages, wordsOnly } = await this.passages(owner, query, 24);
    const hits = new Map<string, SearchHit>();
    let byMeaning = 0;
    for (const p of passages) {
      if (!hits.has(p.noteId) && (p.matchedBy !== 'meaning' || byMeaning++ < MEANING_ONLY)) {
        hits.set(p.noteId, {
          id: p.noteId,
          title: p.title,
          snippet: p.content.replace(/\s+/g, ' ').slice(0, 160),
          matchedBy: p.matchedBy,
        });
      }
    }
    return { hits: [...hits.values()].slice(0, 8), wordsOnly };
  }

  /** Notes closest in meaning, comparing the average of each note's passages. */
  async related(owner: string, noteId: string): Promise<RelatedNote[]> {
    const { schema: s, vector: v } = this.n;
    const { rows } = await this.db.query<{ id: string; title: string; similarity: number }>(
      `WITH centers AS (
         SELECT note_id, ${v}.avg(embedding) AS center FROM ${s}.chunks WHERE owner = $1 AND embedding IS NOT NULL GROUP BY note_id
       )
       SELECT n.id, n.title, (1 - (a.center OPERATOR(${v}.<=>) b.center))::float8 AS similarity
         FROM centers a JOIN centers b ON b.note_id <> a.note_id JOIN ${s}.notes n ON n.id = b.note_id
        WHERE a.note_id = $2 AND 1 - (a.center OPERATOR(${v}.<=>) b.center) >= ${ALIKE} ORDER BY similarity DESC LIMIT 4`,
      [owner, noteId]
    );
    return rows;
  }

  /** Each note's two closest neighbours, for the graph. Capped so the pairwise comparison stays quick. */
  async meaning(owner: string): Promise<Graph['meaning']> {
    const { schema: s, vector: v } = this.n;
    const { rows } = await this.db.query<{ source: string; target: string; similarity: number }>(
      `WITH centers AS MATERIALIZED (
         SELECT c.note_id, ${v}.avg(c.embedding) AS center
           FROM ${s}.chunks c
          WHERE c.embedding IS NOT NULL
            AND c.note_id IN (SELECT id FROM ${s}.notes WHERE owner = $1 ORDER BY updated_at DESC LIMIT 250)
          GROUP BY c.note_id
       ), ranked AS (
         SELECT a.note_id AS a, b.note_id AS b, (1 - (a.center OPERATOR(${v}.<=>) b.center))::float8 AS similarity,
                row_number() OVER (PARTITION BY a.note_id ORDER BY a.center OPERATOR(${v}.<=>) b.center) AS rank
           FROM centers a JOIN centers b ON b.note_id <> a.note_id
       )
       SELECT least(a, b) AS source, greatest(a, b) AS target, max(similarity) AS similarity
         FROM ranked WHERE rank <= 2 AND similarity >= ${ALIKE} GROUP BY 1, 2`,
      [owner]
    );
    return rows;
  }
}
