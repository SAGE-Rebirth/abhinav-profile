import { DISTRICTS, TINT } from '../lib/districts.ts';
import { iso, PANES, pane, type Vec } from '../lib/iso.ts';
import { createLoop, fitCanvas, still } from './loop.ts';

interface View {
  w: number;
  h: number;
  size: number;
  depth: number;
  streets: [x: number, y: number, length: number, district: number][];
  sites: [id: number, x: number, y: number, height: number, floors: number, district: number][];
}
interface CityData {
  wide: View;
  tall: View;
  newest: number;
  edges: [number, number][];
}
interface Flight {
  from: number;
  to: number;
  t: number;
}
interface Flicker {
  corners: Vec[];
  age: number;
  life: number;
}

const colour = (district: number, alpha: number) =>
  `rgba(${TINT[DISTRICTS[district] ?? 'devops'].join(',')},${alpha})`;

/** The buildings are a still drawing. This adds what moves: traffic, windows, the beacon and links. */
export function mountCity(root: HTMLElement) {
  const raw = root.querySelector('script[type="application/json"]')?.textContent;
  if (!raw) return;
  const data = JSON.parse(raw) as CityData;
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  const nodes = [...root.querySelectorAll<SVGAElement>('.node')];

  let view = data.wide;
  let canvas = root.querySelector<HTMLCanvasElement>('canvas');
  let ctx = canvas?.getContext('2d') ?? null;
  let scale = 1;
  let sites = new Map<number, View['sites'][number]>();
  let flights: Flight[] = [];
  let flickers: Flicker[] = [];
  let active = -1;
  let hold = 0; // how far the chosen building's links are drawn
  let nextFlight = 0;

  const top = (i: number): Vec => {
    const s = sites.get(i);
    return s ? [s[1], s[2] - s[3] - view.size * 0.2] : [0, 0];
  };
  /** Links leave one roof and land on the other in an arc. */
  const arc = (a: number, b: number, t: number): Vec => {
    const p = top(a);
    const q = top(b);
    const lift = Math.min(view.size * 4.2, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.42);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - lift * 4 * t * (1 - t)];
  };
  const spark = (g: CanvasRenderingContext2D, x: number, y: number, r: number, tint: string, hot: string) => {
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, hot);
    glow.addColorStop(0.22, tint);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };

  const loop = createLoop(root, (time, delta) => {
    const g = ctx;
    if (!g || !canvas) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.lineCap = 'round';
    const unit = view.size / 36;
    g.globalCompositeOperation = 'lighter';

    // Traffic: white lights one way, red the other.
    for (const [k, [x, y, length, d]] of view.streets.entries()) {
      for (let c = 0; c < 4; c++) {
        const up = c % 2 === 0;
        const t = (((time * (up ? 26 : 21) * unit) / length + c * 0.27 + k * 0.19) % 1) * length;
        const a = up ? t : length - t;
        const edge = Math.min(1, a / 20, (length - a) / 20);
        const b = view.depth * (up ? 0.86 : 0.74);
        const [hx, hy] = iso(a, b, 1);
        const [tx, ty] = iso(a - (up ? 17 : -17) * unit, b, 1);
        const trail = g.createLinearGradient(x + tx, y + ty, x + hx, y + hy);
        trail.addColorStop(0, 'rgba(0,0,0,0)');
        trail.addColorStop(1, up ? `rgba(255,244,214,${0.95 * edge})` : colour(d, 0.9 * edge));
        g.strokeStyle = trail;
        g.lineWidth = 2.2 * unit;
        g.beginPath();
        g.moveTo(x + tx, y + ty);
        g.lineTo(x + hx, y + hy);
        g.stroke();
      }
    }

    // Windows: now and then somebody turns on a light.
    if (!still.matches && flickers.length < 14) {
      const s = view.sites[Math.floor(Math.random() * view.sites.length)];
      if (s) {
        const floor = Math.floor(Math.random() * s[4]);
        const face = Math.random() < 0.5 ? 0 : 1;
        const corners = pane(view.size, s[3] / s[4], floor, face, Math.floor(Math.random() * PANES));
        flickers.push({
          corners: corners.map(([x, y]): Vec => [x + s[1], y + s[2]]),
          age: 0,
          life: 1.5 + Math.random() * 4,
        });
      }
    }
    if (active < 0)
      for (const f of flickers) {
        g.fillStyle = `rgba(255,238,190,${0.75 * Math.sin((Math.PI * f.age) / f.life)})`;
        g.beginPath();
        for (const [x, y] of f.corners) g.lineTo(x, y);
        g.fill();
      }
    for (const f of flickers) f.age += delta;
    flickers = flickers.filter((f) => f.age < f.life);

    // Links of the chosen building stay lit. Otherwise single packets fly between roofs.
    hold += ((active >= 0 ? 1 : 0) - hold) * (still.matches ? 1 : Math.min(1, delta * 7));
    if (active >= 0) {
      for (const [a, b] of data.edges) {
        if (a !== active && b !== active) continue;
        const other = a === active ? b : a;
        if (!sites.has(other)) continue;
        const from = sites.get(active)?.[5] ?? 0;
        const to = sites.get(other)?.[5] ?? 0;
        const p = top(active);
        const q = top(other);
        const line = g.createLinearGradient(p[0], p[1], q[0], q[1]);
        line.addColorStop(0, colour(from, 0.95));
        line.addColorStop(1, colour(to, 0.95));
        g.strokeStyle = line;
        for (const [width, alpha] of [
          [7, 0.16],
          [1.8, 1],
        ] as const) {
          g.globalAlpha = alpha;
          g.lineWidth = width * unit;
          g.beginPath();
          for (let k = 0; k <= 28; k++) g.lineTo(...arc(active, other, (k / 28) * hold));
          g.stroke();
        }
        g.globalAlpha = 1;
        const [x, y] = arc(active, other, ((time * 0.55) % 1) * hold);
        spark(g, x, y, 11 * unit, colour(to, 0.8), '#fff');
      }
    } else if (!still.matches && time > nextFlight && flights.length < 7 && data.edges.length) {
      const [a, b] = data.edges[Math.floor(Math.random() * data.edges.length)] as [number, number];
      flights.push(Math.random() < 0.5 ? { from: a, to: b, t: 0 } : { from: b, to: a, t: 0 });
      nextFlight = time + 0.7;
    }
    for (const f of flights) {
      f.t += delta * 0.36;
      if (active >= 0) continue;
      const d = sites.get(f.to)?.[5] ?? 0;
      const fade = Math.min(1, f.t * 6, (1.25 - f.t) * 4);
      g.lineWidth = 1.7 * unit;
      for (let k = 0; k < 16; k++) {
        const from = f.t - k * 0.016;
        if (from < 0 || from - 0.016 > 1) continue;
        g.strokeStyle = colour(d, Math.max(0, fade * (1 - k / 16) * 0.8));
        g.beginPath();
        g.moveTo(...arc(f.from, f.to, Math.min(1, from)));
        g.lineTo(...arc(f.from, f.to, Math.min(1, Math.max(0, from - 0.016))));
        g.stroke();
      }
      if (f.t < 1) {
        const [x, y] = arc(f.from, f.to, f.t);
        spark(g, x, y, 8 * unit, colour(d, 0.85 * fade), `rgba(255,255,255,${fade})`);
      }
    }
    flights = flights.filter((f) => f.t < 1.25);

    // A gold beacon marks the project with the newest commit.
    if (sites.has(data.newest)) {
      const [x, y] = top(data.newest);
      const r = 8 * unit;
      const up = y - 34 * unit;
      const beat = still.matches ? 0.4 : (time * 0.55) % 1;
      g.globalCompositeOperation = 'source-over';
      spark(g, x, up, r * 3.4, 'rgba(255,200,80,0.35)', 'rgba(255,220,130,0.8)');
      g.lineWidth = 1.6 * unit;
      g.strokeStyle = `rgba(255,212,94,${0.9 * (1 - beat)})`;
      g.beginPath();
      g.arc(x, up, r * (0.8 + beat * 1.9), 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#ffd45e';
      g.beginPath();
      g.arc(x, up, r * 0.62, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  });

  const choose = (i: number) => {
    if (i === active) return;
    active = i;
    hold = 0;
    const near = new Set([i, ...data.edges.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))]);
    root.classList.toggle('picking', i >= 0);
    for (const n of nodes) n.classList.toggle('near', near.has(Number(n.dataset.i)));
    loop.poke();
  };
  for (const n of nodes) {
    const i = Number(n.dataset.i);
    n.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && choose(i));
    n.addEventListener('pointerleave', () => choose(-1));
    n.addEventListener('focus', () => n.matches(':focus-visible') && choose(i));
    n.addEventListener('blur', () => choose(-1));
  }

  const resize = () => {
    const mode = portrait.matches ? 'tall' : 'wide';
    view = data[mode];
    sites = new Map(view.sites.map((s) => [s[0], s]));
    flickers = [];
    canvas = root.querySelector<HTMLCanvasElement>(`[data-view="${mode}"] canvas`);
    ctx = canvas?.getContext('2d') ?? null;
    if (!canvas?.clientWidth) return;
    scale = (fitCanvas(canvas, canvas.clientWidth, canvas.clientHeight) * canvas.clientWidth) / view.w;
    loop.poke();
  };
  new ResizeObserver(resize).observe(root);
  portrait.addEventListener('change', resize);

  if (still.matches) return;
  root.classList.add('wait');
  const build = () => root.classList.replace('wait', 'built');
  // On the landing page the city waits behind the black hole until the fall ends.
  const scene = root.closest('[data-scene]');
  if (scene) scene.addEventListener('arrive', build, { once: true });
  else
    new IntersectionObserver(([entry], seen) => {
      if (!entry?.isIntersecting) return;
      build();
      seen.disconnect();
    }).observe(root);
}
