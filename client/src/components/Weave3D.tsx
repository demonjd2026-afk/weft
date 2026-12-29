import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Graph, Library } from '../../../shared/types';
import { weaveLayout } from '../lib/weave';

const VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/** A strand of glass fibre: colour runs from one note to the other, and a pulse of light travels along it. */
const FRAGMENT = `
varying vec2 vUv; uniform vec3 from; uniform vec3 to; uniform float time; uniform float seed; uniform float level; uniform float dashes;
void main() {
  if (dashes > 0.5 && fract(vUv.x * dashes) > 0.45) discard;
  float d = abs(vUv.x - fract(time * 0.16 + seed)); d = min(d, 1.0 - d);
  float pulse = dashes > 0.5 ? 0.0 : exp(-d * d * 900.0);
  vec3 c = mix(from, to, smoothstep(0.1, 0.9, vUv.x));
  gl_FragColor = vec4(c * (0.75 + pulse * 1.1), level * (0.62 + pulse * 0.38));
}`;

const BEAD_VERTEX = `varying vec3 vN; varying vec3 vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`;
/** A glass bead: deep colour in the middle, a bright edge, and one small highlight, so it keeps its colour. */
const BEAD_FRAGMENT = `
varying vec3 vN; varying vec3 vV; uniform vec3 color; uniform float level; uniform float lift;
void main() {
  float facing = max(dot(vN, vV), 0.0);
  float edge = pow(1.0 - facing, 2.2);
  float shine = pow(max(dot(reflect(-normalize(vec3(-0.45, 0.75, 0.6)), vN), vV), 0.0), 26.0);
  float light = 0.42 + 0.34 * max(dot(vN, normalize(vec3(-0.45, 0.75, 0.6))), 0.0);
  vec3 c = color * (light + edge * 0.95 + lift * 0.25) + vec3(shine * 0.55);
  gl_FragColor = vec4(c, level);
}`;

function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fill.addColorStop(0, 'rgba(255,255,255,.5)');
  fill.addColorStop(0.3, 'rgba(255,255,255,.14)');
  fill.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

type Box = [left: number, top: number, right: number, bottom: number];
const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

interface Props {
  library: Library;
  graph: Graph;
  selected?: string | null;
  tag?: string | null;
  showMeaning: boolean;
  /** Fraction of the width to move the graph right, to leave room for text. */
  shift?: number;
  zoom?: boolean;
  onSelect: (id: string | null) => void;
  onUnsupported: () => void;
}

export function Weave3D({
  library,
  graph,
  selected = null,
  tag = null,
  showMeaning,
  shift = 0,
  zoom = true,
  onSelect,
  onUnsupported,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => weaveLayout(library, graph), [library, graph]);
  // The render loop reads the latest props from here, so changing them never rebuilds the scene.
  const live = useRef({ selected, tag, showMeaning, shift, onSelect, onUnsupported });
  useEffect(() => {
    live.current = { selected, tag, showMeaning, shift, onSelect, onUnsupported };
  });

  useEffect(() => {
    const box = host.current;
    const labels = overlay.current;
    if (!box || !labels) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      live.current.onUnsupported();
      return;
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070a1c');
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    camera.position.set(0, 1.6, 19);
    const controls = new OrbitControls(camera, renderer.domElement);
    Object.assign(controls, {
      enableDamping: true,
      enablePan: false,
      enableZoom: zoom,
      minDistance: 6,
      maxDistance: 160,
    });

    const composer = new EffectComposer(renderer);
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.5, 0.55);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const trash: { dispose(): void }[] = [renderer, composer, bloom, controls];
    const keep = <T extends { dispose(): void }>(item: T): T => {
      trash.push(item);
      return item;
    };

    const dust = keep(new THREE.BufferGeometry());
    const points = new Float32Array(660);
    for (let i = 0; i < 220; i++) {
      const [a, b, r] = [Math.random() * 6.283, Math.acos(2 * Math.random() - 1), 24 + Math.random() * 20];
      points.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)], i * 3);
    }
    dust.setAttribute('position', new THREE.BufferAttribute(points, 3));
    scene.add(
      new THREE.Points(
        dust,
        keep(new THREE.PointsMaterial({ color: '#6f7fd6', size: 0.09, transparent: true, opacity: 0.45 }))
      )
    );

    const place = layout.knots.map((k) => new THREE.Vector3(k.x, k.y, k.z));
    const near = layout.knots.map((_, i) => new Set([i]));
    const fibres = layout.strands.map(({ a, b, kind }, n) => {
      near[a].add(b);
      near[b].add(a);
      // Bends sideways a little, always the same way, so two threads between neighbours do not merge.
      const along = place[b].clone().sub(place[a]);
      const middle = place[a].clone().addScaledVector(along, 0.5);
      middle.add(new THREE.Vector3(-along.y, along.x, along.z * 0.4).multiplyScalar(along.x < 0 ? -0.1 : 0.1));
      const path = new THREE.QuadraticBezierCurve3(place[a], middle, place[b]);
      const material = keep(
        new THREE.ShaderMaterial({
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            from: { value: new THREE.Color(layout.knots[a].color) },
            to: { value: new THREE.Color(layout.knots[b].color) },
            time: { value: 0 },
            seed: { value: (n * 0.618) % 1 },
            level: { value: 0 },
            dashes: { value: kind === 'meaning' ? Math.round(along.length() * 3.4) : 0 },
          },
        })
      );
      const mesh = new THREE.Mesh(
        keep(new THREE.TubeGeometry(path, 48, kind === 'meaning' ? 0.02 : 0.038, 6)),
        material
      );
      scene.add(mesh);
      return { a, b, kind, mesh, material };
    });

    const halo = keep(haloTexture());
    const sphere = keep(new THREE.SphereGeometry(1, 28, 20));
    const nodes = layout.knots.map((k, i) => {
      const size = 0.3 + Math.min(0.26, k.degree * 0.05);
      const body = new THREE.Mesh(
        sphere,
        keep(
          new THREE.ShaderMaterial({
            vertexShader: BEAD_VERTEX,
            fragmentShader: BEAD_FRAGMENT,
            transparent: true,
            uniforms: { color: { value: new THREE.Color(k.color) }, level: { value: 0 }, lift: { value: 0 } },
          })
        )
      );
      body.position.copy(place[i]);
      const glow = new THREE.Sprite(
        keep(
          new THREE.SpriteMaterial({
            map: halo,
            color: k.color,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        )
      );
      glow.position.copy(place[i]);
      glow.scale.setScalar(size * 6);
      scene.add(body, glow);

      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'weave-label';
      label.textContent = k.title;
      label.onclick = () => live.current.onSelect(k.id);
      label.onfocus = () => (hovered = i);
      label.onblur = () => (hovered = -1);
      labels.appendChild(label);
      return {
        body,
        glow,
        label,
        size,
        level: 0,
        screen: new THREE.Vector3(),
        slot: 0,
        x: 0,
        y: 0,
        shown: 0,
        w: 0,
        h: 0,
      };
    });

    // Names are measured once, then kept from covering each other or running off the edge on every frame.
    const measure = () =>
      nodes.forEach((n) => {
        n.w = n.label.offsetWidth;
        n.h = n.label.offsetHeight;
      });
    measure();
    void document.fonts.ready.then(measure);
    const order = nodes.map((_, i) => i);

    let hovered = -1;
    let offset = live.current.shift;
    let width = 1;
    let height = 1;
    let drop = 0;
    let touched = false;
    const zoomed = (e: WheelEvent | TouchEvent) => {
      if (zoom && (!('touches' in e) || e.touches.length > 1)) touched = true;
    };
    renderer.domElement.addEventListener('wheel', zoomed, { passive: true });
    renderer.domElement.addEventListener('touchmove', zoomed, { passive: true });
    /** How far back the camera stands for the graph to fill the space the page leaves it. */
    const distance = () => {
      const roomX = (1 - 2 * Math.abs(live.current.shift)) * width - 150;
      const roomY = height - (zoom && height > 460 ? 212 : 94);
      const perPixel = (2 * Math.tan((42 * Math.PI) / 360)) / height;
      const fit = Math.max(
        (2 * layout.reach.x) / (perPixel * Math.max(120, roomX)),
        (2 * layout.reach.y) / (perPixel * Math.max(80, roomY))
      );
      return Math.min(150, Math.max(9, fit + layout.reach.z));
    };
    const resize = new ResizeObserver(() => {
      width = Math.max(1, box.clientWidth);
      height = Math.max(1, box.clientHeight);
      renderer.setSize(width, height);
      composer.setSize(width, height);
      camera.aspect = width / height;
      drop = zoom && height > 460 ? 10 : -7;
      if (!touched) camera.position.setLength(distance());
    });
    resize.observe(box);

    const canvas = renderer.domElement;
    let down: { x: number; y: number } | null = null;
    const pick = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const [x, y] = [e.clientX - rect.left, e.clientY - rect.top];
      let best = -1;
      let closest = 30;
      nodes.forEach((n, i) => {
        const d = Math.hypot(n.screen.x - x, n.screen.y - y);
        if (n.screen.z < 1 && d < closest) [best, closest] = [i, d];
      });
      return best;
    };
    const onMove = (e: PointerEvent) => {
      hovered = down ? -1 : pick(e);
      canvas.style.cursor = hovered >= 0 ? 'pointer' : down ? 'grabbing' : 'grab';
    };
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      const click = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5;
      down = null;
      if (!click) return;
      const hit = pick(e);
      live.current.onSelect(hit >= 0 ? layout.knots[hit].id : null);
    };
    const onLeave = () => (hovered = -1);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onLeave);

    const radius = (n: (typeof nodes)[number], i: number) =>
      (n.size * height) / (0.768 * camera.position.distanceTo(place[i]));
    const rank = (i: number, focus: number, lit: (i: number) => boolean) =>
      (i === focus ? 100 : 0) + (focus >= 0 && lit(i) ? 50 : 0) + layout.knots[i].degree;
    const started = performance.now();
    const crowded = layout.knots.length > 24;
    renderer.setAnimationLoop(() => {
      const now = (performance.now() - started) / 1000;
      const { selected: id, tag: only, showMeaning: meaning } = live.current;
      const chosen = id ? layout.knots.findIndex((k) => k.id === id) : -1;
      const focus = hovered >= 0 ? hovered : chosen;
      const lit = (i: number) => (focus >= 0 ? near[focus].has(i) : !only || layout.knots[i].tags.includes(only));
      const ease = still ? 1 : 0.12;

      // It sways instead of spinning, which shows the depth without ever lining notes up behind each other.
      controls.autoRotate = !still && focus < 0 && !down && !touched;
      controls.autoRotateSpeed = Math.cos(now * 0.32) * 1.5;
      // Until someone zooms, the whole graph stays in view, also when the info card takes some of the room.
      if (!touched) {
        const away = camera.position.length();
        camera.position.setLength(away + (distance() - away) * (still ? 1 : 0.06));
      }
      controls.update();
      // Slides the picture sideways to keep the focus clear of text and the info card.
      offset += (live.current.shift - offset) * (still ? 1 : 0.08);
      camera.setViewOffset(width, height, -width * offset, -drop, width, height);

      for (const f of fibres) {
        const on = focus >= 0 ? f.a === focus || f.b === focus : lit(f.a) && lit(f.b);
        const goal = f.kind === 'meaning' && !meaning ? 0 : on ? (f.kind === 'meaning' ? 0.75 : 1) : 0.08;
        const u = f.material.uniforms as Record<'level' | 'time', { value: number }>;
        u.level.value += (goal - u.level.value) * ease;
        u.time.value = still ? 0 : now;
        f.mesh.visible = u.level.value > 0.01;
      }
      nodes.forEach((n, i) => {
        n.level += ((lit(i) ? 1 : 0.12) - n.level) * ease;
        const grow = still ? 1 : Math.min(1, Math.max(0, now * 1.6 - i * 0.03));
        n.body.scale.setScalar(Math.max(0.001, n.size * (i === focus ? 1.35 : 1) * (1 - (1 - grow) ** 3)));
        n.body.material.uniforms.level.value = n.level;
        n.body.material.uniforms.lift.value = i === focus ? 1 : 0;
        n.glow.material.opacity = n.level * grow * (i === focus ? 0.7 : 0.42);
        n.screen.copy(place[i]).project(camera);
        n.screen.x = ((n.screen.x + 1) / 2) * width;
        n.screen.y = ((1 - n.screen.y) / 2) * height;
      });

      // Most important first. A name keeps its side while it fits, tries the others, and steps out if none do.
      order.sort((a, b) => rank(b, focus, lit) - rank(a, focus, lit) || a - b);
      const taken: Box[] = nodes.map((n, i) => {
        const r = radius(n, i);
        return [n.screen.x - r, n.screen.y - r, n.screen.x + r, n.screen.y + r];
      });
      for (const i of order) {
        const n = nodes[i];
        const r = radius(n, i);
        const wanted = n.screen.z < 1 && (!crowded || rank(i, focus, lit) > 3);
        const sides = [
          [-n.w / 2, r + 5],
          [-n.w / 2, -r - n.h - 5],
          [r + 6, -n.h / 2],
          [-r - n.w - 6, -n.h / 2],
        ];
        let slot = -1;
        for (const s of wanted ? [n.slot, 0, 1, 2, 3] : []) {
          const x = Math.min(width - n.w - 8, Math.max(8, n.screen.x + sides[s][0]));
          const y = n.screen.y + sides[s][1];
          const spot: Box = [x - 3, y - 1, x + n.w + 3, y + n.h + 1];
          if (y > 4 && y + n.h < height - 4 && !taken.some((t, k) => k !== i && hits(t, spot))) {
            slot = s;
            taken.push(spot);
            break;
          }
        }
        if (slot >= 0) n.slot = slot;
        const [dx, dy] = sides[n.slot];
        const move = still || n.shown < 0.05 ? 1 : 0.16;
        n.x += (dx - n.x) * move;
        n.y += (dy - n.y) * move;
        n.shown += ((slot >= 0 ? 1 : 0) - n.shown) * (still ? 1 : 0.14);
        const x = Math.min(width - n.w - 8, Math.max(8, n.screen.x + n.x));
        n.label.style.transform = `translate(${x.toFixed(1)}px, ${(n.screen.y + n.y).toFixed(1)}px)`;
        n.label.style.opacity = (n.shown * Math.max(0.25, n.level)).toFixed(2);
        n.label.style.pointerEvents = slot >= 0 ? 'auto' : 'none';
      }
      composer.render();
    });

    return () => {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      trash.reverse().forEach((t) => t.dispose());
      labels.replaceChildren();
      canvas.remove();
    };
  }, [layout, zoom]);

  return (
    <div className="weave3d" ref={host}>
      <div className="weave-labels" ref={overlay} role="group" aria-label="Notes in the graph" />
    </div>
  );
}
