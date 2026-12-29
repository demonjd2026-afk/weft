import { lazy, Suspense, useState, type ComponentProps } from 'react';
import type { Weave3D as Weave3DType } from './Weave3D';
import { FlatWeave } from './FlatWeave';

const Weave3D = lazy(() => import('./Weave3D').then((m) => ({ default: m.Weave3D })));

type Props = Omit<ComponentProps<typeof Weave3DType>, 'onUnsupported'> & { flat?: boolean };

/** The 3D weave, or the flat drawing when someone prefers it or the browser has no WebGL. */
export function WeaveStage({ flat = false, ...props }: Props) {
  const [unsupported, setUnsupported] = useState(false);
  if (flat || unsupported) return <FlatWeave {...props} />;
  return (
    <Suspense fallback={null}>
      <Weave3D {...props} onUnsupported={() => setUnsupported(true)} />
    </Suspense>
  );
}
