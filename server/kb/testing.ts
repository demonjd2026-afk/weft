import type { PGlite } from '@electric-sql/pglite';
import type { Ai, ChatTurn } from './ai';
import { EMBEDDING_DIMENSIONS } from './config';
import type { Db, Queryable } from './db';

/** In-process PostgreSQL, so tests run the real SQL with no network. */
export function dbFromPglite(pg: PGlite): Db {
  const wrap = (q: Pick<PGlite, 'query'>): Queryable => ({ query: (text, values) => q.query(text, values) });
  return { ...wrap(pg), tx: (fn) => pg.transaction((t) => fn(wrap(t))) };
}

/** Bag-of-words vectors: texts that share words end up close together. The base value gives unrelated texts a little in common, as real models do. */
function hashVector(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0.06);
  for (const word of text.toLowerCase().match(/[a-z]{3,}/g) ?? []) {
    let h = 7;
    for (const ch of word.slice(0, 6)) h = (h * 31 + ch.charCodeAt(0)) % EMBEDDING_DIMENSIONS;
    v[h] += 1;
  }
  return v;
}

export function fakeAi(reply: (turns: ChatTurn[]) => string, delayMs = 0): Ai & { embedded: string[]; down: boolean } {
  const ai = {
    embedded: [] as string[],
    down: false,
    embed(inputs: string[]) {
      if (ai.down) return Promise.reject(new Error('embedding model is down'));
      ai.embedded.push(...inputs);
      return Promise.resolve(inputs.map(hashVector));
    },
    async *chat(turns: ChatTurn[]): AsyncGenerator<string> {
      const text = reply(turns);
      if (!delayMs) {
        yield text;
        return;
      }
      for (const part of text.match(/\S+\s*/g) ?? []) {
        await new Promise((r) => setTimeout(r, delayMs));
        yield part;
      }
    },
  };
  return ai;
}
