import { Fibres } from './Fibres';
import { SampleButton } from './SampleButton';

export function Welcome({ onCreate }: { onCreate: () => void }) {
  return (
    <main className="welcome">
      <Fibres />
      <div>
        <h1>Start with one note</h1>
        <p>
          Your tasks, recent notes and week gather here as soon as you have something written. Six sample notes show how
          it looks full.
        </p>
        <div className="row">
          <SampleButton />
          <button type="button" className="button" onClick={onCreate}>
            Write my first note
          </button>
        </div>
      </div>
    </main>
  );
}
