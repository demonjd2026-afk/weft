const FENCE = /^\s*(```|~~~)/;
const MAX_CHUNK = 1_200;

/** Titles referenced as [[Title]], lower-cased and unique. Ignores fenced and inline code. */
export function extractLinks(body: string): string[] {
  const found = new Set<string>();
  let fenced = false;
  for (const line of body.split('\n')) {
    if (FENCE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    for (const match of line.replace(/`[^`]*`/g, '').matchAll(/\[\[([^[\]]{1,200})\]\]/g)) {
      const title = match[1].trim().toLowerCase();
      if (title) found.add(title);
    }
  }
  return [...found].slice(0, 200);
}

export interface Chunk {
  content: string;
  /** What the model embeds: the passage plus the title and heading that give it meaning. */
  embedInput: string;
}

/** Splits on headings first, then on blank lines, so a passage never mixes two sections. */
export function chunkNote(title: string, body: string): Chunk[] {
  const chunks: Chunk[] = [];
  let heading = '';
  let buffer = '';
  let fenced = false;

  const flush = () => {
    const content = buffer.trim();
    buffer = '';
    if (!content) return;
    for (let at = 0; at < content.length; at += MAX_CHUNK) {
      const part = content.slice(at, at + MAX_CHUNK);
      chunks.push({ content: part, embedInput: [title, heading, part].filter(Boolean).join('\n') });
    }
  };

  for (const line of body.split('\n')) {
    if (FENCE.test(line)) fenced = !fenced;
    const match = fenced ? null : /^#{1,6}\s+(.+)$/.exec(line);
    if (match) {
      flush();
      heading = match[1].trim();
      continue;
    }
    if (buffer.length + line.length > MAX_CHUNK) flush();
    if (!line.trim() && buffer.length > MAX_CHUNK * 0.6) flush();
    buffer += `${line}\n`;
  }
  flush();
  // A note with only a title should still be findable.
  if (chunks.length === 0 && title.trim()) chunks.push({ content: title, embedInput: title });
  return chunks;
}

/** First readable text of a note, for the list. */
export function excerpt(body: string): string {
  // Bounded input keeps these patterns linear in practice on hostile text.
  return body
    .slice(0, 2_000)
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/^(?:#{1,6}\s|\s*\|).*$/gm, ' ')
    .replace(/\[\[([^[\]]+)\]\]/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/gm, '')
    .replace(/[*_`>|~]|-{3,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

const CHECKBOX = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s+)(\S.*)$/;

export interface Checkbox {
  line: number;
  text: string;
  done: boolean;
}

export function findCheckboxes(body: string): Checkbox[] {
  const found: Checkbox[] = [];
  let fenced = false;
  body.split('\n').forEach((content, line) => {
    if (FENCE.test(content)) fenced = !fenced;
    const match = fenced ? null : CHECKBOX.exec(content);
    if (match) found.push({ line, text: match[4].trim(), done: match[2] !== ' ' });
  });
  return found;
}

/** Returns null when the line no longer holds that task, so a stale click never edits the wrong one. */
export function setCheckbox(body: string, line: number, text: string, done: boolean): string | null {
  if (!findCheckboxes(body).some((c) => c.line === line && c.text === text)) return null;
  const lines = body.split('\n');
  lines[line] = lines[line].replace(CHECKBOX, `$1${done ? 'x' : ' '}$3$4`);
  return lines.join('\n');
}
