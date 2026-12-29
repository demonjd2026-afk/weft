import type {
  Graph,
  Library,
  Note,
  NoteSummary,
  Priority,
  RunningTimer,
  Tag,
  Task,
  TimeReport,
} from '../../shared/types';
import { TAG_COLORS } from '../../shared/types';
import type { Db, Queryable, Row } from './db';
import { HttpError } from './errors';
import { chunkNote, excerpt, extractLinks, findCheckboxes, setCheckbox } from './markdown';
import type { Names } from './schema';

const MAX_NOTES = 2_000;

export interface NotePatch {
  revision: number;
  title?: string;
  body?: string;
  priority?: Priority;
  pinned?: boolean;
  tags?: string[];
  summary?: string;
}

const iso = (value: unknown) => new Date(value as string | Date).toISOString();

/** Every statement here filters on owner, so one person can never read or change another's notes. */
export class Notes {
  constructor(
    private readonly db: Db,
    private readonly n: Names
  ) {}

  private select(extra = '') {
    const s = this.n.schema;
    return `SELECT n.id, n.title, left(n.body, 2000) AS head, n.priority, n.pinned, n.updated_at ${extra},
        ARRAY(SELECT nt.tag_id::text FROM ${s}.note_tags nt WHERE nt.note_id = n.id) AS tag_ids,
        (SELECT coalesce(sum(extract(epoch FROM coalesce(t.ended_at, t.started_at) - t.started_at)), 0)::int
           FROM ${s}.time_entries t WHERE t.note_id = n.id) AS tracked
      FROM ${s}.notes n`;
  }

  private summary(row: Row): NoteSummary {
    return {
      id: row.id as string,
      title: row.title as string,
      excerpt: excerpt(row.head as string),
      priority: row.priority as Priority,
      pinned: row.pinned as boolean,
      tagIds: row.tag_ids as string[],
      trackedSeconds: Number(row.tracked),
      updatedAt: iso(row.updated_at),
    };
  }

  async library(owner: string): Promise<Library> {
    const s = this.n.schema;
    const [notes, tags, timer] = await Promise.all([
      this.db.query(`${this.select()} WHERE n.owner = $1 ORDER BY n.pinned DESC, n.updated_at DESC`, [owner]),
      this.db.query<Tag>(
        `SELECT t.id, t.name, t.color, count(nt.note_id)::int AS count
           FROM ${s}.tags t JOIN ${s}.note_tags nt ON nt.tag_id = t.id
          WHERE t.owner = $1 GROUP BY t.id ORDER BY count DESC, t.name`,
        [owner]
      ),
      this.timer(owner),
    ]);
    return { notes: notes.rows.map((r) => this.summary(r)), tags: tags.rows, timer };
  }

  async get(owner: string, id: string): Promise<Note> {
    const s = this.n.schema;
    const { rows } = await this.db.query(
      `${this.select(', n.body, n.summary, n.revision, n.created_at')} WHERE n.owner = $1 AND n.id = $2`,
      [owner, id]
    );
    if (rows.length === 0) throw new HttpError(404, 'That note no longer exists.');
    const row = rows[0];
    const backlinks = await this.db.query<{ id: string; title: string }>(
      `SELECT n.id, n.title FROM ${s}.links l JOIN ${s}.notes n ON n.id = l.source_id
        WHERE n.owner = $1 AND l.target_title = lower($2) AND n.id <> $3 ORDER BY n.title`,
      [owner, (row.title as string).trim(), id]
    );
    return {
      ...this.summary(row),
      body: row.body as string,
      summary: row.summary as string | null,
      revision: row.revision as number,
      createdAt: iso(row.created_at),
      backlinks: backlinks.rows,
    };
  }

  async create(
    owner: string,
    input: { title: string; body: string; tags: string[]; priority?: Priority }
  ): Promise<string> {
    const s = this.n.schema;
    return this.db.tx(async (q) => {
      const count = await q.query<{ c: number }>(`SELECT count(*)::int AS c FROM ${s}.notes WHERE owner = $1`, [owner]);
      if (count.rows[0].c >= MAX_NOTES)
        throw new HttpError(409, `You have reached ${MAX_NOTES} notes. Delete some to add more.`);
      const { rows } = await q.query<{ id: string }>(
        `INSERT INTO ${s}.notes (owner, title, body, priority) VALUES ($1, $2, $3, $4) RETURNING id`,
        [owner, input.title, input.body, input.priority ?? 0]
      );
      const id = rows[0].id;
      await this.setTags(q, owner, id, input.tags);
      await this.setContent(q, owner, id, input.title, input.body);
      return id;
    });
  }

  /** Returns true when the text changed and needs embedding. */
  async update(owner: string, id: string, patch: NotePatch): Promise<boolean> {
    const s = this.n.schema;
    return this.db.tx(async (q) => {
      const { rows } = await q.query<{ title: string; body: string; revision: number }>(
        `SELECT title, body, revision FROM ${s}.notes WHERE owner = $1 AND id = $2 FOR UPDATE`,
        [owner, id]
      );
      if (rows.length === 0) throw new HttpError(404, 'That note no longer exists.');
      const current = rows[0];
      const title = patch.title ?? current.title;
      const body = patch.body ?? current.body;
      const textChanged = title !== current.title || body !== current.body;
      if (textChanged && patch.revision !== current.revision) {
        throw new HttpError(409, 'This note was changed in another window.');
      }
      await q.query(
        `UPDATE ${s}.notes SET title = $3, body = $4, priority = coalesce($5, priority), pinned = coalesce($6, pinned),
            summary = coalesce($7, summary), revision = revision + $8, updated_at = CASE WHEN $8 = 1 THEN now() ELSE updated_at END
          WHERE owner = $1 AND id = $2`,
        [
          owner,
          id,
          title,
          body,
          patch.priority ?? null,
          patch.pinned ?? null,
          patch.summary ?? null,
          textChanged ? 1 : 0,
        ]
      );
      if (patch.tags) await this.setTags(q, owner, id, patch.tags);
      if (textChanged) await this.setContent(q, owner, id, title, body);
      return textChanged;
    });
  }

  async remove(owner: string, id: string): Promise<void> {
    const { rows } = await this.db.query(
      `DELETE FROM ${this.n.schema}.notes WHERE owner = $1 AND id = $2 RETURNING id`,
      [owner, id]
    );
    if (rows.length === 0) throw new HttpError(404, 'That note no longer exists.');
    await this.db.query(
      `DELETE FROM ${this.n.schema}.tags t WHERE owner = $1 AND NOT EXISTS (SELECT 1 FROM ${this.n.schema}.note_tags WHERE tag_id = t.id)`,
      [owner]
    );
  }

  private async setTags(q: Queryable, owner: string, noteId: string, names: string[]) {
    const s = this.n.schema;
    const unique = [...new Set(names)];
    for (const name of unique) {
      // New tags take the least used colour, so threads stay easy to tell apart.
      await q.query(
        `INSERT INTO ${s}.tags (owner, name, color)
         SELECT $1, $2, c FROM generate_series(0, ${TAG_COLORS - 1}) c
          ORDER BY (SELECT count(*) FROM ${s}.tags t WHERE t.owner = $1 AND t.color = c), c LIMIT 1
         ON CONFLICT (owner, name) DO NOTHING`,
        [owner, name]
      );
    }
    await q.query(`DELETE FROM ${s}.note_tags WHERE note_id = $1`, [noteId]);
    await q.query(
      `INSERT INTO ${s}.note_tags (note_id, tag_id) SELECT $1, id FROM ${s}.tags WHERE owner = $2 AND name = ANY($3::text[])`,
      [noteId, owner, unique]
    );
    await q.query(
      `DELETE FROM ${s}.tags t WHERE owner = $1 AND NOT EXISTS (SELECT 1 FROM ${s}.note_tags WHERE tag_id = t.id)`,
      [owner]
    );
  }

  /** Rebuilds links and passages. Unchanged passages keep their embedding, so an edit only re-embeds what moved. */
  private async setContent(q: Queryable, owner: string, noteId: string, title: string, body: string) {
    const s = this.n.schema;
    await q.query(`DELETE FROM ${s}.links WHERE source_id = $1`, [noteId]);
    await q.query(`INSERT INTO ${s}.links (source_id, target_title) SELECT $1, unnest($2::text[])`, [
      noteId,
      extractLinks(body),
    ]);

    const chunks = chunkNote(title.trim(), body);
    const old = await q.query<{ embed_input: string; embedding: string }>(
      `DELETE FROM ${s}.chunks WHERE note_id = $1 RETURNING embed_input, embedding::text AS embedding`,
      [noteId]
    );
    const known = new Map(old.rows.map((r) => [r.embed_input, r.embedding]));
    if (chunks.length === 0) return;
    await q.query(
      `INSERT INTO ${s}.chunks (note_id, owner, ordinal, content, embed_input, embedding)
       SELECT $1, $2, c.ordinal, c.content, c.embed_input, c.embedding::${this.n.vector}.vector
         FROM unnest($3::int[], $4::text[], $5::text[], $6::text[]) AS c(ordinal, content, embed_input, embedding)`,
      [
        noteId,
        owner,
        chunks.map((_, i) => i),
        chunks.map((c) => c.content),
        chunks.map((c) => c.embedInput),
        chunks.map((c) => known.get(c.embedInput) ?? null),
      ]
    );
  }

  async links(owner: string): Promise<Graph['edges']> {
    const s = this.n.schema;
    const { rows } = await this.db.query<{ source: string; target: string }>(
      `SELECT DISTINCT l.source_id AS source, t.id AS target
         FROM ${s}.links l
         JOIN ${s}.notes n ON n.id = l.source_id AND n.owner = $1
         JOIN ${s}.notes t ON t.owner = $1 AND lower(trim(t.title)) = l.target_title AND t.id <> n.id`,
      [owner]
    );
    return rows;
  }

  /** Every checkbox in every note, highest priority first. */
  async tasks(owner: string): Promise<Task[]> {
    const { rows } = await this.db.query<{ id: string; title: string; body: string; priority: Priority }>(
      `SELECT id, title, body, priority FROM ${this.n.schema}.notes
        WHERE owner = $1 AND body ~ '\\[[ xX]\\]' ORDER BY priority DESC, updated_at DESC`,
      [owner]
    );
    return rows.flatMap((n) =>
      findCheckboxes(n.body).map((c) => ({ ...c, noteId: n.id, noteTitle: n.title, priority: n.priority }))
    );
  }

  async setTask(owner: string, id: string, task: { line: number; text: string; done: boolean }): Promise<void> {
    const note = await this.get(owner, id);
    const body = setCheckbox(note.body, task.line, task.text, task.done);
    if (body === null) throw new HttpError(409, 'That task was edited. Reload to see the latest.');
    await this.update(owner, id, { revision: note.revision, body });
  }

  async timer(owner: string): Promise<RunningTimer | null> {
    const s = this.n.schema;
    const { rows } = await this.db.query(
      `SELECT t.note_id, n.title, t.started_at FROM ${s}.time_entries t JOIN ${s}.notes n ON n.id = t.note_id
        WHERE t.owner = $1 AND t.ended_at IS NULL`,
      [owner]
    );
    if (rows.length === 0) return null;
    return {
      noteId: rows[0].note_id as string,
      noteTitle: rows[0].title as string,
      startedAt: iso(rows[0].started_at),
    };
  }

  /** Starting a timer stops the one already running. The unique index backs this up under races. */
  async startTimer(owner: string, noteId: string): Promise<void> {
    const s = this.n.schema;
    await this.db.tx(async (q) => {
      await q.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`timer:${owner}`]);
      await q.query(`UPDATE ${s}.time_entries SET ended_at = now() WHERE owner = $1 AND ended_at IS NULL`, [owner]);
      const { rows } = await q.query(
        `INSERT INTO ${s}.time_entries (note_id, owner) SELECT id, owner FROM ${s}.notes WHERE owner = $1 AND id = $2 RETURNING id`,
        [owner, noteId]
      );
      if (rows.length === 0) throw new HttpError(404, 'That note no longer exists.');
    });
  }

  async stopTimer(owner: string): Promise<void> {
    await this.db.query(
      `UPDATE ${this.n.schema}.time_entries SET ended_at = now() WHERE owner = $1 AND ended_at IS NULL`,
      [owner]
    );
  }

  /** Seven days ending today in the viewer's time zone. An entry counts toward the day it started. */
  async timeReport(owner: string, timeZone: string): Promise<TimeReport> {
    const s = this.n.schema;
    const { rows } = await this.db.query<{
      day: string;
      note_id: string | null;
      title: string | null;
      seconds: number;
    }>(
      `WITH days AS (
         SELECT ((now() AT TIME ZONE $2)::date - g) AS day FROM generate_series(0, 6) g
       ), spent AS (
         SELECT (t.started_at AT TIME ZONE $2)::date AS day, t.note_id, n.title,
                sum(extract(epoch FROM coalesce(t.ended_at, now()) - t.started_at))::int AS seconds
           FROM ${s}.time_entries t JOIN ${s}.notes n ON n.id = t.note_id
          WHERE t.owner = $1 AND t.started_at > now() - interval '9 days'
          GROUP BY 1, 2, 3
       )
       SELECT to_char(d.day, 'YYYY-MM-DD') AS day, spent.note_id, spent.title, coalesce(spent.seconds, 0)::int AS seconds
         FROM days d LEFT JOIN spent ON spent.day = d.day ORDER BY d.day, seconds DESC`,
      [owner, timeZone]
    );
    const days = new Map<string, TimeReport['days'][number]>();
    for (const row of rows) {
      const day = days.get(row.day) ?? { day: row.day, entries: [] };
      if (row.note_id) day.entries.push({ noteId: row.note_id, title: row.title ?? '', seconds: row.seconds });
      days.set(row.day, day);
    }
    return { days: [...days.values()] };
  }

  /** Adds past sessions to a sample note, so the time view has something to show. */
  async addSampleTime(owner: string, noteId: string, daysAgo: number, minutes: number): Promise<void> {
    await this.db.query(
      `INSERT INTO ${this.n.schema}.time_entries (note_id, owner, started_at, ended_at)
       SELECT id, owner, now() - make_interval(days => $3, mins => $4), now() - make_interval(days => $3)
         FROM ${this.n.schema}.notes WHERE owner = $1 AND id = $2`,
      [owner, noteId, daysAgo, minutes]
    );
  }
}
