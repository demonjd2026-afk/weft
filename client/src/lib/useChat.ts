import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { ChatMessage, Citation } from '../../../shared/types';
import { api } from './api';
import { keys } from './queries';
import { useToast } from './toast';

export interface Live {
  question: string;
  answer: string;
  sources: Citation[] | null;
  error?: string;
}

/** The conversation lives above the panel, so closing the panel never cancels an answer. */
export function useChat() {
  const client = useQueryClient();
  const toast = useToast();
  const { data: messages = [] } = useQuery({ queryKey: keys.messages, queryFn: api.messages });
  const [live, setLive] = useState<Live | null>(null);
  const abort = useRef<AbortController>(null);
  const busy = live !== null && !live.error;

  const ask = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setLive({ question, answer: '', sources: null });
    const fail = (error: string) => setLive((l) => l && { ...l, error });
    try {
      for await (const event of api.ask(question, controller.signal)) {
        if (event.type === 'sources') setLive((l) => l && { ...l, sources: event.sources });
        else if (event.type === 'token') setLive((l) => l && { ...l, answer: l.answer + event.text });
        else if (event.type === 'error') return fail(event.message);
        else {
          const mine: ChatMessage = { id: `q${event.message.id}`, role: 'user', content: question, citations: [] };
          client.setQueryData<ChatMessage[]>(keys.messages, (old = []) => [...old, mine, event.message]);
          setLive(null);
          return;
        }
      }
      fail('The connection dropped before the answer finished. Try again.');
    } catch (err) {
      if (controller.signal.aborted) setLive(null);
      else fail((err as Error).message);
    }
  };

  const clear = async () => {
    try {
      await api.clearMessages();
      setLive(null);
      client.setQueryData(keys.messages, []);
    } catch (err) {
      toast((err as Error).message);
    }
  };

  return { messages, live, busy, ask, clear, stop: () => abort.current?.abort() };
}
export type Chat = ReturnType<typeof useChat>;
