import { autocompletion, type CompletionContext } from '@codemirror/autocomplete';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorSelection } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { Bold, Check, Code, Heading2, Italic, Link2, List, ListChecks, Quote, Table, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { AssistAction, NoteRef } from '../../../shared/types';
import { LIMITS } from '../../../shared/types';
import { api } from '../lib/api';
import { useStream } from '../lib/useStream';

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'transparent', color: 'var(--ink)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--ui)', fontSize: '1.0625rem', lineHeight: '1.7', padding: '0 0 30vh' },
  '.cm-content': { caretColor: 'var(--accent)', padding: '0', maxWidth: '70ch' },
  '.cm-line': { padding: '0' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--select) !important',
  },
  '.cm-tooltip': {
    background: 'var(--sheet)',
    border: '1px solid var(--line)',
    borderRadius: '8px',
    overflow: 'hidden',
    boxShadow: 'var(--lift)',
  },
  '.cm-tooltip-autocomplete ul li': { padding: '6px 12px !important', fontFamily: 'var(--ui)' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    background: 'var(--accent) !important',
    color: 'var(--on-accent) !important',
  },
});

const highlight = HighlightStyle.define([
  { tag: t.heading1, fontWeight: '700', fontSize: '1.45em' },
  { tag: t.heading2, fontWeight: '700', fontSize: '1.2em' },
  { tag: [t.heading3, t.heading4, t.heading5, t.heading6], fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: [t.link, t.url], color: 'var(--accent-text)' },
  { tag: t.monospace, fontFamily: 'var(--mono)', fontSize: '0.88em' },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: 'var(--faint)' },
  { tag: t.quote, color: 'var(--mute)' },
]);

type Edit = { wrap: string; close?: string } | { prefix: string } | { insert: string };

function apply(view: EditorView, edit: Edit) {
  const { state } = view;
  if ('wrap' in edit) {
    const close = edit.close ?? edit.wrap;
    view.dispatch(
      state.changeByRange((r) => ({
        changes: [
          { from: r.from, insert: edit.wrap },
          { from: r.to, insert: close },
        ],
        range: EditorSelection.range(r.from + edit.wrap.length, r.to + edit.wrap.length),
      }))
    );
  } else if ('prefix' in edit) {
    const { from, to } = state.selection.main;
    const changes = [];
    for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n++)
      changes.push({ from: state.doc.line(n).from, insert: edit.prefix });
    const set = state.changes(changes);
    view.dispatch({ changes: set, selection: state.selection.map(set, 1) });
  } else {
    view.dispatch(state.replaceSelection(edit.insert));
  }
  view.focus();
}

const tools: { label: string; icon: typeof Bold; edit: Edit }[] = [
  { label: 'Heading', icon: Heading2, edit: { prefix: '## ' } },
  { label: 'Bold', icon: Bold, edit: { wrap: '**' } },
  { label: 'Italic', icon: Italic, edit: { wrap: '_' } },
  { label: 'List', icon: List, edit: { prefix: '- ' } },
  { label: 'Checklist', icon: ListChecks, edit: { prefix: '- [ ] ' } },
  { label: 'Quote', icon: Quote, edit: { prefix: '> ' } },
  { label: 'Code', icon: Code, edit: { wrap: '`' } },
  { label: 'Table', icon: Table, edit: { insert: '\n| Name | Detail |\n| --- | --- |\n|  |  |\n' } },
  { label: 'Link a note', icon: Link2, edit: { wrap: '[[', close: ']]' } },
];

const assists: { action: AssistAction; label: string }[] = [
  { action: 'improve', label: 'Improve' },
  { action: 'shorten', label: 'Shorten' },
  { action: 'continue', label: 'Continue' },
  { action: 'tasks', label: 'Find tasks' },
];
/** These replace the text they read. The others add to it. */
const REPLACES = new Set<AssistAction>(['improve', 'shorten']);

interface Proposal {
  action: AssistAction;
  original: string;
  from: number;
}

interface Props {
  title: string;
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  notes: NoteRef[];
}

export function Editor({ title, value, onChange, onSave, notes }: Props) {
  const ref = useRef<ReactCodeMirrorRef>(null);
  const stream = useStream();
  const [proposal, setProposal] = useState<Proposal | null>(null);

  const assist = (action: AssistAction) => {
    const state = ref.current?.view?.state;
    if (!state) return;
    const { from, to, empty } = state.selection.main;
    const start = empty ? 0 : from;
    const original = state.sliceDoc(start, Math.min(empty ? state.doc.length : to, start + LIMITS.assist));
    setProposal({ action, original, from: start });
    void stream.start((signal) => api.assist(action, title, original, signal));
  };
  const discard = () => {
    stream.reset();
    setProposal(null);
  };
  const accept = () => {
    const view = ref.current?.view;
    if (!view || !proposal) return;
    const text = stream.text.trim();
    const doc = view.state.doc.toString();
    // The note may have been edited while the model was writing, so find the original again.
    const from = doc.startsWith(proposal.original, proposal.from) ? proposal.from : doc.indexOf(proposal.original);
    const end = from < 0 ? doc.length : from + proposal.original.length;
    view.dispatch({
      changes:
        REPLACES.has(proposal.action) && from >= 0
          ? { from, to: end, insert: text }
          : { from: end, insert: `\n\n${text}\n` },
      scrollIntoView: true,
    });
    discard();
    view.focus();
  };

  const titles = useMemo(() => notes.map((n) => n.title).filter(Boolean), [notes]);

  const extensions = useMemo(() => {
    const completeLinks = (context: CompletionContext) => {
      const open = context.matchBefore(/\[\[[^[\]]*/);
      if (!open) return null;
      return {
        from: open.from + 2,
        options: titles.map((title) => ({
          label: title,
          apply: (view: EditorView, _c: unknown, from: number, to: number) => {
            const closed = view.state.sliceDoc(to, to + 2) === ']]';
            view.dispatch({
              changes: { from, to, insert: closed ? title : `${title}]]` },
              selection: { anchor: from + title.length + 2 },
            });
          },
        })),
      };
    };
    const shortcut = (key: string, edit: Edit) => ({
      key,
      run: (view: EditorView) => {
        apply(view, edit);
        return true;
      },
    });
    return [
      markdown({ base: markdownLanguage }),
      syntaxHighlighting(highlight),
      theme,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': 'Note text', spellcheck: 'true' }),
      autocompletion({ override: [completeLinks], icons: false }),
      keymap.of([
        shortcut('Mod-b', { wrap: '**' }),
        shortcut('Mod-i', { wrap: '_' }),
        {
          key: 'Mod-s',
          preventDefault: true,
          run: () => {
            onSave();
            return true;
          },
        },
      ]),
    ];
  }, [titles, onSave]);

  return (
    <div className="editor">
      <div className="toolbar" role="toolbar" aria-label="Formatting">
        {tools.map(({ label, icon: Icon, edit }) => (
          <button
            key={label}
            type="button"
            className="icon-button"
            title={label}
            aria-label={label}
            onClick={() => ref.current?.view && apply(ref.current.view, edit)}
          >
            <Icon size={16} />
          </button>
        ))}
        <span className="toolbar-gap" />
        {assists.map(({ action, label }) => (
          <button
            key={action}
            type="button"
            className="assist-button"
            disabled={!value.trim() || stream.status === 'running'}
            title="Uses the selected text, or the whole note"
            onClick={() => assist(action)}
          >
            {label}
          </button>
        ))}
      </div>
      {proposal && (
        <section className="proposal" data-status={stream.status} aria-label="Suggested text">
          <div className="proposal-text" aria-live="polite">
            {stream.text || (stream.status === 'running' ? 'Reading your text' : '')}
            {stream.error && <p className="chat-error">{stream.error}</p>}
          </div>
          <div className="row">
            <button
              type="button"
              className="button primary"
              disabled={stream.status !== 'done' || !stream.text.trim()}
              onClick={accept}
            >
              <Check size={15} /> {REPLACES.has(proposal.action) ? 'Replace text' : 'Add to note'}
            </button>
            <button type="button" className="button" onClick={discard}>
              <X size={15} /> Discard
            </button>
          </div>
        </section>
      )}
      <CodeMirror
        ref={ref}
        className="editor-text"
        value={value}
        onChange={onChange}
        extensions={extensions}
        theme="none"
        height="100%"
        placeholder="Write in Markdown. Type [[ to link another note."
        basicSetup={{
          lineNumbers: false,
          foldGutter: false,
          highlightActiveLine: false,
          highlightActiveLineGutter: false,
          autocompletion: false,
          syntaxHighlighting: false,
        }}
      />
    </div>
  );
}
