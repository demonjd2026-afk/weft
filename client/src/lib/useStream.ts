import { useCallback, useEffect, useRef, useState } from 'react';
import type { TextEvent } from '../../../shared/types';

export interface StreamState {
  text: string;
  status: 'idle' | 'running' | 'done' | 'failed';
  error?: string;
}
const idle: StreamState = { text: '', status: 'idle' };

/** Collects streamed model text. Starting again, resetting or leaving the page cancels the request. */
export function useStream() {
  const [state, setState] = useState<StreamState>(idle);
  const abort = useRef<AbortController>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const start = useCallback(async (source: (signal: AbortSignal) => AsyncGenerator<TextEvent>) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setState({ text: '', status: 'running' });
    const fail = (error: string) => setState((s) => ({ ...s, status: 'failed', error }));
    try {
      for await (const event of source(controller.signal)) {
        if (controller.signal.aborted) return;
        if (event.type === 'token') setState((s) => ({ ...s, text: s.text + event.text }));
        else if (event.type === 'error') return fail(event.message);
        else return setState((s) => ({ ...s, status: 'done' }));
      }
      fail('The connection dropped. Try again.');
    } catch (err) {
      if (!controller.signal.aborted) fail((err as Error).message);
    }
  }, []);

  const reset = useCallback(() => {
    abort.current?.abort();
    setState(idle);
  }, []);
  return { ...state, start, reset };
}
