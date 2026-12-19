import sheet from '../assets/city.json';
import { SPRITE } from '../lib/layout.ts';
import { createLoop, fitCanvas, still } from './loop.ts';

interface CityData {
  wide: { w: number; h: number; at: [number, number][] };
  tall: { w: number; h: number; at: [number, number][] };
  buildings: { style: 'devops' | 'cloud' | 'ai'; pieces: string[] }[];
  edges: [number, number][];
}

const LIGHT = { devops: '217,154,98', cloud: '147,185,214', ai: '143,194,162' };
const pieceIndex = new Map(sheet.pieces.map((name, i) => [name, i]));

export function mountCity(root: HTMLElement) {
  const canvas = root.querySelector('canvas');
  const ground = root.querySelector<HTMLElement>('.ground');
  const raw = root.querySelector('script[type="application/json"]')?.textContent;
  const src = root.dataset.sheet;
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ground || !raw || !src || !ctx) return;
  const data = JSON.parse(raw) as CityData;
  const links = [...root.querySelectorAll<HTMLAnchorElement>('.node')];
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');

  const image = new Image();
  image.decoding = 'async';
  image.src = src;

  // The buildings never change, so they are painted once and reused every frame.
  const skyline = document.createElement('canvas');
  let view = data.wide;
  let scale = 1;
  let dpr = 1;
  let active = -1;

  const piece = (g: CanvasRenderingContext2D, name: string, x: number, y: number) => {
    const i = pieceIndex.get(name);
    if (i === undefined) return;
    const [w, h] = sheet.frame as [number, number];
    g.drawImage(
      image,
      (i % sheet.cols) * w,
      Math.floor(i / sheet.cols) * h,
      w,
      h,
      x - SPRITE.w / 2,
      y - SPRITE.originY,
      SPRITE.w,
      SPRITE.h,
    );
  };
  const building = (g: CanvasRenderingContext2D, i: number, lift = 0) => {
    const b = data.buildings[i];
    const at = view.at[i];
    if (!b || !at) return;
    const [x, y] = at;
    const pool = g.createRadialGradient(x, y * 2, 0, x, y * 2, 85);
    pool.addColorStop(0, `rgba(${LIGHT[b.style]},0.26)`);
    pool.addColorStop(1, `rgba(${LIGHT[b.style]},0)`);
    g.save();
    g.scale(1, 0.5);
    g.fillStyle = pool;
    g.fillRect(x - 85, y * 2 - 85, 170, 170);
    g.restore();
    piece(g, `${b.style}-plinth`, x, y);
    b.pieces.forEach((p, f) => {
      piece(g, p, x, y - f * (SPRITE.floor + lift));
    });
    piece(g, `${b.style}-roof`, x, y - b.pieces.length * (SPRITE.floor + lift));
  };

  const paintSkyline = () => {
    const g = skyline.getContext('2d');
    if (!g || !image.complete || !image.naturalWidth) return;
    skyline.width = canvas.width;
    skyline.height = canvas.height;
    g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    g.imageSmoothingQuality = 'high';
    const order = view.at.map((_, i) => i).sort((a, b) => (view.at[a]?.[1] ?? 0) - (view.at[b]?.[1] ?? 0));
    for (const i of order) building(g, i);
  };

  const neighbours = (i: number) =>
    new Set(data.edges.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));

  let open = 0; // how far the chosen building's floors are drawn apart
  const loop = createLoop(
    root,
    (time) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.lineCap = 'round';
      data.edges.forEach(([a, b], e) => {
        const from = view.at[a];
        const to = view.at[b];
        const style = data.buildings[a]?.style;
        const other = data.buildings[b]?.style;
        if (!from || !to || !style || !other) return;
        const on = active < 0 || a === active || b === active;
        const line = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
        line.addColorStop(0, `rgba(${LIGHT[style]},${on ? (active < 0 ? 0.34 : 0.85) : 0.07})`);
        line.addColorStop(1, `rgba(${LIGHT[other]},${on ? (active < 0 ? 0.34 : 0.85) : 0.07})`);
        ctx.strokeStyle = line;
        ctx.lineWidth = active >= 0 && on ? 2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.lineTo(to[0], to[1]);
        ctx.stroke();
        if (!on || still.matches) return;
        // Packets of light travelling the link.
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const t = (time * (26 / length) + e * 0.37) % 1;
        const p = e % 2 ? t : 1 - t;
        const x = from[0] + (to[0] - from[0]) * p;
        const y = from[1] + (to[1] - from[1]) * p;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 7);
        glow.addColorStop(0, 'rgba(255,240,222,0.95)');
        glow.addColorStop(0.25, `rgba(${LIGHT[style]},0.6)`);
        glow.addColorStop(1, `rgba(${LIGHT[style]},0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(x - 7, y - 7, 14, 14);
      });
      if (!skyline.width || !image.naturalWidth) return;
      ctx.globalAlpha = active < 0 ? 1 : 0.3;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(skyline, 0, 0);
      ctx.globalAlpha = 1;
      open = still.matches ? 0 : open + ((active >= 0 ? 1 : 0) - open) * 0.16;
      if (active < 0) return;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      const near = [...neighbours(active), active].sort(
        (a, b) => (view.at[a]?.[1] ?? 0) - (view.at[b]?.[1] ?? 0),
      );
      for (const i of near)
        building(ctx, i, i === active ? open * Math.min(3, 30 / (data.buildings[i]?.pieces.length || 1)) : 0);
    },
    30,
  );

  const choose = (i: number) => {
    if (i === active) return;
    if (active < 0 || i < 0) open = 0;
    active = i;
    const near = i < 0 ? null : neighbours(i);
    links.forEach((l, j) => {
      l.classList.toggle('far', near !== null && j !== i && !near.has(j));
    });
    loop.fps = i < 0 ? 30 : 60;
    loop.poke();
  };
  links.forEach((link, i) => {
    link.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && choose(i));
    link.addEventListener('pointerleave', () => choose(-1));
    link.addEventListener('focus', () => choose(i));
    link.addEventListener('blur', () => choose(-1));
  });

  const resize = () => {
    view = portrait.matches ? data.tall : data.wide;
    const w = ground.clientWidth;
    const h = ground.clientHeight;
    if (!w || !h) return;
    scale = w / view.w;
    dpr = fitCanvas(canvas, w, h);
    paintSkyline();
    loop.poke();
  };
  new ResizeObserver(resize).observe(ground);
  // On phones the city is wider than the screen and scrolls sideways. Start in the middle.
  const scroller = ground.parentElement;
  if (scroller) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
  image.decode().then(resize, () => root.classList.add('no-art'));
}
