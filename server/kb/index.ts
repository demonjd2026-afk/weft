import type { Ai } from './ai';
import { Assistant } from './assistant';
import type { KbConfig } from './config';
import type { Db } from './db';
import { Notes } from './notes';
import { Retrieval } from './retrieval';
import type { Services } from './routes';
import { migrate } from './schema';

/** Wires the layers together. Nothing below this file knows about AppKit or Express. */
export async function createServices(db: Db, ai: Ai, config: Pick<KbConfig, 'schema'>): Promise<Services> {
  const names = await migrate(db, config.schema);
  const notes = new Notes(db, names);
  const retrieval = new Retrieval(db, names, ai);
  return { notes, retrieval, assistant: new Assistant(db, names, ai, notes, retrieval) };
}
