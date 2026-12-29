import { FileText } from 'lucide-react';
import { useShell } from '../lib/shell';
import { TEMPLATES } from '../lib/templates';
import { SampleButton } from './SampleButton';

/** Fills the Notes page when no note is open. */
export function StartNote({ first }: { first: boolean }) {
  const { createNote } = useShell();
  return (
    <div className="start-note">
      <h1>{first ? 'Write the first note' : 'Pick a note, or start one'}</h1>
      <p>
        {first
          ? 'Start from a shape below, or load six linked notes to see how Weft works.'
          : 'Threads on the left show which notes share a tag.'}
      </p>
      <div className="start-grid">
        <button type="button" onClick={() => createNote({})}>
          <FileText size={18} />
          <strong>Blank</strong>
          <span>An empty page in markdown</span>
        </button>
        {TEMPLATES.map((t) => (
          <button key={t.name} type="button" onClick={() => createNote({ body: t.body })}>
            <FileText size={18} />
            <ul aria-hidden="true">
              {t.body.match(/(?<=^## ).+/gm)?.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            <strong>{t.name}</strong>
            <span>{t.about}</span>
          </button>
        ))}
      </div>
      {first && <SampleButton />}
    </div>
  );
}
