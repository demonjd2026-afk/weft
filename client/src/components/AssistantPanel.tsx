import { ArrowUp, BookmarkPlus, Eraser, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ChatMessage } from '../../../shared/types';
import { LIMITS } from '../../../shared/types';
import { useCreateNote, useLibrary } from '../lib/queries';
import { STARTERS } from '../lib/starters';
import type { Chat } from '../lib/useChat';
import { SampleButton } from './SampleButton';
import { Markdown } from './Markdown';

export function AskBox({
  chat,
  onAsk,
  placeholder,
  rows = 2,
}: {
  chat: Chat;
  onAsk?: () => void;
  placeholder: string;
  rows?: number;
}) {
  const [question, setQuestion] = useState('');
  const submit = () => {
    if (!question.trim() || chat.busy) return;
    void chat.ask(question);
    setQuestion('');
    onAsk?.();
  };
  return (
    <form
      className="ask"
      data-busy={chat.busy}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        rows={rows}
        value={question}
        maxLength={LIMITS.question}
        placeholder={placeholder}
        aria-label="Question"
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {chat.busy ? (
        <button type="button" className="ask-send" aria-label="Stop answering" onClick={chat.stop}>
          <Square size={14} fill="currentColor" />
        </button>
      ) : (
        <button type="submit" className="ask-send" aria-label="Ask" disabled={!question.trim()}>
          <ArrowUp size={18} />
        </button>
      )}
    </form>
  );
}

export function AssistantPanel({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const navigate = useNavigate();
  const { data: library } = useLibrary();
  const { messages, live, busy } = chat;
  const log = useRef<HTMLDivElement>(null);
  const notes = library?.notes ?? [];
  const open = (id: string) => void navigate(`/notes/${id}`);
  const keep = useCreateNote((note) => open(note.id));

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages.length, live?.answer, live?.sources]);

  const keepAnswer = (answer: ChatMessage, question: string) => {
    const from = answer.citations.map((c) => `- [[${c.title}]]`).join('\n');
    const body = `${answer.content.replace(/\s?\[\d+\]/g, '')}${from ? `\n\n## Sources\n\n${from}` : ''}`;
    keep.mutate({ title: question.slice(0, LIMITS.title), body, tags: ['answer'] });
  };

  return (
    <aside className="assistant frame" aria-label="Ask your notes">
      <header>
        <h2>Ask your notes</h2>
        {messages.length > 0 && (
          <button
            type="button"
            className="icon-button"
            aria-label="Clear conversation"
            title="Clear conversation"
            disabled={busy}
            onClick={() => void chat.clear()}
          >
            <Eraser size={16} />
          </button>
        )}
        <button type="button" className="icon-button" aria-label="Close" title="Close" onClick={onClose}>
          <X size={17} />
        </button>
      </header>

      <div className="chat" ref={log}>
        {messages.length === 0 && !live && (
          <div className="chat-empty">
            <p>
              Answers come only from what you’ve written, with a link to each source. New notes count straight away.
            </p>
            {library?.notes.length === 0 && <SampleButton />}
            {notes.length > 0 &&
              STARTERS.map((s) => (
                <button key={s} type="button" className="starter" onClick={() => void chat.ask(s)}>
                  {s}
                </button>
              ))}
          </div>
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <div key={m.id} className="message user">
              {m.content}
            </div>
          ) : (
            <div key={m.id} className="message answer">
              <div className="prose">
                <Markdown notes={notes} onOpen={open} citations={m.citations}>
                  {m.content}
                </Markdown>
              </div>
              <div className="sources">
                {m.citations.map((c) => (
                  <button key={c.n} type="button" onClick={() => open(c.noteId)}>
                    <b>{c.n}</b> {c.title}
                  </button>
                ))}
                <button
                  type="button"
                  className="keep"
                  disabled={keep.isPending}
                  onClick={() => keepAnswer(m, messages[i - 1]?.content ?? 'Answer')}
                >
                  <BookmarkPlus size={14} /> Keep as note
                </button>
              </div>
            </div>
          )
        )}
        {live && (
          <>
            <div className="message user">{live.question}</div>
            <div className="message answer" aria-live="polite">
              {live.answer ? (
                <div className="prose">
                  <Markdown notes={notes} onOpen={open} citations={live.sources ?? []}>
                    {live.answer}
                  </Markdown>
                </div>
              ) : (
                !live.error && (
                  <p className="working">
                    <span className="shuttle" aria-hidden="true" />
                    {live.sources === null
                      ? 'Searching your notes'
                      : `Reading ${live.sources.length} ${live.sources.length === 1 ? 'note' : 'notes'}`}
                  </p>
                )
              )}
              {live.error && (
                <p className="chat-error">
                  {live.error}{' '}
                  <button type="button" onClick={() => void chat.ask(live.question)}>
                    Ask again
                  </button>
                </p>
              )}
            </div>
          </>
        )}
      </div>
      <AskBox chat={chat} placeholder="Ask about anything you’ve written" />
    </aside>
  );
}
