export type Row = Record<string, unknown>;

export interface Queryable {
  // `any` lets plain interfaces describe a row. Row values stay unknown when no type is given.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query<T extends Record<string, any> = Row>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Db extends Queryable {
  /** Runs fn in one transaction on one connection. Rolls back if fn throws. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

interface PoolLike extends Queryable {
  connect(): Promise<Queryable & { release(destroy?: boolean): void }>;
}

export function dbFromPool(pool: PoolLike): Db {
  return {
    query: (text, values) => pool.query(text, values),
    async tx(fn) {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {
          broken = true;
        });
        throw err;
      } finally {
        client.release(broken);
      }
    },
  };
}
