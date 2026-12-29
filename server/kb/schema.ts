import type { Db, Queryable } from './db';
import { EMBEDDING_DIMENSIONS } from './config';

/** Table names and vector syntax, resolved once at startup. Never built from request data. */
export interface Names {
  schema: string;
  /** Schema that holds the pgvector extension. It may predate this app. */
  vector: string;
}

const quote = (identifier: string) => `"${identifier.replace(/"/g, '""')}"`;

type Migration = (n: Names) => string[];

/** Append only. Each entry runs once, in order. */
const migrations: Migration[] = [
  ({ schema: s, vector: v }) => [
    `CREATE TABLE ${s}.notes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner text NOT NULL,
      title text NOT NULL DEFAULT '',
      body text NOT NULL DEFAULT '',
      summary text,
      priority smallint NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3),
      pinned boolean NOT NULL DEFAULT false,
      revision integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`,
    `CREATE INDEX notes_owner_updated ON ${s}.notes (owner, updated_at DESC)`,
    `CREATE INDEX notes_owner_title ON ${s}.notes (owner, lower(title))`,
    `CREATE TABLE ${s}.tags (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner text NOT NULL,
      name text NOT NULL,
      color smallint NOT NULL,
      UNIQUE (owner, name)
    )`,
    `CREATE TABLE ${s}.note_tags (
      note_id uuid NOT NULL REFERENCES ${s}.notes ON DELETE CASCADE,
      tag_id uuid NOT NULL REFERENCES ${s}.tags ON DELETE CASCADE,
      PRIMARY KEY (note_id, tag_id)
    )`,
    `CREATE INDEX note_tags_tag ON ${s}.note_tags (tag_id)`,
    `CREATE TABLE ${s}.links (
      source_id uuid NOT NULL REFERENCES ${s}.notes ON DELETE CASCADE,
      target_title text NOT NULL,
      PRIMARY KEY (source_id, target_title)
    )`,
    `CREATE INDEX links_target ON ${s}.links (target_title)`,
    // No approximate index on purpose: every search is filtered to one owner, and an HNSW
    // scan applies that filter after picking neighbours, which can drop valid results.
    `CREATE TABLE ${s}.chunks (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      note_id uuid NOT NULL REFERENCES ${s}.notes ON DELETE CASCADE,
      owner text NOT NULL,
      ordinal integer NOT NULL,
      content text NOT NULL,
      embed_input text NOT NULL,
      embedding ${v}.vector(${EMBEDDING_DIMENSIONS}),
      words tsvector GENERATED ALWAYS AS (to_tsvector('english', embed_input)) STORED
    )`,
    `CREATE INDEX chunks_owner ON ${s}.chunks (owner)`,
    `CREATE INDEX chunks_note ON ${s}.chunks (note_id)`,
    `CREATE INDEX chunks_words ON ${s}.chunks USING gin (words)`,
    `CREATE TABLE ${s}.time_entries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      note_id uuid NOT NULL REFERENCES ${s}.notes ON DELETE CASCADE,
      owner text NOT NULL,
      started_at timestamptz NOT NULL DEFAULT now(),
      ended_at timestamptz,
      CHECK (ended_at IS NULL OR ended_at >= started_at)
    )`,
    `CREATE INDEX time_entries_note ON ${s}.time_entries (note_id)`,
    `CREATE INDEX time_entries_owner ON ${s}.time_entries (owner, started_at)`,
    `CREATE UNIQUE INDEX one_running_timer ON ${s}.time_entries (owner) WHERE ended_at IS NULL`,
    `CREATE TABLE ${s}.messages (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      owner text NOT NULL,
      role text NOT NULL CHECK (role IN ('user', 'assistant')),
      content text NOT NULL,
      citations jsonb NOT NULL DEFAULT '[]',
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    `CREATE INDEX messages_owner ON ${s}.messages (owner, id)`,
  ],
];

async function findVectorSchema(q: Queryable): Promise<string | undefined> {
  const { rows } = await q.query<{ nspname: string }>(
    `SELECT n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'vector'`
  );
  return rows[0]?.nspname;
}

export async function migrate(db: Db, schemaName: string): Promise<Names> {
  const schema = quote(schemaName);
  return db.tx(async (q) => {
    // Two app instances may start together during a rolling deploy.
    await q.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`weft:${schemaName}`]);
    const existing = await q.query(`SELECT 1 FROM pg_namespace WHERE nspname = $1`, [schemaName]);
    if (existing.rows.length === 0) await q.query(`CREATE SCHEMA ${schema}`);

    let vectorSchema = await findVectorSchema(q);
    if (!vectorSchema) {
      await q.query(`CREATE EXTENSION vector WITH SCHEMA ${schema}`);
      vectorSchema = schemaName;
    }
    const names: Names = { schema, vector: quote(vectorSchema) };

    await q.query(
      `CREATE TABLE IF NOT EXISTS ${schema}.migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`
    );
    const { rows } = await q.query<{ version: number }>(
      `SELECT coalesce(max(version), 0)::int AS version FROM ${schema}.migrations`
    );
    for (let version = rows[0].version + 1; version <= migrations.length; version++) {
      for (const statement of migrations[version - 1](names)) await q.query(statement);
      await q.query(`INSERT INTO ${schema}.migrations (version) VALUES ($1)`, [version]);
    }
    return names;
  });
}
