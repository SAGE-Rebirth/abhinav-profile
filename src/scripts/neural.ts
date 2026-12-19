import { buildNetwork, type Cell } from '../lib/network.ts';
import { createLoop, fitCanvas, still } from './loop.ts';

interface Pulse {
  from: number;
  to: number;
  t: number;
  speed: number;
}

export function mountNeural(root: HTMLElement) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const labels = [...root.querySelectorAll<HTMLElement>('[data-cell]')];
  const left = labels.filter((l) => l.dataset.cell === 'left');
  const right = labels.filter((l) => l.dataset.cell === 'right');
  const cells = buildNetwork(left.length, right.length);
  const isLeaf = (i: number) => Math.abs(cells[i]?.x ?? 0) > 0.7;
  const leaves = cells.flatMap((_, i) => (isLeaf(i) ? [i] : []));
  const labelOf = new Map<number, HTMLElement>();
  leaves.forEach((c, i) => {
    const label = [...left, ...right][i];
    if (label) labelOf.set(c, label);
  });
  const rgb = getComputedStyle(root).getPropertyValue('--light-rgb').trim() || '217,154,98';

  // Glow is stamped from one small picture: far cheaper than canvas shadows.
  const halo = document.createElement('canvas');
  halo.width = halo.height = 128;
  const hg = halo.getContext('2d');
  if (hg) {
    const g = hg.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb},0.85)`);
    g.addColorStop(0.2, `rgba(${rgb},0.35)`);
    g.addColorStop(0.5, `rgba(${rgb},0.09)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    hg.fillStyle = g;
    hg.fillRect(0, 0, 128, 128);
  }

  let w = 0;
  let h = 0;
  let dpr = 1;
  const pulses: Pulse[] = [];
  const pointer = { x: 0, y: 0, vx: 0, vy: 0 };
  const fire = (i: number) => {
    const cell = cells[i];
    if (!cell || pulses.length > 60) return;
    cell.heat = Math.min(1.4, cell.heat + 0.55);
    for (const to of cell.to) pulses.push({ from: i, to, t: 0, speed: 0.3 + cell.seed * 0.12 });
  };

  let next = 0;
  let turn = 0;
  const point = (a: Cell, b: Cell, t: number, sway: number) => {
    // A soft S-bend, so links read as living fibres and not wires.
    const u = 1 - t;
    const mx = (a.sx + b.sx) / 2;
    const x = u * u * u * a.sx + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * b.sx;
    const y =
      u * u * u * a.sy + 3 * u * u * t * (a.sy + sway) + 3 * u * t * t * (b.sy - sway) + t * t * t * b.sy;
    return [x, y] as const;
  };

  const loop = createLoop(
    root,
    (time, delta) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      pointer.vx += (pointer.x - pointer.vx) * 0.04;
      pointer.vy += (pointer.y - pointer.vy) * 0.04;
      const yaw = pointer.vx * 0.22 + Math.sin(time * 0.13) * 0.1;
      const pitch = pointer.vy * 0.16 + Math.cos(time * 0.11) * 0.06;

      for (const c of cells) {
        const drift = c.x === 0 ? 0.3 : 1;
        const x = c.x + Math.sin(time * 0.31 + c.seed * 20) * 0.014 * drift;
        const y = c.y + Math.cos(time * 0.27 + c.seed * 33) * 0.034 * drift;
        const z = c.z + Math.sin(time * 0.2 + c.seed * 9) * 0.15;
        const depth = z * Math.cos(yaw) + x * Math.sin(yaw) + y * Math.sin(pitch);
        c.near = 1 + depth * 0.2;
        c.sx = w / 2 + (x * Math.cos(yaw) - z * Math.sin(yaw) * 0.25) * (w / 2) * (1 + depth * 0.03);
        c.sy = h / 2 + (y * Math.cos(pitch) - z * Math.sin(pitch) * 0.3) * (h / 2) * (1 + depth * 0.05);
        c.heat *= Math.exp(-delta * 1.1);
      }

      if (!still.matches && time > next && leaves.length) {
        // Alternates sides, as in the sketch: both halves feed the middle.
        turn = (turn + Math.ceil(leaves.length / 2)) % leaves.length;
        fire(leaves[(turn + Math.floor(time)) % leaves.length] as number);
        next = time + 0.42;
      }

      ctx.globalCompositeOperation = 'lighter';
      cells.forEach((a, i) => {
        for (const to of a.to) {
          const b = cells[to] as Cell;
          for (let s = 0; s < 3; s++) {
            const sway = Math.sin(time * 0.4 + i * 1.7 + s * 2.1) * (5 + s * 5);
            const mx = (a.sx + b.sx) / 2;
            ctx.strokeStyle = `rgba(${rgb},${((s ? 0.1 : 0.34) + (a.heat + b.heat) * 0.1) * a.near})`;
            ctx.lineWidth = (s ? 0.7 : 1.5) * a.near;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.bezierCurveTo(mx, a.sy + sway, mx, b.sy - sway, b.sx, b.sy);
            ctx.stroke();
          }
        }
      });

      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i] as Pulse;
        p.t += delta * p.speed;
        const a = cells[p.from] as Cell;
        const b = cells[p.to] as Cell;
        if (p.t >= 1) {
          pulses.splice(i, 1);
          fire(p.to);
          continue;
        }
        const sway = Math.sin(time * 0.4 + p.from * 1.7) * 5;
        for (let k = 0; k < 7; k++) {
          const t = p.t - k * 0.022;
          if (t < 0) break;
          const [x, y] = point(a, b, ease(t), sway);
          const r = (15 - k * 1.7) * a.near;
          ctx.globalAlpha = (1 - k / 7) * 0.9;
          ctx.drawImage(halo, x - r, y - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
      }

      const base = Math.max(5, Math.min(9, w / 130));
      const ordered = [...cells].sort((a, b) => a.near - b.near);
      for (const c of ordered) {
        const breath = 1 + Math.sin(time * 0.8 + c.seed * 12) * 0.05;
        const r = base * c.size * c.near * breath;
        ctx.globalCompositeOperation = 'lighter';
        const glow = r * (4.2 + c.heat * 2.6);
        ctx.globalAlpha = Math.min(1, 0.42 + c.heat * 0.5);
        ctx.drawImage(halo, c.sx - glow, c.sy - glow, glow * 2, glow * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        // A lit sphere: highlight up and to the left, dark limb, a thin rim of light.
        const body = ctx.createRadialGradient(c.sx - r * 0.35, c.sy - r * 0.4, r * 0.05, c.sx, c.sy, r);
        body.addColorStop(0, 'rgba(255,248,238,0.92)');
        body.addColorStop(0.3, `rgba(${rgb},1)`);
        body.addColorStop(0.82, `rgba(${rgb},0.55)`);
        body.addColorStop(1, `rgba(${rgb},0.95)`);
        ctx.fillStyle = '#141b20';
        ctx.beginPath();
        ctx.arc(c.sx, c.sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = body;
        ctx.fill();
      }
      for (const [i, label] of labelOf) {
        const c = cells[i] as Cell;
        label.style.transform = `translate(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px)`;
      }
    },
    40,
  );

  const ease = (t: number) => t * t * (3 - 2 * t);

  const nearest = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    pointer.x = (x / box.width) * 2 - 1;
    pointer.y = (y / box.height) * 2 - 1;
    let best = -1;
    let distance = 70;
    cells.forEach((c, i) => {
      const d = Math.hypot(c.sx - x, c.sy - y);
      if (d < distance) {
        distance = d;
        best = i;
      }
    });
    return best;
  };
  let touched = -1;
  root.addEventListener(
    'pointermove',
    (e) => {
      const i = nearest(e);
      if (i >= 0 && i !== touched) fire(i);
      touched = i;
    },
    { passive: true },
  );
  root.addEventListener('pointerdown', (e) => {
    const i = nearest(e);
    if (i >= 0) fire(i);
  });
  root.addEventListener('pointerleave', () => {
    pointer.x = pointer.y = 0;
  });
  new ResizeObserver(() => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = fitCanvas(canvas, w, h);
    loop.poke();
  }).observe(canvas);
}
