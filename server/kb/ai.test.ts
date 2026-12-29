import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createAi } from './ai';
import { EMBEDDING_DIMENSIONS } from './config';

const config = { schema: 'kb', chatEndpoint: 'chat', embeddingEndpoint: 'embedder' };
const client = {
  getHost: () => Promise.resolve('https://workspace.example'),
  authenticate: (h: Headers) => Promise.resolve(h.set('Authorization', 'Bearer t')),
  request: () => Promise.reject(new Error('unused')),
};
const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0.1);
const countOf = (init?: RequestInit) => (JSON.parse(init?.body as string) as { input: string[] }).input.length;
const refuse = () => Promise.resolve(new Response('{"message":"QPS rate limit"}', { status: 429 }));
const answer = (init?: RequestInit) =>
  Promise.resolve(Response.json({ data: Array.from({ length: countOf(init) }, () => ({ embedding: vector })) }));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('embedding calls', () => {
  test('never sends more texts in a second than the workspace allows', async () => {
    const sent: { at: number; n: number }[] = [];
    vi.stubGlobal('fetch', (_: URL, init?: RequestInit) => {
      sent.push({ at: Date.now(), n: countOf(init) });
      return answer(init);
    });
    const ai = createAi(config, client);
    const all = Promise.all(Array.from({ length: 12 }, () => ai.embed(['a', 'b', 'c', 'd', 'e'])));
    await vi.runAllTimersAsync();
    await all;
    const busiest = Math.max(
      ...sent.map(({ at }) => sent.filter((s) => s.at >= at && s.at < at + 1_000).reduce((sum, s) => sum + s.n, 0))
    );
    expect(busiest).toBeLessThanOrEqual(10);
  });

  test('a busy reply is tried again', async () => {
    const fetch = vi.fn((_: URL, init?: RequestInit) => answer(init)).mockImplementationOnce(refuse);
    vi.stubGlobal('fetch', fetch);
    const result = createAi(config, client).embed(['a']);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toEqual([vector]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('after repeated refusals the reason is reported and the model rests', async () => {
    const fetch = vi.fn(refuse);
    vi.stubGlobal('fetch', fetch);
    const ai = createAi(config, client);
    const first = expect(ai.embed(['a'])).rejects.toThrow(/embedder answered 429.*QPS/);
    await vi.runAllTimersAsync();
    await first;
    await expect(ai.embed(['a'])).rejects.toThrow(/resting/);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
