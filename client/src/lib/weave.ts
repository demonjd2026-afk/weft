import type { Graph, Library } from '../../../shared/types';

export const THREADS = ['#7d95ff', '#ff6f9c', '#3fe0b4', '#ffc04d', '#c58bff', '#4fd2ff', '#ff8f66', '#b9e05a'];
export const PLAIN = '#93a0d8';

export interface Knot {
  id: string;
  title: string;
  color: string;
  tags: string[];
  degree: number;
  x: number;
  y: number;
  z: number;
}
export interface Strand {
  a: number;
  b: number;
  kind: 'link' | 'meaning';
}
export interface WeaveLayout {
  knots: Knot[];
  strands: Strand[];
  /** Half the size of the whole graph along each axis. */
  reach: { x: number; y: number; z: number };
}

/** Room each note needs around it, wide enough for a name underneath. */
const ROOM = { x: 3.3, y: 1.75 };

/**
 * Force layout, run to rest before drawing. It starts from an even sphere instead of random points,
 * so the same notes always settle into the same shape. The result is wide and shallow: depth gives
 * it life, but notes never have to sit behind one another.
 */
export function weaveLayout(library: Library, graph: Graph): WeaveLayout {
  const colors = new Map(library.tags.map((t) => [t.id, THREADS[t.color]]));
  const notes = library.notes.slice(0, 250);
  const index = new Map(notes.map((n, i) => [n.id, i]));
  const strands: Strand[] = [];
  const seen = new Set<string>();
  const add = (source: string, target: string, kind: Strand['kind']) => {
    const [a, b] = [index.get(source), index.get(target)];
    if (a === undefined || b === undefined) return;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    strands.push({ a, b, kind });
  };
  graph.edges.forEach((e) => add(e.source, e.target, 'link'));
  graph.meaning.forEach((e) => add(e.source, e.target, 'meaning'));

  const count = notes.length;
  const p = notes.map((_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(i * 2.39996) * r * 7, y * 4, Math.sin(i * 2.39996) * r * 2];
  });
  const degree = new Array<number>(count).fill(0);
  for (const s of strands) if (s.kind === 'link') for (const i of [s.a, s.b]) degree[i]++;

  for (let step = 0; step < 260; step++) {
    const heat = 1 - step / 260;
    // A note with no links is held closer, or it would drift off and shrink everyone else.
    const f = p.map(([x, y, z], i) => {
      const hold = degree[i] ? 1 : 2.5;
      return [-x * 0.02 * hold, -y * 0.055 * hold, -z * 0.14];
    });
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const d = [p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]];
        const push = 5 / Math.max(0.5, d[0] ** 2 + d[1] ** 2 + d[2] ** 2) ** 1.25;
        for (let k = 0; k < 3; k++) {
          f[i][k] += d[k] * push;
          f[j][k] -= d[k] * push;
        }
      }
    }
    for (const { a, b, kind } of strands) {
      const d = [p[b][0] - p[a][0], p[b][1] - p[a][1], p[b][2] - p[a][2]];
      const length = Math.hypot(...d) || 1;
      const pull = ((length - (kind === 'link' ? 4 : 6)) / length) * (kind === 'link' ? 0.12 : 0.03);
      for (let k = 0; k < 3; k++) {
        f[a][k] += d[k] * pull;
        f[b][k] -= d[k] * pull;
      }
    }
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 3; k++) p[i][k] += Math.max(-0.8, Math.min(0.8, f[i][k])) * heat;
  }
  // Screens are wide, so the shape is too, however many notes there are.
  const spread = [0, 1].map((k) => Math.max(0.1, ...p.map((v) => Math.abs(v[k]))));
  const widen = Math.min(1.8, Math.max(0.8, Math.sqrt((1.9 * spread[1]) / spread[0])));
  for (const v of p) {
    v[0] *= widen;
    v[1] /= widen;
  }
  // Last, part any two notes whose names would touch when seen from the front.
  const tight = Math.min(1, Math.sqrt(26 / Math.max(1, count)));
  for (let pass = 0; pass < 200; pass++) {
    let moved = false;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = p[j][0] - p[i][0];
        const dy = p[j][1] - p[i][1];
        const overX = ROOM.x * tight - Math.abs(dx);
        const overY = ROOM.y * tight - Math.abs(dy);
        if (overX <= 0 || overY <= 0) continue;
        moved = true;
        const [k, by] =
          overX / ROOM.x < overY / ROOM.y ? [0, Math.sign(dx || 1) * overX] : [1, Math.sign(dy || 1) * overY];
        p[i][k] -= by * 0.3;
        p[j][k] += by * 0.3;
      }
    }
    if (!moved) break;
  }
  const middle = [0, 1, 2].map((k) => {
    const all = p.map((v) => v[k]);
    return (Math.min(...all) + Math.max(...all)) / 2;
  });
  const reach = [0, 1, 2].map((k) => Math.max(0, ...p.map((v) => Math.abs(v[k] - middle[k]))));
  return {
    strands,
    reach: { x: reach[0], y: reach[1], z: reach[2] },
    knots: notes.map((n, i) => ({
      id: n.id,
      title: n.title || 'Untitled',
      color: (n.tagIds.length > 0 && colors.get(n.tagIds[0])) || PLAIN,
      tags: n.tagIds,
      degree: degree[i],
      x: p[i][0] - middle[0],
      y: p[i][1] - middle[1],
      z: p[i][2] - middle[2],
    })),
  };
}
