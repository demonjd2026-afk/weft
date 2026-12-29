import { useEffect, useRef } from 'react';
import { THREADS } from '../lib/weave';

/** Glass fibres woven over and under each other, with light running through them. They bend away from the pointer. */
export function Fibres() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: -9999, y: -9999 };
    let [w, h, frame] = [1, 1, 0];
    const draw = (ms: number) => {
      const t = still ? 6 : ms / 1000;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'butt';
      const count = 26;
      for (let i = 0; i < count; i++) {
        const lane = i / (count - 1);
        const pulse = ((t * (0.05 + (i % 5) * 0.012) + i * 0.377) % 1.3) - 0.15;
        const yAt = (u: number) => {
          const pinch = 0.16 + 0.84 * (Math.hypot(u - 0.66, 0.09) - 0.09) * 1.7;
          const x = u * w;
          let y =
            h * 0.52 +
            (lane - 0.5) * h * 1.15 * pinch +
            Math.sin(u * 7 + t * 0.35 + i * 1.7) * h * 0.035 * (i % 2 ? 1 : -1);
          // Eases to nothing at the pointer's own height, so a line never jumps from one side of it to the other.
          const [dx, dy] = [x - pointer.x, y - pointer.y];
          y += 34 * Math.tanh(dy / 70) * Math.exp(-(dx * dx) / 48_000 - (dy * dy) / 20_000);
          return y;
        };
        const color = THREADS[i % THREADS.length];
        const fade = g.createLinearGradient(0, 0, w, 0);
        fade.addColorStop(0, `${color}0d`);
        fade.addColorStop(1, `${color}4a`);
        g.globalAlpha = 1;
        g.strokeStyle = fade;
        g.lineWidth = 1.1;
        g.beginPath();
        for (let x = 0; x <= w + 12; x += 12) g.lineTo(x, yAt(x / w));
        g.stroke();

        // The light is drawn in short steps, so it swells and fades without visible joints.
        g.strokeStyle = color;
        const from = Math.max(0, (pulse - 0.11) * w);
        const to = Math.min(w, (pulse + 0.11) * w);
        for (let x = from; x < to; x += 5) {
          const light = Math.exp(-((((x + 2.5) / w - pulse) / 0.045) ** 2));
          g.globalAlpha = light * 0.85;
          g.lineWidth = 1.1 + light * 2;
          g.beginPath();
          g.moveTo(x, yAt(x / w));
          g.lineTo(x + 5, yAt((x + 5) / w));
          g.stroke();
        }
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio);
      [w, h] = [canvas.clientWidth, canvas.clientHeight];
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (still) draw(0);
    });
    resize.observe(canvas);
    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
    };
    window.addEventListener('pointermove', move);
    if (!still) frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, []);
  return <canvas ref={ref} className="fibres" aria-hidden="true" />;
}
