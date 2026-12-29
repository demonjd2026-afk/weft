import { createContext, memo, useContext, useMemo, type ComponentProps, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Citation, NoteRef } from '../../../shared/types';

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
}

/** Turns matches inside plain text into links. Code and existing links are left alone. */
const linkify = (pattern: RegExp, prefix: string) => () => (tree: MdNode) => {
  const walk = (node: MdNode) => {
    if (!node.children || node.type === 'link') return;
    node.children = node.children.flatMap((child): MdNode[] => {
      if (child.type !== 'text' || !child.value) {
        walk(child);
        return [child];
      }
      const out: MdNode[] = [];
      let at = 0;
      for (const m of child.value.matchAll(pattern)) {
        if (m.index > at) out.push({ type: 'text', value: child.value.slice(at, m.index) });
        const label = m[1].trim();
        out.push({ type: 'link', url: prefix + encodeURIComponent(label), children: [{ type: 'text', value: label }] });
        at = m.index + m[0].length;
      }
      if (at < child.value.length) out.push({ type: 'text', value: child.value.slice(at) });
      return out;
    });
  };
  walk(tree);
};

const wikiLinks = linkify(/\[\[([^[\]]{1,200})\]\]/g, '#note=');
const citationLinks = linkify(/\[(\d{1,2})\]/g, '#cite=');
const notePlugins = [remarkGfm, wikiLinks];
const answerPlugins = [remarkGfm, wikiLinks, citationLinks];

interface Context {
  notes: NoteRef[];
  onOpen: (id: string) => void;
  onCreate?: (title: string) => void;
  onToggle?: (line: number, done: boolean) => void;
  /** Set for assistant answers: enables [1] references and blocks images. */
  citations?: Citation[];
}
const Ctx = createContext<Context>({ notes: [], onOpen: () => undefined });
const Line = createContext(-1);

function Anchor({ href = '', children }: { href?: string; children?: ReactNode }) {
  const { notes, onOpen, onCreate, citations } = useContext(Ctx);
  if (href.startsWith('#cite=')) {
    const source = citations?.find((c) => c.n === Number(href.slice(6)));
    if (!source) return null;
    return (
      <button
        type="button"
        className="cite"
        title={source.title}
        aria-label={`Open source: ${source.title}`}
        onClick={() => onOpen(source.noteId)}
      >
        {source.n}
      </button>
    );
  }
  if (href.startsWith('#note=')) {
    const title = decodeURIComponent(href.slice(6));
    const target = notes.find((n) => n.title.trim().toLowerCase() === title.toLowerCase());
    if (target) {
      return (
        <button type="button" className="wikilink" onClick={() => onOpen(target.id)}>
          {children}
        </button>
      );
    }
    return (
      <button
        type="button"
        className="wikilink missing"
        title={`Create “${title}”`}
        disabled={!onCreate}
        onClick={() => onCreate?.(title)}
      >
        {children}
      </button>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Checkbox({ type, checked = false }: ComponentProps<'input'>) {
  const { onToggle } = useContext(Ctx);
  const line = useContext(Line);
  return (
    <input
      type={type}
      checked={checked}
      disabled={!onToggle || line < 0}
      aria-label={checked ? 'Mark as not done' : 'Mark as done'}
      onChange={() => onToggle?.(line, !checked)}
    />
  );
}

// Defined once, so React keeps elements (and focus) while the text around them changes.
const components: Components = {
  a: Anchor,
  input: Checkbox,
  li: ({ node, children, className }) => (
    <Line.Provider value={(node?.position?.start.line ?? 0) - 1}>
      <li className={className}>{children}</li>
    </Line.Provider>
  ),
  table: ({ children }) => (
    <div className="table-scroll">
      <table>{children}</table>
    </div>
  ),
};
// A model could be tricked into hiding note text in an image address, so answers never load images.
const noImages = ['img'];

/** Raw HTML in a note is shown as text, never run. react-markdown also drops unsafe link protocols. */
export const Markdown = memo(function Markdown({
  children,
  notes,
  onOpen,
  onCreate,
  onToggle,
  citations,
}: Context & { children: string }) {
  const context = useMemo(
    () => ({ notes, onOpen, onCreate, onToggle, citations }),
    [notes, onOpen, onCreate, onToggle, citations]
  );
  return (
    <Ctx.Provider value={context}>
      <ReactMarkdown
        remarkPlugins={citations ? answerPlugins : notePlugins}
        disallowedElements={citations ? noImages : undefined}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </Ctx.Provider>
  );
});
