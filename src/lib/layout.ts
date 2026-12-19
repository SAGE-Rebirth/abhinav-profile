import { forceLink, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';
import type { Domain } from './building.ts';
import type { Edge } from './graph.ts';

export interface World {
  w: number;
  h: number;
}
export interface Plot {
  domain: Domain;
  floors: number;
}
export interface Point {
  x: number;
  y: number;
}

/** Sizes in world units. The quarter-size sprite (200px) is drawn 100 units wide, sharp on 2x screens. */
export const SPRITE = { w: 100, h: 90, originY: 61.25, floor: 11 };
const HALF_W = 63;
const ROOF = 46;
const BELOW = 58; // plinth, plus two lines of label

export const bodyHeight = (floors: number) => floors * SPRITE.floor + ROOF;

interface Node extends SimulationNodeDatum {
  x: number;
  y: number;
  up: number;
  home: Point;
}

/**
 * Places buildings at build time, so visitors download no physics. Deterministic for the same
 * input: it tries a fixed series of starting spreads and keeps the first with nothing hidden.
 */
export function layout(plots: Plot[], edges: Edge[], world: World): Point[] {
  let best: Point[] = [];
  let fewest = Infinity;
  for (let attempt = 0; attempt < 80 && fewest > 0; attempt++) {
    const points = place(plots, edges, world, attempt);
    const hidden = overlaps(points, plots).length;
    if (hidden < fewest) {
      fewest = hidden;
      best = points;
    }
  }
  return best;
}

function place(plots: Plot[], edges: Edge[], world: World, attempt: number): Point[] {
  const wide = world.w > world.h;
  const centres: Record<Domain, Point> = wide
    ? { devops: { x: 0.18, y: 0.5 }, ai: { x: 0.53, y: 0.56 }, cloud: { x: 0.87, y: 0.5 } }
    : { devops: { x: 0.35, y: 0.3 }, ai: { x: 0.55, y: 0.62 }, cloud: { x: 0.4, y: 0.88 } };

  const nodes: Node[] = plots.map((p, i) => {
    const c = centres[p.domain];
    const turn = (i + attempt * 0.37) * 2.39996; // golden angle: an even starting spread without randomness
    const reach = 40 + 12 * Math.sqrt(i) * 5;
    return {
      x: c.x * world.w + Math.cos(turn) * reach,
      y: c.y * world.h + Math.sin(turn) * reach * 0.6,
      up: bodyHeight(p.floors),
      home: { x: c.x * world.w, y: c.y * world.h },
    };
  });

  const clamp = (n: Node) => {
    n.x = Math.min(world.w - HALF_W, Math.max(HALF_W, n.x));
    n.y = Math.min(world.h - BELOW, Math.max(Math.min(n.up + 8, world.h - BELOW), n.y));
  };

  // Keeps whole buildings apart, not just their bases, so no tower hides its neighbour.
  const separate = (strength: number) => {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i] as Node;
        const b = nodes[j] as Node;
        const ox = HALF_W * 2 - Math.abs(a.x - b.x);
        const [back, front] = a.y <= b.y ? [a, b] : [b, a];
        const oy = back.y + BELOW - (front.y - front.up);
        if (ox <= 0 || oy <= 0) continue;
        if (ox / (HALF_W * 2) < oy / (front.up + BELOW)) {
          const push = (ox / 2) * strength * (a.x < b.x || (a.x === b.x && i < j) ? 1 : -1);
          a.x -= push;
          b.x += push;
        } else {
          back.y -= (oy / 2) * strength;
          front.y += (oy / 2) * strength;
        }
        clamp(a);
        clamp(b);
      }
    }
  };

  const sim = forceSimulation(nodes)
    .force('x', forceX<Node>((n) => n.home.x).strength(0.03))
    .force('y', forceY<Node>((n) => n.home.y).strength(0.02))
    .force(
      'link',
      forceLink<Node, { source: number; target: number }>(edges.map((e) => ({ source: e.a, target: e.b })))
        .distance(260)
        .strength(0.03),
    )
    .stop();
  for (let i = 0; i < 400; i++) {
    sim.tick();
    for (const n of nodes) clamp(n);
    separate(0.5);
  }
  for (let i = 0; i < 600; i++) separate(0.6);
  return nodes.map(({ x, y }) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));
}

/** Pairs that still overlap. Used by the tests to prove the city stays readable. */
export function overlaps(points: Point[], plots: Plot[]): [number, number][] {
  const out: [number, number][] = [];
  points.forEach((a, i) => {
    for (let j = i + 1; j < points.length; j++) {
      const b = points[j] as Point;
      const [back, front, f] = a.y <= b.y ? [a, b, plots[j]] : [b, a, plots[i]];
      const ox = HALF_W * 2 - Math.abs(a.x - b.x);
      const oy = back.y + BELOW - (front.y - bodyHeight(f?.floors ?? 0));
      if (ox > 12 && oy > 12) out.push([i, j]);
    }
  });
  return out;
}
