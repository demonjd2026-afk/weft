import { useLoadSamples } from '../lib/queries';

/** Fills an empty library and stays on the current page, so its effect shows where it was pressed. */
export function SampleButton() {
  const samples = useLoadSamples();
  return (
    <button type="button" className="button primary" disabled={samples.isPending} onClick={() => samples.mutate()}>
      {samples.isPending ? 'Weaving six notes' : 'Load sample notes'}
    </button>
  );
}
