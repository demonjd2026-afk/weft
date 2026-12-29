import { createWorkspaceClient } from '@databricks/appkit';
import { EMBEDDING_DIMENSIONS, type KbConfig } from './config';

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** The only door to Model Serving. Tests swap in a fake. */
export interface Ai {
  embed(inputs: string[]): Promise<number[][]>;
  chat(turns: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string>;
}

/** Chat models return either a string or a list of typed parts. Reasoning parts are dropped. */
function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part: unknown) => {
      const p = part as { type?: unknown; text?: unknown };
      return p?.type === 'text' && typeof p.text === 'string' ? p.text : '';
    })
    .join('');
}

export function parseChatLine(line: string): string {
  if (!line.startsWith('data:')) return '';
  const data = line.slice(5).trim();
  if (!data || data === '[DONE]') return '';
  const event = JSON.parse(data) as { choices?: { delta?: { content?: unknown } }[]; error?: unknown };
  if (event.error) throw new Error(`Chat endpoint error: ${JSON.stringify(event.error).slice(0, 300)}`);
  return textOf(event.choices?.[0]?.delta?.content);
}

/** Embedding is an extra, so it fails fast and then rests while search carries on with words. */
const EMBED_TIMEOUT_MS = 8_000;
const EMBED_REST_MS = 20_000;
/**
 * The workspace limit counts every text in a call, and is as low as 15 a second. Spacing texts keeps us near half of it.
 */
const MS_PER_TEXT = 130;
const BUSY_RETRIES = [1_500, 3_000];

class Busy extends Error {}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Client = Pick<ReturnType<typeof createWorkspaceClient>, 'request' | 'getHost' | 'authenticate'>;

export function createAi(config: KbConfig, client: Client = createWorkspaceClient()): Ai {
  let rest = { until: 0, reason: '' };
  let freeAt = 0;
  /** Everyone shares one workspace limit, so every call takes its place in one line. */
  const takeTurn = async (texts: number) => {
    const start = Math.max(Date.now(), freeAt);
    freeAt = start + texts * MS_PER_TEXT;
    if (start > Date.now()) await sleep(start - Date.now());
  };

  // Not client.request: it retries a rate-limited call for five minutes and never reports the refusal.
  const embedOnce = async (inputs: string[]) => {
    const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'application/json' });
    await client.authenticate(headers);
    const path = `/serving-endpoints/${encodeURIComponent(config.embeddingEndpoint)}/invocations`;
    const response = await fetch(new URL(path, await client.getHost()), {
      method: 'POST',
      headers,
      body: JSON.stringify({ input: inputs }),
      redirect: 'error',
      signal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
    });
    const text = await response.text();
    if (!response.ok) {
      const message = `${config.embeddingEndpoint} answered ${response.status}: ${text.slice(0, 300)}`;
      throw response.status === 429 ? new Busy(message) : new Error(message);
    }
    const { data } = JSON.parse(text) as { data?: { embedding: number[] }[] };
    const vectors = (data ?? []).map((d) => d.embedding);
    if (vectors.length !== inputs.length || vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)) {
      throw new Error(
        `${config.embeddingEndpoint} did not return ${inputs.length} vectors of ${EMBEDDING_DIMENSIONS} dimensions`
      );
    }
    return vectors;
  };

  // Runs as the app's service principal. Endpoint names come from validated config, never from a request.
  const post = (endpoint: string, body: unknown, accept: string, signal?: AbortSignal) =>
    client.request({
      method: 'POST',
      path: `/serving-endpoints/${encodeURIComponent(endpoint)}/invocations`,
      headers: new Headers({ 'Content-Type': 'application/json', Accept: accept }),
      body: JSON.stringify(body),
      signal,
    });

  return {
    async embed(inputs) {
      if (Date.now() < rest.until) throw new Error(`resting after: ${rest.reason}`);
      try {
        for (let attempt = 0; ; attempt++) {
          await takeTurn(inputs.length);
          try {
            return await embedOnce(inputs);
          } catch (err) {
            if (!(err instanceof Busy) || attempt >= BUSY_RETRIES.length) throw err;
            await sleep(BUSY_RETRIES[attempt]);
          }
        }
      } catch (err) {
        rest = { until: Date.now() + EMBED_REST_MS, reason: (err as Error).message };
        throw err;
      }
    },

    async *chat(turns, signal) {
      const timeout = AbortSignal.timeout(90_000);
      const response = await post(
        config.chatEndpoint,
        { messages: turns, max_tokens: 1_500, stream: true },
        'text/event-stream',
        signal ? AbortSignal.any([signal, timeout]) : timeout
      );
      if (!response.body) throw new Error('Chat endpoint returned no stream');
      const reader = (response.body as ReadableStream<Uint8Array>).getReader();
      const decoder = new TextDecoder();
      let pending = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          pending += done ? decoder.decode() : decoder.decode(value, { stream: true });
          const lines = pending.split('\n');
          pending = done ? '' : (lines.pop() ?? '');
          for (const line of lines) {
            const text = parseChatLine(line.trim());
            if (text) yield text;
          }
          if (done) return;
        }
      } finally {
        await reader.cancel().catch(() => undefined);
      }
    },
  };
}
