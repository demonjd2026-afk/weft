import { useMemo, useState } from 'react';
import type { Graph, Library } from '../../../shared/types';
import { weaveLayout, type Knot } from '../lib/weave';

interface Props {
  library: Library;
  graph: Graph;
  selected?: string | null;
  tag?: string | null;
  showMeaning: boolean;
  onSelect: (id: string | null) => void;
}

const S = 60;

function curve(a: Knot, b: Knot) {
  const [ax, ay, bx, by] = [a.x * S, a.y * S, b.x * S, b.y * S];
  return `M${ax},${ay} Q${(ax + bx) / 2 - (by - ay) * 0.14},${(ay + by) / 2 + (bx - ax) * 0.14} ${bx},${by}`;
}

export function FlatWeave({ library, graph, selected = null, tag = null, showMeaning, onSelect }: Props) {
  const { knots, strands, reach } = useMemo(() => weaveLayout(library, graph), [library, graph]);
  const [hover, setHover] = useState<string | null>(null);
  const focus = hover ?? selected;
  const at = knots.findIndex((k) => k.id === focus);
  const near = new Set(at >= 0 ? [at, ...strands.flatMap((s) => (s.a === at ? [s.b] : s.b === at ? [s.a] : []))] : []);
  const dim = (i: number) => (at >= 0 ? !near.has(i) : tag ? !knots[i].tags.includes(tag) : false);

  return (
    <svg
      className="flat-weave"
      viewBox={`${-(reach.x + 2.2) * S} ${-(reach.y + 1.6) * S} ${(reach.x + 2.2) * 2 * S} ${(reach.y + 1.6) * 2 * S}`}
      role="group"
      aria-label={`${knots.length} notes`}
    >
      {strands
        .filter((s) => showMeaning || s.kind === 'link')
        .map((s) => (
          <path
            key={`${s.a}-${s.b}`}
            d={curve(knots[s.a], knots[s.b])}
            stroke={knots[s.a].color}
            strokeDasharray={s.kind === 'meaning' ? '3 9' : undefined}
            opacity={at >= 0 ? (s.a === at || s.b === at ? 0.95 : 0.08) : dim(s.a) || dim(s.b) ? 0.08 : 0.7}
          />
        ))}
      {knots.map((k, i) => (
        <g
          key={k.id}
          transform={`translate(${k.x * S},${k.y * S})`}
          opacity={dim(i) ? 0.2 : 1}
          role="button"
          tabIndex={0}
          aria-label={k.title}
          onPointerEnter={() => setHover(k.id)}
          onPointerLeave={() => setHover(null)}
          onClick={() => onSelect(k.id)}
          onKeyDown={(e) => e.key === 'Enter' && onSelect(k.id)}
        >
          <circle r={30} fill="transparent" />
          <circle r={9 + Math.min(10, k.degree * 2)} fill={k.color} />
          <text y={38} textAnchor="middle">
            {k.title.length > 30 ? `${k.title.slice(0, 29)}…` : k.title}
          </text>
        </g>
      ))}
    </svg>
  );
}
