import { randomUUID } from 'node:crypto';
import compression from 'compression';
import express, { type Application, type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import type { AskEvent, TextEvent } from '../../shared/types';
import type { Assistant } from './assistant';
import { HttpError } from './errors';
import type { Notes } from './notes';
import type { Retrieval } from './retrieval';
import { loadSamples } from './samples';
import { ownerOf, rateLimit, requireAppHeader, securityHeaders } from './security';
import {
  AssistRequest,
  CreateNote,
  NoteId,
  Question,
  SearchQuery,
  TaskChange,
  TimeZone,
  UpdateNote,
} from './validation';

export interface Services {
  notes: Notes;
  retrieval: Retrieval;
  assistant: Assistant;
}

type Handler = (req: Request, res: Response, owner: string) => Promise<void>;

/** Express 4 does not catch rejected promises, so every handler goes through here. */
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve()
    .then(() => fn(req, res, ownerOf(req)))
    .catch(next);
};

const idOf = (req: Request) => NoteId.parse(req.params.id);

export function registerKnowledgeBase(app: Application, getServices: () => Services, production: boolean) {
  app.use(securityHeaders(production));

  // Built files only. API replies mix private text with user input, so compressing them could leak it.
  app.use('/assets', compression(), (_req, res, next) => {
    // File names change with their content, so a browser never needs to ask again.
    if (production) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    next();
  });

  const api = express.Router();
  const aiLimit = rateLimit(30, 'Too many assistant requests. Wait a minute and try again.');
  const searchLimit = rateLimit(90, 'Too many searches. Wait a minute and try again.');

  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.use(requireAppHeader);
  api.use(rateLimit(600, 'Too many requests. Wait a minute and try again.'));

  /** New text is searchable by words at once. Embedding follows, and a question waits for it. */
  const embedSoon = (owner: string) => {
    getServices()
      .retrieval.catchUp(owner)
      .catch((err: Error) => console.warn('[weft] Will retry embedding on the next question:', err.message));
  };

  api.get(
    '/library',
    handle(async (_req, res, owner) => {
      res.json(await getServices().notes.library(owner));
    })
  );

  api.post(
    '/notes',
    handle(async (req, res, owner) => {
      const { notes } = getServices();
      const id = await notes.create(owner, CreateNote.parse(req.body));
      embedSoon(owner);
      res.status(201).json(await notes.get(owner, id));
    })
  );

  api.get(
    '/notes/:id',
    handle(async (req, res, owner) => {
      res.json(await getServices().notes.get(owner, idOf(req)));
    })
  );

  api.patch(
    '/notes/:id',
    handle(async (req, res, owner) => {
      const { notes } = getServices();
      const id = idOf(req);
      if (await notes.update(owner, id, UpdateNote.parse(req.body))) embedSoon(owner);
      res.json(await notes.get(owner, id));
    })
  );

  api.delete(
    '/notes/:id',
    handle(async (req, res, owner) => {
      await getServices().notes.remove(owner, idOf(req));
      res.status(204).end();
    })
  );

  api.get(
    '/notes/:id/related',
    handle(async (req, res, owner) => {
      res.json(await getServices().retrieval.related(owner, idOf(req)));
    })
  );

  api.post(
    '/notes/:id/suggest',
    aiLimit,
    handle(async (req, res, owner) => {
      const id = idOf(req);
      try {
        res.json(await getServices().assistant.suggest(owner, id));
      } catch (err) {
        if (err instanceof HttpError) throw err;
        console.error('[weft] Suggestion failed:', err);
        throw new HttpError(502, 'The model could not suggest tags. Try again.');
      }
    })
  );

  api.post(
    '/notes/:id/timer',
    handle(async (req, res, owner) => {
      const { notes } = getServices();
      await notes.startTimer(owner, idOf(req));
      res.json(await notes.timer(owner));
    })
  );

  api.delete(
    '/timer',
    handle(async (_req, res, owner) => {
      await getServices().notes.stopTimer(owner);
      res.status(204).end();
    })
  );

  api.get(
    '/graph',
    handle(async (_req, res, owner) => {
      const { notes, retrieval } = getServices();
      const [edges, close] = await Promise.all([notes.links(owner), retrieval.meaning(owner)]);
      const linked = new Set(edges.flatMap((e) => [`${e.source}${e.target}`, `${e.target}${e.source}`]));
      res.json({ edges, meaning: close.filter((m) => !linked.has(`${m.source}${m.target}`)) });
    })
  );

  api.get(
    '/time',
    handle(async (req, res, owner) => {
      res.json(await getServices().notes.timeReport(owner, TimeZone.parse(req.query).tz));
    })
  );

  api.get(
    '/search',
    searchLimit,
    handle(async (req, res, owner) => {
      res.json(await getServices().retrieval.search(owner, SearchQuery.parse(req.query).q));
    })
  );

  api.post(
    '/samples',
    handle(async (_req, res, owner) => {
      const { notes } = getServices();
      await loadSamples(notes, owner);
      embedSoon(owner);
      res.status(201).json(await notes.library(owner));
    })
  );

  api.get(
    '/messages',
    handle(async (_req, res, owner) => {
      res.json(await getServices().assistant.history(owner));
    })
  );

  api.delete(
    '/messages',
    handle(async (_req, res, owner) => {
      await getServices().assistant.clear(owner);
      res.status(204).end();
    })
  );

  /** Streams events to the browser and stops the model when the person leaves. */
  const stream = async <E extends AskEvent | TextEvent>(
    res: Response,
    source: (signal: AbortSignal) => AsyncGenerator<E>
  ) => {
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('X-Accel-Buffering', 'no');
    const send = (event: E | { type: 'error'; message: string }) => res.write(`data: ${JSON.stringify(event)}\n\n`);
    try {
      for await (const event of source(abort.signal)) send(event);
    } catch (err) {
      if (abort.signal.aborted) return;
      console.error('[weft] Model request failed:', err);
      send({ type: 'error', message: 'The model did not answer. Your notes are safe. Try again.' });
    }
    res.end();
  };

  async function* asEvents(tokens: AsyncGenerator<string>): AsyncGenerator<TextEvent> {
    for await (const text of tokens) yield { type: 'token', text };
    yield { type: 'done' };
  }

  api.post(
    '/ask',
    aiLimit,
    handle(async (req, res, owner) => {
      const { question } = Question.parse(req.body);
      const { assistant } = getServices();
      await stream(res, (signal) => assistant.ask(owner, question, signal));
    })
  );

  api.post(
    '/assist',
    aiLimit,
    handle(async (req, res) => {
      const { action, title, text } = AssistRequest.parse(req.body);
      const { assistant } = getServices();
      await stream(res, (signal) => asEvents(assistant.assist(action, title, text, signal)));
    })
  );

  api.post(
    '/brief',
    aiLimit,
    handle(async (_req, res, owner) => {
      const { assistant } = getServices();
      await stream(res, (signal) => asEvents(assistant.brief(owner, signal)));
    })
  );

  api.get(
    '/tasks',
    handle(async (_req, res, owner) => {
      res.json(await getServices().notes.tasks(owner));
    })
  );

  api.patch(
    '/notes/:id/task',
    handle(async (req, res, owner) => {
      await getServices().notes.setTask(owner, idOf(req), TaskChange.parse(req.body));
      embedSoon(owner);
      res.status(204).end();
    })
  );

  api.use((_req, _res, next) => next(new HttpError(404, 'Not found.')));

  // Four parameters mark this as Express's error handler.
  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
    } else if (err instanceof ZodError) {
      const issue = err.issues[0];
      res.status(400).json({ error: `${issue.path.join('.') || 'Request'}: ${issue.message}` });
    } else {
      const reference = randomUUID().slice(0, 8);
      console.error(`[weft] Unexpected error ${reference}:`, err);
      res.status(500).json({ error: `Something failed on the server. Reference ${reference}.` });
    }
  });

  app.use('/api/kb', api);
}
